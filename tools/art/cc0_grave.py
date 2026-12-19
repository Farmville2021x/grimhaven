# Normalize CC0 graveyard models for Grimhaven.
# blender --background --python tools/art/cc0_grave.py
#
# Sources: /tmp/cc0-grave/unpacked/*.glb
# Writes plain GLBs to /tmp/cc0-grave/export for meshopt packing.

import math
import os
import bpy
from mathutils import Vector

UNPACKED = "/tmp/cc0-grave/unpacked"
OUT = "/tmp/cc0-grave/export"
TEX = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "client", "textures"))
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


def make_opaque():
    for mat in bpy.data.materials:
        if not mat:
            continue
        name = (mat.name or "").lower()
        foliage = any(key in name for key in ("leaf", "leaves", "twig", "moss", "thorn", "branch"))
        if foliage:
            mat.blend_method = "CLIP"
            if hasattr(mat, "shadow_method"):
                mat.shadow_method = "CLIP"
            mat.alpha_threshold = 0.4
        else:
            mat.blend_method = "OPAQUE"
            if hasattr(mat, "shadow_method"):
                mat.shadow_method = "OPAQUE"
        mat.use_backface_culling = False
        if mat.use_nodes and mat.node_tree:
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                if "Transmission Weight" in bsdf.inputs:
                    bsdf.inputs["Transmission Weight"].default_value = 0.0
                elif "Transmission" in bsdf.inputs:
                    bsdf.inputs["Transmission"].default_value = 0.0
                if not foliage and "Alpha" in bsdf.inputs:
                    bsdf.inputs["Alpha"].default_value = 1.0
        if not mat.name.startswith("gy_"):
            mat.name = "gy_" + mat.name


def shrink_images(limit=512):
    # Alpha cards stay PNG. Pull foliage down so a cemetery of yews stays cheap.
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


def export_glb(name):
    make_opaque()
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
    print("wrote", path, os.path.getsize(path), "tris", sum(len(o.data.polygons) for o in meshes()))


def load_unpacked(slug):
    reset()
    import_any(os.path.join(UNPACKED, f"{slug}.glb"))
    delete_non_mesh()
    apply_all()
    ground_and_center()


def stone_material(name="gy_vault_stone"):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    albedo = os.path.join(TEX, "grave_path_albedo.jpg")
    if os.path.exists(albedo):
        tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(albedo)
        mat.node_tree.links.new(bsdf.inputs["Base Color"], tex.outputs["Color"])
        bsdf.inputs["Base Color"].default_value = (0.62, 0.60, 0.56, 1)
    else:
        bsdf.inputs["Base Color"].default_value = (0.46, 0.44, 0.40, 1)
    bsdf.inputs["Roughness"].default_value = 0.88
    mat.blend_method = "OPAQUE"
    return mat


def add_solid_roof(width, depth, wall_h, rise=1.15):
    # A closed stone prism plus a thick cap. The gameplay camera never sees through it.
    mat = stone_material("gy_mausoleum_roof")
    mesh = bpy.data.meshes.new("roof_prism")
    hw, hd = width * 0.54, depth * 0.54
    z0, z1 = wall_h - 0.04, wall_h + rise
    verts = [
        (-hw, -hd, z0), (hw, -hd, z0), (hw, hd, z0), (-hw, hd, z0),
        (0.0, -hd, z1), (0.0, hd, z1),
    ]
    faces = [
        (0, 1, 4), (3, 5, 2),
        (0, 4, 5, 3), (1, 2, 5, 4),
        (0, 3, 2, 1),
    ]
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    roof = bpy.data.objects.new("roof_prism", mesh)
    bpy.context.collection.objects.link(roof)
    roof.data.materials.append(mat)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, wall_h - 0.08))
    cap = bpy.context.active_object
    cap.name = "roof_cap"
    cap.scale = (width * 0.98, depth * 0.98, 0.22)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    cap.data.materials.append(mat)


