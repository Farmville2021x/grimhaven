
# Retarget CC0 KayKit "Character Animations" (Kay Lousberg) clips onto Orc_Rig for the weapon-style sets.
# usage: blender -b orc_warrior.blend -P scripts/retarget.py -- [only=Clip1,Clip2] [nosave]
# Method: per bone, world-space rotation delta from the source rest T-pose (D = Rsrc(t) * RsrcT^-1) applied to the
# orc bone's T-aligned rest (arms) or own rest (torso/legs). Then an "orc offset layer": upper arms rotated outward
# (abduction), 2-bone IK on each arm with the elbow pole pushed away from his torso, hands pushed out of a measured
# torso volume, two-hand staff grip and bow-string snapping. Root motion is kept in place; feet are grounded.
import bpy, sys, math, re, json, glob
from mathutils import Vector as V, Matrix, Quaternion
argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
ONLY=None; SAVE=True
for a in argv:
    if a.startswith('only='): ONLY=set(a[5:].split(','))
    if a=='nosave': SAVE=False
OUT='/workspace/grimhaven-blender/orc-warrior'; PK='/workspace/grimhaven-blender/packs/'
sc=bpy.context.scene; sc.render.fps=30
rig=bpy.data.objects['Orc_Rig']
before=set(bpy.data.objects); before_act=set(bpy.data.actions)
for f in sorted(glob.glob(PK+'kaykit_*.glb')): bpy.ops.import_scene.gltf(filepath=f)
new_objs=[o for o in bpy.data.objects if o not in before]
SRC=[o for o in new_objs if o.type=='ARMATURE'][0]
SRC.animation_data_create()
def SA(n):
    c=[a for a in bpy.data.actions if a not in before_act and re.sub(r'\.\d+$','',a.name.split('|')[-1])==n+'_Rig_Medium']
    return c[0]
