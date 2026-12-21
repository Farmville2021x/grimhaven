# Build the Drowned Mill watermill, walls, and bank props for Grimhaven.
# blender --background --python tools/art/cc0_mill.py
#
# Surfaces use Poly Haven mossy_brick, medieval_blocks_05, roof_slates_02,
# weathered_plank_siding, wood_planks_dirt, rusty_metal_02, and mossy_rock.
# Writes plain GLBs to /tmp/cc0-mill/export.

import math
import os
import bpy
from mathutils import Vector, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PH = "/tmp/cc0-mill/ph2k"
OUT = "/tmp/cc0-mill/export"
os.makedirs(OUT, exist_ok=True)

HALF = 16.0 / 21.0
TILE = 32.0 / 21.0
H = 3.58


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def meshes():
    return [o for o in bpy.data.objects if o.type == "MESH"]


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


def apply_all():
    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.data.objects):
        if obj.type != "MESH":
            continue
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        obj.select_set(False)


def ground_and_center(keep_z=False):
    apply_all()
    mins, maxs = world_bounds()
    cx = (mins.x + maxs.x) * 0.5
    cy = (mins.y + maxs.y) * 0.5
    dz = 0.0 if keep_z else mins.z
    for obj in meshes():
        obj.location.x -= cx
        obj.location.y -= cy
        obj.location.z -= dz
    apply_all()


def shade_smooth():
    for obj in meshes():
        mesh = obj.data
        if hasattr(mesh, "use_auto_smooth"):
            mesh.use_auto_smooth = True
        for poly in mesh.polygons:
            poly.use_smooth = True


def load_image(path, noncolor=False):
    img = bpy.data.images.load(path)
    if noncolor:
        img.colorspace_settings.name = "Non-Color"
    return img


