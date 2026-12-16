
import bpy
OUT='/workspace/grimhaven-blender/orc-warrior'
bpy.ops.export_scene.gltf(filepath=OUT+'/orc_warrior.glb',export_format='GLB',use_selection=False,export_apply=False,export_yup=True,
    export_animations=True,export_animation_mode='ACTIONS',export_force_sampling=True,export_frame_step=1,export_optimize_animation_size=True,
    export_anim_single_armature=True,export_reset_pose_bones=True,export_image_format='WEBP',export_extras=True)
print('EXPORTED')