# ---------- clip table ----------
# name: style, [(src_clip,f0,f1)], speed, loop, impact, impacts, opts
C={
 'Idle_sword':('sword',[('Idle_A',0,None)],0.5,True,None,None,{}),
 'Walk_sword':('sword',[('Walking_A',0,None)],0.78,True,None,None,{}),
 'Run_sword':('sword',[('Running_A',0,None)],1.0,True,None,None,{}),
 'Attack_sword':('sword',[('Melee_1H_Attack_Chop',0,None)],1.0,False,'peakR',None,{
   'tl':[(0,0,0),(13,0,11.5),(16,0,13),(19,0,16,'lin'),(34,0,26,'out')],
   'pw':{'yaw':[(0,0),(13,-12),(16,-15),(19,4),(23,9),(34,0)],'pitch':[(0,0),(14,-5),(19,10),(24,12),(34,0)],
         'shift':[(0,(0,0)),(14,(-0.03,0.04)),(19,(0.02,-0.06)),(24,(0.02,-0.07)),(34,(0,0))],'drop':[(0,0),(14,-0.01),(20,0.05),(26,0.04),(34,0)],
         'braceL':[(0,0),(9,0.9),(28,0.9),(34,0)],
         'hR':[(0,(0,0,0)),(13,(-0.04,0.08,0.22)),(16,(-0.04,0.10,0.26)),(19,(0.03,-0.16,0.06)),(23,(0.03,-0.14,0.03)),(30,(0,0,0))],'cockR':[(0,0),(13,-35),(16,-40),(19,25),(23,20),(30,0)]}}),
 'Attack_sword_slash':('sword',[('Melee_1H_Attack_Slice_Horizontal',0,33)],1.0,False,'peakR',None,{
   'tl':[(0,0,0),(11,0,5),(14,0,6.2),(17,0,8.5,'lin'),(34,0,27,'out')],
   'pw':{'yaw':[(0,0),(11,10),(14,13),(17,-10),(21,-18),(34,0)],'pitch':[(0,0),(12,-3),(17,8),(22,10),(34,0)],
         'shift':[(0,(0,0)),(12,(-0.04,0.03)),(17,(0.03,-0.05)),(22,(0.03,-0.06)),(34,(0,0))],'drop':[(0,0),(12,-0.01),(18,0.05),(24,0.04),(34,0)],
         'hR':[(0,(0,0,0)),(14,(0,0,0.06)),(17,(-0.06,-0.08,0.02)),(22,(-0.05,-0.05,0)),(34,(0,0,0))]}}),
 'Attack_sword_thrust':('sword',[('Melee_1H_Attack_Stab',0,39)],1.0,False,'peakR',None,{
   'tl':[(0,0,0),(10,0,5),(14,0,8.5),(17,0,11.5,'lin'),(32,0,39,'out')],
   'pw':{'yaw':[(0,0),(10,-10),(14,-14),(17,10),(21,14),(32,0)],'pitch':[(0,0),(13,-4),(17,6),(22,7),(32,0)],
         'shift':[(0,(0,0)),(13,(-0.02,0.06)),(17,(0.02,-0.09)),(22,(0.02,-0.10)),(32,(0,0))],'drop':[(0,0),(13,0.0),(18,0.06),(24,0.05),(32,0)],
         'braceL':[(0,0),(8,0.9),(27,0.9),(32,0)],
         'hR':[(0,(0,0,0)),(14,(0,0.06,0.04)),(17,(0,-0.14,0.12)),(22,(0,-0.12,0.10)),(32,(0,0,0))],'aimR':[(0,0),(13,0.3),(16,1.0),(22,1.0),(30,0)],'aimdir':(0,-1,0.03)}}),
 'Idle_dual':('dual',[('Melee_Unarmed_Idle',0,None)],0.5,True,None,None,{}),
 'Walk_dual':('dual',[('Walking_A',0,None)],0.78,True,None,None,{}),
 'Run_dual':('dual',[('Running_A',0,None)],1.0,True,None,None,{}),
 'Attack_dual':('dual',[('Melee_1H_Attack_Chop',0,None),('Melee_1H_Attack_Chop',0,None,'M')],1.0,False,'peaks2',None,{
   'tl':[(0,0,0),(8,0,11),(10,0,13),(13,0,16,'lin'),(16,0,18,'out'),(20,1,9),(22,1,12),(24,1,13),(27,1,16,'lin'),(38,1,26,'out')],
   'hits':[11.5,25.5],
   'pw':{'yaw':[(0,0),(8,-12),(10,-15),(13,6),(16,14),(22,16),(24,18),(27,-6),(30,-14),(38,0)],
         'pitch':[(0,0),(9,-4),(13,10),(17,5),(23,-2),(27,10),(31,12),(38,0)],
         'shift':[(0,(0,0)),(9,(-0.03,0.03)),(13,(0.02,-0.05)),(18,(0.0,0.0)),(23,(0.03,0.03)),(27,(-0.02,-0.05)),(31,(-0.02,-0.06)),(38,(0,0))],
         'drop':[(0,0),(9,-0.01),(14,0.04),(19,0.01),(23,-0.01),(28,0.05),(33,0.03),(38,0)],
         'braceL':[(0,0),(5,0.9),(15,0.9),(19,0)],'braceR':[(15,0),(19,0.9),(33,0.9),(38,0)]}}),
 'Attack_dual_flurry':('dual',[('Melee_1H_Attack_Slice_Horizontal',0,33),('Melee_1H_Attack_Slice_Horizontal',0,33,'M'),('Melee_1H_Attack_Chop',0,None),('Melee_1H_Attack_Chop',0,None,'M')],1.0,False,'peaks4',None,{
   'tl':[(0,0,0),(7,0,5),(9,0,6.2),(12,0,8.5,'lin'),(14,0,9.5,'out'),(17,1,4),(19,1,6.2),(22,1,8.5,'lin'),(24,1,9.5,'out'),
         (28,2,11),(30,2,13),(33,2,16,'lin'),(35,2,17,'out'),(39,3,11),(41,3,13),(44,3,16,'lin'),(54,3,26,'out')],
   'hits':[10,20,31.5,42.5],
   'pw':{'yaw':[(0,0),(7,12),(9,14),(12,-8),(14,-12),(17,-16),(19,-16),(22,8),(24,12),(28,-10),(30,-14),(33,8),(35,10),(39,14),(41,15),(44,-8),(47,-12),(54,0)],
         'pitch':[(0,0),(8,-2),(12,8),(16,0),(22,8),(26,0),(29,-3),(33,10),(37,2),(40,-3),(44,12),(48,12),(54,0)],
         'shift':[(0,(0,0)),(8,(-0.03,0.02)),(12,(0.02,-0.04)),(18,(0.03,0.02)),(22,(-0.02,-0.04)),(29,(-0.03,0.02)),(33,(0.02,-0.05)),(40,(0.03,0.02)),(44,(-0.02,-0.06)),(48,(-0.02,-0.06)),(54,(0,0))],
         'drop':[(0,0),(12,0.03),(17,0.0),(22,0.03),(28,0.0),(33,0.04),(39,0.0),(44,0.05),(48,0.04),(54,0)],
         'braceL':[(0,0),(4,0.7),(13,0.7),(16,0),(25,0),(28,0.8),(36,0.8),(39,0)],'braceR':[(12,0),(15,0.7),(24,0.7),(27,0),(36,0),(39,0.8),(50,0.8),(54,0)]}}),
 'Idle_bow':('bow',[('Ranged_Bow_Idle',0,None)],0.6,True,None,None,{}),
 'Walk_bow':('bow',[('Walking_A',0,None)],0.78,True,None,None,{'arms':('Ranged_Bow_Idle',('upperarm.l','lowerarm.l','wrist.l','hand.l','handslot.l'))}),
 'Run_bow':('bow',[('Running_HoldingBow',0,None)],1.0,True,None,None,{}),
 'Attack_bow':('bow',[('Ranged_Bow_Draw',6,None),('Ranged_Bow_Release',0,None)],1.8,False,'bow',None,{'bow':(4,36.5,0.27,0.77)}),
 'Attack_bow_multishot':('bow',[('Ranged_Bow_Draw',6,None),('Ranged_Bow_Release',0,None)],1.8,False,'bow',None,{'bow':(4,36.5,0.27,0.77),'cant':-55}),
 'Idle_magic':('magic',[('Melee_2H_Idle',0,None)],0.5,True,None,None,{'two':True}),
 'Walk_magic':('magic',[('Walking_A',0,None)],0.78,True,None,None,{}),
 'Run_magic':('magic',[('Running_A',0,None)],1.0,True,None,None,{}),
 'Cast_magic':('magic',[('Ranged_Magic_Spellcasting',0,None),('Ranged_Magic_Shoot',0,None)],1.3,False,0.47,None,{'pw':{
   'yaw':[(0,0),(12,10),(18,-8),(26,-6),(38,0)],'pitch':[(0,0),(12,-4),(18,10),(26,9),(38,0)],
   'shift':[(0,(0,0)),(12,(0,0.03)),(18,(0.01,-0.05)),(28,(0.01,-0.04)),(38,(0,0))],'drop':[(0,0),(18,0.03),(28,0.02),(38,0)],
   'pR':[(0,(-0.40,-0.38,1.32),1),(8,(-0.40,-0.38,1.38),1),(18,(-0.38,-0.44,1.44),1),(30,(-0.40,-0.40,1.38),1),(38,(-0.40,-0.38,1.32),1)],
   'aimR':[(0,1)],'aimdir':(0,-0.1,1),
   'pL':[(0,(0.32,-0.48,1.28),1),(8,(0.31,-0.46,1.32),1),(13,(0.30,-0.42,1.36),1),(17,(0.28,-0.64,1.46),1),(26,(0.29,-0.60,1.44),1),(38,(0.32,-0.48,1.28),1)]}}),
 'Attack_magic_bash':('magic',[('Melee_2H_Attack_Chop',0,None)],1.35,False,'peakR',None,{'two':True,'wmR':0.24}),
 'Channel_magic':('magic',[('Ranged_Magic_Spellcasting',0,None)],0.5,True,None,None,{'pw':{
   'pitch':[(0,5)],
   'pR':[(0,(-0.36,-0.30,1.36),1)],'aimR':[(0,1)],'aimdir':(0,-0.25,1),
   'pL':[(0,(0.34,-0.56,1.42),1)]}}),
 'Idle_necro':('necro',[('Idle_A',0,None)],0.5,True,None,None,{}),
 'Walk_necro':('necro',[('Walking_A',0,None)],0.78,True,None,None,{}),
 'Run_necro':('necro',[('Running_A',0,None)],1.0,True,None,None,{}),
 'Cast_necro':('necro',[('Ranged_Magic_Raise',0,None)],1.5,False,0.33,None,{}),
 'Summon_necro':('necro',[('Ranged_Magic_Summon',0,None)],2.4,False,0.67,None,{}),
}
ABD_DEFAULT=4.0   # was 14: the old outward spread flared the hanging arms
# ---------- orc data ----------
B=rig.data.bones; PB=rig.pose.bones
def depth(b):
    d=0
    while b.parent: b=b.parent; d+=1
    return d
