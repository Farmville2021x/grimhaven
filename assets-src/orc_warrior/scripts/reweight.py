# Rigid re-weighting of the plate armour so it stops rubber-stretching with the arms.
# usage: blender -b <blend> -P scripts/reweight.py   (saves the blend)
#  Armor_Chest : chest / spine2 only, with a little spine1 at the belly edge (no clavicle/upperarm/head/thigh)
#  Armor_Belt  : waist band -> pelvis (+spine1 at the top edge); hanging flaps fade back to their thigh weights
#  every skinned mesh: drop weights < 0.01, keep the 4 biggest, normalize
import bpy, math
def sm(a,b,x):
    t=max(0.0,min(1.0,(x-a)/(b-a))); return t*t*(3-2*t)
def setw(o,v,W):
    gi={g.index:g for g in o.vertex_groups}
    for g in list(v.groups): gi[g.group].remove([v.index])
    for n,w in W.items():
        if w>0: (o.vertex_groups.get(n) or o.vertex_groups.new(name=n)).add([v.index],w,'REPLACE')
def chest_w(p):
    c=sm(1.28,1.44,p.z); W={'chest':c,'spine2':1-c}
    s1=0.35*(1-sm(0.93,1.12,p.z))
    W={k:w*(1-s1) for k,w in W.items()}; W['spine1']=s1; return W
o=bpy.data.objects['Armor_Chest']
for v in o.data.vertices: setw(o,v,chest_w(o.matrix_world@v.co))
o=bpy.data.objects['Armor_Belt']; gi={g.index:g.name for g in o.vertex_groups}
for v in o.data.vertices:
    p=o.matrix_world@v.co
    band={'pelvis':1-0.5*sm(0.98,1.11,p.z),'spine1':0.5*sm(0.98,1.11,p.z)}
    f=1-sm(0.62,0.84,p.z)   # 0 on the band, 1 at the flap tips
    orig={gi[g.group]:g.weight for g in v.groups}; t=sum(orig.values()) or 1
    W={}
    for k,w in band.items(): W[k]=W.get(k,0)+w*(1-f)
    for k,w in orig.items(): W[k]=W.get(k,0)+w/t*f
    setw(o,v,W)
# Gloves: forearm/hand only
o=bpy.data.objects['Armor_Gloves']; gi={g.index:g.name for g in o.vertex_groups}
for v in o.data.vertices:
    W={gi[g.group]:g.weight for g in v.groups if not gi[g.group].startswith('upperarm')}
    if W: setw(o,v,W)
# clean everything
for o in [o for o in bpy.data.objects if o.type=='MESH' and o.vertex_groups and any(m.type=='ARMATURE' for m in o.modifiers)]:
    gi={g.index:g.name for g in o.vertex_groups}; ch=0
    for v in o.data.vertices:
        W={gi[g.group]:g.weight for g in v.groups if g.weight>=0.01}
        W=dict(sorted(W.items(),key=lambda x:-x[1])[:4]); t=sum(W.values())
        if t<=0: continue
        W={k:w/t for k,w in W.items()}
        old={gi[g.group]:g.weight for g in v.groups}
        if set(old)!=set(W) or any(abs(old[k]-W[k])>1e-4 for k in W): setw(o,v,W); ch+=1
    mx=max((len([g for g in v.groups if g.weight>0]) for v in o.data.vertices),default=0)
    tot={}
    for v in o.data.vertices:
        for g in v.groups: tot[gi[g.group]]=tot.get(gi[g.group],0)+g.weight
    print('RW',o.name,'changed',ch,'maxinf',mx,{k:round(w,1) for k,w in sorted(tot.items(),key=lambda x:-x[1])[:6]})
bpy.ops.wm.save_mainfile()
print('REWEIGHT DONE')
