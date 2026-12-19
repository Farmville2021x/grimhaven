# Normalize CC0 graveyard models for Grimhaven.
# blender --background --python tools/art/cc0_graveyard.py
#
# Sources:
#   /tmp/cc0-yard/unpacked/*.glb   tevy.dev cemetery models, already unpacked
#   /tmp/cc0-yard/ph/*.jpg         Poly Haven photo maps for the built mausoleum
# Writes plain GLBs to /tmp/cc0-yard/export for meshopt packing.

import math
import os
import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
UNPACKED = "/tmp/cc0-yard/unpacked"
PH = "/tmp/cc0-yard/ph"
OUT = "/tmp/cc0-yard/export"
os.makedirs(OUT, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def meshes():
    return [o for o in bpy.data.objects if o.type == "MESH"]


def import_any(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


def world_bounds(objs=None):
    objs = objs or meshes()
    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    for obj in objs:
        for corner in obj.bound_box:
            w = obj.matrix_world @ Vector(corner)
            mins.x, mins.y, mins.z = min(mins.x, w.x), min(mins.y, w.y), min(mins.z, w.z)
            maxs.x, maxs.y, maxs.z = max(maxs.x, w.x), max(maxs.y, w.y), max(maxs.z, w.z)
    return mins, maxs


def apply_objects(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        if obj.name not in bpy.data.objects:
            continue
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        obj.select_set(False)


def apply_all():
    apply_objects(list(bpy.data.objects))


def delete_non_mesh():
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj.parent:
            world = obj.matrix_world.copy()
            obj.parent = None
            obj.matrix_world = world
    for obj in list(bpy.data.objects):
        if obj.type != "MESH":
            bpy.data.objects.remove(obj, do_unlink=True)


def join_named(name, objs=None):
    objs = [o for o in (objs or meshes()) if o.name in bpy.data.objects]
    if not objs:
        raise RuntimeError("no meshes to join for " + name)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    body = bpy.context.active_object
    body.name = name
    return body


def ground_and_center():
    apply_all()
    mins, maxs = world_bounds()
    cx = (mins.x + maxs.x) * 0.5
    cy = (mins.y + maxs.y) * 0.5
    for obj in meshes():
        obj.location.x -= cx
        obj.location.y -= cy
        obj.location.z -= mins.z
    apply_all()


def scale_to(max_x=None, max_y=None, max_z=None, prefer="fit"):
    mins, maxs = world_bounds()
    size = maxs - mins
    scales = []
    if max_x:
        scales.append(max_x / max(size.x, 1e-4))
    if max_y:
        scales.append(max_y / max(size.y, 1e-4))
    if max_z:
        scales.append(max_z / max(size.z, 1e-4))
    if not scales:
        return
    factor = min(scales) if prefer == "fit" else max(scales)
    for obj in meshes():
        obj.scale *= factor
    apply_all()
    ground_and_center()


def rotate_z(degrees):
    rad = math.radians(degrees)
    for obj in meshes():
        obj.rotation_euler.z += rad
    apply_all()
    ground_and_center()


def shade_smooth():
    for obj in meshes():
        mesh = obj.data
        if hasattr(mesh, "use_auto_smooth"):
            mesh.use_auto_smooth = True
        for poly in mesh.polygons:
            poly.use_smooth = True


def make_opaque(keep_clip=False):
    for mat in bpy.data.materials:
        if not mat:
            continue
        name = (mat.name or "").lower()
        leafy = keep_clip and any(token in name for token in ("leaf", "leaves", "grass", "bush", "needle", "frond"))
        if leafy:
            mat.blend_method = "CLIP"
            if hasattr(mat, "shadow_method"):
                mat.shadow_method = "CLIP"
            mat.use_backface_culling = False
            continue
        mat.blend_method = "OPAQUE"
        if hasattr(mat, "shadow_method"):
            mat.shadow_method = "OPAQUE"
        mat.use_backface_culling = False
        if mat.use_nodes and mat.node_tree:
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                if "Alpha" in bsdf.inputs:
                    bsdf.inputs["Alpha"].default_value = 1.0
                if "Transmission Weight" in bsdf.inputs:
                    bsdf.inputs["Transmission Weight"].default_value = 0.0
                elif "Transmission" in bsdf.inputs:
                    bsdf.inputs["Transmission"].default_value = 0.0


def shrink_images(limit=512):
    for image in bpy.data.images:
        if not image.has_data or image.size[0] <= 0 or image.size[1] <= 0:
            continue
        w, h = image.size
        longest = max(w, h)
        if longest > limit:
            scale = limit / float(longest)
            image.scale(max(1, int(w * scale)), max(1, int(h * scale)))
            image.pack()
        elif not image.packed_file:
            image.pack()


def decimate_if_heavy(limit_tris):
    total = sum(len(o.data.polygons) for o in meshes())
    if total <= limit_tris:
        return
    ratio = max(0.08, limit_tris / float(total))
    for obj in meshes():
        mod = obj.modifiers.new("dec", "DECIMATE")
        mod.ratio = ratio
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)


def export_glb(name, keep_clip=False):
    make_opaque(keep_clip=keep_clip)
    shrink_images(512)
    shade_smooth()
    path = os.path.join(OUT, f"{name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_jpeg_quality=82,
    )
    mins, maxs = world_bounds()
    size = maxs - mins
    print(
        "wrote",
        path,
        os.path.getsize(path),
        "tris",
        sum(len(o.data.polygons) for o in meshes()),
        "size",
        tuple(round(v, 3) for v in size),
        "z0",
        round(mins.z, 3),
    )


def load_unpacked(slug, ground=True):
    reset()
    import_any(os.path.join(UNPACKED, f"{slug}.glb"))
    delete_non_mesh()
    apply_all()
    if ground:
        ground_and_center()


def finish_prop(name, max_x=None, max_y=None, max_z=None, tris=4000, keep_clip=False, yaw=0):
    if yaw:
        rotate_z(yaw)
    if max_x or max_y or max_z:
        scale_to(max_x=max_x, max_y=max_y, max_z=max_z, prefer="fit")
    else:
        ground_and_center()
    decimate_if_heavy(tris)
    join_named(name)
    export_glb(name, keep_clip=keep_clip)


def image_mat(name, diff, nor=None, rough=None, color=(0.4, 0.4, 0.4, 1), roughness=0.86):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Base Color"].default_value = color
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    if diff and os.path.exists(diff):
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(diff)
        links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if nor and os.path.exists(nor):
        ntex = nodes.new("ShaderNodeTexImage")
        ntex.image = bpy.data.images.load(nor)
        ntex.image.colorspace_settings.name = "Non-Color"
        nmap = nodes.new("ShaderNodeNormalMap")
        links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    if rough and os.path.exists(rough):
        rtex = nodes.new("ShaderNodeTexImage")
        rtex.image = bpy.data.images.load(rough)
        rtex.image.colorspace_settings.name = "Non-Color"
        links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])
    return mat


