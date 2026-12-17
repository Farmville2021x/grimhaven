
import bpy, sys, math
sys.path.append('/workspace/grimhaven-blender/orc-warrior/scripts')
from mathutils import Vector

def quick_preview(path, views=((0,'front'),(45,'q'),(90,'side'),(180,'back')), res=520, height=2.3, center_z=1.0, objs=None):
    """Workbench ortho multi-view render into one strip"""
    sc=bpy.context.scene
    sc.render.engine='BLENDER_WORKBENCH'
    sh=sc.display.shading
    sh.light='STUDIO'; sh.color_type='MATERIAL'; sh.show_cavity=True; sh.cavity_type='BOTH'; sh.show_object_outline=False
    sh.show_shadows=True; sh.show_specular_highlight=False
    sc.render.resolution_x=res; sc.render.resolution_y=int(res*1.3); sc.render.film_transparent=False
    w=bpy.data.worlds.get('W') or bpy.data.worlds.new('W'); sc.world=w; w.color=(0.05,0.05,0.055)
    cam=bpy.data.objects.get('PrevCam')
    if not cam:
        cd=bpy.data.cameras.new('PrevCam'); cam=bpy.data.objects.new('PrevCam',cd); sc.collection.objects.link(cam)
    cam.data.type='ORTHO'; cam.data.ortho_scale=height*1.3/1.3*1.0+0.2
    sc.camera=cam
    files=[]
    for ang,tag in views:
        a=math.radians(ang); r=6
        cam.location=(math.sin(a)*r*1, -math.cos(a)*r, center_z+0.15)
        d=Vector((0,0,center_z))-cam.location
        cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
        f=path.replace('.png','_%s.png'%tag); sc.render.filepath=f
        bpy.ops.render.render(write_still=True); files.append(f)
    return files