def finish_simple(name, max_x=None, max_y=None, max_z=None, tris=None, yaw=0):
    if yaw:
        rotate_z(yaw)
    if tris:
        decimate_if_heavy(tris)
    scale_to(max_x=max_x, max_y=max_y, max_z=max_z, prefer="fit")
    join_named(name)
    export_glb(name)


def headstones():
    load_unpacked("weathered-pointed-top-gravestone")
    finish_simple("gy_headstone_a", max_x=0.95, max_z=1.55, tris=1600)
    load_unpacked("weathered-round-top-gravestone")
    finish_simple("gy_headstone_b", max_x=0.95, max_z=1.45, tris=1600)
    load_unpacked("leaning-cracked-gravestone")
    finish_simple("gy_headstone_c", max_x=1.05, max_z=1.35, tris=1800)
    load_unpacked("weathered-stone-cross-gravestone")
    finish_simple("gy_standing_stone", max_x=0.9, max_z=1.7, tris=2000)


def fence_and_gate():
    load_unpacked("cemetery-fence")
    finish_simple("gy_iron_fence", max_x=3.3, max_z=1.7, tris=3600)
    load_unpacked("cemetery-gate")
    # Swing the leaves open so the south/north path stays readable.
    for obj in meshes():
        if "gate_L" in obj.name:
            obj.rotation_euler.z += math.radians(78)
        elif "gate_R" in obj.name:
            obj.rotation_euler.z -= math.radians(78)
    apply_all()
    ground_and_center()
    finish_simple("gy_exit_arch", max_x=5.8, max_z=3.4, tris=7000)


def trees():
    load_unpacked("italian-cypress-mature")
    finish_simple("gy_tree_yew", max_x=3.4, max_y=3.4, max_z=7.4, tris=7000)
    load_unpacked("spooky-tree")
    decimate_if_heavy(8000)
    scale_to(max_z=6.8, prefer="fit")
    join_named("gy_tree_dead")
    export_glb("gy_tree_dead")


def rocks_and_walls():
    load_unpacked("mossy-rocks")
    finish_simple("gy_rock_a", max_x=2.2, max_y=1.8, max_z=0.9, tris=2500)
    load_unpacked("limestone-boulder-medium")
    finish_simple("gy_rock_b", max_x=1.9, max_y=1.6, max_z=1.0, tris=1200)
    load_unpacked("limestone-boulder-small")
    finish_simple("gy_rock_c", max_x=1.4, max_y=1.2, max_z=0.8, tris=1200)
    load_unpacked("rock-outcrop")
    finish_simple("gy_outcrop", max_x=5.8, max_y=3.6, max_z=2.4, tris=4500)
    load_unpacked("stone-wall")
    scale_to(max_x=7.2, max_z=2.15, prefer="fill")
    finish_simple("gy_cliff_a", tris=5200)
    load_unpacked("stone-wall")
    rotate_z(8)
    scale_to(max_x=7.2, max_z=2.05, prefer="fill")
    finish_simple("gy_cliff_b", tris=5200)
    load_unpacked("castle-curtain-wall-end-cap")
    finish_simple("gy_cliff_end", max_x=4.6, max_y=3.4, max_z=4.4, tris=1200)
    load_unpacked("rubble-heap-medium")
    finish_simple("gy_rubble", max_x=3.4, max_y=3.0, max_z=1.2, tris=3400)


def plants():
    load_unpacked("dead-thornbush")
    finish_simple("gy_bush_a", max_x=2.2, max_y=2.0, max_z=1.4, tris=1600)
    load_unpacked("dead-branches")
    finish_simple("gy_bush_b", max_x=2.0, max_y=1.8, max_z=0.7, tris=2000)
    load_unpacked("moss-tufts")
    finish_simple("gy_grass_tufts", max_x=1.5, max_y=1.4, max_z=0.25, tris=1800)