def pbr_material(name, diff, nor, rough, tint=(1, 1, 1), scale=2.4, metal=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.blend_method = "OPAQUE"
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    texcoord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (scale, scale, scale)
    nt.links.new(texcoord.outputs["UV"], mapping.inputs["Vector"])
    albedo = nt.nodes.new("ShaderNodeTexImage")
    albedo.image = load_image(diff)
    nt.links.new(mapping.outputs["Vector"], albedo.inputs["Vector"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    mix.inputs["B"].default_value = (*tint, 1.0)
    nt.links.new(albedo.outputs["Color"], mix.inputs["A"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    ntex = nt.nodes.new("ShaderNodeTexImage")
    ntex.image = load_image(nor, True)
    nt.links.new(mapping.outputs["Vector"], ntex.inputs["Vector"])
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = 1.15
    nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    rtex = nt.nodes.new("ShaderNodeTexImage")
    rtex.image = load_image(rough, True)
    nt.links.new(mapping.outputs["Vector"], rtex.inputs["Vector"])
    nt.links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])
    bsdf.inputs["Metallic"].default_value = metal
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.28
    return mat


def dark_material(name, color=(0.008, 0.007, 0.006)):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.blend_method = "OPAQUE"
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    img = bpy.data.images.new(name + "_dark", 8, 8)
    img.pixels = [0.012, 0.010, 0.009, 1.0] * 64
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 1.0
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.04
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 0.0
    return mat


def unwrap(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")


def assign(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    unwrap(obj)


def displace_mesh(obj, strength, scale, seed):
    mesh = obj.data
    for vert in mesh.vertices:
        p = obj.matrix_world @ vert.co
        n = noise.noise(Vector((p.x * scale + seed, p.y * scale, p.z * scale)))
        n2 = noise.noise(Vector((p.x * scale * 2.3, p.y * scale * 2.1 + seed, p.z * scale * 1.7)))
        offset = (n * 0.7 + n2 * 0.3) * strength
        direction = vert.normal if vert.normal.length > 0.01 else Vector((0, 0, 1))
        vert.co += direction.normalized() * offset
    mesh.update()


def mesh_object(name, verts, faces, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    assign(obj, mat)
    return obj


def gable_triangle(name, y, timber):
    # Closed gable under the pitched roof. No vertical parapet above the eaves.
    peak = 5.18
    eave = 3.62
    half = 2.22
    thick = 0.08
    y0 = y - thick * 0.5
    y1 = y + thick * 0.5
    verts = [
        (-0.35 - half, y0, eave),
        (-0.35 + half, y0, eave),
        (-0.35, y0, peak),
        (-0.35 - half, y1, eave),
        (-0.35 + half, y1, eave),
        (-0.35, y1, peak),
    ]
    faces = [
        (0, 1, 2),
        (3, 5, 4),
        (0, 3, 4, 1),
        (1, 4, 5, 2),
        (2, 5, 3, 0),
    ]
    return mesh_object(name, verts, faces, timber)


def bark_mat():
    return pbr_material(
        "mill_bark",
        os.path.join(PH, "bark_willow_02_diff_2k.jpg"),
        os.path.join(PH, "bark_willow_02_nor_gl_2k.jpg"),
        os.path.join(PH, "bark_willow_02_rough_2k.jpg"),
        tint=(0.34, 0.28, 0.22),
        scale=1.4,
    )


def add_root(name, bark, moss, ang, length, seed):
    # Curving root that leaves the flared trunk and settles into the mud.
    rings = 7
    segs = 7
    verts = []
    faces = []
    for i in range(rings):
        t = i / (rings - 1)
        reach = length * t
        bend = 0.18 * math.sin(t * math.pi) + 0.08 * math.sin(seed + t * 4.0)
        z = 0.16 * (1.0 - t) ** 1.35 + 0.015
        rad = 0.11 * (1.0 - 0.72 * t) + 0.018
        cx = math.cos(ang) * reach + math.cos(ang + 1.2) * bend
        cy = math.sin(ang) * reach + math.sin(ang + 1.2) * bend
        for s in range(segs):
            a = math.tau * s / segs
            verts.append((cx + math.cos(a) * rad, cy + math.sin(a) * rad * 0.72, z + math.sin(a) * rad * 0.35))
    for i in range(rings - 1):
        for s in range(segs):
            a = i * segs + s
            b = i * segs + (s + 1) % segs
            c = (i + 1) * segs + (s + 1) % segs
            d = (i + 1) * segs + s
            faces.append((a, b, c, d))
    root = mesh_object(name, verts, faces, bark)
    if seed > 1.2:
        patch = cube(name + "_moss", (0.16, 0.10, 0.04), (math.cos(ang) * length * 0.42, math.sin(ang) * length * 0.42, 0.05))
        assign(patch, moss)
    return root


def build_mill_tree(name, height, seed):
    reset()
    bark = bark_mat()
    moss = moss_mat()
    rings = 18
    segs = 14
    verts = []
    faces = []
    for i in range(rings):
        t = i / (rings - 1)
        z = height * t
        rad = 0.28 * (1.0 - 0.55 * t)
        cx = math.sin(seed + z * 0.31) * 0.04 * z
        cy = math.cos(seed * 0.8 + z * 0.24) * 0.03 * z
        flare = 0.0
        if t < 0.22:
            flare = ((1.0 - t / 0.22) ** 1.2) * 0.22
        r = rad + flare
        for s in range(segs):
            ang = math.tau * s / segs
            verts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r, z))
    for i in range(rings - 1):
        for s in range(segs):
            a = i * segs + s
            b = i * segs + (s + 1) % segs
            c = (i + 1) * segs + (s + 1) % segs
            d = (i + 1) * segs + s
            faces.append((a, b, c, d))
    mesh_object(name + "_trunk", verts, faces, bark)
    for i in range(6):
        ang = seed + i * (math.tau / 6.0) + 0.18 * math.sin(seed + i)
        add_root(f"{name}_root_{i}", bark, moss, ang, 0.72 + (i % 3) * 0.12, seed + i)
    for i in range(6):
        ang = seed + i * 0.9
        bz = height * (0.38 + (i % 3) * 0.12)
        length = 1.8 + (i % 3) * 0.35
        bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=0.09, radius2=0.025, depth=length, location=(math.cos(ang) * 0.16, math.sin(ang) * 0.16, bz))
        branch = bpy.context.active_object
        branch.name = f"{name}_branch_{i}"
        branch.rotation_euler.x = math.radians(62 + (i % 3) * 6)
        branch.rotation_euler.z = ang
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        assign(branch, bark)
    join_all(name)
    ground_and_center()
    export_glb(name)


def cube(name, size, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return obj


def cylinder(name, radius, depth, loc, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    return obj


def join_all(name):
    objs = meshes()
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    body = bpy.context.active_object
    body.name = name
    return body


def export_glb(name):
    for mat in bpy.data.materials:
        mat.blend_method = "OPAQUE"
        if mat.use_nodes and mat.node_tree:
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            if bsdf and "Alpha" in bsdf.inputs:
                bsdf.inputs["Alpha"].default_value = 1.0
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
    print("wrote", path, os.path.getsize(path), "size", tuple(round(v, 3) for v in size), "bounds", tuple(round(v, 3) for v in mins), tuple(round(v, 3) for v in maxs))


def stone_mat():
    return pbr_material(
        "mill_stone",
        os.path.join(PH, "mossy_brick_diff_2k.jpg"),
        os.path.join(PH, "mossy_brick_nor_gl_2k.jpg"),
        os.path.join(PH, "mossy_brick_rough_2k.jpg"),
        tint=(0.42, 0.44, 0.40),
        scale=1.6,
    )


def block_mat():
    return pbr_material(
        "mill_blocks",
        os.path.join(PH, "medieval_blocks_05_diff_2k.jpg"),
        os.path.join(PH, "medieval_blocks_05_nor_gl_2k.jpg"),
        os.path.join(PH, "medieval_blocks_05_rough_2k.jpg"),
        tint=(0.38, 0.40, 0.36),
        scale=1.4,
    )


def timber_mat():
    return pbr_material(
        "mill_timber",
        os.path.join(PH, "weathered_plank_siding_diff_2k.jpg"),
        os.path.join(PH, "weathered_plank_siding_nor_gl_2k.jpg"),
        os.path.join(PH, "weathered_plank_siding_rough_2k.jpg"),
        tint=(0.38, 0.28, 0.18),
        scale=1.8,
    )


def plank_mat():
    return pbr_material(
        "mill_plank",
        os.path.join(PH, "wood_planks_dirt_diff_2k.jpg"),
        os.path.join(PH, "wood_planks_dirt_nor_gl_2k.jpg"),
        os.path.join(PH, "wood_planks_dirt_rough_2k.jpg"),
        tint=(0.42, 0.32, 0.22),
        scale=1.5,
    )


def slate_mat():
    return pbr_material(
        "mill_slate",
        os.path.join(PH, "roof_slates_02_diff_2k.jpg"),
        os.path.join(PH, "roof_slates_02_nor_gl_2k.jpg"),
        os.path.join(PH, "roof_slates_02_rough_2k.jpg"),
        tint=(0.28, 0.30, 0.32),
        scale=2.2,
    )


def iron_mat():
    return pbr_material(
        "mill_iron",
        os.path.join(PH, "rusty_metal_02_diff_2k.jpg"),
        os.path.join(PH, "rusty_metal_02_nor_gl_2k.jpg"),
        os.path.join(PH, "rusty_metal_02_rough_2k.jpg"),
        tint=(0.34, 0.30, 0.26),
        scale=2.0,
        metal=0.55,
    )


def moss_mat():
    return pbr_material(
        "mill_moss",
        os.path.join(PH, "mossy_rock_diff_2k.jpg"),
        os.path.join(PH, "mossy_rock_nor_gl_2k.jpg"),
        os.path.join(PH, "mossy_rock_rough_2k.jpg"),
        tint=(0.28, 0.34, 0.22),
        scale=1.8,
    )


def millstone_mat():
    return pbr_material(
        "mill_millstone",
        os.path.join(PH, "stone_wall_diff_2k.jpg"),
        os.path.join(PH, "stone_wall_nor_gl_2k.jpg"),
        os.path.join(PH, "stone_wall_rough_2k.jpg"),
        tint=(0.46, 0.44, 0.40),
        scale=1.2,
    )


def recess(name, size, loc):
    hole = cube(name, size, loc)
    assign(hole, dark_material(name + "_void"))
    return hole


def build_face(name, shift, mossy):
    reset()
    stone = stone_mat()
    timber = timber_mat()
    moss = moss_mat()
    span = HALF * 2 + 0.04
    body = cube("face_body", (span, 0.92, H), (0, -0.08, H * 0.5))
    displace_mesh(body, 0.018, 2.4, 11 + shift)
    assign(body, stone)
    for i, y in enumerate((-0.42, 0.0, 0.42)):
        course = cube(f"course_{i}", (span - 0.08, 0.10, 0.42), (0.02 * ((i + shift) % 2), 0.42, 0.38 + i * 0.52))
        displace_mesh(course, 0.012, 3.0, 20 + i + shift)
        assign(course, stone)
    post_l = cube("post_l", (0.12, 0.12, H * 0.92), (-0.52, 0.48, H * 0.48))
    post_r = cube("post_r", (0.12, 0.12, H * 0.88), (0.50, 0.48, H * 0.46))
    beam = cube("beam", (span - 0.08, 0.10, 0.12), (0.0, 0.50, 2.42 + shift * 0.04))
    sill = cube("sill", (span - 0.10, 0.12, 0.12), (0.0, 0.48, 0.18))
    for obj in (post_l, post_r, beam, sill):
        assign(obj, timber)
    recess("door_void", (0.38, 0.22, 1.48), (0.02, 0.18, 0.90))
    recess("window_void", (0.24, 0.20, 0.36), (-0.22 if shift else 0.24, 0.20, 2.05))
    if mossy:
        patch = cube("moss", (0.46, 0.08, 0.22), (-0.18, 0.50, 0.28))
        assign(patch, moss)
    join_all(name)
    ground_and_center()
    export_glb(name)


def build_corner():
    reset()
    stone = stone_mat()
    timber = timber_mat()
    moss = moss_mat()
    span = HALF * 2
    body = cube("corner_body", (span, span, H), (0, 0, H * 0.5))
    displace_mesh(body, 0.02, 2.2, 31)
    assign(body, stone)
    post_a = cube("cpost_a", (0.13, 0.13, H * 0.9), (-0.48, HALF - 0.08, H * 0.46))
    post_b = cube("cpost_b", (0.13, 0.13, H * 0.86), (HALF - 0.08, -0.42, H * 0.44))
    beam_a = cube("cbeam_a", (0.92, 0.10, 0.12), (0.04, HALF - 0.08, 2.38))
    beam_b = cube("cbeam_b", (0.10, 0.88, 0.12), (HALF - 0.08, 0.02, 2.32))
    for obj in (post_a, post_b, beam_a, beam_b):
        assign(obj, timber)
    patch = cube("cmoss", (0.42, 0.18, 0.16), (-0.16, 0.38, 0.18))
    assign(patch, moss)
    join_all("mill_corner")
    ground_and_center()
    export_glb("mill_corner")


def build_cap(name, tiles):
    reset()
    stone = block_mat()
    slate = slate_mat()
    moss = moss_mat()
    span = tiles * TILE + 0.06
    body = cube("cap_body", (span, span, H - 0.28), (0, 0, (H - 0.28) * 0.5))
    displace_mesh(body, 0.012, 1.6, 40 + tiles)
    assign(body, stone)
    roof = cube("cap_roof", (span + 0.08, span + 0.08, 0.28), (0, 0, H - 0.12))
    assign(roof, slate)
    ridge = cube("cap_ridge", (span * 0.92, 0.16, 0.10), (0, 0, H + 0.04))
    assign(ridge, slate)
    if tiles == 1:
        patch = cube("cap_moss", (0.42, 0.42, 0.08), (0.12, -0.1, 0.08))
        assign(patch, moss)
    join_all(name)
    ground_and_center()
    export_glb(name)


def build_post():
    reset()
    timber = timber_mat()
    moss = moss_mat()
    shaft = cube("post", (0.22, 0.20, 2.45), (0.02, 0.0, 1.28), (0.04, 0.02, 0.06))
    cap = cube("post_cap", (0.32, 0.20, 0.12), (0.0, 0.02, 2.52))
    foot = cube("post_foot", (0.36, 0.30, 0.18), (0.02, 0.02, 0.10))
    assign(shaft, timber)
    assign(cap, timber)
    assign(foot, moss)
    join_all("mill_post")
    ground_and_center()
    export_glb("mill_post")


def build_gear():
    reset()
    timber = timber_mat()
    iron = iron_mat()
    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.62, depth=0.14, location=(0, 0, 0.08))
    disk = bpy.context.active_object
    disk.name = "gear_disk"
    assign(disk, timber)
    hub = cylinder("gear_hub", 0.18, 0.20, (0, 0, 0.12), verts=10)
    assign(hub, iron)
    for i in range(8):
        if i in (3, 6):
            continue
        a = (i / 8.0) * math.pi * 2
        tooth = cube(f"tooth_{i}", (0.18, 0.14, 0.10), (math.cos(a) * 0.70, math.sin(a) * 0.70, 0.08), (0, 0, a))
        assign(tooth, timber)
    join_all("mill_gear")
    ground_and_center()
    export_glb("mill_gear")


def build_sack():
    reset()
    cloth = pbr_material(
        "mill_sackcloth",
        os.path.join(PH, "brown_mud_leaves_01_diff_2k.jpg"),
        os.path.join(PH, "brown_mud_leaves_01_nor_gl_2k.jpg"),
        os.path.join(PH, "brown_mud_leaves_01_rough_2k.jpg"),
        tint=(0.52, 0.46, 0.34),
        scale=2.4,
    )
    body = cube("sack", (0.62, 0.44, 0.38), (0, 0.02, 0.22))
    displace_mesh(body, 0.04, 3.2, 51)
    assign(body, cloth)
    neck = cube("sack_neck", (0.16, 0.16, 0.10), (0, 0, 0.46))
    assign(neck, cloth)
    join_all("mill_sack")
    ground_and_center()
    export_glb("mill_sack")


def build_beam():
    reset()
    timber = timber_mat()
    moss = moss_mat()
    beam = cube("beam", (2.05, 0.22, 0.18), (0, 0.02, 0.12), (0.04, 0.08, 0.02))
    assign(beam, timber)
    patch = cube("beam_moss", (0.36, 0.16, 0.06), (-0.48, 0.06, 0.08))
    assign(patch, moss)
    join_all("mill_beam")
    ground_and_center()
    export_glb("mill_beam")


def add_wheel(timber, iron, plank):
    radius = 2.35
    hub_z = 1.55
    hub = cylinder("wheel_hub", 0.28, 0.62, (3.55, 0.15, hub_z), (0, math.pi / 2, 0), verts=12)
    assign(hub, timber)
    axle = cylinder("wheel_axle", 0.10, 1.35, (3.15, 0.15, hub_z), (0, math.pi / 2, 0), verts=10)
    assign(axle, iron)
    segs = 16
    for i in range(segs):
        a0 = (i / segs) * math.pi * 2
        a1 = ((i + 1) / segs) * math.pi * 2
        mid = (a0 + a1) * 0.5
        y = 0.15 + math.cos(mid) * radius
        z = hub_z + math.sin(mid) * radius
        rim = cube(f"rim_{i}", (0.16, 0.92, 0.18), (3.55, y, z), (mid, 0, 0))
        assign(rim, timber)
        band = cube(f"band_{i}", (0.18, 0.18, 0.06), (3.55, y, z), (mid, 0, 0))
        assign(band, iron)
        if i % 2 == 0:
            spoke = cube(
                f"spoke_{i}",
                (0.08, 0.08, radius - 0.22),
                (3.55, 0.15 + math.cos(mid) * radius * 0.5, hub_z + math.sin(mid) * radius * 0.5),
                (mid, 0, 0),
            )
            assign(spoke, timber)
        paddle = cube(f"paddle_{i}", (0.08, 0.72, 0.42), (3.55, 0.15 + math.cos(mid) * (radius + 0.12), hub_z + math.sin(mid) * (radius + 0.12)), (mid, 0, 0))
        assign(paddle, plank)


def build_mill():
    reset()
    stone = stone_mat()
    block = block_mat()
    timber = timber_mat()
    plank = plank_mat()
    slate = slate_mat()
    iron = iron_mat()
    moss = moss_mat()
    millstone = millstone_mat()

    foundation = cube("mill_found", (6.4, 4.8, 1.55), (-0.35, 0.05, 0.78))
    displace_mesh(foundation, 0.03, 1.8, 61)
    assign(foundation, stone)
    walls = cube("mill_walls", (6.05, 4.45, 2.35), (-0.35, 0.05, 2.55))
    displace_mesh(walls, 0.016, 2.2, 62)
    assign(walls, timber)
    for i, x in enumerate((-2.7, -0.9, 0.9, 2.5)):
        post = cube(f"frame_{i}", (0.16, 0.16, 2.4), (x - 0.35, -2.12, 2.55))
        assign(post, timber)
    beam = cube("wall_beam", (6.1, 0.14, 0.16), (-0.35, -2.14, 3.55))
    assign(beam, timber)
    recess("mill_door", (0.86, 0.34, 1.78), (-0.35, -2.02, 1.12))
    recess("mill_win_a", (0.48, 0.28, 0.54), (-1.85, -2.00, 2.55))
    recess("mill_win_b", (0.48, 0.28, 0.54), (1.15, -2.00, 2.55))
    recess("mill_win_side", (0.28, 0.48, 0.50), (2.48, 0.35, 2.48))

    roof_l = cube("roof_l", (6.85, 2.95, 0.16), (-0.35, -1.18, 4.52), (math.radians(34), 0, 0))
    roof_r = cube("roof_r", (6.85, 2.95, 0.16), (-0.35, 1.28, 4.52), (math.radians(-34), 0, 0))
    assign(roof_l, slate)
    assign(roof_r, slate)
    ridge = cube("roof_ridge", (6.95, 0.22, 0.14), (-0.35, 0.05, 5.30))
    assign(ridge, slate)
    # Gable ends follow the roof pitch. No tall vertical boards above the eaves.
    gable_triangle("gable_f", -2.16, timber)
    gable_triangle("gable_b", 2.26, timber)
    for i, x in enumerate((-2.8, -1.6, -0.4, 0.8, 2.0, 3.1)):
        rafter_f = cube(f"rafter_f_{i}", (0.08, 0.42, 0.08), (x - 0.35, -2.28, 3.58), (math.radians(34), 0, 0))
        rafter_b = cube(f"rafter_b_{i}", (0.08, 0.42, 0.08), (x - 0.35, 2.38, 3.58), (math.radians(-34), 0, 0))
        assign(rafter_f, timber)
        assign(rafter_b, timber)
    eave_f = cube("eave_f", (6.9, 0.10, 0.08), (-0.35, -2.42, 3.52))
    eave_b = cube("eave_b", (6.9, 0.10, 0.08), (-0.35, 2.52, 3.52))
    assign(eave_f, timber)
    assign(eave_b, timber)

    add_wheel(timber, iron, plank)

    for i, (x, y) in enumerate(((-2.4, -3.15), (-0.6, -3.35), (1.2, -3.2), (2.6, -2.85), (3.7, -1.4), (3.85, 0.4))):
        pile = cylinder(f"pile_{i}", 0.12, 1.35, (x, y, 0.42), verts=8)
        assign(pile, timber)
    dock = cube("dock", (5.4, 1.35, 0.10), (-0.2, -3.05, 0.05))
    assign(dock, plank)
    race = cube("race", (1.15, 4.6, 0.18), (3.55, 0.2, 0.02))
    assign(race, plank)
    sluice = cube("sluice", (0.12, 1.15, 1.05), (3.15, -1.55, 0.55))
    assign(sluice, timber)
    sluice_bar = cube("sluice_bar", (0.08, 1.05, 0.08), (3.15, -1.55, 1.12))
    assign(sluice_bar, iron)

    for i, loc in enumerate(((-2.55, 1.85, 0.16), (-1.85, 2.15, 0.14), (2.15, 2.05, 0.15))):
        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.62, depth=0.18, location=loc)
        stone_wheel = bpy.context.active_object
        stone_wheel.name = f"millstone_{i}"
        assign(stone_wheel, millstone)
        hole = cylinder(f"millstone_hole_{i}", 0.10, 0.20, loc, verts=10)
        assign(hole, dark_material(f"millstone_void_{i}"))

    barrel = cylinder("barrel", 0.32, 0.72, (-2.7, -2.55, 0.36), verts=12)
    assign(barrel, timber)
    band = cylinder("barrel_band", 0.335, 0.08, (-2.7, -2.55, 0.36), verts=12)
    assign(band, iron)
    crate = cube("crate", (0.62, 0.52, 0.48), (2.35, -2.55, 0.24))
    assign(crate, plank)

    for i, loc in enumerate(((-3.15, 1.4, 0.12), (2.85, 1.7, 0.10), (-1.2, 2.45, 0.11), (3.95, -0.8, 0.10))):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.28 + (i % 3) * 0.06, location=loc)
        rubble = bpy.context.active_object
        rubble.name = f"rubble_{i}"
        rubble.scale = (1.3, 1.0, 0.55)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        displace_mesh(rubble, 0.04, 2.4, 70 + i)
        assign(rubble, moss if i % 2 else block)

    moss_base = cube("found_moss", (2.2, 0.18, 0.16), (-1.4, -2.28, 0.18))
    assign(moss_base, moss)

    join_all("mill_wheel_broken")
    # Keep the wheel dipping below the millrace. Do not lift the mesh off the water.
    ground_and_center(keep_z=True)
    mins, maxs = world_bounds()
    for obj in meshes():
        obj.location.z -= 0.0
    apply_all()
    export_glb("mill_wheel_broken")


if __name__ == "__main__":
    build_face("mill_face", 0, False)
    build_face("mill_face_b", 1, False)
    build_face("mill_face_moss", 2, True)
    build_corner()
    build_cap("mill_cap", 4)
    build_cap("mill_cap_b", 2)
    build_cap("mill_cap_c", 1)
    build_post()
    build_gear()
    build_sack()
    build_beam()
    build_mill()
    build_mill_tree("mill_dead", 6.4, 0.55)
    build_mill_tree("mill_dead_b", 5.8, 1.85)
