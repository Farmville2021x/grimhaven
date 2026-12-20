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


def iron_mat():
    mat = bpy.data.materials.new("barrow_iron")
    mat.use_nodes = True
    mat.blend_method = "OPAQUE"
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.07, 0.055, 0.04, 1)
    bsdf.inputs["Roughness"].default_value = 0.62
    bsdf.inputs["Metallic"].default_value = 0.78
    return mat


def ember_mat():
    mat = bpy.data.materials.new("barrow_ember")
    mat.use_nodes = True
    mat.blend_method = "OPAQUE"
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.35, 0.12, 0.04, 1)
    bsdf.inputs["Roughness"].default_value = 0.55
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.38, 0.08, 1)
    bsdf.inputs["Emission Strength"].default_value = 2.4
    return mat


def bevel(obj, width=0.018):
    mod = obj.modifiers.new("bevel", "BEVEL")
    mod.width = width
    mod.segments = 2
    mod.limit_method = "ANGLE"
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def dark_mat():
    # Shadeless near-black. The glTF exporter writes this as KHR_materials_unlit.
    mat = bpy.data.materials.new("barrow_dark")
    mat.use_nodes = True
    mat.blend_method = "OPAQUE"
    nt = mat.node_tree
    nt.nodes.clear()
    output = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = (0.003, 0.003, 0.004, 1)
    emit.inputs["Strength"].default_value = 1.0
    # Light Path trick so Blender exports KHR_materials_unlit.
    path = nt.nodes.new("ShaderNodeLightPath")
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(path.outputs["Is Camera Ray"], mix.inputs["Fac"])
    nt.links.new(emit.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], output.inputs["Surface"])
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
    crest = 1.52 * (edge ** 1.12)
    # Keep only the portal face low. Turf behind the arch rises and buries the tunnel.
    if y < -2.30 and abs(x) < 1.25:
        crest *= 0.40 + 0.60 * min(1.0, abs(x) / 1.25)
    if y > -2.26 and abs(x) < 1.50:
        along = min(1.0, max(0.0, (y + 2.26) / 0.12))
        edge_x = abs(x)
        across = 1.0 if edge_x < 0.92 else max(0.0, 1.0 - (edge_x - 0.92) / 0.58)
        across = across * across * (3.0 - 2.0 * across)
        crest = crest + max(0.0, 1.42 - crest) * along * across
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
    # Cut the dirt out of the portal so the slope cannot show behind the gate.
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(mound.data)
    doomed = []
    for face in bm.faces:
        cx = sum(v.co.x for v in face.verts) / len(face.verts)
        cy = sum(v.co.y for v in face.verts) / len(face.verts)
        cz = sum(v.co.z for v in face.verts) / len(face.verts)
        # Open only the cavity under the turf. The hill roof stays over the tunnel.
        if abs(cx) < 0.52 and -2.50 < cy < -1.06 and cz < 1.14:
            doomed.append(face)
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(mound.data)
    bm.free()
    mound.data.update()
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

    iron = iron_mat()
    ember = ember_mat()
    moss = moss_stone_mat()

    # Coursed jambs, voussoir arch, and keystone cut into the front bank.
    for side, sx in (("l", -1.0), ("r", 1.0)):
        for course in range(4):
            block = cube(
                f"jamb_{side}_{course}",
                (0.34 + (course % 2) * 0.03, 0.42, 0.23),
                (sx * (0.78 + (course % 2) * 0.015), -2.48, 0.13 + course * 0.24),
                (0.01 * sx, 0.012 * ((course % 3) - 1), 0.02 * sx),
            )
            bevel(block, 0.016)
            displace_mesh(block, 0.012, 2.1, 20 + course + (0 if sx < 0 else 7))
            assign(block, stone)
    for i in range(7):
        t = (i + 0.5) / 7.0
        ang = math.pi * (0.08 + 0.84 * t)
        vx = math.cos(ang) * 0.70
        vz = 0.96 + math.sin(ang) * 0.58
        voussoir = cube(
            f"voussoir_{i}",
            (0.28, 0.40, 0.22),
            (vx, -2.46, vz),
            (0.0, -(ang - math.pi * 0.5), 0.0),
        )
        bevel(voussoir, 0.014)
        displace_mesh(voussoir, 0.01, 2.2, 40 + i)
        assign(voussoir, stone)
    key = cube("keystone", (0.26, 0.46, 0.34), (0.0, -2.50, 1.58), (0.02, 0.0, 0.0))
    bevel(key, 0.016)
    displace_mesh(key, 0.012, 2.0, 51)
    assign(key, stone)
    rune = cube("keystone_rune", (0.10, 0.04, 0.12), (0.0, -2.74, 1.58))
    assign(rune, moss)

    # Wing walls flare out and step back into the slope.
    for side, sx in (("l", -1.0), ("r", 1.0)):
        for step in range(3):
            wall = cube(
                f"wing_{side}_{step}",
                (0.46, 0.36, 0.42 - step * 0.08),
                (sx * (1.18 + step * 0.34), -2.28 + step * 0.28, 0.20 - step * 0.03),
                (0.0, 0.0, sx * (0.18 + step * 0.08)),
            )
            bevel(wall, 0.018)
            displace_mesh(wall, 0.016, 1.8, 60 + step + (0 if sx < 0 else 5))
            assign(wall, stone)

    # Tunnel stays under the turf swell. Only the mouth shows through the arch.
    for side, sx in (("l", -1.0), ("r", 1.0)):
        inner = cube(f"inner_{side}", (0.08, 1.18, 1.10), (sx * 0.54, -1.74, 0.55))
        assign(inner, dark)
    ceiling = cube("vestibule_ceiling", (1.08, 1.18, 0.06), (0.0, -1.74, 1.13))
    assign(ceiling, dark)
    back = cube("vestibule_back", (1.08, 0.08, 1.12), (0.0, -1.13, 0.56))
    assign(back, dark)
    floor = cube("vestibule_floor", (1.04, 1.22, 0.04), (0.0, -1.76, 0.03))
    assign(floor, dark)

    # Flagstone apron, kept flush with the walkable ground.
    for i, (fx, fy, fw) in enumerate(((-0.42, -2.72, 0.52), (0.18, -2.74, 0.48), (-0.08, -2.98, 0.62), (0.46, -2.94, 0.40))):
        flag = cube(f"flag_{i}", (fw, 0.36, 0.045), (fx, fy, 0.018), (0.0, 0.0, 0.04 * (i - 1.5)))
        bevel(flag, 0.008)
        displace_mesh(flag, 0.006, 2.4, 80 + i)
        assign(flag, stone)

    # Iron gate recessed inside the arch, slightly ajar, with one broken bar.
    gate = bpy.data.objects.new("gate_root", None)
    bpy.context.collection.objects.link(gate)
    for i, gx in enumerate((-0.36, -0.18, 0.0, 0.18, 0.36)):
        height = 0.72 if i == 3 else 1.02
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.032, depth=height, location=(gx, -2.38, 0.08 + height * 0.5))
        bar = bpy.context.active_object
        bar.name = f"bar_{i}"
        assign(bar, iron)
        bar.parent = gate
    for zi, gz in enumerate((0.28, 0.62, 0.96)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.028, depth=0.82, location=(0.0, -2.38, gz), rotation=(0.0, math.pi * 0.5, 0.0))
        rail = bpy.context.active_object
        rail.name = f"rail_{zi}"
        assign(rail, iron)
        rail.parent = gate
    gate.rotation_euler = (0.0, 0.0, 0.16)
    gate.location = (0.04, 0.0, 0.0)

    # Low stone post and a restrained ember bowl beside the entrance.
    post = cube("brazier_post", (0.16, 0.16, 0.42), (1.28, -2.72, 0.21))
    bevel(post, 0.012)
    assign(post, stone)
    bowl = cube("brazier_bowl", (0.28, 0.28, 0.08), (1.28, -2.72, 0.46))
    assign(bowl, iron)
    coal = cube("brazier_ember", (0.16, 0.16, 0.05), (1.28, -2.72, 0.52))
    assign(coal, ember)

    # Small mossy stones along the lower slope so the dirt edge breaks up.
    for i in range(6):
        a = -0.9 + i * 0.38
        sx = math.cos(a) * 3.15
        sy = math.sin(a) * 2.55
        if sy < -1.6 and abs(sx) < 1.6:
            continue
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.12 + (i % 3) * 0.03, location=(sx, sy, 0.05))
        chip = bpy.context.active_object
        chip.name = f"slope_stone_{i}"
        chip.scale = (1.3, 1.0, 0.55)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        displace_mesh(chip, 0.02, 2.2, 90 + i)
        assign(chip, stone)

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