def add_cube(name, loc, scale, mat):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    return obj


def paint_uv(obj, scale=0.55):
    # Cube projection from the face normal. No diagonal shear: each face
    # uses the two axes that lie on that face, at medieval block scale.
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv = mesh.uv_layers.active.data
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop_index in poly.loop_indices:
            vert = mesh.vertices[mesh.loops[loop_index].vertex_index].co
            if az >= ax and az >= ay:
                uv[loop_index].uv = (vert.x * scale, vert.y * scale)
            elif ax >= ay:
                uv[loop_index].uv = (vert.y * scale, vert.z * scale)
            else:
                uv[loop_index].uv = (vert.x * scale, vert.z * scale)


def add_gable(name, width, depth, rise, z0, mat):
    hw, hd = width * 0.5, depth * 0.5
    verts = [
        (-hw, -hd, z0),
        (hw, -hd, z0),
        (hw, hd, z0),
        (-hw, hd, z0),
        (0, -hd, z0 + rise),
        (0, hd, z0 + rise),
    ]
    faces = [
        (0, 1, 4),
        (3, 5, 2),
        (0, 4, 5, 3),
        (1, 2, 5, 4),
        (0, 3, 2, 1),
    ]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    paint_uv(obj, 0.38)
    return obj


def build_mausoleum():
    reset()
    stone = image_mat(
        "yard_mausoleum_stone",
        os.path.join(PH, "mossbrick_diff.jpg"),
        os.path.join(PH, "mossbrick_nor.jpg"),
        os.path.join(PH, "mossbrick_rough.jpg"),
        color=(0.28, 0.29, 0.27, 1),
        roughness=0.88,
    )
    dark_slate = os.path.join(PH, "slate_diff_dark.jpg")
    if not os.path.exists(dark_slate):
        # The raw scan is pale. Darken it so the roof stays readable slate under rain light.
        import subprocess
        subprocess.check_call([
            "python3", "-c",
            "from PIL import Image; import numpy as np; im=np.asarray(Image.open('%s').convert('RGB')).astype('float32'); Image.fromarray(np.clip(im*0.42,0,255).astype('uint8')).save('%s', quality=90)"
            % (os.path.join(PH, "slate_diff.jpg"), dark_slate),
        ])
    slate = image_mat(
        "yard_mausoleum_slate",
        dark_slate,
        os.path.join(PH, "slate_nor.jpg"),
        os.path.join(PH, "slate_rough.jpg"),
        color=(0.16, 0.17, 0.18, 1),
        roughness=0.72,
    )
    oak_path = os.path.join(ROOT, "client", "textures", "town_oak_albedo.jpg")
    wood = image_mat("yard_mausoleum_wood", oak_path if os.path.exists(oak_path) else None, None, None, color=(0.16, 0.10, 0.06, 1), roughness=0.78)
    iron = image_mat("yard_mausoleum_iron", None, None, None, color=(0.07, 0.06, 0.055, 1), roughness=0.42)
    dark = image_mat("yard_mausoleum_recess", None, None, None, color=(0.03, 0.028, 0.025, 1), roughness=0.9)
    # Stone shell with a recessed doorway. The gable is a closed volume.
    built = []
    built.append(add_cube("plinth", (0, 0, 0.14), (6.5, 7.7, 0.28), stone))
    built.append(add_cube("back", (0, 3.28, 2.12), (5.8, 0.44, 3.7), stone))
    built.append(add_cube("left", (-2.68, 0, 2.12), (0.44, 6.56, 3.7), stone))
    built.append(add_cube("right", (2.68, 0, 2.12), (0.44, 6.56, 3.7), stone))
    built.append(add_cube("front_l", (-1.72, -3.28, 2.12), (1.48, 0.44, 3.7), stone))
    built.append(add_cube("front_r", (1.72, -3.28, 2.12), (1.48, 0.44, 3.7), stone))
    built.append(add_cube("front_head", (0, -3.28, 3.42), (1.96, 0.44, 1.10), stone))
    # Recessed jambs and a stone arch ring around the opening.
    built.append(add_cube("jamb_l", (-0.78, -3.42, 1.48), (0.22, 0.28, 2.36), stone))
    built.append(add_cube("jamb_r", (0.78, -3.42, 1.48), (0.22, 0.28, 2.36), stone))
    built.append(add_cube("lintel", (0, -3.46, 2.78), (1.86, 0.34, 0.28), stone))
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.92, depth=0.34, location=(0, -3.46, 2.78))
    arch = bpy.context.active_object
    arch.name = "arch"
    arch.rotation_euler.x = math.radians(90)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    arch.data.materials.append(stone)
    built.append(arch)
    built.append(add_cube("recess", (0, -3.18, 1.42), (1.36, 0.08, 2.28), dark))
    door = add_cube("door", (0, -3.36, 1.38), (1.18, 0.10, 2.16), wood)
    built.append(door)
    for z in (0.62, 1.38, 2.14):
        built.append(add_cube("strap", (0, -3.43, z), (1.22, 0.04, 0.10), iron))
    built.append(add_cube("hinge_l", (-0.52, -3.43, 1.38), (0.08, 0.05, 2.05), iron))
    built.append(add_cube("ring", (0.38, -3.46, 1.32), (0.10, 0.06, 0.10), iron))
    built.append(add_cube("step", (0, -3.85, 0.10), (2.1, 0.7, 0.2), stone))
    for obj in built:
        paint_uv(obj, 0.55)
    add_gable("roof", 6.35, 7.55, 1.85, 3.92, slate)
    paint_uv(bpy.data.objects["roof"], 0.42)
    cap = add_cube("roof_cap", (0, 0, 3.96), (5.7, 6.9, 0.16), slate)
    paint_uv(cap, 0.42)
    join_named("mausoleum")
    ground_and_center()
    export_glb("mausoleum")


