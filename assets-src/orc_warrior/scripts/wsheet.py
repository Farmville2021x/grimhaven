
# usage: blender -b orc_warrior.blend -P scripts/wsheet.py -- <set> [size] [clips comma]
import bpy, sys, os, json
argv=sys.argv[sys.argv.index('--')+1:]
exec(open('/workspace/grimhaven-blender/orc-warrior/tmp/wc.py').read().split("outs=[]")[0].replace("argv=sys.argv[sys.argv.index('--')+1:]","argv=['x',argv[1] if len(argv)>1 else '220']"))
SETS={'sword':['Idle_sword','Walk_sword','Run_sword','Attack_sword','Attack_sword_slash','Attack_sword_thrust'],
'dual':['Idle_dual','Walk_dual','Run_dual','Attack_dual','Attack_dual_flurry'],
'bow':['Idle_bow','Walk_bow','Run_bow','Attack_bow','Attack_bow_multishot'],
'magic':['Idle_magic','Walk_magic','Run_magic','Cast_magic','Attack_magic_bash','Channel_magic'],
'necro':['Idle_necro','Walk_necro','Run_necro','Cast_necro','Summon_necro']}
A=sys.argv[sys.argv.index('--')+1:]
st=A[0]; ANG=float(A[3]) if len(A)>3 else 40; clips=A[2].split(',') if len(A)>2 else SETS[st]
D='/workspace/grimhaven-blender/orc-warrior/tmp/sheet/'+st; os.makedirs(D,exist_ok=True)
man=[]
for c in clips:
    a=bpy.data.actions[c]; n=int(round(a.frame_range[1]-a.frame_range[0]))
    sty=style(c); equip(ARM|({'weapon_'+sty} if sty else {'weapon'})); set_clip(c)
    row=[]
    for i in range(8):
        f=int(round(i*n/8)); sc.frame_set(f); p='%s/%s_%d.png'%(D,c,i); shoot(p,ANG,zc=1.1,scale=2.8); row.append(p)
    man.append([c,row])
json.dump(man,open(D+'/man.json','w'))
