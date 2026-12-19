# Fit the CC0 plate knight onto the Crypt Warden skeleton and keep the four clips.
import os
import bpy

SRC = "/tmp/crypt_warden_raw.glb"
KNIGHT = "/tmp/knight/stuffin.glb"
OUT = "/agent/repos/grimhaven/client/models/crypt_warden.glb"

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
sources = [o for o in bpy.data.objects if o.type == "MESH"]
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="POSE")
bpy.ops.pose.select_all(action="SELECT")
bpy.ops.pose.transforms_clear()
bpy.ops.object.mode_set(mode="OBJECT")
arm.data.pose_position = "REST"

bpy.ops.import_scene.gltf(filepath=KNIGHT)
knight = next(o for o in bpy.data.objects if o.type == "MESH" and o not in sources)
bpy.ops.object.select_all(action="DESELECT")
knight.select_set(True)
bpy.context.view_layer.objects.active = knight
height = max(v.co.z for v in knight.data.vertices) - min(v.co.z for v in knight.data.vertices)
scale = 1.52 / max(0.01, height)
knight.scale = (scale, scale, scale)
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
min_z = min(v.co.z for v in knight.data.vertices)
knight.location.z -= min_z
bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

dec = knight.modifiers.new("dec", "DECIMATE")
dec.ratio = 0.24
bpy.ops.object.modifier_apply(modifier=dec.name)
print("knight tris", len(knight.data.polygons))

for mat in knight.data.materials:
    if not mat or not mat.use_nodes:
        continue
    bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        continue
    mat.name = "warden_iron"
    bsdf.inputs["Metallic"].default_value = 0.86
    bsdf.inputs["Roughness"].default_value = 0.4

for src in sources:
    src.select_set(True)
knight.select_set(True)
bpy.context.view_layer.objects.active = knight
for src in sources:
    mod = knight.modifiers.new("weights", "DATA_TRANSFER")
    mod.object = src
    mod.use_vert_data = True
    mod.data_types_verts = {"VGROUP_WEIGHTS"}
    mod.vert_mapping = "POLYINTERP_NEAREST"
    mod.layers_vgroup_select_src = "ALL"
    mod.layers_vgroup_select_dst = "NAME"
    bpy.ops.object.datalayout_transfer(modifier=mod.name)
    bpy.ops.object.modifier_apply(modifier=mod.name)

# Drop control-bone weights. Only deform bones should move the armor.
keep = {
    "root", "hips", "spine", "chest", "head",
    "upperarm.l", "lowerarm.l", "wrist.l", "hand.l", "handslot.l",
    "upperarm.r", "lowerarm.r", "wrist.r", "hand.r", "handslot.r",
    "upperleg.l", "lowerleg.l", "foot.l", "toes.l",
    "upperleg.r", "lowerleg.r", "foot.r", "toes.r",
}
for group in list(knight.vertex_groups):
    if group.name not in keep:
        knight.vertex_groups.remove(group)

for src in sources:
    bpy.data.objects.remove(src, do_unlink=True)

world = knight.matrix_world.copy()
knight.parent = arm
knight.matrix_parent_inverse = arm.matrix_world.inverted()
knight.matrix_world = world
amod = knight.modifiers.new("Armature", "ARMATURE")
amod.object = arm
knight.name = "CryptWarden"

for action in bpy.data.actions:
    if action.name.endswith("_Rig"):
        action.name = action.name[: -len("_Rig")]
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
    export_skins=True,
    export_normals=True,
    export_materials="EXPORT",
    export_image_format="AUTO",
)
print("wrote", OUT, os.path.getsize(OUT))
print("actions", [a.name for a in bpy.data.actions])
