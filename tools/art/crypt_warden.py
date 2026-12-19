# Sculpted Crypt Warden. No cube or box primitives.
# Keeps the KayKit armature and Idle, Walking_A, Running_A, 1H_Melee_Attack_Chop.
# blender --background --python tools/art/crypt_warden.py
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.environ.get("WARDEN_SRC", "/tmp/crypt_warden_raw.glb")
OUT = os.path.join(ROOT, "client", "models", "crypt_warden.glb")
TEX = os.path.join(ROOT, "client", "textures", "warden")


def reset_keep_import():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SRC)


def load_img(path, noncolor=False):
    img = bpy.data.images.load(path)
    if noncolor:
        img.colorspace_settings.name = "Non-Color"
    return img


def pbr(name, prefix, metal_value=0.0, emit=None, emit_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = load_img(os.path.join(TEX, f"{prefix}_albedo.png"))
    ntex = nt.nodes.new("ShaderNodeTexImage")
    ntex.image = load_img(os.path.join(TEX, f"{prefix}_normal.png"), True)
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    rtex = nt.nodes.new("ShaderNodeTexImage")
    rtex.image = load_img(os.path.join(TEX, f"{prefix}_rough.png"), True)
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])
    bsdf.inputs["Metallic"].default_value = metal_value
    metal_path = os.path.join(TEX, f"{prefix}_metal.png")
    if os.path.exists(metal_path):
        mtex = nt.nodes.new("ShaderNodeTexImage")
        mtex.image = load_img(metal_path, True)
        nt.links.new(mtex.outputs["Color"], bsdf.inputs["Metallic"])
    if emit is not None:
        bsdf.inputs["Emission Color"].default_value = (*emit, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mat.blend_method = "OPAQUE"
    return mat


def finish(obj, mat, bone, pieces, sub=1):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    if sub:
        mod = obj.modifiers.new("sub", "SUBSURF")
        mod.levels = sub
        mod.render_levels = sub
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.shade_smooth()
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.smart_project(angle_limit=66)
    bpy.ops.object.mode_set(mode="OBJECT")
    group = obj.vertex_groups.new(name=bone)
    group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    pieces.append(obj)
    return obj


def sphere(name, loc, scale, mat, bone, pieces, segs=20, rings=12, sub=1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, mat, bone, pieces, sub)


def cyl(name, loc, r0, r1, depth, mat, bone, pieces, verts=18, rot=(0, 0, 0), sub=1):
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=r0, radius2=r1, depth=depth, location=loc, rotation=rot
    )
    obj = bpy.context.active_object
    obj.name = name
    return finish(obj, mat, bone, pieces, sub)


def torus(name, loc, major, minor, mat, bone, pieces, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major,
        minor_radius=minor,
        major_segments=20,
        minor_segments=10,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    return finish(obj, mat, bone, pieces, 0)


def horn(name, start, end, bend, mat, bone, pieces):
    curve = bpy.data.curves.new(name + "_curve", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = 0.028
    curve.bevel_resolution = 3
    curve.resolution_u = 8
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(2)
    pts = [Vector(start), Vector(bend), Vector(end)]
    for bp, co in zip(spline.bezier_points, pts):
        bp.co = co
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
        bp.radius = 1.0
    spline.bezier_points[0].radius = 1.15
    spline.bezier_points[2].radius = 0.18
    obj = bpy.data.objects.new(name, curve)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.active_object
    obj.name = name
    return finish(obj, mat, bone, pieces, 0)


def cloth(name, loc, size, mat, bone, pieces, folds=3.0, fray=0.03):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=10, y_subdivisions=14, size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], 1.0)
    obj.rotation_euler[0] = math.pi / 2
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    mesh = obj.data
    for v in mesh.vertices:
        t = (v.co.z - (loc[2] - size[1] * 0.5)) / max(0.001, size[1])
        v.co.y += math.sin(v.co.x * folds * 8.0 + t * 4.0) * 0.022
        v.co.x += math.sin(t * 6.0) * 0.012
        v.co.y += (v.co.x * v.co.x) * 3.2 * (1.0 if loc[1] > 0 else -1.0)
        if t < 0.12:
            v.co.z -= fray * (0.5 + 0.5 * math.sin(v.co.x * 28.0))
            v.co.y += 0.01
    mesh.update()
    solid = obj.modifiers.new("solid", "SOLIDIFY")
    solid.thickness = 0.012
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=solid.name)
    return finish(obj, mat, bone, pieces, 1)


