# Build the Drowned Mill watermill, walls, and bank props for Grimhaven.
# blender --background --python tools/art/cc0_mill.py
#
# Surfaces use Poly Haven mossy_rock, medieval_blocks_05, roof_slates_02,
# weathered_plank_siding, wood_planks_dirt, rusty_metal_02, mossy_brick,
# painted_plaster_wall, and brown_mud_leaves_01.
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


def gable_triangle(name, y, plaster):
    # Closed plaster gable under the pitched roof. No vertical parapet above the eaves.
    peak = 5.18
    eave = 3.62
    half = 2.22
    thick = 0.10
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
    return mesh_object(name, verts, faces, plaster)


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
    for i in range(10):
        ang = seed + i * 0.73
        bz = height * (0.42 + (i % 5) * 0.09)
        length = 2.2 + (i % 4) * 0.45
        lean = 48 + (i % 5) * 7
        bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=0.10, radius2=0.02, depth=length, location=(math.cos(ang) * 0.12, math.sin(ang) * 0.12, bz))
        branch = bpy.context.active_object
        branch.name = f"{name}_branch_{i}"
        branch.rotation_euler = (math.radians(lean), math.radians((i % 3) * 8), ang)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        assign(branch, bark)
        twig_ang = ang + 0.6
        bpy.ops.mesh.primitive_cone_add(
            vertices=6,
            radius1=0.045,
            radius2=0.012,
            depth=length * 0.55,
            location=(math.cos(ang) * (0.2 + length * 0.35), math.sin(ang) * (0.2 + length * 0.35), bz + length * 0.22),
        )
        twig = bpy.context.active_object
        twig.name = f"{name}_twig_{i}"
        twig.rotation_euler = (math.radians(lean - 18), 0.2, twig_ang)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        assign(twig, bark)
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
        os.path.join(PH, "mossy_rock_diff_2k.jpg"),
        os.path.join(PH, "mossy_rock_nor_gl_2k.jpg"),
        os.path.join(PH, "mossy_rock_rough_2k.jpg"),
        tint=(0.34, 0.36, 0.32),
        scale=1.35,
    )