ORDER=sorted([b.name for b in B],key=lambda n:depth(B[n]))
REST={n:B[n].matrix_local.copy() for n in ORDER}
RR={n:REST[n].to_3x3() for n in ORDER}
MAP={'pelvis':'hips','spine1':'spine','chest':'chest','head':'head','upperarm_L':'upperarm.l','forearm_L':'lowerarm.l','hand_L':'hand.l',
     'upperarm_R':'upperarm.r','forearm_R':'lowerarm.r','hand_R':'hand.r','thigh_L':'upperleg.l','shin_L':'lowerleg.l','foot_L':'foot.l','toe_L':'toes.l',
     'thigh_R':'upperleg.r','shin_R':'lowerleg.r','foot_R':'foot.r','toe_R':'toes.r'}
BLEND={'spine2':('spine','chest'),'neck':('chest','head')}
ALIGN={'upperarm_L','forearm_L','hand_L','upperarm_R','forearm_R','hand_R'}
SW=SRC.matrix_world.to_3x3()
SRT={b.name:(SW@b.matrix_local.to_3x3()).normalized() for b in SRC.data.bones}
SRTq={k:v.to_quaternion() for k,v in SRT.items()}
RMIN={}
for n in ORDER:
    if n in ALIGN:
        od=RR[n].col[1].normalized(); sd=SRT[MAP[n]].col[1].normalized()
        RMIN[n]=od.rotation_difference(sd).to_matrix()
    else: RMIN[n]=Matrix.Identity(3)
def frame_cols(x,y):
    x=x-y*x.dot(y); x.normalize(); z=x.cross(y); return Matrix((x,y,z)).transposed()
FL={'R':V((0.74,-0.62,0.26)).normalized(),'L':V((-0.74,-0.62,0.26)).normalized()}
def frame_from(d,f,side):
    a1=V((0,1,0)); a2=FL[side]-a1*FL[side].dot(a1); a2.normalize(); a3=a1.cross(a2)
    b1=d.normalized(); b2=f-b1*f.dot(b1); b2.normalize(); b3=b1.cross(b2)
    A=Matrix((a1,a2,a3)).transposed(); Bm=Matrix((b1,b2,b3)).transposed(); return Bm@A.transposed()
FWD=V((0,-1,0))
def K_T(side,kind):
    F=V((-1,0,0)) if side=='R' else V((1,0,0))   # elbow->hand at source T-pose
    if kind=='bow':
        X=-F; Y=FWD.copy(); Z=X.cross(Y); return Matrix((X,Y,Z)).transposed()
    d=(FWD*0.78-F*0.62).normalized(); return frame_from(d,F,side)
def sock_off(Rh,side):
    h='hand_'+side; s=h+'_socket'
    return (Rh.to_4x4()@REST[h].inverted()@REST[s]).translation
RELL=(REST['hand_L'].inverted()@REST['hand_L_socket']).to_3x3()
RY180=Matrix.Rotation(math.pi,3,'Y')
# torso volume (rest space) from torso-weighted body verts, sliced every 4 cm
TB={'pelvis','spine1','spine2','chest','neck','head'}
SL={}
for body in [o for o in bpy.data.objects if o.type=='MESH' and (o.name=='Orc_Body' or o.name.startswith('Body_Under_') or o.name in ('Armor_Chest','Armor_Belt','Armor_Helm')) and 'Glove' not in o.name and 'Boot' not in o.name]:
    gi={g.index:g.name for g in body.vertex_groups}
    for v in body.data.vertices:
        if not v.groups: continue
        g=max(v.groups,key=lambda g:g.weight)
        if gi.get(g.group) not in TB: continue
        p=body.matrix_world@v.co; k=int(p.z/0.04)
        s=SL.setdefault(k,[0,9,-9]); s[0]=max(s[0],abs(p.x)); s[1]=min(s[1],p.y); s[2]=max(s[2],p.y)
ZK=sorted(SL); print('TORSO slices z',ZK[0]*0.04,ZK[-1]*0.04)
def torso_push(p_rest,m):
    k=int(p_rest.z/0.04)
    if k not in SL: return None
    rx,yf,yb=SL[k]; cy=(yf+yb)/2; ry=(yb-yf)/2
    ax=rx+m; ay=ry+m; dx=p_rest.x/ax; dy=(p_rest.y-cy)/ay; d=math.hypot(dx,dy)
    if d>=1: return None
    if d<1e-4: dx,dy,d=(1.0 if p_rest.x>=0 else -1.0),0.0,1.0
    return V((dx/d*ax,cy+dy/d*ay,p_rest.z))
# ---------- pose assembly ----------
def assemble(R,pel_loc):
    P={}
    for n in ORDER:
        b=B[n]
        if b.parent: ch=P[b.parent.name]@REST[b.parent.name].inverted()@REST[n]
        else: ch=REST[n].copy()
        head=pel_loc if n=='pelvis' else ch.translation
        M=Matrix.Translation(head)@R[n].to_4x4(); P[n]=M
    return P
def ik2(S,W,Epole,l1,l2):
    d=(W-S).length; d=max(abs(l1-l2)+1e-3,min(l1+l2-1e-3,d)); u=(W-S).normalized()
    a=(l1*l1-l2*l2+d*d)/(2*d); h=math.sqrt(max(0,l1*l1-a*a))
    v=(Epole-S); v=v-u*v.dot(u)
    if v.length<1e-5: v=V((0,0,-1))-u*u.z
    v.normalize(); E=S+u*a+v*h; W2=S+u*d; return E,W2
def rot_to(Rm,newdir):
    return Rm.col[1].normalized().rotation_difference(newdir.normalized()).to_matrix()@Rm
LEN={n:B[n].length for n in ORDER}
_YD={'pelvis':0.35,'spine1':0.2,'spine2':0.2,'chest':0.25}; _PD={'spine1':0.3,'spine2':0.35,'chest':0.35}
TWF={}
for _n in ORDER:
    _c=[]; _b=B[_n]
    while _b: _c.append(_b.name); _b=_b.parent
    _f=sum(_YD.get(a,0) for a in _c); _g=sum(_PD.get(a,0) for a in _c)
    if any(k in _n for k in ('thigh','shin','foot','toe')) or _n=='root': _f=_g=0.0
    if _n=='neck': _f*=0.75
    if _n=='head': _f*=0.5; _g*=0.6
    TWF[_n]=(_f,_g)
BRACE=(0.30,-0.50,1.30)   # boxer guard: fist in front of the chest, elbow down
# ---------- source sampling ----------
def src_world():
    return {pb.name:(SRC.matrix_world@pb.matrix) for pb in SRC.pose.bones}