def build_grave_open():
    reset()
    mud = image_mat(
        "yard_pit_mud",
        os.path.join(PH, "earth_diff.jpg"),
        os.path.join(PH, "earth_nor.jpg"),
        os.path.join(PH, "earth_rough.jpg"),
        color=(0.18, 0.14, 0.10, 1),
    )
    stone = image_mat(
        "yard_pit_stone",
        os.path.join(PH, "mossbrick_diff.jpg"),
        os.path.join(PH, "mossbrick_nor.jpg"),
        os.path.join(PH, "mossbrick_rough.jpg"),
    )
    # Rim sits at z=0. The pit floor is visual only; those tiles stay blocked.
    add_cube("rim_n", (0, 1.15, 0.06), (2.7, 0.22, 0.12), stone)
    add_cube("rim_s", (0, -1.15, 0.06), (2.7, 0.22, 0.12), stone)
    add_cube("rim_e", (1.28, 0, 0.06), (0.22, 2.1, 0.12), stone)
    add_cube("rim_w", (-1.28, 0, 0.06), (0.22, 2.1, 0.12), stone)
    add_cube("pit", (0, 0, -0.28), (2.35, 1.9, 0.5), mud)
    lid = add_cube("lid", (0.18, -0.08, 0.16), (1.05, 2.05, 0.12), stone)
    lid.rotation_euler.z = math.radians(14)
    lid.rotation_euler.x = math.radians(8)
    apply_all()
    join_named("grave_open")
    # Keep the rim on the ground plane.
    mins, maxs = world_bounds()
    for obj in meshes():
        obj.location.x -= (mins.x + maxs.x) * 0.5
        obj.location.y -= (mins.y + maxs.y) * 0.5
    apply_all()
    export_glb("grave_open")