def split_brazier(src, name, height):
    load_unpacked(src)
    scale_to(max_z=height, prefer="fit")
    body = join_named(name + "_body")
    zs = [v.co.z for v in body.data.vertices]
    cut = min(zs) + (max(zs) - min(zs)) * 0.58
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    for poly in body.data.polygons:
        poly.select = all(body.data.vertices[i].co.z >= cut for i in poly.vertices)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.separate(type="SELECTED")
    bpy.ops.object.mode_set(mode="OBJECT")
    parts = meshes()
    bowl = max(parts, key=lambda o: sum(v.co.z for v in o.data.vertices) / max(1, len(o.data.vertices)))
    legs = min(parts, key=lambda o: sum(v.co.z for v in o.data.vertices) / max(1, len(o.data.vertices)))
    bowl.name = name + "_bowl"
    legs.name = name + "_legs"
    mins, maxs = world_bounds([bowl])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.10, location=(0, 0, maxs.z - 0.02))
    ember = bpy.context.active_object
    ember.name = name + "_ember"
    ember.scale.z = 0.45
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mat = bpy.data.materials.new("gy_ember")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (1.0, 0.38, 0.08, 1)
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.42, 0.1, 1)
    bsdf.inputs["Emission Strength"].default_value = 2.4
    ember.data.materials.append(mat)
    ground_and_center()
    export_glb(name)


def lantern():
    reset()
    # Weathered iron post with a hanging cemetery lamp.
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.045, depth=2.15, location=(0, 0, 1.075))
    post = bpy.context.active_object
    post.name = "gy_lantern_post_shaft"
    iron = bpy.data.materials.new("gy_iron")
    iron.use_nodes = True
    bsdf = iron.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.16, 0.14, 0.12, 1)
    bsdf.inputs["Metallic"].default_value = 0.72
    bsdf.inputs["Roughness"].default_value = 0.48
    post.data.materials.append(iron)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.28, 0, 2.02))
    arm = bpy.context.active_object
    arm.scale = (0.32, 0.035, 0.035)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    arm.data.materials.append(iron)
    import_any(os.path.join(UNPACKED, "wall-torch-bracket.glb"))
    delete_non_mesh()
    apply_all()
    lamp = [o for o in meshes() if o.name not in ("gy_lantern_post_shaft", arm.name)]
    for obj in lamp:
        obj.location.x += 0.48
        obj.location.z += 1.55
        obj.scale *= 1.35
    apply_all()
    ground_and_center()
    scale_to(max_z=2.7, prefer="fit")
    export_glb("gy_lantern_post")


def shrine():
    reset()
    import_any(os.path.join(UNPACKED, "stone-dais.glb"))
    import_any(os.path.join(UNPACKED, "crypt-altar-with-candles.glb"))
    delete_non_mesh()
    apply_all()
    ground_and_center()
    # Lift the altar onto the dais.
    dais = [o for o in meshes() if "dais" in o.name.lower() or "step" in o.name.lower()]
    altar = [o for o in meshes() if o not in dais]
    mins, maxs = world_bounds(dais or meshes())
    for obj in altar:
        obj.location.z += maxs.z * 0.92
    apply_all()
    ground_and_center()
    finish_simple("gy_shrine", max_x=2.8, max_y=2.6, max_z=1.8, tris=8500)


