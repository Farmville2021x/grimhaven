
# Penetration check, every frame of every clip.
# Probes: glove (hand/forearm armor) verts and axe verts.
# (1) INSIDE BODY: the bare body (Orc_Body + all Body_Under_* patches = one closed skin) is tested by ray parity; a probe
#     inside it whose nearest skin face is driven by torso/head/leg/clavicle bones counts, depth = distance to skin.
# (2) UNDER ARMOR: a probe outside the skin but beneath the chest/shoulder/helm/belt/leg armor (a ray from it outward along
#     the skin normal hits that armor within 12 cm) counts, depth = distance up to the armor surface.
import bpy, sys, json, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
CL=argv[0].split(',') if argv and argv[0] else None
TOL=float(argv[1]) if len(argv)>1 else 0.03
sc=bpy.context.scene; rig=bpy.data.objects['Orc_Rig']; ad=rig.animation_data
for t in ad.nla_tracks: t.mute=True
TORSO={'pelvis','spine1','spine2','chest','neck','head','thigh_L','thigh_R','shin_L','shin_R','foot_L','foot_R','toe_L','toe_R','clavicle_L','clavicle_R'}
SKIN=[o for o in sc.objects if o.type=='MESH' and (o.name=='Orc_Body' or o.name.startswith('Body_Under'))]
ARM=[bpy.data.objects[n] for n in ('Armor_Chest','Armor_Shoulders','Armor_Helm','Armor_Belt','Armor_Legs') if n in bpy.data.objects]
def domface(o):
    dv=[]
    for v in o.data.vertices:
        best=None;w=0
        for g in v.groups:
            n=o.vertex_groups[g.group].name
            if g.weight>w: w=g.weight;best=n
        dv.append(best in TORSO)
    return [all(dv[i] for i in p.vertices) for p in o.data.polygons]
def facebone(o):
    dn=[]
    for v in o.data.vertices:
        best=None;w=0
        for g in v.groups:
            n=o.vertex_groups[g.group].name
            if g.weight>w: w=g.weight;best=n
        dn.append(best)
    out=[]
    for p in o.data.polygons:
        names=[dn[i] for i in p.vertices]; out.append(max(set(names),key=names.count))
    return out
TF=[];FB=[]
for o in SKIN: TF+=domface(o); FB+=facebone(o)
def vside(o):
    out=[]
    for v in o.data.vertices:
        best='';w=0
        for g in v.groups:
            if g.weight>w: w=g.weight;best=o.vertex_groups[g.group].name
        out.append(best[-1:] if best[-2:] in ('_L','_R') else '')
    return out
GSIDE=vside(bpy.data.objects['Armor_Gloves'])
PROBES={'Armor_Gloves':2,'Weapon_Axe':1}
UP=Vector((0.0123,0.0071,1)).normalized()
def mesh_world(objs,dg):
    V=[];P=[]
    for o in objs:
        e=o.evaluated_get(dg); me=e.to_mesh(); M=o.matrix_world; b=len(V)
        V+=[M@v.co for v in me.vertices]; P+=[[b+i for i in p.vertices] for p in me.polygons]; e.to_mesh_clear()
    return V,P
DIRS=[UP,Vector((0.71,0.69,-0.12)).normalized(),Vector((-0.6,0.3,0.74)).normalized()]
def _par(T,p,D):
    n=0;o=p.copy()
    for _ in range(30):
        loc,nor,idx,d=T.ray_cast(o,D)
        if loc is None: break
        n+=1; o=loc+D*1e-4
    return n%2==1
def inside(T,p):
    # majority vote of 3 ray directions: the skin mesh is open under the gloves/boots, so a single ray
    # that exits through such a hole gives a false 'inside' (e.g. a staff butt straight below the fist)
    return sum(_par(T,p,D) for D in DIRS)>=2
res={}
clips=CL or [a.name for a in bpy.data.actions if not a.name.startswith(('C_','SK_'))]
WPN={'sword':['Weapon_Sword'],'dual':['Weapon_DaggerR','Weapon_DaggerL'],'bow':['Weapon_Bow'],'magic':['Weapon_Staff'],'necro':['Weapon_Wand']}
def clip_probes(c):
    for k,v in WPN.items():
        if c.endswith('_'+k) or ('_'+k+'_') in c: return dict({'Armor_Gloves':2},**{n:1 for n in v})
    return {'Armor_Gloves':2,'Weapon_Axe':1}
for c in clips:
    act=bpy.data.actions[c]; ad.action=act; n=int(round(act.frame_range[1])); PROBES=clip_probes(c)
    worst=0;bad=[];detail={};fold={}
    for f in range(n+1):
        sc.frame_set(f); dg=bpy.context.evaluated_depsgraph_get(); fw=0
        V,P=mesh_world(SKIN,dg); TS=BVHTree.FromPolygons(V,P)
        AV,AP=mesh_world(ARM,dg); TA=BVHTree.FromPolygons(AV,AP)
        ARMN=[]
        for o in ARM: ARMN+=[o.name]*len(o.data.polygons)
        for pn,step in PROBES.items():
            o=bpy.data.objects.get(pn); e=o.evaluated_get(dg); me=e.to_mesh(); M=o.matrix_world
            pts=[(M@me.vertices[i].co, GSIDE[i] if pn=='Armor_Gloves' else '') for i in range(0,len(me.vertices),step)]; e.to_mesh_clear()
            for p,side in pts:
                loc,nor,idx,d=TS.find_nearest(p,0.4)
                if loc is None or not TF[idx]: continue
                if side and FB[idx]=='clavicle_'+side:
                    if inside(TS,p) and d>fold.get(f,0): fold[f]=d
                    continue
                if inside(TS,p):
                    if d>fw: fw=d; detail[f]=(pn,'inside body',round(d,3),tuple(round(x,2) for x in p))
                elif d<0.12:
                    h=TA.ray_cast(p,nor,0.12)
                    if h[0] is not None:
                        # only counts if the armor surface hit faces outward (we are beneath it)
                        if h[1].dot(nor)>0 and h[3]>fw: fw=h[3]; detail[f]=(pn,'under armor',round(h[3],3),tuple(round(x,2) for x in p),ARMN[h[2]])
        worst=max(worst,fw)
        if fw>TOL: bad.append(f)
    res[c]={'frames':n+1,'bad_frames':len(bad),'max_depth_m':round(worst,3),'elbow_fold_frames':sum(1 for v in fold.values() if v>TOL),'elbow_fold_max':round(max(fold.values(),default=0),3),'bad':bad,'examples':[(f,)+detail[f] for f in bad[::max(1,len(bad)//5)][:6]]}
    print('CLIP',c,json.dumps({k:v for k,v in res[c].items() if k!='bad'}),'bad',bad[:50])
json.dump(res,open('/workspace/grimhaven-blender/orc-warrior/tmp/clipcheck.json','w'),indent=1)
