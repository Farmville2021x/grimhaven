# Normalize CC0 graveyard models for Grimhaven.
# blender --background --python tools/art/cc0_graveyard.py
#
# Sources:
#   /tmp/cc0-yard/unpacked/*.glb   tevy.dev cemetery models, already unpacked
#   /tmp/cc0-yard/ph/*.jpg         Poly Haven photo maps for the built mausoleum
#   /tmp/cc0-yard/ph2k/*.jpg       Poly Haven 2K photo maps for trees
#   /tmp/cc0-yard/phmodels/*       Poly Haven 2K photo-scanned models
# Writes plain GLBs to /tmp/cc0-yard/export for meshopt packing.
# YARD_PARTIAL=1 rebuilds only the dead trees, mossy boulders, and ferns.

import math
import os
import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
UNPACKED = "/tmp/cc0-yard/unpacked"
PH = "/tmp/cc0-yard/ph"
PH2K = "/tmp/cc0-yard/ph2k"
PHM = "/tmp/cc0-yard/phmodels"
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
        leafy = keep_clip and any(token in name for token in ("leaf", "leaves", "grass", "bush", "needle", "frond", "fern"))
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


def shrink_images(limit=1024):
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


def load_ph(slug, ground=True):
    reset()
    import_any(os.path.join(PHM, slug, f"{slug}_2k.gltf"))
    delete_non_mesh()
    apply_all()
    if ground:
        ground_and_center()


def keep_largest():
    objs = meshes()
    if len(objs) <= 1:
        return
    best = None
    best_vol = -1
    for obj in objs:
        size = obj.dimensions
        vol = size.x * size.y * size.z
        if vol > best_vol:
            best_vol = vol
            best = obj
    for obj in objs:
        if obj != best:
            bpy.data.objects.remove(obj, do_unlink=True)
    ground_and_center()


def build_gnarled_tree(name, height, seed):
    reset()
    bark = image_mat(
        name + "_bark",
        os.path.join(PH2K, "bark_willow_02_diff_2k.jpg"),
        os.path.join(PH2K, "bark_willow_02_nor_gl_2k.jpg"),
        os.path.join(PH2K, "bark_willow_02_rough_2k.jpg"),
        color=(0.16, 0.13, 0.10, 1),
        roughness=0.9,
    )
    rings = 22
    segs = 18
    verts = []
    faces = []
    for i in range(rings):
        t = i / (rings - 1)
        z = height * t
        rad = 0.32 * (1.0 - 0.58 * t)
        cx = math.sin(seed + z * 0.33) * 0.045 * z
        cy = math.cos(seed * 0.7 + z * 0.27) * 0.035 * z
        for s in range(segs):
            ang = math.tau * s / segs
            flare = 0.0
            if t < 0.18:
                lobe = 0.0
                for k in range(5):
                    root_ang = seed + k * (math.tau / 5.0)
                    delta = abs((ang - root_ang + math.pi) % math.tau - math.pi)
                    lobe = max(lobe, max(0.0, math.cos(min(delta, 1.15) / 1.15 * math.pi * 0.5)) ** 1.2)
                flare = lobe * ((1.0 - t / 0.18) ** 1.15) * 0.62
            r = rad + flare
            zz = max(0.0, z - flare * 0.22)
            verts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r, zz))
    for i in range(rings - 1):
        for s in range(segs):
            a = i * segs + s
            b = i * segs + (s + 1) % segs
            c = (i + 1) * segs + (s + 1) % segs
            d = (i + 1) * segs + s
            faces.append((a, b, c, d))
    bottom = len(verts)
    verts.append((0.0, 0.0, 0.0))
    top = len(verts)
    tip_z = height
    verts.append((math.sin(seed + tip_z * 0.33) * 0.045 * tip_z, math.cos(seed * 0.7 + tip_z * 0.27) * 0.035 * tip_z, tip_z))
    for s in range(segs):
        faces.append((bottom, (s + 1) % segs, s))
        a = (rings - 1) * segs + s
        b = (rings - 1) * segs + (s + 1) % segs
        faces.append((top, a, b))
    mesh = bpy.data.meshes.new(name + "_trunk")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    trunk = bpy.data.objects.new(name + "_trunk", mesh)
    bpy.context.scene.collection.objects.link(trunk)
    trunk.data.materials.append(bark)
    bpy.context.view_layer.objects.active = trunk
    trunk.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    sub = trunk.modifiers.new("smooth", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)
    bark_tex = bpy.data.textures.new(name + "_bark_disp", "CLOUDS")
    bark_tex.noise_scale = 0.28
    disp = trunk.modifiers.new("bark", "DISPLACE")
    disp.texture = bark_tex
    disp.strength = 0.012
    disp.mid_level = 0.5
    bpy.ops.object.modifier_apply(modifier=disp.name)
    paint_uv(trunk, 0.65)
    bpy.ops.object.shade_smooth()
    for i in range(8):
        ang = seed + i * 0.78
        bz = height * (0.22 + (i % 4) * 0.10)
        length = 2.6 + (i % 3) * 0.4
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.14, radius2=0.04, depth=length, location=(math.cos(ang) * 0.18, math.sin(ang) * 0.18, bz))
        branch = bpy.context.active_object
        branch.name = name + "_branch"
        branch.rotation_euler.x = math.radians(74)
        branch.rotation_euler.z = ang
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        branch.data.materials.append(bark)
        paint_uv(branch, 0.65)
    join_named(name)
    joined = bpy.context.active_object
    bpy.context.view_layer.objects.active = joined
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    ground_and_center()
    export_glb(name)


