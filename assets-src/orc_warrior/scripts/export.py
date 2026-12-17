
import bpy, sys
OUT='/workspace/grimhaven-blender/orc-warrior'
argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
mode=argv[0] if argv else 'ACTIONS'; path=argv[1] if len(argv)>1 else OUT+'/orc_warrior.glb'
bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',use_selection=False,export_apply=False,export_yup=True,
    export_animations=True,export_animation_mode=mode,export_force_sampling=True,export_frame_step=1,export_optimize_animation_size=True,
    export_anim_single_armature=True,export_reset_pose_bones=True,export_image_format='WEBP',export_extras=True)
print('EXPORTED',mode,path)
