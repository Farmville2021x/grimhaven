# Dark, near-realistic Crypt Warden. Keeps the KayKit armature and the four
# clips the game already plays: Idle, Walking_A, Running_A, 1H_Melee_Attack_Chop.
# Run from the repo root after unpacking the meshopt file, or let this script
# read client/models/crypt_warden.glb only after a raw unpack to /tmp.
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.environ.get("WARDEN_SRC", "/tmp/crypt_warden_raw.glb")
OUT = os.path.join(ROOT, "client", "models", "crypt_warden.glb")
TEX = os.path.join(ROOT, "client", "textures", "warden")
IRON = os.path.join(ROOT, "client", "textures")


def reset_keep_import():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SRC)


def load_img(path, noncolor=False):
    img = bpy.data.images.load(path)
    if noncolor:
        img.colorspace_settings.name = "Non-Color"
    return img


def pbr(name, albedo, normal, rough, metal=None, emit=None, emit_strength=0.0, metal_value=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = load_img(albedo)
    ntex = nt.nodes.new("ShaderNodeTexImage")
    ntex.image = load_img(normal, True)
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    rtex = nt.nodes.new("ShaderNodeTexImage")
    rtex.image = load_img(rough, True)
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])
    bsdf.inputs["Metallic"].default_value = metal_value
    if metal:
        mtex = nt.nodes.new("ShaderNodeTexImage")
        mtex.image = load_img(metal, True)
        nt.links.new(mtex.outputs["Color"], bsdf.inputs["Metallic"])
    if emit is not None:
        bsdf.inputs["Emission Color"].default_value = (*emit, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mat.blend_method = "OPAQUE"
    return mat


def assign(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.smart_project(angle_limit=66)
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


def cube(name, loc, scale, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bevel = obj.modifiers.new("bevel", "BEVEL")
    bevel.width = min(scale) * 0.08
    bevel.segments = 2
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    return assign(obj, mat)


def cyl(name, loc, radius, depth, mat, verts=12, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    return assign(obj, mat)


def cone(name, loc, r1, depth, mat, rot=(0, 0, 0), verts=8):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=0.004, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    return assign(obj, mat)


def uv_sphere(name, loc, radius, mat, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=8, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return assign(obj, mat)


DEFORM = {
    "root", "hips", "spine", "chest", "head",
    "upperarm.l", "lowerarm.l", "wrist.l", "hand.l", "handslot.l",
    "upperarm.r", "lowerarm.r", "wrist.r", "hand.r", "handslot.r",
    "upperleg.l", "lowerleg.l", "foot.l", "toes.l",
    "upperleg.r", "lowerleg.r", "foot.r", "toes.r",
}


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
    iron = pbr(
        "warden_iron",
        os.path.join(TEX, "warden_iron_albedo.png"),
        os.path.join(TEX, "warden_iron_normal.png"),
        os.path.join(TEX, "warden_iron_rough.png"),
        os.path.join(TEX, "warden_iron_metal.png"),
        metal_value=0.9,
    )
    linen = pbr(
        "warden_linen",
        os.path.join(TEX, "warden_linen_albedo.png"),
        os.path.join(TEX, "warden_linen_normal.png"),
        os.path.join(TEX, "warden_linen_rough.png"),
        metal_value=0.0,
    )
    steel = pbr(
        "warden_steel",
        os.path.join(IRON, "town_iron_albedo.png"),
        os.path.join(IRON, "town_iron_normal.png"),
        os.path.join(IRON, "town_iron_rough.png"),
        os.path.join(IRON, "town_iron_metal.png"),
        metal_value=0.95,
    )
    leather = pbr(
        "warden_leather",
        os.path.join(IRON, "town_oak_albedo.png"),
        os.path.join(IRON, "town_oak_normal.png"),
        os.path.join(IRON, "town_oak_rough.png"),
        metal_value=0.0,
    )
    glow = pbr(
        "warden_glow",
        os.path.join(TEX, "warden_linen_albedo.png"),
        os.path.join(TEX, "warden_linen_normal.png"),
        os.path.join(TEX, "warden_linen_rough.png"),
        emit=(0.55, 0.78, 1.0),
        emit_strength=6.0,
    )
    mail = pbr(
        "warden_mail",
        os.path.join(TEX, "warden_iron_albedo.png"),
        os.path.join(TEX, "warden_iron_normal.png"),
        os.path.join(TEX, "warden_iron_rough.png"),
        os.path.join(TEX, "warden_iron_metal.png"),
        metal_value=0.75,
    )

    pieces = []

    def add(obj, bone=None):
        if bone:
            group = obj.vertex_groups.new(name=bone)
            group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
        pieces.append(obj)
        return obj

    # Torso plate, slightly broader than the old skeleton so the knight reads tall and heavy.
    add(cube("cuirass", (0, 0.01, 0.98), (0.42, 0.26, 0.46), iron), "chest")
    add(cube("plackart", (0, 0.02, 0.74), (0.38, 0.24, 0.16), iron), "spine")
    add(cube("fauld", (0, 0.01, 0.58), (0.4, 0.25, 0.14), iron), "hips")
    add(cyl("gorget", (0, 0.0, 1.22), 0.13, 0.1, iron, verts=12), "chest")
    add(cube("belt", (0, 0.0, 0.62), (0.43, 0.27, 0.05), leather), "hips")

    # Surcoat / tabard, mud-stained linen hanging past the faulds.
    add(cube("surcoat_front", (0, -0.14, 0.78), (0.34, 0.03, 0.62), linen), "chest")
    add(cube("surcoat_back", (0, 0.14, 0.8), (0.34, 0.03, 0.58), linen), "chest")
    add(cube("tabard_hem", (0, -0.145, 0.42), (0.32, 0.025, 0.18), linen, rot=(0.08, 0, 0)), "hips")

    for side, bone_u, bone_l, bone_h, sign in (
        ("l", "upperarm.l", "lowerarm.l", "hand.l", 1),
        ("r", "upperarm.r", "lowerarm.r", "hand.r", -1),
    ):
        add(cube(f"pauldron_{side}", (sign * 0.28, 0.0, 1.16), (0.2, 0.2, 0.12), iron, rot=(0, sign * 0.25, 0)), bone_u)
        add(cube(f"pauldron2_{side}", (sign * 0.34, 0.0, 1.1), (0.16, 0.18, 0.1), iron, rot=(0, sign * 0.4, 0)), bone_u)
        add(cyl(f"rerebrace_{side}", (sign * 0.33, 0.0, 1.107), 0.075, 0.22, iron, verts=10, rot=(0, math.pi / 2, 0)), bone_u)
        add(cyl(f"mail_elbow_{side}", (sign * 0.45, 0.01, 1.107), 0.07, 0.08, mail, verts=10, rot=(0, math.pi / 2, 0)), bone_l)
        add(cyl(f"vambrace_{side}", (sign * 0.58, 0.0, 1.107), 0.068, 0.24, iron, verts=10, rot=(0, math.pi / 2, 0)), bone_l)
        add(cube(f"gauntlet_{side}", (sign * 0.82, -0.01, 1.09), (0.12, 0.08, 0.07), iron), bone_h)
        add(cube(f"cuff_{side}", (sign * 0.74, 0.0, 1.107), (0.06, 0.08, 0.08), iron), "wrist." + side)

    for side, sign in (("l", 1), ("r", -1)):
        add(cyl(f"cuisse_{side}", (sign * 0.171, 0.0, 0.4), 0.09, 0.24, iron, verts=10), f"upperleg.{side}")
        add(cyl(f"mail_knee_{side}", (sign * 0.171, 0.0, 0.29), 0.08, 0.08, mail, verts=10), f"lowerleg.{side}")
        add(cyl(f"greave_{side}", (sign * 0.171, 0.01, 0.2), 0.078, 0.2, iron, verts=10), f"lowerleg.{side}")
        add(cube(f"sabaton_{side}", (sign * 0.171, -0.08, 0.05), (0.1, 0.22, 0.07), iron), f"foot.{side}")
        add(cube(f"poleyn_{side}", (sign * 0.171, -0.06, 0.3), (0.1, 0.08, 0.08), iron), f"lowerleg.{side}")

    # Greathelm with horns and a dark visor slit. The pale glint sits deep inside.
    add(cube("helm", (0, 0.0, 1.4), (0.24, 0.26, 0.28), iron), "head")
    add(cube("helm_brow", (0, -0.12, 1.44), (0.25, 0.06, 0.06), iron), "head")
    add(cube("visor", (0, -0.135, 1.38), (0.2, 0.03, 0.035), iron), "head")
    add(cube("visor_gap", (0, -0.15, 1.375), (0.16, 0.012, 0.012), glow), "head")
    add(cone("horn_l", (0.14, 0.02, 1.56), 0.035, 0.22, iron, rot=(0.2, 0.7, 0.1)), "head")
    add(cone("horn_r", (-0.14, 0.02, 1.56), 0.035, 0.22, iron, rot=(0.2, -0.7, -0.1)), "head")
    add(cube("helm_neck", (0, 0.02, 1.26), (0.2, 0.2, 0.08), mail), "head")

    # Two-handed greatsword in the right hand. The clip is still the existing chop.
    add(cube("blade", (-0.883, -0.42, 1.049), (0.028, 0.78, 0.012), steel), "handslot.r")
    add(cube("fuller", (-0.883, -0.42, 1.056), (0.01, 0.62, 0.006), iron), "handslot.r")
    add(cube("guard", (-0.883, -0.04, 1.049), (0.2, 0.03, 0.028), iron), "handslot.r")
    add(cyl("grip", (-0.883, 0.08, 1.049), 0.02, 0.2, leather, verts=8, rot=(math.pi / 2, 0, 0)), "handslot.r")
    add(uv_sphere("pommel", (-0.883, 0.2, 1.049), 0.032, iron), "handslot.r")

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
    mapping = {
        "Idle_Rig": "Idle",
        "Walking_A_Rig": "Walking_A",
        "Running_A_Rig": "Running_A",
        "1H_Melee_Attack_Chop_Rig": "1H_Melee_Attack_Chop",
        "Idle": "Idle",
        "Walking_A": "Walking_A",
        "Running_A": "Running_A",
        "1H_Melee_Attack_Chop": "1H_Melee_Attack_Chop",
    }
    for action in bpy.data.actions:
        if action.name in mapping:
            action.name = mapping[action.name]
        elif action.name.endswith("_Rig"):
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
    # Make sure every action is pushed so the exporter writes the clips.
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