def block_mat():
    return pbr_material(
        "mill_blocks",
        os.path.join(PH, "medieval_blocks_05_diff_2k.jpg"),
        os.path.join(PH, "medieval_blocks_05_nor_gl_2k.jpg"),
        os.path.join(PH, "medieval_blocks_05_rough_2k.jpg"),
        tint=(0.30, 0.32, 0.28),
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


def plaster_mat():
    return pbr_material(
        "mill_plaster",
        os.path.join(PH, "painted_plaster_wall_diff_2k.jpg"),
        os.path.join(PH, "painted_plaster_wall_nor_gl_2k.jpg"),
        os.path.join(PH, "painted_plaster_wall_rough_2k.jpg"),
        tint=(0.20, 0.18, 0.14),
        scale=1.8,
    )


def ember_material():
    mat = bpy.data.materials.new("mill_ember")
    mat.use_nodes = True
    mat.blend_method = "OPAQUE"
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (1.0, 0.48, 0.12, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.35
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (1.0, 0.55, 0.16, 1.0)
    elif "Emission" in bsdf.inputs:
        bsdf.inputs["Emission"].default_value = (1.0, 0.55, 0.16, 1.0)
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 6.5
    return mat


def slate_mat():
    return pbr_material(
        "mill_slate",
        os.path.join(PH, "roof_slates_02_diff_2k.jpg"),
        os.path.join(PH, "roof_slates_02_nor_gl_2k.jpg"),
        os.path.join(PH, "roof_slates_02_rough_2k.jpg"),
        tint=(0.16, 0.17, 0.18),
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
        tint=(0.22, 0.26, 0.18),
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
    block = block_mat()
    moss = moss_mat()
    span = TILE + 0.62
    body = cube("face_body", (span, 1.28, H + 0.08), (0, -0.02, (H + 0.08) * 0.5))
    displace_mesh(body, 0.028, 2.1, 11 + shift)
    assign(body, stone)
    for i, z in enumerate((0.42, 1.15, 1.92, 2.68)):
        course = cube(
            f"course_{i}",
            (span - 0.06, 0.16, 0.28 + (i % 2) * 0.04),
            (0.03 * ((i + shift) % 2) - 0.015, 0.52, z),
        )
        displace_mesh(course, 0.016, 2.6, 20 + i + shift)
        assign(course, block if i % 2 == 0 else stone)
    coping = cube("coping", (span + 0.04, 1.28, 0.16), (0.0, 0.0, H + 0.02))
    displace_mesh(coping, 0.02, 1.8, 33 + shift)
    assign(coping, block)
    for i, x in enumerate((-0.42, 0.0, 0.40)):
        stone_cap = cube(
            f"cope_{i}",
            (0.34 + (i % 2) * 0.06, 0.42, 0.12 + (i + shift) % 3 * 0.03),
            (x, 0.18, H + 0.12 + ((i + shift) % 2) * 0.03),
            (0.04 * (i - 1), 0.0, 0.08 * ((i + shift) % 2) - 0.04),
        )
        assign(stone_cap, block)
    butt = cube("buttress", (0.28, 0.46, 1.35), (0.18 - shift * 0.12, 0.62, 0.62), (0.18, 0, 0))
    displace_mesh(butt, 0.02, 2.4, 41 + shift)
    assign(butt, stone)
    for i, (x, y) in enumerate(((-0.38, 0.58), (0.22, 0.66), (0.48, 0.50))):
        rubble = cube(f"rubble_{i}", (0.22, 0.18, 0.12), (x, y, 0.07), (0.2, 0.1 * i, 0.3 * i))
        assign(rubble, moss if mossy or i == 1 else stone)
    join_all(name)
    ground_and_center()
    export_glb(name)


def build_corner():
    reset()
    stone = stone_mat()
    block = block_mat()
    moss = moss_mat()
    span = TILE + 0.48
    body = cube("corner_body", (span, span, H + 0.06), (0, 0, (H + 0.06) * 0.5))
    displace_mesh(body, 0.026, 2.0, 31)
    assign(body, stone)
    coping = cube("corner_cope", (span + 0.06, span + 0.06, 0.18), (0, 0, H + 0.04))
    assign(coping, block)
    quoin = cube("quoin", (0.28, 0.28, H * 0.92), (span * 0.28, span * 0.28, H * 0.46))
    assign(quoin, block)
    butt = cube("corner_butt", (0.32, 0.42, 1.2), (0.22, 0.48, 0.55), (0.2, 0, 0.1))
    assign(butt, stone)
    rubble = cube("corner_rubble", (0.26, 0.22, 0.14), (-0.28, 0.42, 0.08), (0.15, 0.1, 0.4))
    assign(rubble, moss)
    join_all("mill_corner")
    ground_and_center()
    export_glb("mill_corner")


def build_cap(name, tiles):
    reset()
    stone = stone_mat()
    block = block_mat()
    slate = slate_mat()
    span = tiles * TILE + 0.48
    body = cube("cap_body", (span, span, H + 0.02), (0, 0, (H + 0.02) * 0.5))
    displace_mesh(body, 0.016, 1.5, 40 + tiles)
    assign(body, stone)
    roof = cube("cap_roof", (span + 0.10, span + 0.10, 0.20), (0, 0, H + 0.08))
    assign(roof, stone)
    lip = cube("cap_lip", (span + 0.14, span + 0.14, 0.08), (0, 0, H - 0.02))
    assign(lip, block)
    if tiles <= 2:
        for i, (x, y) in enumerate(((-0.28, 0.22), (0.31, -0.18))):
            cope = cube(f"cap_cope_{i}", (0.36, 0.28, 0.10), (x * tiles * 0.35, y * tiles * 0.35, H + 0.20), (0.05, 0.0, 0.2 * i))
            assign(cope, block)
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
    moss = moss_mat()
    posts = (
        ("pile_a", 0.13, 1.55, (-0.28, -0.12, 0.42), (0.08, 0.04, 0.1)),
        ("pile_b", 0.11, 1.15, (0.22, 0.08, 0.28), (-0.12, 0.06, -0.2)),
        ("pile_c", 0.12, 0.72, (0.02, 0.26, 0.18), (0.18, -0.1, 0.35)),
        ("pile_d", 0.10, 1.38, (-0.08, -0.30, 0.36), (0.05, 0.16, 0.22)),
    )
    for name, radius, depth, loc, rot in posts:
        assign(cylinder(name, radius, depth, loc, rot, verts=8), timber)
        band = cylinder(name + "_band", radius + 0.015, 0.06, (loc[0], loc[1], loc[2] + depth * 0.18), rot, verts=8)
        assign(band, iron)
    assign(cube("pile_moss", (0.22, 0.16, 0.08), (-0.28, -0.12, 0.08)), moss)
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
    iron = iron_mat()
    pile = cylinder("broken_pile", 0.12, 1.35, (0.0, 0.0, 0.42), (0.22, 0.08, 0.15), verts=8)
    assign(pile, timber)
    assign(cylinder("pile_band", 0.135, 0.07, (0.02, 0.01, 0.55), (0.22, 0.08, 0.15), verts=8), iron)
    stub = cylinder("pile_stub", 0.11, 0.55, (0.38, -0.16, 0.18), (-0.35, 0.1, 0.4), verts=8)
    assign(stub, timber)
    assign(cube("pile_moss", (0.20, 0.16, 0.07), (0.0, 0.04, 0.06)), moss)
    join_all("mill_beam")
    ground_and_center()
    export_glb("mill_beam")


def wheel_basis():
    # Outward normal faces the hero camera: +X and the door side (-Y).
    normal = Vector((0.80, -0.60, 0.0)).normalized()
    tangent = Vector((-normal.y, normal.x, 0.0)).normalized()
    up = Vector((0.0, 0.0, 1.0))
    return normal, tangent, up


def wheel_ring(name, center, radius, tube, mat, segs=40, sides=8):
    normal, tangent, up = wheel_basis()
    verts = []
    faces = []
    for i in range(segs):
        a = math.tau * i / segs
        radial = tangent * math.cos(a) + up * math.sin(a)
        rim = Vector(center) + radial * radius
        for j in range(sides):
            b = math.tau * j / sides
            offset = normal * (math.cos(b) * tube) + radial * (math.sin(b) * tube)
            p = rim + offset
            verts.append((p.x, p.y, p.z))
    for i in range(segs):
        for j in range(sides):
            a = i * sides + j
            b = i * sides + (j + 1) % sides
            c = ((i + 1) % segs) * sides + (j + 1) % sides
            d = ((i + 1) % segs) * sides + j
            faces.append((a, b, c, d))
    return mesh_object(name, verts, faces, mat)


def oriented_box(name, size, center, axis_x, axis_y, axis_z, mat):
    hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    corners = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                p = Vector(center) + axis_x * (sx * hx) + axis_y * (sy * hy) + axis_z * (sz * hz)
                corners.append((p.x, p.y, p.z))
    # corner order: sx, sy, sz nested with sz fastest
    faces = [
        (0, 1, 3, 2),
        (4, 6, 7, 5),
        (0, 4, 5, 1),
        (2, 3, 7, 6),
        (0, 2, 6, 4),
        (1, 5, 7, 3),
    ]
    return mesh_object(name, corners, faces, mat)


def add_wheel(cx, cy, hub_z, radius, timber, iron, plank, moss):
    normal, tangent, up = wheel_basis()
    hub = Vector((cx, cy, hub_z))
    # Hub and axle run along the wheel normal, into the mill wall.
    hub_obj = cylinder("wheel_hub", 0.30, 0.70, (cx, cy, hub_z), (0, math.pi / 2, 0), verts=16)
    hub_obj.rotation_euler = normal.to_track_quat("Z", "Y").to_euler()
    assign(hub_obj, timber)
    axle_center = hub - normal * 1.05
    axle = cylinder("wheel_axle", 0.10, 2.20, (axle_center.x, axle_center.y, axle_center.z), (0, math.pi / 2, 0), verts=12)
    axle.rotation_euler = normal.to_track_quat("Z", "Y").to_euler()
    assign(axle, iron)
    for side, dist in (("l", -0.28), ("r", 0.28)):
        wheel_ring(f"rim_{side}", hub + normal * dist, radius, 0.095, timber)
        wheel_ring(f"band_{side}", hub + normal * dist, radius, 0.038, iron, segs=40, sides=6)
    spokes = 12
    for i in range(spokes):
        ang = math.tau * i / spokes
        radial = tangent * math.cos(ang) + up * math.sin(ang)
        spoke_center = hub + radial * (radius * 0.5)
        side = normal.cross(radial).normalized()
        oriented_box(f"spoke_{i}", (0.09, 0.09, radius - 0.28), spoke_center, normal, side, radial, timber)
        paddle_center = hub + radial * (radius - 0.04)
        oriented_box(
            f"paddle_{i}",
            (0.52, 0.12, 0.46),
            paddle_center,
            normal,
            radial.cross(normal).normalized(),
            radial,
            moss if i % 3 == 0 else plank,
        )


def build_mill():
    reset()
    stone = stone_mat()
    block = block_mat()
    timber = timber_mat()
    plank = plank_mat()
    slate = slate_mat()
    iron = iron_mat()
    moss = moss_mat()
    plaster = plaster_mat()
    millstone = millstone_mat()

    base = cube("stone_base", (6.4, 4.8, 2.2), (0, 0, 1.1))
    displace_mesh(base, 0.04, 1.5, 11)
    assign(base, stone)
    for i, z in enumerate((0.38, 0.92, 1.48, 2.02)):
        course = cube(f"base_course_{i}", (6.52, 4.92, 0.16), (0.02 * (i % 2), 0.0, z))
        displace_mesh(course, 0.018, 2.2, 14 + i)
        assign(course, block if i % 2 == 0 else stone)
    for sx, sy in ((-2.95, -2.15), (2.95, -2.15), (-2.95, 2.15), (2.95, 2.15)):
        quoin = cube(f"quoin_{sx}_{sy}", (0.48, 0.48, 2.28), (sx, sy, 1.12))
        assign(quoin, block)
        butt = cube(
            f"butt_{sx}_{sy}",
            (0.36, 0.52, 1.35),
            (sx + (0.28 if sx > 0 else -0.28), sy, 0.62),
            (0.22 if sy < 0 else -0.22, 0, 0),
        )
        displace_mesh(butt, 0.02, 2.2, 18)
        assign(butt, stone)
    for i, (x, y) in enumerate(((-2.4, -2.45), (2.2, -2.5), (-2.6, 2.4), (1.8, 2.45))):
        assign(cube(f"base_rubble_{i}", (0.28, 0.22, 0.14), (x, y, 0.08), (0.2, 0.1, 0.3 * i)), stone)
    arch = cube("wheel_arch", (0.7, 2.2, 2.05), (3.15, -0.35, 1.05))
    assign(arch, stone)
    recess("arch_void", (0.42, 1.35, 1.35), (3.28, -0.35, 0.82))

    upper = cube("upper_plaster", (7.05, 5.25, 1.95), (0, 0, 3.22))
    assign(upper, plaster)
    gable_triangle("gable_front", -2.58, plaster)
    gable_triangle("gable_back", 2.58, plaster)
    jetty = cube("jetty_beam", (7.35, 5.5, 0.18), (0, 0, 2.28))
    assign(jetty, timber)
    for x in (-3.2, -1.6, 0.0, 1.6, 3.2):
        assign(cube(f"front_stud_{x}", (0.16, 0.16, 1.9), (x, -2.68, 3.25)), timber)
        assign(cube(f"back_stud_{x}", (0.16, 0.16, 1.9), (x, 2.68, 3.25)), timber)
    for y in (-1.4, 0.2, 1.6):
        assign(cube(f"side_stud_{y}", (0.16, 0.16, 1.9), (3.52, y, 3.25)), timber)
        assign(cube(f"side_stud_w_{y}", (0.16, 0.16, 1.9), (-3.52, y, 3.25)), timber)
    assign(cube("mid_rail", (7.2, 0.14, 0.14), (0, -2.70, 3.2)), timber)
    assign(cube("top_rail", (7.2, 0.14, 0.12), (0, -2.70, 4.12)), timber)
    assign(cube("front_brace", (2.4, 0.08, 0.1), (-1.5, -2.74, 3.55), (0, 0, 0.7)), timber)
    assign(cube("front_brace_r", (2.2, 0.08, 0.1), (1.7, -2.74, 3.7), (0, 0, -0.65)), timber)

    recess("door_void", (1.15, 0.55, 1.95), (0.0, -2.28, 1.08))
    assign(cube("jamb_l", (0.18, 0.24, 2.05), (-0.62, -2.48, 1.08)), stone)
    assign(cube("jamb_r", (0.18, 0.24, 2.05), (0.62, -2.48, 1.08)), stone)
    assign(cube("door_arch", (1.48, 0.24, 0.28), (0.0, -2.50, 2.08)), block)
    assign(cube("door_sill", (1.35, 0.28, 0.12), (0.0, -2.52, 0.12)), stone)
    assign(cube("door_leaf", (0.78, 0.08, 1.72), (0.22, -2.58, 0.98), (0, 0.42, 0)), timber)
    assign(cube("door_strap", (0.68, 0.04, 0.08), (0.22, -2.64, 1.22), (0, 0.42, 0)), iron)
    assign(cube("door_strap_b", (0.68, 0.04, 0.08), (0.22, -2.64, 0.72), (0, 0.42, 0)), iron)
    assign(cube("lantern_arm", (0.10, 0.55, 0.10), (1.05, -2.78, 2.28)), iron)
    assign(cube("lantern_cage", (0.34, 0.28, 0.46), (1.05, -3.18, 1.96)), iron)
    glow = cube("lantern_glow", (0.24, 0.20, 0.32), (1.05, -3.18, 1.96))
    assign(glow, ember_material())

    for x in (-2.15, 1.85):
        recess(f"win_void_{x}", (0.52, 0.16, 0.62), (x, -2.62, 3.42))
        assign(cube(f"win_frame_l_{x}", (0.10, 0.16, 0.86), (x - 0.38, -2.78, 3.42)), timber)
        assign(cube(f"win_frame_r_{x}", (0.10, 0.16, 0.86), (x + 0.38, -2.78, 3.42)), timber)
        assign(cube(f"win_sill_{x}", (0.88, 0.18, 0.10), (x, -2.78, 2.98)), timber)
        assign(cube(f"win_head_{x}", (0.88, 0.16, 0.10), (x, -2.78, 3.86)), timber)
        assign(cube(f"shutter_l_{x}", (0.30, 0.05, 0.64), (x - 0.16, -2.84, 3.42)), timber)
        assign(cube(f"shutter_r_{x}", (0.30, 0.05, 0.64), (x + 0.16, -2.84, 3.42)), timber)
        assign(cube(f"shutter_rail_l_{x}", (0.26, 0.03, 0.05), (x - 0.16, -2.88, 3.42)), timber)
        assign(cube(f"shutter_rail_r_{x}", (0.26, 0.03, 0.05), (x + 0.16, -2.88, 3.42)), timber)

    pitch = math.radians(48)
    assign(cube("roof_l", (7.6, 3.55, 0.16), (0, -1.15, 5.55), (pitch, 0, 0)), slate)
    assign(cube("roof_r", (7.6, 3.55, 0.16), (0, 1.25, 5.55), (-pitch, 0, 0)), slate)
    assign(cube("ridge", (7.7, 0.22, 0.16), (0, 0.05, 6.85)), slate)
    assign(cube("barge_f", (0.1, 3.4, 0.12), (-3.55, -1.15, 5.45), (pitch, 0, 0)), timber)
    assign(cube("barge_b", (0.1, 3.4, 0.12), (3.55, 1.2, 5.45), (-pitch, 0, 0)), timber)
    assign(cube("fascia", (7.5, 0.1, 0.1), (0, -2.75, 4.15)), timber)
    assign(cube("chimney", (0.55, 0.48, 1.35), (2.7, 0.35, 6.55)), stone)
    assign(cylinder("chimney_pot", 0.12, 0.28, (2.7, 0.35, 7.3), verts=8), block)

    add_wheel(4.05, -0.55, 1.55, 2.35, timber, iron, plank, moss)
    assign(cube("sluice", (1.35, 0.7, 0.14), (4.85, -0.85, 2.55), (0, 0.12, -0.55)), timber)
    for i, (x, y) in enumerate(((-2.6, -3.15), (-0.8, -3.35), (1.1, -3.25), (2.4, -3.05))):
        assign(cylinder(f"pile_{i}", 0.12, 1.55, (x, y, 0.28), verts=8), timber)
        assign(cylinder(f"pile_band_{i}", 0.135, 0.06, (x, y, 0.55), verts=8), iron)
    assign(cube("dock", (5.6, 1.15, 0.08), (-0.2, -3.15, 0.04)), plank)
    for i, loc in enumerate(((-2.4, 2.35, 0.42), (-1.55, 2.55, 0.55))):
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.58, depth=0.16, location=loc, rotation=(0.9, 0.2, 0.4))
        stone_wheel = bpy.context.active_object
        stone_wheel.name = f"millstone_{i}"
        assign(stone_wheel, millstone)
    assign(cylinder("barrel", 0.32, 0.72, (-2.55, -2.45, 0.38), verts=12), timber)
    assign(cylinder("barrel_band", 0.34, 0.08, (-2.55, -2.45, 0.38), verts=12), iron)
    assign(cube("crate", (0.58, 0.48, 0.42), (2.15, -2.45, 0.24)), plank)

    join_all("mill_wheel_broken")
    ground_and_center(keep_z=True)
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
    build_mill_tree("mill_dead", 8.4, 0.55)
    build_mill_tree("mill_dead_b", 7.6, 1.85)