def sample(segs,u):
    """u in [0,total) source-frame time over concatenated segments"""
    for sg in segs:
        act,f0,f1=sg[:3]; L=f1-f0
        if u<=L or sg is segs[-1]:
            SRC.animation_data.action=act; f=f0+min(u,L); sc.frame_set(int(f),subframe=f-int(f)); return
        u-=L
# ---------- power layer helpers (timeline warp, mirrored source, twist distribution) ----------
def kv(keys,i):
    if not keys: return 0.0
    if i<=keys[0][0]: return keys[0][1]
    for (a,va),(b,vb) in zip(keys,keys[1:]):
        if i<=b:
            t=(i-a)/(b-a); t=t*t*(3-2*t); return va+(vb-va)*t
    return keys[-1][1]
def eas(t,k):
    if k=='lin': return t
    if k=='out': return 1-(1-t)**2
    if k=='in': return t*t
    return t*t*(3-2*t)
def MIRN(b):
    if b.endswith('.l'): return b[:-2]+'.r'
    if b.endswith('.r'): return b[:-2]+'.l'
    return b
SMIR=Matrix.Diagonal((-1,1,1))
def seg_world(sg,f):
    act,f0,f1,mir=sg; SRC.animation_data.action=act; f=max(f0,min(f1,f)); sc.frame_set(int(f),subframe=f-int(f)); W=src_world()
    if not mir: return W
    out={}
    for b in W:
        mb=MIRN(b)
        if mb not in W: mb=b
        Dm=W[mb].to_3x3().normalized()@SRT[mb].transposed(); Db=SMIR@Dm@SMIR
        pos=W[mb].translation.copy(); pos.x=-pos.x
        out[b]=Matrix.Translation(pos)@(Db@SRT[b]).to_4x4()
    return out
def blendW(Wa,Wb,w):
    out={}
    for b in Wa:
        qa=(Wa[b].to_3x3().normalized()@SRT[b].transposed()).to_quaternion(); qb=(Wb[b].to_3x3().normalized()@SRT[b].transposed()).to_quaternion()
        Db=qa.slerp(qb,w).to_matrix(); pos=Wa[b].translation.lerp(Wb[b].translation,w)
        out[b]=Matrix.Translation(pos)@(Db@SRT[b]).to_4x4()
    return out
def tl_world(segs,tl,i):
    k0,k1=tl[0],tl[1]
    for a_,b_ in zip(tl,tl[1:]):
        k0,k1=a_,b_
        if i<=b_[0]: break
    t=max(0.0,min(1.0,(i-k0[0])/max(1e-6,(k1[0]-k0[0])))); e=eas(t,k1[3] if len(k1)>3 else 'ease')
    # timeline source frames are written in the pack's native 24 fps; the import here runs at 30 fps
    s0=k0[2]*TLS; s1=k1[2]*TLS
    if k0[1]==k1[1]: return seg_world(segs[k0[1]],s0+(s1-s0)*e)
    return blendW(seg_world(segs[k0[1]],s0),seg_world(segs[k1[1]],s1),e)
TLS=1.25
hipsT=SRC.matrix_world@SRC.data.bones['hips'].head_local
LEGR=(LEN['thigh_L']+LEN['shin_L'])/((SRC.data.bones['upperleg.l'].head_local-SRC.data.bones['lowerleg.l'].head_local).length+(SRC.data.bones['lowerleg.l'].head_local-SRC.data.bones['foot.l'].head_local).length)
FOOTZ=min(REST['foot_L'].translation.z,REST['foot_R'].translation.z); TOEZ=REST['toe_L'].translation.z
print('LEGR',round(LEGR,2))
BOW_BR=0.17; BOW_DRAW=0.50
def _kbow():
    # bow orientation from the pack's aiming pose: limb straight up, string side toward the archer
    SRC.animation_data.action=SA('Ranged_Bow_Aiming_Idle'); sc.frame_set(1); W=src_world()
    Dh=W['hand.l'].to_3x3().normalized()@SRT['hand.l'].transposed()
    hl=W['hand.l'].translation; sh=W['upperarm.l'].translation
    X=(sh-hl); X.z=0; X.normalize(); Y=V((0,0,1)); Z=X.cross(Y)
    return Dh.transposed()@Matrix((X,Y,Z)).transposed()
KBOW=_kbow()
WLEN={'sword':0.95,'dual':0.42,'necro':0.42}
STYLE_W={'sword':('melee',None),'dual':('melee','melee'),'bow':(None,'bow'),'magic':('melee',None),'necro':('melee',None)}
# ---------- arm anatomy pass ----------
def _sm(a,b,x):
    t=max(0.0,min(1.0,(x-a)/(b-a))); return t*t*(3-2*t)
