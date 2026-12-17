
# usage: blender -b orc_warrior.blend -P scripts/wgif.py -- Clip1,Clip2 [size] [scale] [zc]
import bpy, sys, os
A=sys.argv[sys.argv.index('--')+1:]
exec(open('/workspace/grimhaven-blender/orc-warrior/tmp/wc.py').read().split("outs=[]")[0].replace("argv=sys.argv[sys.argv.index('--')+1:]","argv=['x','%s']"%(A[1] if len(A)>1 else '320')))
for c in A[0].split(','):
    a=bpy.data.actions[c]; n=int(round(a.frame_range[1]))
    st=style(c); equip(ARM|({'weapon_'+st} if st else {'weapon'})); set_clip(c)
    D='/workspace/grimhaven-blender/orc-warrior/tmp/gif/'+c; os.makedirs(D,exist_ok=True)
    for f in range(n+1):
        sc.frame_set(f); shoot('%s/%03d.png'%(D,f),40,zc=float(A[3]) if len(A)>3 else 1.1,scale=float(A[2]) if len(A)>2 else 2.7)