def build_lantern():
    reset()
    iron = image_mat("yard_lantern_iron", None, None, None, color=(0.07, 0.06, 0.05, 1), roughness=0.42)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.07, depth=2.15, location=(0, 0, 1.08))
    post = bpy.context.active_object
    post.name = "lantern_post_shaft"
    post.data.materials.append(iron)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.16, depth=0.08, location=(0, 0, 0.04))
    foot = bpy.context.active_object
    foot.name = "lantern_post_foot"
    foot.data.materials.append(iron)
    import_any(os.path.join(UNPACKED, "storm-lantern.glb"))
    delete_non_mesh()
    lanterns = [o for o in meshes() if "lantern" in o.name.lower() or o.name not in ("lantern_post_shaft", "lantern_post_foot")]
    for obj in meshes():
        if obj.name in ("lantern_post_shaft", "lantern_post_foot"):
            continue
        obj.scale *= 2.4
        obj.location.z += 2.05
    apply_all()
    # Name the glow so both clients can keep the bowl from casting a shadow ring.
    for obj in meshes():
        if obj.name not in ("lantern_post_shaft", "lantern_post_foot"):
            obj.name = "lantern_bowl"
    join_named("yard_lantern")
    ground_and_center()
    export_glb("yard_lantern")


def name_embers():
    for obj in meshes():
        low = obj.name.lower()
        if "ember" in low or "flame" in low or "fire" in low:
            obj.name = "brazier_ember"
        elif "brazier" in low or "bowl" in low:
            obj.name = "brazier_bowl"


