
import sys, os, math
sys.path.append('/workspace/grimhaven-blender/orc-warrior/scripts')
import bpy, bmesh
from mathutils import Vector, Matrix
from glib import *
import body as B, armor as A, paint as P
OUT='/workspace/grimhaven-blender/orc-warrior'
TEX=OUT+'/textures'; os.makedirs(TEX,exist_ok=True)
clear_scene()
sc=bpy.context.scene; sc.unit_settings.system='METRIC'

# ---------- body ----------
body,extras=B.build_body()
body.data.materials.append(A.mat('skin'))
# extras: eyes / tusks / teeth get their own material slots
extras.data.materials.append(A.mat('tusk')); extras.data.materials.append(A.mat('eye'))
import bmesh
bm=bmesh.new(); bm.from_mesh(extras.data)
for f in bm.faces:
    c=f.calc_center_median()
    f.material_index = 1 if (abs(abs(c.x)-0.046*B.HS)<0.03 and abs(c.z-B.hp(0,0,0.022).z)<0.03 and c.y>B.hp(0,-0.135,0).y) else 0
bm.to_mesh(extras.data); bm.free()

# loincloth (part of the base body set, always worn)
def wrap(c,n): return 0.80<c.z<0.99 and abs(c.x)<0.42
loin=A.shell(body,'Body_Loincloth',wrap,0.02,'cloth',smooth=6,thick=0.0,mind=0.017,dec=0.6,trim=(0.012,'leather_dark'))
bm=bmesh.new()
for sgn in (-1,1):
    rows=5; cols=5; W=0.24; H=0.3; vs=[]
    for r in range(rows+1):
        row=[]
        for k in range(cols+1):
            u=k/cols-0.5; v=r/rows
            y=sgn*(0.245 if sgn<0 else 0.215)+sgn*(-abs(u)*0.07+0.02*math.sin(v*math.pi))
            row.append(bm.verts.new((u*W*(1-0.2*v), -y if False else (y if sgn>0 else y), 0.9-v*H)))
        vs.append(row)
    for r in range(rows):
        for k in range(cols): bm.faces.new((vs[r][k],vs[r][k+1],vs[r+1][k+1],vs[r+1][k]))
fl=A.part(bm,'lf','cloth'); apply_mod(fl,'SOLIDIFY',thickness=0.01,offset=0.0,use_rim=True)
loin=A.piece('Body_Loincloth',[loin,fl])

# ---------- armor set 1 ----------
pieces=[A.helm(body),A.shoulders(),A.chest(body),A.gloves(body),A.belt(body),A.legs(body),A.boots(body)]
weapon=A.axe()

# ---------- rig ----------
J=B.J
ad=bpy.data.armatures.new('Orc_Rig'); rig=bpy.data.objects.new('Orc_Rig',ad); sc.collection.objects.link(rig)
ad.display_type='STICK'; rig.show_in_front=True
activate(rig); bpy.ops.object.mode_set(mode='EDIT'); eb=ad.edit_bones
def Bn(name,h,t,parent=None,deform=True,connect=False):
    b=eb.new(name); b.head=Vector(h); b.tail=Vector(t)
    if parent: b.parent=eb[parent]; b.use_connect=connect
    b.use_deform=deform; return b
neck=(0,-0.04,1.55); headj=(0,-0.12,1.64); head_end=(0,-0.19,1.94)
Bn('root',(0,0,0),(0,-0.3,0),deform=False)
Bn('pelvis',J['pelvis'],J['spine1'],'root')
Bn('spine1',J['spine1'],J['spine2'],'pelvis',connect=True)
Bn('spine2',J['spine2'],J['chest'],'spine1',connect=True)
Bn('chest',J['chest'],neck,'spine2',connect=True)
Bn('neck',neck,headj,'chest',connect=True)
Bn('head',headj,head_end,'neck',connect=True)
sockets={}
for S,s in (('L',1),('R',-1)):
    j=J[S]
    Bn('clavicle_'+S,j['clav'],j['shoulder'],'chest')
    Bn('upperarm_'+S,j['shoulder'],j['elbow'],'clavicle_'+S,True)
    Bn('forearm_'+S,j['elbow'],j['wrist'],'upperarm_'+S,True)
    Bn('hand_'+S,j['wrist'],j['hand_end'],'forearm_'+S,True)
    wr,d,n,side=B.hand_frame(s)
    grip=wr+d*0.16+n*0.05
    hp_=(side-d*side.dot(d)).normalized(); h=(hp_*math.cos(math.radians(38))+(-d)*math.sin(math.radians(38))).normalized()
    sockets[S]=(grip,h)
    sb=Bn('hand_%s_socket'%S,grip,grip+h*0.15,'hand_'+S,deform=False)
    Bn('thigh_'+S,j['hip'],j['knee'],'pelvis')
    Bn('shin_'+S,j['knee'],j['ankle'],'thigh_'+S,True)
    Bn('foot_'+S,j['ankle'],j['ball'],'shin_'+S,True)
    Bn('toe_'+S,j['ball'],j['toe'],'foot_'+S,True)
