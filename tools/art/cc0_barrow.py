# Build CC0 Barrow Downs burial mounds and standing stones for Grimhaven.
# blender --background --python tools/art/cc0_barrow.py
#
# Surfaces use Poly Haven mossy_rock, medieval_blocks_06, forest_ground_05,
# and brown_mud_leaves_01. Writes plain GLBs to /tmp/cc0-barrow/export.

import math
import os
import bpy
from mathutils import Vector, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PH = "/tmp/cc0-barrow/ph2k"
OUT = "/tmp/cc0-barrow/export"
os.makedirs(OUT, exist_ok=True)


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


def pbr_material(name, diff, nor, rough, tint=(1, 1, 1), scale=2.4):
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
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.28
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


def cube(name, size, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return obj


def uv_sphere(name, radius, loc, segments=24, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=radius, location=loc)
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
        "barrow_stone",
        os.path.join(PH, "mossy_rock_diff_2k.jpg"),
        os.path.join(PH, "mossy_rock_nor_gl_2k.jpg"),
        os.path.join(PH, "mossy_rock_rough_2k.jpg"),
        tint=(0.30, 0.31, 0.28),
        scale=1.4,
    )


def moss_stone_mat():
    return pbr_material(
        "barrow_moss_stone",
        os.path.join(PH, "mossy_rock_diff_2k.jpg"),
        os.path.join(PH, "mossy_rock_nor_gl_2k.jpg"),
        os.path.join(PH, "mossy_rock_rough_2k.jpg"),
        tint=(0.16, 0.18, 0.15),
        scale=1.8,
    )


def earth_mat():
    return pbr_material(
        "barrow_earth",
        os.path.join(PH, "forest_ground_05_diff_2k.jpg"),
        os.path.join(PH, "forest_ground_05_nor_gl_2k.jpg"),
        os.path.join(PH, "forest_ground_05_rough_2k.jpg"),
        tint=(0.46, 0.48, 0.36),
        scale=2.4,
    )


def dark_mat():
    mat = bpy.data.materials.new("barrow_dark")
    mat.use_nodes = True
    mat.blend_method = "OPAQUE"
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.04, 0.045, 0.04, 1)
    bsdf.inputs["Roughness"].default_value = 0.92
    bsdf.inputs["Metallic"].default_value = 0.0
    return mat


def megalith(name, radius, loc, scale, seed, mat):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = (0.08 * ((seed % 5) - 2), 0.06 * ((seed % 3) - 1), 0.2 * ((seed % 7) - 3))
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    displace_mesh(obj, radius * 0.22, 1.7, seed)
    assign(obj, mat)
    return obj


def hill_height(x, y):
    # Low, wide, slightly asymmetric earth bank. The skirt reaches y = 0.
    px = x - 0.18
    py = y + 0.08
    radial = math.sqrt((px / 3.85) ** 2 + (py / 3.22) ** 2)
    wobble = 0.045 * math.sin(x * 1.35 + y * 0.9) + 0.03 * math.sin(x * 2.6 - y * 1.7)
    edge = max(0.0, 1.0 - radial + wobble)
    crest = 1.68 * (edge ** 1.48)
    # Keep the entrance face lower so the stone doorway reads, while turf still covers the lintel.
    if y < -1.15 and abs(x) < 1.45:
        crest *= 0.72 + 0.28 * min(1.0, abs(x) / 1.45)
    n = noise.noise(Vector((x * 0.48 + 1.7, y * 0.48, 0.3)))
    return max(0.0, crest + n * 0.07 * edge)