def build_brazier():
    load_unpacked("standing-iron-brazier")
    name_embers()
    finish_prop("yard_brazier", max_x=0.95, max_y=0.95, max_z=1.25, tris=1800)


def scale_xyz(sx, sy, sz):
    for obj in meshes():
        obj.scale.x *= sx
        obj.scale.y *= sy
        obj.scale.z *= sz
    apply_all()
    ground_and_center()


def fit_wall(name, length, depth, height, yaw=0):
    if yaw:
        rotate_z(yaw)
    mins, maxs = world_bounds()
    size = maxs - mins
    scale_xyz(length / max(size.x, 1e-4), depth / max(size.y, 1e-4), height / max(size.z, 1e-4))
    decimate_if_heavy(1400)
    join_named(name)
    export_glb(name)


def build_walls():
    # Curtain wall stays long enough to fill a cliff footprint, but drops to
    # cemetery-wall height so it does not tower over the graves.
    load_unpacked("castle-curtain-wall-straight")
    fit_wall("yard_cliff_a", 7.4, 2.4, 3.5)
    load_unpacked("castle-curtain-wall-straight")
    fit_wall("yard_cliff_b", 7.2, 2.3, 3.3, yaw=8)
    load_unpacked("castle-curtain-wall-end-cap")
    fit_wall("yard_cliff_end", 4.6, 2.4, 3.4)
    load_unpacked("stone-wall")
    finish_prop("yard_outcrop", max_x=5.6, max_y=2.4, max_z=1.7, tris=5200)


def main():
    load_unpacked("weathered-pointed-top-gravestone")
    finish_prop("headstone_a", max_z=1.45, tris=800)
    load_unpacked("weathered-round-top-gravestone")
    finish_prop("headstone_b", max_z=1.35, tris=800)
    load_unpacked("leaning-cracked-gravestone")
    finish_prop("headstone_c", max_z=1.25, tris=800)
    load_unpacked("cemetery-fence")
    finish_prop("iron_fence", max_x=3.2, max_z=1.7, tris=1800)
    load_unpacked("cemetery-gate")
    finish_prop("yard_gate", max_x=5.8, max_z=3.1, tris=1200)
    load_unpacked("italian-cypress-young")
    finish_prop("yard_yew", max_z=8.4, tris=1400, keep_clip=True)
    load_unpacked("spooky-tree")
    finish_prop("yard_dead", max_z=7.2, tris=800, keep_clip=True)
    load_unpacked("dead-spruce")
    finish_prop("yard_dead_b", max_z=8.0, tris=800, keep_clip=True)
    load_unpacked("mossy-rocks")
    finish_prop("yard_rock_a", max_x=2.2, max_y=1.6, tris=2400)
    load_unpacked("mossy-rocks")
    finish_prop("yard_rock_b", max_x=1.8, max_y=1.3, tris=2400, yaw=40)
    load_unpacked("rock-outcrop")
    finish_prop("yard_rock_c", max_x=1.5, max_y=1.2, max_z=0.9, tris=1200)
    load_unpacked("dead-thornbush")
    finish_prop("yard_bush_a", max_x=1.8, max_y=1.6, tris=1600, keep_clip=True)
    load_unpacked("dead-thornbush")
    finish_prop("yard_bush_b", max_x=1.6, max_y=1.5, tris=1600, keep_clip=True, yaw=50)
    load_unpacked("grass-clump")
    finish_prop("yard_grass", max_x=1.3, max_y=1.3, tris=800, keep_clip=True)
    build_brazier()
    build_lantern()
    build_walls()
    build_mausoleum()
    build_grave_open()
    print("graveyard export done")


if __name__ == "__main__":
    main()