def blade(name, loc, length, mat, bone, pieces):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    rings = 10
    verts = []
    for i in range(rings):
        t = i / (rings - 1)
        y = loc[1] - t * length
        w = 0.028 * (1.0 - t * 0.72)
        h = 0.008 * (1.0 - t * 0.35)
        ring = [
            bm.verts.new((loc[0] + w, y, loc[2])),
            bm.verts.new((loc[0], y, loc[2] + h)),
            bm.verts.new((loc[0] - w, y, loc[2])),
            bm.verts.new((loc[0], y, loc[2] - h)),
        ]
        verts.append(ring)
    for i in range(rings - 1):
        for k in range(4):
            bm.faces.new((verts[i][k], verts[i][(k + 1) % 4], verts[i + 1][(k + 1) % 4], verts[i + 1][k]))
    bm.faces.new(verts[0])
    bm.faces.new(list(reversed(verts[-1])))
    bm.to_mesh(mesh)
    bm.free()
    return finish(obj, mat, bone, pieces, 1)


def bind_mesh(obj, arm):
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    world = obj.matrix_world.copy()
    obj.parent = arm
    obj.matrix_parent_inverse = arm.matrix_world.inverted()
    obj.matrix_world = world
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    mod.use_vertex_groups = True


def build_armor(arm):
    steel = pbr("warden_iron", "warden_iron", 0.88)
    mail = pbr("warden_mail", "warden_mail", 0.78)
    linen = pbr("warden_linen", "warden_linen", 0.0)
    leather = pbr("warden_leather", "warden_leather", 0.0)
    glow = pbr("warden_glow", "warden_linen", 0.0, emit=(0.55, 0.78, 1.0), emit_strength=5.5)
    pieces = []

    # Gothic breastplate: chest volume, keel, narrowed waist.
    chest = sphere("cuirass", (0, 0.01, 0.98), (0.20, 0.13, 0.24), steel, "chest", pieces, sub=1)
    for v in chest.data.vertices:
        v.co.y -= 0.025 * max(0.0, -v.co.y)
        if abs(v.co.x) < 0.03 and v.co.y < 0:
            v.co.y -= 0.012
    chest.data.update()
    sphere("plackart", (0, 0.0, 0.76), (0.17, 0.12, 0.10), steel, "spine", pieces, sub=1)
    for i, z in enumerate((0.66, 0.60, 0.54)):
        cyl(f"fauld_{i}", (0, 0.0, z), 0.175 - i * 0.008, 0.185 - i * 0.006, 0.045, steel, "hips", pieces, verts=20, sub=1)
    sphere("tasset_l", (0.12, -0.04, 0.46), (0.07, 0.05, 0.09), steel, "hips", pieces, sub=1)
    sphere("tasset_r", (-0.12, -0.04, 0.46), (0.07, 0.05, 0.09), steel, "hips", pieces, sub=1)
    torus("belt", (0, 0.0, 0.62), 0.175, 0.016, leather, "hips", pieces)

    # Gorget and mail at the neck and joints.
    cyl("gorget", (0, 0.0, 1.20), 0.11, 0.145, 0.08, steel, "chest", pieces, verts=18, sub=1)
    cyl("mail_neck", (0, 0.01, 1.16), 0.10, 0.12, 0.07, mail, "chest", pieces, verts=16, sub=0)

    cloth("surcoat_front", (0, -0.15, 0.72), (0.22, 0.50), linen, "chest", pieces)
    cloth("surcoat_back", (0, 0.15, 0.76), (0.22, 0.46), linen, "chest", pieces, folds=2.4)
    cloth("cloak", (0, 0.17, 0.98), (0.30, 0.38), linen, "chest", pieces, folds=2.8, fray=0.04)

    for side, sign, bu, bl, bw, bh, hs in (
        ("l", 1, "upperarm.l", "lowerarm.l", "wrist.l", "hand.l", "handslot.l"),
        ("r", -1, "upperarm.r", "lowerarm.r", "wrist.r", "hand.r", "handslot.r"),
    ):
        sphere(f"pauldron_{side}", (sign * 0.26, 0.0, 1.15), (0.13, 0.11, 0.09), steel, bu, pieces, sub=1)
        sphere(f"pauldron2_{side}", (sign * 0.34, -0.01, 1.09), (0.11, 0.10, 0.075), steel, bu, pieces, sub=1)
        torus(f"pauldron_rim_{side}", (sign * 0.30, 0.0, 1.12), 0.095, 0.014, steel, bu, pieces, rot=(0, math.pi / 2, 0))
        cyl(f"rerebrace_{side}", (sign * 0.34, 0.0, 1.107), 0.068, 0.06, 0.28, steel, bu, pieces, verts=16, rot=(0, math.pi / 2, 0))
        cyl(f"mail_elbow_{side}", (sign * 0.45, 0.01, 1.107), 0.058, 0.058, 0.10, mail, bl, pieces, verts=14, sub=0)
        sphere(f"couter_{side}", (sign * 0.46, -0.03, 1.107), (0.07, 0.07, 0.06), steel, bl, pieces, sub=1)
        cyl(f"vambrace_{side}", (sign * 0.60, 0.0, 1.107), 0.058, 0.048, 0.30, steel, bl, pieces, verts=16, rot=(0, math.pi / 2, 0))
        cyl(f"cuff_{side}", (sign * 0.75, 0.0, 1.107), 0.052, 0.048, 0.12, steel, bw, pieces, verts=14, rot=(0, math.pi / 2, 0))
        sphere(f"gauntlet_{side}", (sign * 0.80, -0.01, 1.10), (0.11, 0.06, 0.052), steel, bh, pieces, sub=1)
        sphere(f"wristplate_{side}", (sign * 0.74, 0.0, 1.107), (0.055, 0.05, 0.05), steel, bw, pieces, sub=1)
        for f in range(4):
            cyl(
                f"finger_{side}_{f}",
                (sign * 0.88, -0.02 + f * 0.012, 1.075),
                0.01,
                0.008,
                0.045,
                steel,
                bh,
                pieces,
                verts=8,
                rot=(0, math.pi / 2, 0),
                sub=0,
            )

    for side, sign in (("l", 1), ("r", -1)):
        cyl(f"cuisse_{side}", (sign * 0.171, 0.0, 0.40), 0.082, 0.072, 0.28, steel, f"upperleg.{side}", pieces, verts=16)
        cyl(f"mail_knee_{side}", (sign * 0.171, 0.0, 0.30), 0.064, 0.064, 0.08, mail, f"lowerleg.{side}", pieces, verts=14, sub=0)
        sphere(f"poleyn_{side}", (sign * 0.171, -0.04, 0.30), (0.062, 0.055, 0.05), steel, f"lowerleg.{side}", pieces, sub=1)
        cyl(f"greave_{side}", (sign * 0.171, 0.005, 0.20), 0.07, 0.056, 0.32, steel, f"lowerleg.{side}", pieces, verts=16)
        sphere(f"sabaton_{side}", (sign * 0.171, -0.04, 0.10), (0.065, 0.15, 0.055), steel, f"foot.{side}", pieces, sub=1)
        sphere(f"ankle_{side}", (sign * 0.171, 0.0, 0.16), (0.07, 0.07, 0.07), steel, f"foot.{side}", pieces, sub=1)
        sphere(f"ankle_low_{side}", (sign * 0.171, -0.01, 0.12), (0.06, 0.07, 0.05), steel, f"lowerleg.{side}", pieces, sub=1)
        cyl(f"sabaton_toe_{side}", (sign * 0.171, -0.16, 0.06), 0.034, 0.02, 0.08, steel, f"toes.{side}", pieces, verts=12, rot=(math.pi / 2, 0, 0), sub=0)

    # Domed greathelm, pointed visor, breathing holes, bent horns.
    helm = sphere("helm", (0, 0.0, 1.40), (0.125, 0.135, 0.145), steel, "head", pieces, sub=1)
    for v in helm.data.vertices:
        if v.co.z > 1.48:
            v.co.x *= 0.92
        if v.co.y < -0.04 and v.co.z < 1.40:
            v.co.y -= 0.02
    helm.data.update()
    cyl("helm_ridge", (0, 0.0, 1.52), 0.012, 0.008, 0.16, steel, "head", pieces, verts=10, rot=(math.pi / 2, 0, 0), sub=0)
    visor = sphere("visor", (0, -0.09, 1.36), (0.10, 0.07, 0.07), steel, "head", pieces, sub=1)
    for v in visor.data.vertices:
        if v.co.y < -0.09:
            v.co.y -= 0.025
            v.co.z -= 0.01
    visor.data.update()
    cyl("visor_slit", (0, -0.155, 1.375), 0.008, 0.008, 0.13, glow, "head", pieces, verts=10, rot=(0, math.pi / 2, 0), sub=0)
    for i, x in enumerate((-0.035, -0.012, 0.012, 0.035)):
        sphere(f"breath_{i}", (x, -0.15, 1.345), (0.008, 0.006, 0.008), steel, "head", pieces, segs=8, rings=6, sub=0)
    horn("horn_l", (0.09, 0.02, 1.50), (0.20, -0.02, 1.64), (0.16, 0.04, 1.58), steel, "head", pieces)
    horn("horn_r", (-0.09, 0.02, 1.50), (-0.20, -0.02, 1.64), (-0.16, 0.04, 1.58), steel, "head", pieces)
    cyl("helm_mail", (0, 0.02, 1.26), 0.09, 0.10, 0.06, mail, "head", pieces, verts=16, sub=0)

    # Greatsword in the right hand, built in the T-pose so the idle clip can lower it.
    blade("blade", (-0.883, -0.06, 1.049), 0.78, steel, "handslot.r", pieces)
    cyl("fuller", (-0.883, -0.40, 1.052), 0.004, 0.003, 0.55, steel, "handslot.r", pieces, verts=8, rot=(math.pi / 2, 0, 0), sub=0)
    cyl("guard", (-0.883, -0.04, 1.049), 0.012, 0.012, 0.20, steel, "handslot.r", pieces, verts=10, rot=(0, math.pi / 2, 0), sub=1)
    cyl("grip", (-0.883, 0.08, 1.049), 0.016, 0.015, 0.18, leather, "handslot.r", pieces, verts=12, rot=(math.pi / 2, 0, 0), sub=0)
    sphere("pommel", (-0.883, 0.19, 1.049), (0.028, 0.028, 0.028), steel, "handslot.r", pieces, segs=12, rings=8, sub=1)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in pieces:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    bpy.ops.object.join()
    body = bpy.context.active_object
    body.name = "CryptWarden"
    bind_mesh(body, arm)
    return body


def rename_actions():
    for action in bpy.data.actions:
        if action.name.endswith("_Rig"):
            action.name = action.name[: -len("_Rig")]


def main():
    if not os.path.exists(SRC):
        print("missing unpacked warden", SRC, file=sys.stderr)
        sys.exit(1)
    reset_keep_import()
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    for obj in list(bpy.data.objects):
        if obj.type == "MESH":
            bpy.data.objects.remove(obj, do_unlink=True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.select_all(action="SELECT")
    bpy.ops.pose.transforms_clear()
    bpy.ops.object.mode_set(mode="OBJECT")
    arm.data.pose_position = "REST"
    build_armor(arm)
    rename_actions()
    arm.data.pose_position = "POSE"
    if arm.animation_data is None:
        arm.animation_data_create()
    bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_nla_strips=False,
        export_skins=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_optimize_animation_size=True,
    )
    print("wrote", OUT, os.path.getsize(OUT))
    print("actions", [a.name for a in bpy.data.actions])


if __name__ == "__main__":
    main()