def build(name,spec):
    style,segs0,speed,loop,imp,imps,opt=spec
    segs=[]
    for sg in segs0:
        sn,f0,f1=sg[:3]
        a=SA(sn); e=int(round(a.frame_range[1])) if f1 is None else f1; segs.append((a,f0,e,len(sg)>3 and sg[3]=='M'))
    total=sum(sg[2]-sg[1] for sg in segs)
    n=max(2,int(round(total/speed)))
    if 'tl' in opt: n=opt['tl'][-1][0]
    PWR=opt.get('pw'); GZ=None; FOOT0=None
    abd=opt.get('abd',14.0 if style=='bow' else ABD_DEFAULT)
    wr,wl=STYLE_W[style]
    KR=K_T('R',wr or 'melee'); KL=K_T('L',wl or 'melee')
    if wl=='bow': KL=KBOW
    frames=[]; hipxy=[]; spd=[]; prevR=None; drawk=[]
    for i in range(n+1):
        u=(i/n)*total if not loop else (i%n)/n*total
        if 'tl' in opt: W=tl_world(segs,opt['tl'],i)
        else: sample(segs,u); W=src_world()
        if 'arms' in opt:
            aa=SA(opt['arms'][0]); al=aa.frame_range[1]; SRC.animation_data.action=aa; fa=(i/n)*al; sc.frame_set(int(fa),subframe=fa-int(fa))
            W2=src_world()
            # keep the walk's chest motion but put the arm in the pack's bow-holding pose relative to the chest
            ch2=W2['chest'].to_3x3().normalized(); ch1=W['chest'].to_3x3().normalized()
            for bn in opt['arms'][1]:
                rel=ch1@ch2.transposed()
                W[bn]=Matrix.Translation(W[bn].translation)@(rel@W2[bn].to_3x3().normalized()).to_4x4()
        D={k:(W[k].to_3x3().normalized()@SRT[k].transposed()) for k in W}
        Dq={k:v.to_quaternion() for k,v in D.items()}
        R={}
        for nb in ORDER:
            if nb in MAP: R[nb]=D[MAP[nb]]@RMIN[nb]@RR[nb]
            elif nb in BLEND:
                a,b=BLEND[nb]; R[nb]=Dq[a].slerp(Dq[b],0.5).to_matrix()@RR[nb]
            elif nb.startswith('clavicle'): R[nb]=D['chest']@RR[nb]
            elif nb=='hand_R_socket': R[nb]=D['hand.r']@KR
            elif nb=='hand_L_socket': R[nb]=D['hand.l']@KL
            else: R[nb]=RR[nb].copy()
        hp=W['hips'].translation
        pel=REST['pelvis'].translation+V((hp.x-hipsT.x,hp.y-hipsT.y,hp.z-hipsT.z))*LEGR
        # abduction: rotate upper arms away from the body around the shoulder
        P=assemble(R,pel)
        for s_ in 'LR':
            ua='upperarm_'+s_; out=(D['chest']@V((1 if s_=='L' else -1,0,0))).normalized()
            d=R[ua].col[1].normalized(); ax=d.cross(out)
            hang=max(0.0,min(1.0,-d.z*1.3))  # only spread arms that hang down; raised/forward arms keep the pack pose
            if ax.length>1e-4: R[ua]=Matrix.Rotation(math.radians(abd*hang),3,ax.normalized())@R[ua]
        P=assemble(R,pel)
        if PWR is not None:
            if GZ is None:
                fz=min(P['foot_L'].translation.z,P['foot_R'].translation.z); GZ=FOOTZ-fz
            pel=pel+V((0,0,GZ)); P=assemble(R,pel)
            if FOOT0 is None: FOOT0={s_:(P['foot_'+s_].translation.copy(),R['foot_'+s_].copy(),R['toe_'+s_].copy()) for s_ in 'LR'}
            yw=kv(PWR.get('yaw',[]),i); pt=kv(PWR.get('pitch',[]),i); dz=kv(PWR.get('drop',[]),i)
            shx=kv([(k[0],k[1][0]) for k in PWR.get('shift',[])],i); shy=kv([(k[0],k[1][1]) for k in PWR.get('shift',[])],i)
            for nb in ORDER:
                f,g=TWF[nb]
                if f or g: R[nb]=Matrix.Rotation(math.radians(yw*f),3,'Z')@Matrix.Rotation(math.radians(pt*g),3,'X')@R[nb]
            for s_ in 'LR':
                ck=kv(PWR.get('cock'+s_,[]),i)
                if ck:
                    ax_=R['chest'].col[0].normalized(); Rc=Matrix.Rotation(math.radians(ck),3,ax_)
                    R['hand_'+s_]=Rc@R['hand_'+s_]; R['hand_%s_socket'%s_]=Rc@R['hand_%s_socket'%s_]
            aw=kv(PWR.get('aimR',[]),i)
            if aw>0:
                d_=Matrix.Rotation(math.radians(yw),3,'Z')@V(PWR['aimdir']).normalized()
                q_=R['hand_R_socket'].col[1].normalized().rotation_difference(d_); q_=Quaternion().slerp(q_,aw); Rq=q_.to_matrix()
                R['hand_R']=Rq@R['hand_R']; R['hand_R_socket']=Rq@R['hand_R_socket']
            pel=pel+V((shx,shy,-dz)); P=assemble(R,pel)
            fwd=Matrix.Rotation(math.radians(yw*0.35),3,'Z')@V((0,-1,0))
            for s_ in 'LR':
                S=P['thigh_'+s_].translation; T,RF,RT=FOOT0[s_]; K=P['shin_'+s_].translation+fwd*0.25
                Ek,Wk=ik2(S,T,K,LEN['thigh_'+s_],LEN['shin_'+s_])
                R['thigh_'+s_]=rot_to(R['thigh_'+s_],Ek-S); R['shin_'+s_]=rot_to(R['shin_'+s_],Wk-Ek)
                R['foot_'+s_]=RF.copy(); R['toe_'+s_]=RT.copy()
            P=assemble(R,pel)
        # torso-aware arm IK
        def PW(pt,m):
            # push a world point out of the measured torso/head volume, using the bone that carries that height
            Qb=P['spine2']@REST['spine2'].inverted(); r=Qb.inverted()@pt
            bn='head' if r.z>1.62 else ('chest' if r.z>1.36 else ('spine2' if r.z>1.1 else 'pelvis'))
            Qb=P[bn]@REST[bn].inverted(); r=Qb.inverted()@pt; pr=torso_push(r,m)
            return None if pr is None else Qb.to_3x3()@(pr-r)
        tgt={}
        if 'cant' in opt:
            a0_,a1_=opt['bow'][0],opt['bow'][1]
            cw=max(0.0,min(1.0,(u-a0_)/10.0))*max(0.0,min(1.0,1-(u-a1_)/12.0)); cw=cw*cw*(3-2*cw)
            fa=R['forearm_L'].col[1].normalized(); Rc=Matrix.Rotation(math.radians(opt['cant']*cw),3,fa)
            R['hand_L']=Rc@R['hand_L']; R['hand_L_socket']=Rc@R['hand_L_socket']; P=assemble(R,pel)
        for s_ in 'LR':
            S=P['upperarm_'+s_].translation; E=P['forearm_'+s_].translation; Wp=P['hand_'+s_].translation
            tgt[s_]=[S,E,Wp]
        if PWR is not None:
            Qc=P['chest']@REST['chest'].inverted()
            for s_ in 'LR':
                bw=kv(PWR.get('brace'+s_,[]),i)
                if bw>0:
                    sd=1 if s_=='L' else -1; bt=Qc@V((sd*BRACE[0],BRACE[1],BRACE[2]))
                    tgt[s_][2]=tgt[s_][2].lerp(bt,bw)
                pk=PWR.get('p'+s_)
                if pk:
                    pw_=kv([(k[0],k[2]) for k in pk],i)
                    if pw_>0:
                        pt_=V(tuple(kv([(k[0],k[1][j]) for k in pk],i) for j in range(3)))
                        tgt[s_][2]=tgt[s_][2].lerp(Qc@pt_,pw_)
                hk=PWR.get('h'+s_)
                if hk:
                    o_=V((kv([(k[0],k[1][0]) for k in hk],i),kv([(k[0],k[1][1]) for k in hk],i),kv([(k[0],k[1][2]) for k in hk],i)))
                    tgt[s_][2]=tgt[s_][2]+Qc.to_3x3()@o_
        for s_,key in (('R','wmR'),('L','wmL')):
            if key in opt:
                dlt=PW(tgt[s_][2],opt[key])
                if dlt is not None:
                    tgt[s_][2]=tgt[s_][2]+dlt; P['hand_%s_socket'%s_]=Matrix.Translation(dlt)@P['hand_%s_socket'%s_]
        if opt.get('two'):
            SR=P['hand_R_socket']; ax=SR.to_3x3().col[1]
            pl=P['hand_L'].translation; gl=(pl-SR.translation).dot(ax); gl=max(-0.45,min(0.45,gl))
            if abs(gl)<0.26: gl=0.30 if gl>=0 else -0.30
            R['hand_L']=(SR.to_3x3()@RY180)@RELL.inverted(); R['hand_L_socket']=SR.to_3x3()@RY180
            # keep the whole staff (both fists and the shaft between them) off his chest
            sh=V()
            for it in range(5):
                worst=None
                for pt in (SR.translation+sh, SR.translation+sh+ax*gl, SR.translation+sh+ax*gl*0.5, SR.translation+sh+ax*gl*1.6):
                    d=PW(pt,0.14)
                    if d is not None and (worst is None or d.length>worst.length): worst=d
                if worst is None: break
                sh=sh+worst*1.1
            tgt['R'][2]=tgt['R'][2]+sh; P['hand_R_socket']=Matrix.Translation(sh)@P['hand_R_socket']
            tgt['L'][2]=SR.translation+sh+ax*gl-sock_off(R['hand_L'],'L')
        dk=None
        if 'bow' in opt:
            a0,a1,dmin,dmax=opt['bow']; fsrc=u
            # bow hand kept a fist's width in front of the chest
            dlt=PW(tgt['L'][2],0.22)
            if dlt is not None: tgt['L'][2]=tgt['L'][2]+dlt; P['hand_L_socket']=Matrix.Translation(dlt)@P['hand_L_socket']
            if a0<=fsrc<=a1+0.01:
                dsrc=(W['handslot.r'].translation-W['handslot.l'].translation).length
                dk=max(0.0,min(1.0,(dsrc-dmin)/(dmax-dmin)))
                Lf=P['hand_L_socket']; sp=Lf@V((BOW_BR+BOW_DRAW*dk,0,0))
                tgt['R'][2]=sp-sock_off(R['hand_R'],'R')
            else: dk=0.0
        drawk.append(dk)
        for s_ in 'LR':
            S,E,Wp=tgt[s_]; side=1 if s_=='L' else -1
            locked=('wm'+s_) in opt or (s_=='L' and opt.get('two')) or (s_=='R' and dk is not None and dk>0) or (s_=='L' and 'bow' in opt)
            for it in range(3):
                pe=PW(E,0.13)
                if pe is not None: E=E+pe
                pw=PW(Wp,0.10)
                if pw is not None and not locked: Wp=Wp+pw
                pm=PW((E+Wp)/2,0.12)
                if pm is not None: E=E+pm*1.5
            wl_=WLEN.get(style) if (s_=='R' or style=='dual') else None
            if wl_ and not locked:
                Ps=P['hand_%s_socket'%s_]; dt=Wp-tgt[s_][2]
                for it in range(5):
                    worst=None
                    for fr in (0.3,0.55,0.8,1.0):
                        dd=PW((Ps@V((0,wl_*fr,0)))+dt,0.06)
                        if dd is not None and (worst is None or dd.length>worst.length): worst=dd
                    if worst is None: break
                    dt=dt+worst*1.15
                Wp=tgt[s_][2]+dt
                if dt.length>0.005: DBG.append((i,s_,round(dt.length,3)))
            E=E+(D['chest']@V((side*0.06,0.03,0)))
            En,Wn=ik2(S,Wp,E,LEN['upperarm_'+s_],LEN['forearm_'+s_])
            R['upperarm_'+s_]=rot_to(R['upperarm_'+s_],En-S); R['forearm_'+s_]=rot_to(R['forearm_'+s_],Wn-En)
        P=assemble(R,pel)   # the arm IK above only updated R
        # ---- arm anatomy pass: natural hang / guard, elbow pole back+down, abduction and wrist limits ----
        Qc=P['chest']@REST['chest'].inverted(); Qc3=Qc.to_3x3(); Qi3=Qc3.inverted()
        twohand=bool(opt.get('two'))
        for s_ in 'LR':
            sd=1 if s_=='L' else -1
            if style=='bow' and s_=='L': continue          # bow arm extended toward the target on purpose
            holds=(s_=='R') or style=='dual'
            if twohand and s_=='L': continue
            S=P['upperarm_'+s_].translation; E=P['forearm_'+s_].translation; Wp=P['hand_'+s_].translation
            l1=LEN['upperarm_'+s_]; l2=LEN['forearm_'+s_]
            Sc=Qi3@(S-Qc.translation); Ec=Qi3@(E-Qc.translation); Wc=Qi3@(Wp-Qc.translation)
            bw=kv(PWR.get('brace'+s_,[]),i) if PWR is not None else 0.0
            # relaxed: free arm (no weapon in it, or weapon hanging) whose hand hangs below the elbow; never during guard
            free = not holds or True
            loco=name.startswith(('Idle_','Walk_','Run_'))
            low=(_sm(1.08,0.92,Wc.z) if (holds and not loco) else _sm(1.62,1.46,Wc.z))*(1-bw)
            if PWR is not None and PWR.get('p'+s_): low=0.0
            if low>0.001:
                # keep a little of the source forward/back swing
                uy=max(-0.35,min(0.35,(Ec.y-Sc.y)/l1))*0.7
                sw=math.sin(math.radians(20))
                d=V((sd*sw,uy,-math.sqrt(max(0.05,1-sw*sw-uy*uy)))).normalized()
                Eh=Sc+d*l1
                fy=max(-0.45,min(0.15,(Wc.y-Ec.y)/l2))*0.8-0.12
                fh=V((sd*0.05,fy,-1)).normalized()
                Wh=Eh+fh*l2
                Ec=Ec.lerp(Eh,low); Wc=Wc.lerp(Wh,low)
            E2=Qc.translation+Qc3@Ec; W2=Qc.translation+Qc3@Wc
            pole=E2+Qc3@V((sd*0.12,0.60,-0.70))
            En,Wn=ik2(S,W2,pole,l1,l2)
            R['upperarm_'+s_]=rot_to(R['upperarm_'+s_],En-S); R['forearm_'+s_]=rot_to(R['forearm_'+s_],Wn-En)
            # abduction limit: upper arm no more than ~35 deg out sideways unless it is raised or reaching forward
            uc=Qi3@(En-S); wc=Qi3@(Wn-S)
            lat=sd*uc.x; hz=math.hypot(uc.y,uc.z)
            abdn=math.degrees(math.atan2(lat,hz))
            raised=En.z>S.z-0.05*l1
            fwd=(-wc.y)>0.30*l1 and wc.z>-0.55*l1 and (-wc.y)>abs(wc.x)*0.8
            if lat>0 and abdn>36 and not raised and not fwd:
                new=uc.copy(); new.x=sd*math.tan(math.radians(34))*hz
                En=S+Qc3@(new.normalized()*l1)
                R['upperarm_'+s_]=rot_to(R['upperarm_'+s_],En-S); R['forearm_'+s_]=rot_to(R['forearm_'+s_],Wn-En)
            # hand orientation
            h='hand_'+s_; so=h+'_socket'
            Rh0=R[h].copy(); Rs0=R[so].copy()
            fd=(Wn-En).normalized()
            if low>0.001:
                hd=(fd+Qc3@V((0,-0.05,0))).normalized()
                Rn=rot_to(Rh0,hd)
                R[h]=(Rh0.to_quaternion().slerp(Rn.to_quaternion(),low)).to_matrix()
                R[so]=(Rs0.to_quaternion().slerp((Rn@Rh0.transposed()@Rs0).to_quaternion(),low)).to_matrix()
            # wrist limit 30 deg for free hands (hands holding nothing, or relaxed)
            if (not holds) or low>0.5 or bw>0.5:
                hv=R[h].col[1].normalized(); ang=math.degrees(fd.angle(hv))
                lim=30.0
                if ang>lim:
                    q=fd.rotation_difference(hv); q=Quaternion().slerp(q,lim/ang)  # rotation from fd toward hv by the excess
                    tgt=(q@fd).normalized()
                    Rn=rot_to(R[h],tgt); Dq=Rn@R[h].transposed()
                    R[so]=Dq@R[so]; R[h]=Rn
        P=assemble(R,pel)
        # ---- clearance pass: hanging gloves out of the thighs; off-hand daggers turned to point forward ----
        Qc=P['chest']@REST['chest'].inverted(); Qc3=Qc.to_3x3(); Qi3=Qc3.inverted()
        Qp=P['pelvis']@REST['pelvis'].inverted(); Qp3=Qp.to_3x3()
        for s_ in 'LR':
            sd=1 if s_=='L' else -1
            if style=='bow' and s_=='L': continue
            if opt.get('two') and s_=='L': continue
            holds=(s_=='R') or style=='dual'
            h='hand_'+s_; so=h+'_socket'
            S=P['upperarm_'+s_].translation; E=P['forearm_'+s_].translation; Wp=P[h].translation
            wp=Qp.inverted()@Wp
            if wp.z<1.00 and sd*wp.x<0.64:
                dl=V((sd*0.64-wp.x,0,0))
                if wp.y>-0.16: dl.y=-0.16-wp.y
                W2=Wp+Qp3@dl
                pole=E+Qc3@V((sd*0.12,0.60,-0.70))
                En,Wn=ik2(S,W2,pole,LEN['upperarm_'+s_],LEN['forearm_'+s_])
                R['upperarm_'+s_]=rot_to(R['upperarm_'+s_],En-S); R['forearm_'+s_]=rot_to(R['forearm_'+s_],Wn-En)
            if holds and style=='dual' and PWR is not None:
                bw=kv(PWR.get('brace'+s_,[]),i)
                if bw>0.05:
                    bd=(Qi3@P[so].col[1].to_3d()).normalized()
                    want=V((sd*0.25,-0.80,0.35)).normalized()
                    if bd.dot(want)<0.80:
                        k=min(1.0,bw/0.6)
                        tgt=bd.lerp(want,k).normalized()
                        Rn=rot_to(R[so],Qc3@tgt); Dq=Rn@R[so].transposed()
                        R[so]=Dq@R[so]; R[h]=Dq@R[h]
        P=assemble(R,pel)
        # weapon re-clearance: the anatomy pass can move a blade back toward the chest, push the hand out again
        for s_ in 'LR':
            sd=1 if s_=='L' else -1
            wl_=WLEN.get(style) if (s_=='R' or style=='dual') else None
            if not wl_: continue
            if ('wm'+s_) in opt or (s_=='L' and opt.get('two')): continue
            Wp=P['hand_'+s_].translation; S=P['upperarm_'+s_].translation; E=P['forearm_'+s_].translation
            Ps=P['hand_%s_socket'%s_]; dt=V()
            for it in range(6):
                worst=None
                for fr in (0.3,0.55,0.8,1.0):
                    dd=PW((Ps@V((0,wl_*fr,0)))+dt,0.08)
                    if dd is not None and (worst is None or dd.length>worst.length): worst=dd
                if worst is None: break
                dt=dt+worst*1.15
            # blade held across the front of the chest: keep it a hand's width in front of the chest/belly front
            Qb=P['spine2']@REST['spine2'].inverted(); Qi_b=Qb.inverted(); need=0.0
            for fr in (0.3,0.45,0.6,0.75,0.9,1.0):
                r=Qi_b@((Ps@V((0,wl_*fr,0)))+dt); k=int(r.z/0.04)
                if k not in SL: continue
                rx,yf,yb=SL[k]
                if abs(r.x)>rx*0.9: continue
                gap=r.y-(yf-0.12)
                if gap>need: need=gap
            if need>0.003: dt=dt+Qc3@V((0,-need,0))
            if dt.length>0.003:
                W2=Wp+dt
                pole=E+Qc3@V((sd*0.12,0.60,-0.70))
                En,Wn=ik2(S,W2,pole,LEN['upperarm_'+s_],LEN['forearm_'+s_])
                R['upperarm_'+s_]=rot_to(R['upperarm_'+s_],En-S); R['forearm_'+s_]=rot_to(R['forearm_'+s_],Wn-En)
        P=assemble(R,pel)
        # ground: lowest foot head back to rest height
        fz=min(P['foot_L'].translation.z,P['foot_R'].translation.z); tz=min(P['toe_L'].translation.z,P['toe_R'].translation.z)
        dz=max(FOOTZ-fz, TOEZ-tz) if True else 0
        dz=FOOTZ-fz if (fz-FOOTZ)<(tz-TOEZ) else TOEZ-tz
        if PWR is not None: dz=0.0
        pel=pel+V((0,0,dz)); hipxy.append(V((pel.x,pel.y,0)))
        frames.append((R,pel)); spd.append((W['handslot.r'].translation.copy(),W['handslot.l'].translation.copy()))
    # in place
    if loop: mxy=sum(hipxy,V())/len(hipxy); shift=[mxy-REST['pelvis'].translation*V((1,1,0))]*len(frames)
    elif PWR is not None: shift=[hipxy[0]-REST['pelvis'].translation*V((1,1,0))]*len(frames)
    else:
        x0=hipxy[0]-REST['pelvis'].translation*V((1,1,0)); shift=[]
        for i,h in enumerate(hipxy):
            t=i/n; w=1.0 if t<0.75 else max(0.0,1-(t-0.75)/0.25); off=(h-REST['pelvis'].translation*V((1,1,0))-x0)
            shift.append(x0+off*(1-0.5*w))
    # impacts
    vr=[(spd[i+1][0]-spd[i][0]).length for i in range(n)]; vl=[(spd[i+1][1]-spd[i][1]).length for i in range(n)]
    def peaks(v,k,mind):
        idx=sorted(range(len(v)),key=lambda i:-v[i]); out=[]
        for i in idx:
            if all(abs(i-j)>=mind for j in out): out.append(i)
            if len(out)==k: break
        return sorted(round((i+0.5)/n,2) for i in out)
    impacts=None
    if 'hits' in opt:
        impacts=[round(h/n,2) for h in opt['hits']]; impv=impacts[0]
        if len(impacts)==1: impacts=None
    elif imp=='peakR': impv=peaks(vr,1,1)[0]
    elif imp=='peaks2': impacts=peaks([a+b for a,b in zip(vr,vl)],2,max(3,n//6)); impv=impacts[0]
    elif imp=='peaks4': impacts=peaks([a+b for a,b in zip(vr,vl)],4,max(3,n//10)); impv=impacts[0]
    elif imp=='bow':
        rel=max(i for i,d in enumerate(drawk) if d and d>0)+1; impv=round(rel/n,2)
    else: impv=imp
    # write action
    old=bpy.data.actions.get(name)
    if old: bpy.data.actions.remove(old)
    act=bpy.data.actions.new(name); act.use_fake_user=True
    data={}
    prevq={}
    for i,(R,pel) in enumerate(frames):
        pel=pel-shift[i]+V((0,0,0)); P=assemble(R,pel)
        for nb in ORDER:
            b=B[nb]
            ch=(P[b.parent.name]@REST[b.parent.name].inverted()@REST[nb]) if b.parent else REST[nb]
            bas=ch.inverted()@P[nb]
            q=bas.to_quaternion()
            if nb in prevq and q.dot(prevq[nb])<0: q=-q
            prevq[nb]=q
            data.setdefault((nb,'rotation_quaternion'),[]).append(tuple(q))
            if nb in ('pelvis','hand_R_socket','hand_L_socket','root'): data.setdefault((nb,'location'),[]).append(tuple(bas.translation if nb=='pelvis' else (0,0,0)))
    for (nb,prop),vals in data.items():
        for ci in range(len(vals[0])):
            fc=act.fcurves.new('pose.bones["%s"].%s'%(nb,prop),index=ci,action_group=nb)
            fc.keyframe_points.add(len(vals)); co=[]
            for fi,vv in enumerate(vals): co+=[fi,vv[ci]]
            fc.keyframe_points.foreach_set('co',co)
            for kp in fc.keyframe_points: kp.interpolation='LINEAR'
            fc.update()
    if impv is not None: act['impact']=impv
    if impacts: act['impacts']=impacts
    # bow string
    if style=='bow':
        sk=bpy.data.actions.get('SK_'+name)
        if sk: bpy.data.actions.remove(sk)
        sk=bpy.data.actions.new('SK_'+name); sk.use_fake_user=True; sk.id_root='KEY'
        fc=sk.fcurves.new('key_blocks["Draw"].value'); fc.keyframe_points.add(n+1)
        co=[]
        for i,d in enumerate(drawk): co+=[i,(d or 0.0)]
        fc.keyframe_points.foreach_set('co',co)
        for kp in fc.keyframe_points: kp.interpolation='LINEAR'
        fc.update()
    src=' + '.join('%s[%d-%d]%s'%(re.sub(r'\.\d+$','',a.name.split('|')[-1]).replace('_Rig_Medium',''),f0,f1,' mirrored' if _m else '') for a,f0,f1,_m in segs)
    print('DBG',name,DBG[:12],len(DBG)); DBG.clear()
    print('CLIP %-22s %3d frames %.2fs impact %s impacts %s src %s speed %.2f'%(name,n,n/30,impv,impacts,src,speed))
    return {'frames':n,'impact':impv,'impacts':impacts,'src':src,'loop':loop,'style':style}
INFO={}
DBG=[]
for name,spec in C.items():
    if ONLY and name not in ONLY: continue
    INFO[name]=build(name,spec)
# cleanup imported source
for o in new_objs:
    d=o.data; bpy.data.objects.remove(o)
for a in [a for a in bpy.data.actions if a not in before_act and '|' in a.name]: bpy.data.actions.remove(a)
for m in [m for m in bpy.data.meshes if m.users==0]: bpy.data.meshes.remove(m)
for a in [a for a in bpy.data.armatures if a.users==0]: bpy.data.armatures.remove(a)
# NLA tracks on rig for new actions
ad=rig.animation_data_create(); ad.action=None
for name in INFO:
    for t in [t for t in ad.nla_tracks if t.name==name]: ad.nla_tracks.remove(t)
    tr=ad.nla_tracks.new(); tr.name=name; tr.strips.new(name,0,bpy.data.actions[name]); tr.mute=True
# json
jp=OUT+'/orc_warrior_weapons.anim.json'; J=json.load(open(jp))
for name,d in INFO.items():
    e={'duration':round(d['frames']/30,3),'loop':d['loop']}
    if d['impact'] is not None and not d['loop']: e['impact']=d['impact']; e['impactTime']=round(d['impact']*d['frames']/30,3)
    if d['impacts']: e['impacts']=d['impacts']
    if name.startswith(('Cast_','Summon_','Attack_bow')): e['releaseIsImpact']=True
    if name.startswith('Channel_'): e['channel']=True
    e['style']=d['style']; e['source']='KayKit Character Animations (CC0): '+d['src']
    J['clips'][name]=e
J['note']=J.get('note','').split(' Weapon-set clips')[0]+' Weapon-set clips are retargeted from CC0 KayKit Character Animations (see CREDITS.md).'
json.dump(J,open(jp,'w'),indent=2)
json.dump(INFO,open(OUT+'/tmp/retarget_info.json','w'),indent=1)
if SAVE: bpy.ops.wm.save_mainfile()
print('RETARGET DONE',len(INFO))