def rebuild_upgraded():
    build_gnarled_tree("yard_dead", 8.2, 0.55)
    build_gnarled_tree("yard_dead_b", 7.2, 1.85)
    load_ph("rock_moss_set_01")
    keep_largest()
    finish_prop("yard_rock_a", max_x=2.2, max_y=1.6, tris=14000)
    load_ph("boulder_01")
    finish_prop("yard_rock_b", max_x=1.8, max_y=1.3, tris=12000, yaw=34)
    load_ph("namaqualand_boulder_02")
    finish_prop("yard_rock_c", max_x=1.5, max_y=1.2, tris=12000, yaw=18)
    load_ph("fern_02")
    finish_prop("yard_fern", max_x=1.7, max_y=1.55, tris=9000, keep_clip=True)
    print("graveyard upgrade export done")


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


def add_pointed_arch(name, width, height, depth, loc, mat):
    # Gothic ring: two arcs meet at a point. The opening stays empty.
    hw = width * 0.5
    thick = 0.16
    verts = []
    faces = []
    steps = 8
    outer = []
    inner = []
    for i in range(steps + 1):
        t = i / steps
        ang = math.pi * (1.0 - t)
        # Left springing to crown, then down the right side.
        if i <= steps // 2:
            u = i / (steps / 2)
            x = -hw + u * hw
            z = height * math.sin(u * math.pi * 0.5) ** 0.72
        else:
            u = (i - steps / 2) / (steps / 2)
            x = u * hw
            z = height * math.cos(u * math.pi * 0.5) ** 0.72
        outer.append((x, z))
        inner.append((x * (1.0 - thick / max(hw, 0.2)), max(0.05, z - thick)))
    hd = depth * 0.5
    def ring(y):
        start = len(verts)
        for x, z in outer:
            verts.append((x, y, z))
        for x, z in reversed(inner):
            verts.append((x, y, z))
        return start
    front = ring(-hd)
    back = ring(hd)
    n = len(outer) + len(inner)
    for i in range(n):
        a = front + i
        b = front + (i + 1) % n
        c = back + (i + 1) % n
        d = back + i
        faces.append((a, b, c, d))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.data.materials.append(mat)
    paint_uv(obj, 0.55)
    return obj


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
    # Gothic shell: stepped entry, buttresses, cornice, pointed arch, iron gate, solid slate roof.
    built = []
    built.append(add_cube("plinth", (0, 0.1, 0.16), (6.3, 7.4, 0.32), stone))
    built.append(add_cube("step_a", (0, -3.72, 0.10), (2.5, 0.55, 0.20), stone))
    built.append(add_cube("step_b", (0, -3.48, 0.26), (2.15, 0.42, 0.16), stone))
    built.append(add_cube("step_c", (0, -3.28, 0.40), (1.85, 0.32, 0.14), stone))
    built.append(add_cube("back", (0, 3.22, 2.22), (5.5, 0.42, 3.8), stone))
    built.append(add_cube("left", (-2.54, 0.05, 2.22), (0.42, 6.3, 3.8), stone))
    built.append(add_cube("right", (2.54, 0.05, 2.22), (0.42, 6.3, 3.8), stone))
    built.append(add_cube("front_l", (-1.62, -3.12, 2.22), (1.42, 0.42, 3.8), stone))
    built.append(add_cube("front_r", (1.62, -3.12, 2.22), (1.42, 0.42, 3.8), stone))
    built.append(add_cube("front_head", (0, -3.12, 3.62), (1.82, 0.42, 1.00), stone))
    for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        built.append(add_cube("buttress", (sx * 2.78, sy * 3.28, 1.55), (0.42, 0.55, 3.1), stone))
        built.append(add_cube("buttress_cap", (sx * 2.78, sy * 3.28, 3.22), (0.52, 0.66, 0.22), stone))
        built.append(add_cube("pilaster", (sx * 2.42, -3.28, 2.15), (0.22, 0.18, 3.5), stone))
    built.append(add_cube("cornice", (0, 0.05, 4.18), (6.15, 7.15, 0.22), stone))
    built.append(add_cube("jamb_l", (-0.72, -3.28, 1.55), (0.20, 0.26, 2.2), stone))
    built.append(add_cube("jamb_r", (0.72, -3.28, 1.55), (0.20, 0.26, 2.2), stone))
    built.append(add_pointed_arch("arch", 1.7, 1.15, 0.32, (0, -3.34, 2.55), stone))
    built.append(add_cube("recess", (0, -2.98, 1.48), (1.28, 0.08, 2.15), dark))
    door = add_cube("door", (0, -3.16, 1.42), (1.08, 0.08, 2.05), wood)
    built.append(door)
    for z in (0.7, 1.42, 2.12):
        built.append(add_cube("strap", (0, -3.22, z), (1.12, 0.035, 0.08), iron))
    # Wrought-iron crypt gate in front of the wooden door.
    for x in (-0.42, -0.21, 0.0, 0.21, 0.42):
        built.append(add_cube("gate_bar", (x, -3.30, 1.42), (0.035, 0.035, 2.05), iron))
    built.append(add_cube("gate_rail", (0, -3.30, 2.28), (1.05, 0.04, 0.05), iron))
    built.append(add_cube("gate_rail_b", (0, -3.30, 0.62), (1.05, 0.04, 0.05), iron))
    # Peaked pediment over the door, closed so the camera never sees through it.
    built.append(add_gable("pediment", 2.55, 0.36, 0.95, 4.28, stone))
    bpy.data.objects["pediment"].location.y = -3.42
    for obj in built:
        if obj.name != "arch":
            paint_uv(obj, 0.55)
    add_gable("roof", 6.45, 7.15, 1.95, 4.28, slate)
    paint_uv(bpy.data.objects["roof"], 0.42)
    ridge = add_cube("ridge", (0, 0, 6.18), (0.28, 7.6, 0.18), stone)
    paint_uv(ridge, 0.42)
    cap = add_cube("roof_cap", (0, 0, 4.32), (5.85, 6.95, 0.14), slate)
    paint_uv(cap, 0.42)
    apply_all()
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
    iron = image_mat("yard_lantern_iron", None, None, None, color=(0.06, 0.055, 0.05, 1), roughness=0.38)
    stone = image_mat(
        "yard_lantern_stone",
        os.path.join(PH, "mossbrick_diff.jpg"),
        os.path.join(PH, "mossbrick_nor.jpg"),
        os.path.join(PH, "mossbrick_rough.jpg"),
        color=(0.22, 0.22, 0.20, 1),
        roughness=0.9,
    )
    glass = image_mat("yard_lantern_glass", None, None, None, color=(0.72, 0.38, 0.12, 1), roughness=0.28)
    if glass.use_nodes:
        bsdf = glass.node_tree.nodes.get("Principled BSDF")
        if bsdf and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (1.0, 0.48, 0.14, 1)
            bsdf.inputs["Emission Strength"].default_value = 4.5
    plinth = add_cube("lantern_plinth", (0, 0, 0.18), (0.62, 0.62, 0.36), stone)
    paint_uv(plinth, 0.8)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.14, depth=0.14, location=(0, 0, 0.42))
    collar = bpy.context.active_object
    collar.name = "lantern_collar"
    collar.data.materials.append(iron)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.075, depth=2.35, location=(0, 0, 1.58))
    shaft = bpy.context.active_object
    shaft.name = "lantern_shaft"
    shaft.data.materials.append(iron)
    # Curved arm: short segments stepping out and down to the hanging cage.
    arm_pts = [(0.0, 2.72), (0.22, 2.84), (0.44, 2.78), (0.62, 2.58), (0.72, 2.36)]
    for i in range(len(arm_pts) - 1):
        x0, z0 = arm_pts[i]
        x1, z1 = arm_pts[i + 1]
        mx, mz = (x0 + x1) * 0.5, (z0 + z1) * 0.5
        length = math.hypot(x1 - x0, z1 - z0)
        bpy.ops.mesh.primitive_cylinder_add(radius=0.04, depth=length, location=(mx, 0, mz))
        seg = bpy.context.active_object
        seg.name = "lantern_arm"
        seg.rotation_euler.y = math.atan2(x1 - x0, z1 - z0)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        seg.data.materials.append(iron)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.018, depth=0.18, location=(0.72, 0, 2.24))
    hook = bpy.context.active_object
    hook.name = "lantern_hook"
    hook.data.materials.append(iron)
    # Dark iron cage with amber glass inside. Named so clients skip its shadow.
    cage_z = 1.92
    add_cube("lantern_bowl_top", (0.72, 0, cage_z + 0.24), (0.36, 0.36, 0.05), iron)
    add_cube("lantern_bowl_base", (0.72, 0, cage_z - 0.24), (0.32, 0.32, 0.05), iron)
    for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        add_cube("lantern_bowl_bar", (0.72 + sx * 0.15, sy * 0.15, cage_z), (0.04, 0.04, 0.46), iron)
    add_cube("lantern_glass", (0.72, 0, cage_z), (0.20, 0.20, 0.34), glass)
    apply_all()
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
    # Drop the solid ember cone. Clients add soft flame wisps over a coal bed.
    for obj in list(meshes()):
        if "ember" in obj.name.lower():
            bpy.data.objects.remove(obj, do_unlink=True)
    char = image_mat("yard_brazier_char", None, None, None, color=(0.05, 0.035, 0.025, 1), roughness=0.92)
    coal = image_mat("brazier_ember", None, None, None, color=(0.55, 0.16, 0.04, 1), roughness=0.55)
    if coal.use_nodes:
        bsdf = coal.node_tree.nodes.get("Principled BSDF")
        if bsdf and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (1.0, 0.32, 0.06, 1)
            bsdf.inputs["Emission Strength"].default_value = 6.0
    mins, maxs = world_bounds()
    bowl_z = mins.z + (maxs.z - mins.z) * 0.72
    for i, yaw in enumerate((0.2, 1.3, 2.4, 3.5)):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.035, depth=0.28, location=(math.cos(yaw) * 0.06, math.sin(yaw) * 0.06, bowl_z))
        log = bpy.context.active_object
        log.name = "brazier_log"
        log.rotation_euler.x = math.radians(78)
        log.rotation_euler.z = yaw
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        log.data.materials.append(char)
    for i in range(7):
        ang = i * 0.9
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.035, location=(math.cos(ang) * 0.08, math.sin(ang) * 0.08, bowl_z + 0.02))
        bit = bpy.context.active_object
        bit.name = "brazier_ember"
        bit.data.materials.append(coal)
    name_embers()
    apply_all()
    finish_prop("yard_brazier", max_x=0.95, max_y=0.95, max_z=1.25, tris=2200)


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
    finish_prop("headstone_a", max_z=1.7, tris=900)
    load_unpacked("weathered-round-top-gravestone")
    finish_prop("headstone_b", max_z=1.55, tris=900)
    load_unpacked("leaning-cracked-gravestone")
    finish_prop("headstone_c", max_z=1.45, tris=900)
    load_unpacked("weathered-stone-cross-gravestone")
    finish_prop("headstone_cross", max_z=1.85, tris=900)
    load_unpacked("weathered-ledger-gravestone")
    finish_prop("headstone_ledger", max_x=1.7, max_y=0.85, max_z=0.42, tris=700)
    load_unpacked("carved-limestone-sarcophagus")
    finish_prop("yard_sarcophagus", max_x=2.3, max_y=1.05, max_z=0.95, tris=2200)
    load_unpacked("broken-doric-column")
    finish_prop("yard_column", max_z=1.7, tris=1400)
    load_unpacked("cemetery-fence")
    finish_prop("iron_fence", max_x=3.2, max_z=1.7, tris=1800)
    load_unpacked("cemetery-fence")
    finish_prop("yard_rail", max_x=1.7, max_z=0.85, tris=1200)
    load_unpacked("cemetery-gate")
    finish_prop("yard_gate", max_x=5.8, max_z=3.1, tris=1200)
    load_unpacked("italian-cypress-mature")
    finish_prop("yard_yew", max_z=9.2, tris=2800, keep_clip=True)
    rebuild_upgraded()
    load_unpacked("dead-branches")
    finish_prop("yard_rubble", max_x=1.6, max_y=1.5, max_z=0.35, tris=900, keep_clip=True)
    load_unpacked("dead-thornbush")
    finish_prop("yard_bush_a", max_x=1.8, max_y=1.6, tris=1600, keep_clip=True)
    load_unpacked("dead-thornbush")
    finish_prop("yard_bush_b", max_x=1.6, max_y=1.5, tris=1600, keep_clip=True, yaw=50)
    load_unpacked("moss-tufts")
    finish_prop("yard_moss", max_x=0.9, max_y=0.9, tris=600, keep_clip=True)
    load_unpacked("grass-clump")
    finish_prop("yard_grass", max_x=1.3, max_y=1.3, tris=800, keep_clip=True)
    build_brazier()
    build_lantern()
    build_walls()
    build_mausoleum()
    build_grave_open()
    print("graveyard export done")


if __name__ == "__main__":
    if os.environ.get("YARD_PARTIAL"):
        rebuild_upgraded()
    else:
        main()