def build_mound():
    reset()
    earth = earth_mat()
    stone = stone_mat()
    dark = dark_mat()

    segments = 56
    rings = 18
    verts = [(0.0, 0.0, hill_height(0.0, 0.0))]
    for ring in range(1, rings + 1):
        t = ring / rings
        for seg in range(segments):
            a = seg / segments * math.tau
            x = math.cos(a) * 3.95 * t
            y = math.sin(a) * 3.32 * t
            verts.append((x, y, hill_height(x, y)))
    faces = []
    for seg in range(segments):
        faces.append((0, 1 + seg, 1 + (seg + 1) % segments))
    for ring in range(1, rings):
        start = 1 + (ring - 1) * segments
        nxt = 1 + ring * segments
        for seg in range(segments):
            a = start + seg
            b = start + (seg + 1) % segments
            c = nxt + (seg + 1) % segments
            d = nxt + seg
            faces.append((a, d, c, b))
    mesh = bpy.data.meshes.new("mound")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mound = bpy.data.objects.new("mound", mesh)
    bpy.context.collection.objects.link(mound)
    assign(mound, earth)

    # Partially sunken irregular kerbstones around the earth bank, skipping the doorway.
    for i in range(12):
        a = i / 12.0 * math.tau + 0.11
        if math.sin(a) < -0.72:
            continue
        x = math.cos(a) * 3.48
        y = math.sin(a) * 2.88
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.28 + (i % 3) * 0.04, location=(x, y, 0.02))
        rock = bpy.context.active_object
        rock.name = f"kerb_{i}"
        rock.scale = (1.35, 1.05, 0.62)
        rock.rotation_euler = (0.2, 0.1, a)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        displace_mesh(rock, 0.05, 1.9, 40 + i)
        assign(rock, stone)

    # Dark stone dolmen entrance cut into the front bank.
    left = cube("jamb_l", (0.34, 0.46, 1.18), (-0.72, -2.42, 0.59), (0.015, 0.02, 0.03))
    right = cube("jamb_r", (0.36, 0.44, 1.22), (0.74, -2.44, 0.61), (-0.015, -0.02, -0.025))
    lintel = cube("lintel", (2.05, 0.58, 0.32), (0.01, -2.40, 1.28), (0.01, 0.0, 0.015))
    threshold = cube("threshold", (1.42, 0.70, 0.08), (0.0, -2.55, 0.03))
    for obj, seed in ((left, 21), (right, 22), (lintel, 23), (threshold, 26)):
        displace_mesh(obj, 0.022, 1.8, seed)
        assign(obj, stone)
    chamber = cube("chamber", (0.96, 0.42, 1.00), (0.0, -1.92, 0.52))
    assign(chamber, dark)
    back = cube("chamber_back", (1.08, 0.12, 1.08), (0.0, -1.68, 0.56))
    assign(back, dark)

    join_all("burial_mound")
    ground_and_center()
    export_glb("burial_mound")


def build_standing_stone():
    reset()
    stone = stone_mat()
    moss = moss_stone_mat()
    body = cube("menhir", (0.72, 0.48, 2.35), (0, 0, 1.18), (0.08, 0.04, 0.12))
    displace_mesh(body, 0.07, 1.4, 31)
    assign(body, stone)
    cap = cube("menhir_moss", (0.58, 0.40, 0.18), (0.02, 0.0, 2.28), (0.05, 0.02, 0.1))
    displace_mesh(cap, 0.03, 2.0, 32)
    assign(cap, moss)
    foot = cube("menhir_foot", (0.55, 0.42, 0.22), (0.38, 0.22, 0.12), (0.1, 0.2, 0.4))
    displace_mesh(foot, 0.04, 1.8, 33)
    assign(foot, moss)
    join_all("standing_stone")
    ground_and_center()
    export_glb("standing_stone")


def build_dolmen():
    reset()
    stone = stone_mat()
    moss = moss_stone_mat()
    left = cube("dolmen_l", (0.55, 0.62, 2.15), (-1.15, 0.0, 1.08), (0.04, 0.06, 0.05))
    right = cube("dolmen_r", (0.58, 0.60, 2.28), (1.18, 0.04, 1.14), (-0.03, -0.05, -0.04))
    cap = cube("dolmen_cap", (3.15, 1.55, 0.48), (0.04, 0.02, 2.42), (0.06, 0.04, 0.08))
    fallen = cube("dolmen_fallen", (1.35, 0.55, 0.32), (0.55, 1.35, 0.18), (0.18, 0.22, 0.35))
    for obj, seed, mat in (
        (left, 41, stone),
        (right, 42, stone),
        (cap, 43, moss),
        (fallen, 44, moss),
    ):
        displace_mesh(obj, 0.05, 1.5, seed)
        assign(obj, mat)
    join_all("standing_stone_pair")
    ground_and_center()
    export_glb("standing_stone_pair")


if __name__ == "__main__":
    build_mound()
    build_standing_stone()
    build_dolmen()
