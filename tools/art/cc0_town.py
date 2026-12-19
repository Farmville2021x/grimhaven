# Normalize CC0 town models for Grimhaven.
# blender --background --python tools/art/cc0_town.py
#
# Sources:
#   /tmp/cc0-town/unpacked/*.glb   tevy.dev medieval models, already unpacked
#   /tmp/cc0-town/ph/*/            Poly Haven 1k glTF props
# Writes plain GLBs to /tmp/cc0-town/export for meshopt packing.

import math
import os
import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
UNPACKED = "/tmp/cc0-town/unpacked"
PH = "/tmp/cc0-town/ph"
OUT = "/tmp/cc0-town/export"
os.makedirs(OUT, exist_ok=True)

# Target sizes are metres in the existing kit, origin at the base centre.
# Collision boxes stay on the server; these sizes keep the pictures on those boxes.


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
    # Keep world transforms when dropping empties, otherwise child meshes jump.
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
        mat.blend_method = "OPAQUE"
        if hasattr(mat, "shadow_method"):
            mat.shadow_method = "OPAQUE"
        mat.use_backface_culling = False
        if mat.use_nodes and mat.node_tree:
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                if "Alpha" in bsdf.inputs:
                    bsdf.inputs["Alpha"].default_value = 1.0
                # Keep glass from punching holes in roofs and walls.
                if "Transmission Weight" in bsdf.inputs:
                    bsdf.inputs["Transmission Weight"].default_value = 0.0
                elif "Transmission" in bsdf.inputs:
                    bsdf.inputs["Transmission"].default_value = 0.0
        if not mat.name.startswith("town_"):
            mat.name = "town_" + mat.name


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


def add_roof_cap(name="roof_cap"):
    # A thin solid slab under the ridge closes any camera gaps in a roof.
    mins, maxs = world_bounds()
    z = mins.z + (maxs.z - mins.z) * 0.62
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, z))
    cap = bpy.context.active_object
    cap.name = name
    cap.scale = ((maxs.x - mins.x) * 0.92, (maxs.y - mins.y) * 0.92, 0.08)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mat = bpy.data.materials.get("town_roof_cap") or bpy.data.materials.new("town_roof_cap")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.12, 0.11, 0.1, 1)
    bsdf.inputs["Roughness"].default_value = 0.9
    cap.data.materials.append(mat)
    return cap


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


def load_unpacked(slug, ground=True):
    reset()
    import_any(os.path.join(UNPACKED, f"{slug}.glb"))
    delete_non_mesh()
    apply_all()
    if ground:
        ground_and_center()


def load_ph(asset):
    reset()
    import_any(os.path.join(PH, asset, f"{asset}_1k.gltf"))
    delete_non_mesh()
    apply_all()
    ground_and_center()


def finish_building(name, width, depth, height):
    # Roofs on these CC0 buildings are already closed volumes. Keep them opaque
    # and do not lay a second slab over the thatch or slate.
    scale_to(max_x=width, max_y=depth, max_z=height, prefer="fit")
    join_named(name)
    export_glb(name)


def house_a():
    load_unpacked("timber-frame-house")
    finish_building("house_a", 7.1, 6.0, 5.2)


def house_b():
    load_unpacked("timber-frame-house")
    rotate_z(180)
    finish_building("house_b", 7.6, 6.4, 5.0)


def inn():
    load_unpacked("medieval-tavern")
    finish_building("inn", 11.2, 7.2, 6.4)


def chapel():
    load_unpacked("stone-chapel")
    finish_building("chapel", 7.5, 13.6, 9.5)


def delete_named(pred):
    for obj in list(bpy.data.objects):
        if pred(obj.name):
            bpy.data.objects.remove(obj, do_unlink=True)


def clip_below(zmin):
    for obj in meshes():
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="DESELECT")
        bpy.ops.object.mode_set(mode="OBJECT")
        for vert in obj.data.vertices:
            vert.select = (obj.matrix_world @ vert.co).z < zmin
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.delete(type="VERT")
        bpy.ops.object.mode_set(mode="OBJECT")
        obj.select_set(False)


def gate():
    load_unpacked("gatehouse", ground=False)
    delete_named(lambda n: n.startswith("drawbridge") or n.startswith("chain_"))
    # The lowered bridge timber is also baked into the wood mesh, past the towers.
    wood = bpy.data.objects.get("body_wood")
    if wood:
        bpy.context.view_layer.objects.active = wood
        wood.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="DESELECT")
        bpy.ops.object.mode_set(mode="OBJECT")
        for vert in wood.data.vertices:
            vert.select = (wood.matrix_world @ vert.co).y < -6.4
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.delete(type="VERT")
        bpy.ops.object.mode_set(mode="OBJECT")
        wood.select_set(False)
    ground_and_center()
    # Raise the portcullis so the arch reads open from the town camera.
    for obj in meshes():
        if obj.name.startswith("portcullis"):
            obj.location.z += 4.6
    apply_all()
    ground_and_center()
    scale_to(max_x=10.2, max_y=6.4, max_z=8.6, prefer="fit")
    join_named("town_gate")
    export_glb("town_gate")


