# usage: blender -b orc_warrior.blend -P scripts/keyshots.py -- <outpng> <size> "Clip:f1,f2,..;Clip2:..." [ang,el;ang,el] [scale] [zc]
# renders the listed frames from the given views and tiles them into one labelled grid (rows = clip x view)
import bpy, sys, os
A=sys.argv[sys.argv.index('--')+1:]; sys.argv=sys.argv[:sys.argv.index('--')+1]+['x',A[1]]
exec(open('/workspace/grimhaven-blender/orc-warrior/tmp/wc.py').read().split("outs=[]")[0].replace("argv=sys.argv[sys.argv.index('--')+1:]","argv=['x','%s']"%A[1]))
OUT=A[0]; specs=[x.split(':') for x in A[2].split(';')]
views=[tuple(float(v) for v in x.split(',')) for x in (A[3] if len(A)>3 else '35,10;-50,45').split(';')]
SCL=float(A[4]) if len(A)>4 else 2.6; ZC=float(A[5]) if len(A)>5 else 1.1
D='/workspace/grimhaven-blender/orc-warrior/tmp/ks'; os.makedirs(D,exist_ok=True)
rows=[]
for c,fs in specs:
    st=style(c); equip(ARM|({'weapon_'+st} if st else {'weapon'})); set_clip(c)
    for (ang,el) in views:
        row=[]
        for f in fs.split(','):
            sc.frame_set(int(f)); p='%s/%s_%s_%d_%d.png'%(D,c,f,ang,el); shoot(p,ang,zc=ZC,scale=SCL,el=el); row.append((p,'%s f%s'%(c,f)))
        rows.append(row)
import json; json.dump(rows,open(D+'/rows.json','w'))
print('KS DONE')