# roll: make each socket's local X point to the blade side (outward from the body)
for S,s in (('L',1),('R',-1)):
    b=eb['hand_%s_socket'%S]; b.align_roll(Vector((0,0,-1)) if False else Vector((-s*0+(-1 if s<0 else 1),0,0)))
bpy.ops.object.mode_set(mode='OBJECT')
print('BONES',len(ad.bones))

# body weights: automatic (bone heat) on the main mesh, then tusks/eyes ride on the head bone
activate(body); body.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active=rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
vg=extras.vertex_groups.new(name='head'); vg.add([v.index for v in extras.data.vertices],1.0,'REPLACE')
activate(body); extras.select_set(True); bpy.ops.object.join()
body.name='Orc_Body'; body.data.name='Orc_Body'

def fill_unweighted(ob):
    from mathutils import kdtree
    me=ob.data; good=[v for v in me.vertices if any(g.weight>1e-4 for g in v.groups)]
    bad=[v for v in me.vertices if not any(g.weight>1e-4 for g in v.groups)]
    if bad and good:
        kd=kdtree.KDTree(len(good))
        for i,v in enumerate(good): kd.insert(v.co,i)
        kd.balance()
        for v in bad:
            co,i,d=kd.find(v.co); src=good[i]
            for g in src.groups: ob.vertex_groups[g.group].add([v.index],g.weight,'REPLACE')
    print('UNWEIGHTED',ob.name,len(bad))

def finish_weights(ob):
    fill_unweighted(ob)
    activate(ob)
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL',limit=4)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)

def transfer(dst, rigid=None):
    activate(dst); m=dst.modifiers.new('dt','DATA_TRANSFER'); m.object=body; m.use_object_transform=True
    m.use_vert_data=True; m.data_types_verts={'VGROUP_WEIGHTS'}; m.vert_mapping='POLYINTERP_NEAREST'
    m.layers_vgroup_select_src='ALL'; m.layers_vgroup_select_dst='NAME'
    bpy.ops.object.datalayout_transfer(modifier=m.name); bpy.ops.object.modifier_apply(modifier=m.name)
    if rigid:
        # rigid pieces: every vertex on a side gets the same blend of the allowed bones (no bending inside the plate)
        names={g.index:g.name for g in dst.vertex_groups}
        for sgn in (1,-1):
            vs=[v for v in dst.data.vertices if v.co.x*sgn>=0]
            if not vs: continue
            acc={}
            for v in vs:
                for g in v.groups: acc[names[g.group]]=acc.get(names[g.group],0)+g.weight
            allowed=rigid(sgn)
            acc={k:w for k,w in acc.items() if k in allowed}
            tot=sum(acc.values()) or 1
            for g in dst.vertex_groups:
                g.remove([v.index for v in vs])
            for k,w in acc.items():
                g=dst.vertex_groups.get(k) or dst.vertex_groups.new(name=k); g.add([v.index for v in vs],w/tot,'REPLACE')
    finish_weights(dst)
    dst.parent=rig; am=dst.modifiers.new('Armature','ARMATURE'); am.object=rig
    dst.modifiers.move(len(dst.modifiers)-1,0)

finish_weights(body)
transfer(loin)
side=lambda s:'L' if s>0 else 'R'
RIG={'Armor_Helm':lambda s:{'head'},
     'Armor_Shoulders':lambda s:{'clavicle_'+side(s),'upperarm_'+side(s)}}
for p in pieces: transfer(p, RIG.get(p.name))

# weapon: rigid child of the right-hand socket bone
grip,h=sockets['R']
x=Vector((-1,0,0.7)); x=(x-h*x.dot(h)).normalized(); z=x.cross(h)
Mw=Matrix((x,h,z)).transposed().to_4x4(); Mw.translation=grip
weapon.parent=rig; weapon.parent_type='BONE'; weapon.parent_bone='hand_R_socket'
bpy.context.view_layer.update()
weapon.matrix_world=Mw

# ---------- UVs + painted textures ----------
eyes=[B.hp(0.046*s,-0.113,0.022) for s in (1,-1)]
P.paint_body_vcol(body, eyes)
for o in [body,loin]+pieces+[weapon]:
    smart_uv(o, angle=(75 if o is body else 60), margin=0.004)
    P.bake_object(o, 1024 if o is body else 512, TEX)