def grave_open():
    reset()
    mat_earth = bpy.data.materials.new("gy_pit_earth")
    mat_earth.use_nodes = True
    bsdf = mat_earth.node_tree.nodes.get("Principled BSDF")
    albedo = os.path.join(TEX, "grave_mud_albedo.jpg")
    if os.path.exists(albedo):
        tex = mat_earth.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(albedo)
        mat_earth.node_tree.links.new(bsdf.inputs["Base Color"], tex.outputs["Color"])
    bsdf.inputs["Roughness"].default_value = 0.92
    # Rim sits at z=0. The hole floor is only a little down so walkers never clip.
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, -0.04))
    pit = bpy.context.active_object
    pit.scale = (2.7, 1.7, 0.08)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    pit.data.materials.append(mat_earth)
    for dx, dy, sx, sy in (
        (0, 0.92, 2.9, 0.18),
        (0, -0.92, 2.9, 0.18),
        (1.42, 0, 0.18, 1.7),
        (-1.42, 0, 0.18, 1.7),
    ):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(dx, dy, 0.05))
        rim = bpy.context.active_object
        rim.scale = (sx, sy, 0.10)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        rim.data.materials.append(mat_earth)
    import_any(os.path.join(UNPACKED, "leaning-stone-coffin-lid.glb"))
    delete_non_mesh()
    apply_all()
    lid = [o for o in meshes() if "lid" in o.name.lower()]
    for obj in lid:
        obj.location.z += 0.08
        obj.rotation_euler.z += math.radians(18)
        obj.scale *= 0.92
    apply_all()
    ground_and_center()
    finish_simple("gy_grave_open", max_x=3.05, max_y=2.05, max_z=0.7, tris=2000)


def mausoleum():
    reset()
    pieces = []

    def place(slug, loc, rot_z=0, scale=1.0):
        before = set(meshes())
        import_any(os.path.join(UNPACKED, f"{slug}.glb"))
        added = [o for o in meshes() if o not in before]
        for obj in added:
            obj.location = loc
            obj.rotation_euler.z += math.radians(rot_z)
            obj.scale *= scale
        pieces.extend(added)

    # Closed stone shell first, then CC0 wall faces on the outside.
    mat = stone_material("gy_mausoleum_shell")
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 1.7))
    shell = bpy.context.active_object
    shell.name = "mausoleum_shell"
    shell.scale = (4.6, 5.4, 3.4)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    shell.data.materials.append(mat)
    place("vault-wall", (0, 2.55, 0), 0, 1.0)
    place("vault-wall", (0, -2.55, 0), 180, 1.0)
    place("vault-end-wall", (-2.35, 0, 0), 90, 0.82)
    place("dungeon-wall-arch", (2.35, 0, 0), -90, 0.95)
    place("crypt-burial-niches", (-1.7, 0, 0), 90, 0.85)
    place("dungeon-stone-pillar", (2.05, 1.55, 0), 0, 0.85)
    place("dungeon-stone-pillar", (2.05, -1.55, 0), 0, 0.85)
    delete_non_mesh()
    apply_all()
    ground_and_center()
    mins, maxs = world_bounds()
    add_solid_roof(maxs.x - mins.x, maxs.y - mins.y, maxs.z - mins.z, rise=1.25)
    apply_all()
    ground_and_center()
    finish_simple("gy_mausoleum", max_x=6.3, max_y=7.6, max_z=5.4, tris=28000)


def signpost():
    reset()
    wood = bpy.data.materials.new("gy_sign_wood")
    wood.use_nodes = True
    bsdf = wood.node_tree.nodes.get("Principled BSDF")
    oak = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "client", "textures", "town_oak_albedo.jpg"))
    if os.path.exists(oak):
        tex = wood.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(oak)
        wood.node_tree.links.new(bsdf.inputs["Base Color"], tex.outputs["Color"])
    bsdf.inputs["Roughness"].default_value = 0.86
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.06, depth=1.7, location=(0, 0, 0.85))
    post = bpy.context.active_object
    post.data.materials.append(wood)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.28, 0, 1.38))
    board = bpy.context.active_object
    board.scale = (0.55, 0.04, 0.22)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    board.data.materials.append(wood)
    ground_and_center()
    export_glb("gy_signpost")


def main():
    headstones()
    fence_and_gate()
    trees()
    rocks_and_walls()
    plants()
    split_brazier("standing-iron-brazier", "gy_torch_post", 1.25)
    lantern()
    shrine()
    grave_open()
    mausoleum()
    signpost()


if __name__ == "__main__":
    main()
