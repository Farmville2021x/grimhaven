# usage: blender -b <blend> -P scripts/armcrop.py -- <outdir> <Clip,...> [views] [nframes] [side]
# close-up crops of one arm (default L) at nframes key frames per clip from each view (ang,el)
import bpy, sys, os
A=sys.argv[sys.argv.index('--')+1:]; sys.argv=sys.argv[:sys.argv.index('--')+1]+['x','360']
exec(open('/workspace/grimhaven-blender/orc-warrior/tmp/wc.py').read().split("outs=[]")[0].replace("argv=sys.argv[sys.argv.index('--')+1:]","argv=['x','360']"))
OUTD=A[0]; os.makedirs(OUTD,exist_ok=True)
views=[tuple(float(v) for v in x.split(',')) for x in (A[2] if len(A)>2 else '35,10;0,10;90,10').split(';')]
NF=int(A[3]) if len(A)>3 else 7; SIDE=A[4] if len(A)>4 else 'L'
cam=sc.camera
for c in A[1].split(','):
    st=style(c); equip(ARM|({'weapon_'+st} if st else {'weapon'})); set_clip(c)
    a=bpy.data.actions[c]; n=int(round(a.frame_range[1]))
    for k in range(NF):
        f=int(round(k*n/(NF-1))); sc.frame_set(f)
        pts=[]
        for bn in ('clavicle_'+SIDE,'upperarm_'+SIDE,'forearm_'+SIDE,'hand_'+SIDE):
            pts.append(rig.matrix_world@rig.pose.bones[bn].head)
        pts.append(rig.matrix_world@rig.pose.bones['hand_'+SIDE].tail)
        ctr=sum(pts,Vector((0,0,0)))/len(pts)
        ctr=ctr*0.75+Vector((0,0,1.35))*0.25
        for (ang,el) in views:
            import math
            ar=math.radians(ang); er=math.radians(el); r=8
            cam.location=ctr+Vector((math.sin(ar)*math.cos(er)*r,-math.cos(ar)*math.cos(er)*r,math.sin(er)*r))
            cam.rotation_euler=(ctr-cam.location).to_track_quat('-Z','Y').to_euler()
            sc.render.resolution_x=360; sc.render.resolution_y=360; cam.data.ortho_scale=1.35
            p='%s/%s_%02d_f%02d_a%d.png'%(OUTD,c,k,f,ang); sc.render.filepath=p; bpy.ops.render.render(write_still=True)
print('CROP DONE')
