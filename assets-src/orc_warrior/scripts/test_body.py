
import sys; sys.path.append('/workspace/grimhaven-blender/orc-warrior/scripts')
import importlib, glib, body, preview
from glib import *
clear_scene()
b,ex=body.build_body()
print('TRIS body',tris(b),'extras',tris(ex))
for o,c in ((b,(0.36,0.48,0.25,1)),(ex,(0.9,0.85,0.7,1))):
    m=bpy.data.materials.new('c'); m.diffuse_color=c; o.data.materials.append(m)
preview.quick_preview('/workspace/grimhaven-blender/orc-warrior/tmp/body.png')
preview.quick_preview('/workspace/grimhaven-blender/orc-warrior/tmp/head.png',views=((0,'front'),(35,'q'),(90,'side')),height=0.55,center_z=1.55)