def wall():
    reset()
    piece = os.path.join(UNPACKED, "castle-curtain-wall-straight.glb")
    # Three shortened curtain runs make one town wall length.
    xs = (-3.35, -1.68, 0.0, 1.68, 3.35)
    for i, x in enumerate(xs):
        before = set(meshes())
        import_any(piece)
        added = [o for o in meshes() if o not in before]
        apply_objects(added)
        mins, maxs = world_bounds(added)
        size = maxs - mins
        factor = 3.15 / max(size.z, 1e-4)
        for obj in added:
            obj.scale *= factor
        apply_objects(added)
        mins, maxs = world_bounds(added)
        cx = (mins.x + maxs.x) * 0.5
        cy = (mins.y + maxs.y) * 0.5
        for obj in added:
            obj.location.x += x - cx
            obj.location.y -= cy
            obj.location.z -= mins.z
        apply_objects(added)
    delete_non_mesh()
    ground_and_center()
    scale_to(max_x=8.6, max_y=2.6, max_z=3.6, prefer="fit")
    join_named("town_wall")
    export_glb("town_wall")


def well():
    load_unpacked("village-well", ground=False)
    delete_named(lambda n: "water" in n or n in ("body_dark", "body_stone"))
    clip_below(-0.02)
    ground_and_center()
    scale_to(max_x=2.6, max_y=2.6, max_z=3.4, prefer="fit")
    # Photo-scanned bucket beside the well.
    before = set(meshes())
    import_any(os.path.join(PH, "wooden_bucket_01", "wooden_bucket_01_1k.gltf"))
    added = [o for o in meshes() if o not in before]
    apply_all()
    mins, maxs = world_bounds(added)
    for obj in added:
        obj.location.x += 1.15 - (mins.x + maxs.x) * 0.5
        obj.location.y += 0.55 - (mins.y + maxs.y) * 0.5
        obj.location.z -= mins.z
    apply_all()
    delete_non_mesh()
    ground_and_center()
    join_named("well")
    export_glb("well")


def stall(slug, name, width, depth):
    load_unpacked(slug)
    scale_to(max_x=width, max_y=depth, max_z=2.8, prefer="fit")
    join_named(name)
    export_glb(name)


def banner():
    reset()
    import_any(os.path.join(UNPACKED, "crimson-hanging-banner.glb"))
    delete_non_mesh()
    apply_all()
    # Banner origin is the hook. Drop a timber pole under it.
    height = 3.35
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.045, depth=height, location=(0, 0, height * 0.5))
    pole = bpy.context.active_object
    pole.name = "banner_pole"
    mat = bpy.data.materials.new("town_banner_pole")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.18, 0.12, 0.08, 1)
    bsdf.inputs["Roughness"].default_value = 0.86
    pole.data.materials.append(mat)
    for obj in meshes():
        if obj != pole:
            obj.location.z += height - 0.04
            obj.location.x += 0.08
    apply_all()
    ground_and_center()
    join_named("town_banner")
    export_glb("town_banner")


def notice():
    load_unpacked("frontier-notice-board")
    scale_to(max_x=1.8, max_y=0.7, max_z=2.3, prefer="fit")
    join_named("town_notice")
    export_glb("town_notice")


def barrel():
    load_ph("wine_barrel_01")
    scale_to(max_z=1.05, prefer="fit")
    join_named("town_barrel")
    export_glb("town_barrel")


def crate():
    load_ph("wooden_crate_01")
    scale_to(max_x=0.9, max_y=0.75, max_z=0.8, prefer="fit")
    join_named("town_crate")
    export_glb("town_crate")


def rock(name, yaw):
    load_ph("rock_07")
    decimate_if_heavy(4500)
    rotate_z(yaw)
    scale_to(max_x=1.9, max_y=1.6, max_z=1.15, prefer="fit")
    join_named(name)
    export_glb(name)


def split_brazier(name):
    load_unpacked("bronze-tripod-brazier")
    delete_named(lambda n: "grass" in n)
    scale_to(max_z=1.35, prefer="fit")
    body = join_named(name + "_body")
    # Split the bowl and rim off so they do not shadow the fire light.
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    zs = [v.co.z for v in body.data.vertices]
    cut = min(zs) + (max(zs) - min(zs)) * 0.58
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
    # Small ember so the bowl reads lit.
    mins, maxs = world_bounds([bowl])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.11, location=(0, 0, maxs.z - 0.02))
    ember = bpy.context.active_object
    ember.name = name + "_ember"
    ember.scale.z = 0.45
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mat = bpy.data.materials.new("town_ember")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (1.0, 0.38, 0.08, 1)
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.42, 0.1, 1)
    bsdf.inputs["Emission Strength"].default_value = 2.2
    ember.data.materials.append(mat)
    export_glb(name)


def main():
    house_a()
    house_b()
    inn()
    chapel()
    gate()
    wall()
    well()
    stall("cloth-merchants-stall", "market_stall", 3.8, 2.6)
    stall("bakers-awning-stall", "market_stall_b", 3.7, 2.5)
    banner()
    notice()
    barrel()
    crate()
    rock("town_rock_a", 20)
    rock("town_rock_c", 140)
    split_brazier("town_brazier")
    split_brazier("town_torch")


if __name__ == "__main__":
    main()
