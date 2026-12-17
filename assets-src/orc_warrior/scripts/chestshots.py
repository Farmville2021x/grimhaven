# usage: blender -b <blend> -P scripts/chestshots.py -- <outdir> [frames.json]
# Close-up renders of the most extreme arm-raise frames, used to check the chest-armor stretch fix.
import bpy, sys, os, json
A=sys.argv[sys.argv.index('--')+1:]; sys.argv=sys.argv[:sys.argv.index('--')+1]+['x','420']
exec(open('/workspace/grimhaven-blender/orc-warrior/tmp/wc.py').read().split("outs=[]")[0].replace("argv=sys.argv[sys.argv.index('--')+1:]","argv=['x','420']"))
OUTD=A[0]; os.makedirs(OUTD,exist_ok=True)
CL=['Attack_sword','Attack_magic_bash','Attack','Attack_heavy','Attack_slam','Attack_bow']
if len(A)>1 and os.path.exists(A[1]): FR=json.load(open(A[1]))
else:
    FR={}
    for c in CL:
        a=bpy.data.actions.get(c)
        if not a: continue
        set_clip(c); n=int(round(a.frame_range[1])); best=(-9,0)
        for f in range(n+1):
            sc.frame_set(f)
            z=max((rig.matrix_world@rig.pose.bones[h].head).z for h in ('hand_R','hand_L'))
            best=max(best,(z,f))
        FR[c]=best[1]
    if len(A)>1: json.dump(FR,open(A[1],'w'))
print('FRAMES',FR)
for c,f in FR.items():
    st=style(c); equip(ARM|({'weapon_'+st} if st else {'weapon'})); set_clip(c); sc.frame_set(int(f))
    for ang in (35,-35):
        shoot('%s/%s_%d_%d.png'%(OUTD,c,f,ang),ang,zc=1.35,scale=1.7)