# ---------- body "under-armor" parts (WoW-style geosets) ----------
# The body is split into a main mesh plus a few patches that sit fully under an armor slot.
# When a slot is equipped the game hides that patch, so skin can never poke through the armor;
# when the slot is empty the patch shows and the bare body is complete (no holes).
SLOT_OBJ={'helm':'Armor_Helm','shoulders':'Armor_Shoulders','chest':'Armor_Chest','gloves':'Armor_Gloves','belt':'Armor_Belt','legs':'Armor_Legs','boots':'Armor_Boots','weapon':'Weapon_Axe'}
from mathutils.bvhtree import BVHTree
dg=bpy.context.evaluated_depsgraph_get()
ORDER=['boots','gloves','helm','legs','chest','belt','shoulders']   # if two slots cover a face, the first one owns it
trees={}
for slot in ORDER:
    o=bpy.data.objects[SLOT_OBJ[slot]]
    mods=[m for m in o.modifiers if m.type=='ARMATURE']
    for m in mods: m.show_viewport=False
    dg.update(); trees[slot]=BVHTree.FromObject(o,dg)
    for m in mods: m.show_viewport=True
me=body.data
me.normals_split_custom_set([tuple(n.vector) for n in me.corner_normals])   # freeze normals so the seams stay invisible
skin_slot=0
cov={}
for v in me.vertices:
    n=v.normal; p=v.co+n*0.003
    for slot in ORDER:
        hit=trees[slot].ray_cast(p,n,0.16)
        if hit[0] is None:
            # armor surface already inside the skin here (a poke spot) -> definitely covered
            if trees[slot].ray_cast(v.co+n*0.03,-n,0.06)[0] is not None: cov.setdefault(v.index,[]).append(slot)
            continue
        # also require cover when looking slightly off-normal (so edges of a piece don't count)
        ok=True
        t1=n.orthogonal().normalized(); t2=n.cross(t1)
        for dv in (t1,-t1,t2,-t2):
            d2=(n+dv*0.2).normalized()
            if trees[slot].ray_cast(p,d2,0.2)[0] is None: ok=False; break
        if ok: cov.setdefault(v.index,[]).append(slot)
attr=me.attributes.new('gslot','INT','FACE')
counts={}
for p in me.polygons:
    val=-1
    if p.material_index==skin_slot:
        common=None
        for vi in p.vertices:
            s_=set(cov.get(vi,[])); common=s_ if common is None else common & s_
        if common:
            for k,slot in enumerate(ORDER):
                if slot in common: val=k; break
    attr.data[p.index].value=val
    counts[val]=counts.get(val,0)+1
print('COVER',{(ORDER[k] if k>=0 else 'body'):c for k,c in counts.items()})
under={}
for k,slot in enumerate(ORDER):
    a=me.attributes['gslot']
    sel=[i for i,d in enumerate(a.data) if d.value==k]
    if len(sel)<4: continue
    activate(body); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
    ss=set(sel)
    for p in me.polygons: p.select = p.index in ss
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
    new=[o for o in bpy.context.selected_objects if o is not body][0]
    new.name='Body_Under_'+slot.capitalize(); new.data.name=new.name
    new['bodyPart']=slot; under[slot]=new
    print('UNDER',new.name,len(new.data.polygons))
for o in [body]+list(under.values()):
    if 'gslot' in o.data.attributes: o.data.attributes.remove(o.data.attributes['gslot'])
for slot,obn in SLOT_OBJ.items():
    o=bpy.data.objects[obn]; o['slot']=slot
    if slot in under: o['hidesBody']=under[slot].name
body['slot']='base'; loin['slot']='base'

# ---------- organise ----------
def coll(name, objs):
    c=bpy.data.collections.new(name); sc.collection.children.link(c)
    for o in objs:
        for uc in list(o.users_collection): uc.objects.unlink(o)
        c.objects.link(o)
coll('Orc_Base',[rig,body,loin]+list(under.values())); coll('ArmorSet1',pieces+[weapon])
for m in list(bpy.data.materials):
    if m.name.startswith('P_') : bpy.data.materials.remove(m)
tot=0
for o in [body,loin]+pieces+[weapon]:
    vs=[o.matrix_world@v.co for v in o.data.vertices]
    print('DIM',o.name,[round(max(getattr(v,a) for v in vs)-min(getattr(v,a) for v in vs),2) for a in 'xyz'])
for o in [body]+list(under.values())+[loin]+pieces+[weapon]:
    t=tris(o); tot+=t; print('TRIS %-18s %6d'%(o.name,t))
print('TRIS TOTAL',tot)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=OUT+'/orc_warrior.blend')
bpy.ops.export_scene.gltf(filepath=OUT+'/orc_warrior.glb',export_format='GLB',use_selection=False,export_apply=False,export_yup=True,export_animations=False,export_image_format='WEBP',export_extras=True)
print('DONE')
