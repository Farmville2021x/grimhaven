
# Hand-keyed animation clips for the orc on the shared 25-bone rig.
# Run on orc_warrior.blend (after build.py): creates actions Idle, Walk, Run, Attack, Hit, Death,
# saves the .blend and exports the final GLB.
import bpy, math, sys, os
from mathutils import Vector, Quaternion, Matrix
OUT='/workspace/grimhaven-blender/orc-warrior'
argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
EXPORT='noexport' not in argv
sc=bpy.context.scene; sc.render.fps=30
rig=bpy.data.objects['Orc_Rig']; pb=rig.pose.bones
BONES=[b.name for b in rig.data.bones if b.name!='root' and not b.name.endswith('socket')]
REST={b.name:b.matrix_local.to_3x3() for b in rig.data.bones}
AX={'x':Vector((1,0,0)),'y':Vector((0,1,0)),'z':Vector((0,0,1))}
for p in pb: p.rotation_mode='QUATERNION'

def to_local(name, rots):
    q=Quaternion()
    for ax,deg in rots: q=Quaternion(AX[ax],math.radians(deg))@q
    M=REST[name]; return (M.inverted()@q.to_matrix()@M).to_quaternion()
def resolve(pose):
    """pose: {bone:[(axis,deg)...], 'pel':(dx,dy,dz)} -> {bone:Quaternion}, loc"""
    out={n:to_local(n,pose.get(n,[])) for n in BONES}
    loc=REST['pelvis'].inverted()@Vector(pose.get('pel',(0,0,0)))
    return out,loc
def ease(x): return x*x*(3-2*x)
def blend(A,B,t):
    qa,la=A; qb,lb=B
    return {n:qa[n].slerp(qb[n],t) for n in BONES}, la.lerp(lb,t)

def make_action(name, nframes, pose_at, loop):
    act=bpy.data.actions.new(name); act.use_fake_user=True
    rig.animation_data_create(); rig.animation_data.action=act
    prev={}
    for f in range(nframes+1):
        t=f/nframes
        q,loc=pose_at(0.0 if (loop and f==nframes) else t)
        for n in BONES:
            qq=q[n].copy()
            if n in prev and prev[n].dot(qq)<0: qq.negate()
            prev[n]=qq; pb[n].rotation_quaternion=qq
            pb[n].keyframe_insert('rotation_quaternion',frame=f,group=n)
        pb['pelvis'].location=loc; pb['pelvis'].keyframe_insert('location',frame=f,group='pelvis')
    for fc in act.fcurves:
        for k in fc.keyframe_points: k.interpolation='LINEAR'
    act.use_frame_range=True; act.frame_start=0; act.frame_end=nframes
    if loop: act.use_cyclic=True
    return act

def keyed(keys):
    """keys: [(t, pose)] with t in [0,1]; smooth eased blend between neighbours"""
    R=[(t,resolve(p)) for t,p in keys]
    def at(t):
        for i in range(len(R)-1):
            t0,A=R[i]; t1,B=R[i+1]
            if t<=t1 or i==len(R)-2:
                x=0 if t1==t0 else min(1,max(0,(t-t0)/(t1-t0)))
                return blend(A,B,ease(x))
    return at

S=math.sin; C=math.cos; TAU=2*math.pi
def legs_flat(p, side, thigh, shin, extra=0.0):
    p['thigh_'+side]=p.get('thigh_'+side,[])+[('x',thigh)]
    p['shin_'+side]=[('x',shin)]
    p['foot_'+side]=[('x',-(thigh+shin)*0.85+extra)]

# ---------------- Idle: heavy breathing, slight crouch, axe in the right hand ----------------
def idle_pose(t):
    a=TAU*t; b=S(a)
    p={'pel':(0,0,-0.035+0.008*b)}
    legs_flat(p,'L',-7,13); legs_flat(p,'R',-7,13)
    p['thigh_L']+=[('y',-2)]; p['thigh_R']+=[('y',2)]
    p['spine1']=[('x',3+1.0*b)]; p['spine2']=[('x',2+1.0*b)]; p['chest']=[('x',-1.5*b)]
    p['neck']=[('x',-2)]; p['head']=[('x',-4+2*b),('z',3*S(a+1))]
    p['clavicle_L']=[('y',-2.5*b)]; p['clavicle_R']=[('y',2.5*b)]
    p['upperarm_L']=[('x',3*b),('y',-2*b)]; p['forearm_L']=[('x',-14-3*b)]; p['hand_L']=[('x',-6)]
    p['upperarm_R']=[('x',-4+2*b),('y',3)]; p['forearm_R']=[('x',-22-3*b)]; p['hand_R']=[('x',-8)]
    return resolve(p)

# ---------------- Walk: heavy, swaggering stride ----------------
def walk_pose(t, run=False):
    a=TAU*t; s=S(a); c=C(a)
    T=40 if run else 24
    K=72 if run else 42
    lean=16 if run else 6
    p={'pel':(0.025*s*(0.5 if run else 1), 0, (-0.03 if run else -0.02) - (0.05 if run else 0.035)*s*s + (0.0 if run else 0.0))}
    for side,sg in (('L',1),('R',-1)):
        th=-T*s*sg - (8 if run else 4)
        swing=max(0.0, c*sg)
        sh=(16 if run else 9) + K*swing**1.3 + (10 if run else 4)*max(0.0,s*sg)
        legs_flat(p,side,th,sh, extra=(-12 if run else -6)*max(0.0,-s*sg)*1.0 + 6*swing)
    p['pelvis']=[('z',(10 if run else 7)*s),('y',(-3 if run else -4)*c)]
    p['spine1']=[('x',lean*0.6),('z',-(4 if run else 3)*s)]
    p['spine2']=[('x',lean*0.4+ (2 if run else 1)*abs(c)),('z',-(5 if run else 3)*s)]
    p['chest']=[('x',(3 if run else 1)),('z',-(4 if run else 2)*s)]
    p['neck']=[('x',-lean*0.5)]; p['head']=[('x',-lean*0.4+2*abs(c)),('z',3*s)]
    A=38 if run else 20
    p['clavicle_L']=[('y',-3*abs(s))]; p['clavicle_R']=[('y',3*abs(s))]
    p['upperarm_L']=[('x',A*s),('y',-4)]; p['forearm_L']=[('x',-(55 if run else 18)-(15 if run else 10)*max(0.0,-s))]; p['hand_L']=[('x',-8)]
    # axe arm: shorter swing, elbow bent so the axe rides upright
    p['upperarm_R']=[('x',-0.45*A*s-(18 if run else 4)),('y',4)]; p['forearm_R']=[('x',-(50 if run else 24))]; p['hand_R']=[('x',-10)]
    return resolve(p)
def run_pose(t): return walk_pose(t, run=True)

# ---------------- Attack: two-handed overhead chop (left hand rides the haft by IK) ----------------
def stance(p, dz, lthigh, lshin, rthigh, rshin, rfoot_extra=0, lspread=-6, rspread=8):
    p['pel']=p.get('pel',(0,0,dz))
    legs_flat(p,'L',lthigh,lshin); legs_flat(p,'R',rthigh,rshin,extra=rfoot_extra)
    p['thigh_L']=[('y',lspread)]+p['thigh_L']; p['thigh_R']=[('y',rspread)]+p['thigh_R']
ready={'pel':(0,0.02,-0.07),'pelvis':[('z',-6)],'spine1':[('x',8)],'spine2':[('x',4),('z',-4)],'chest':[('x',2)],'head':[('x',-8),('z',10)],
       'upperarm_R':[('x',-35),('y',10)],'forearm_R':[('x',-60),('z',20)],'hand_R':[('x',-10)],
       'upperarm_L':[('x',-30)],'forearm_L':[('x',-40)]}
stance(ready,-0.07,-18,24,8,16)
wind={'pel':(0.0,0.05,-0.06),'pelvis':[('z',-10)],'spine1':[('x',-4),('z',-4)],'spine2':[('x',-8),('z',-8)],'chest':[('x',-6),('z',-4)],'neck':[('x',4)],'head':[('x',-6),('z',10)],
      'clavicle_R':[('y',12)],'upperarm_R':[('x',-150),('y',10)],'forearm_R':[('x',-70)],'hand_R':[('x',0)],
      'upperarm_L':[('x',-110)],'forearm_L':[('x',-50)]}
stance(wind,-0.06,-14,20,10,12)
strike={'pel':(0.0,-0.06,-0.17),'pelvis':[('z',14)],'spine1':[('x',24),('z',8)],'spine2':[('x',16),('z',14)],'chest':[('x',10),('z',6)],'neck':[('x',-10)],'head':[('x',-18),('z',-6)],
        'clavicle_R':[('y',6)],'upperarm_R':[('x',-78),('y',-6),('z',10)],'forearm_R':[('x',-12)],'hand_R':[('x',62)],
        'upperarm_L':[('x',-55)],'forearm_L':[('x',-30)]}
stance(strike,-0.17,-46,62,22,34,rfoot_extra=-14)
follow={'pel':(0.0,-0.07,-0.19),'pelvis':[('z',20)],'spine1':[('x',28),('z',10)],'spine2':[('x',18),('z',20)],'chest':[('x',12),('z',8)],'neck':[('x',-12)],'head':[('x',-20),('z',-12)],
        'clavicle_R':[('y',8)],'upperarm_R':[('x',-70),('y',-12),('z',14)],'forearm_R':[('x',-8)],'hand_R':[('x',55)],
        'upperarm_L':[('x',-45)],'forearm_L':[('x',-25)]}
stance(follow,-0.19,-48,66,24,36,rfoot_extra=-16)
attack=keyed([(0.0,ready),(0.36,wind),(0.47,wind),(0.58,strike),(0.68,follow),(0.80,follow),(1.0,ready)])

# ---------------- Hit: flinch back and recover ----------------
base={}; 
def idle0():
    p={'pel':(0,0,-0.035)}; legs_flat(p,'L',-7,13); legs_flat(p,'R',-7,13)
    p['spine1']=[('x',3)]; p['spine2']=[('x',2)]; p['neck']=[('x',-2)]; p['head']=[('x',-4)]
    p['forearm_L']=[('x',-14)]; p['hand_L']=[('x',-6)]; p['upperarm_R']=[('x',-4),('y',3)]; p['forearm_R']=[('x',-22)]; p['hand_R']=[('x',-8)]
    return p
recoil=idle0(); recoil.update({'pel':(0.02,0.07,-0.07),'spine1':[('x',-8),('z',6)],'spine2':[('x',-8),('y',4)],'chest':[('x',-6)],'neck':[('x',6)],'head':[('x',16),('z',-14),('y',8)],
    'clavicle_L':[('y',-10)],'clavicle_R':[('y',10)],'upperarm_L':[('x',-20),('y',-22)],'forearm_L':[('x',-45)],'upperarm_R':[('x',-14),('y',18)],'forearm_R':[('x',-40)]})
legs_flat(recoil,'L',2,24); legs_flat(recoil,'R',-16,26)
hit=keyed([(0.0,idle0()),(0.22,recoil),(0.4,recoil),(1.0,idle0())])

# ---------------- Death: staggers back, knees buckle, falls on his back ----------------
d1=idle0(); d1.update({'pel':(0,0.08,-0.06),'spine1':[('x',-10)],'spine2':[('x',-10)],'chest':[('x',-8)],'neck':[('x',10)],'head':[('x',22),('z',-10)],
    'upperarm_L':[('x',-25),('y',-30)],'forearm_L':[('x',-50)],'upperarm_R':[('x',-20),('y',30)],'forearm_R':[('x',-50)]})
legs_flat(d1,'L',4,20); legs_flat(d1,'R',-14,22)
d2={'pel':(0.03,0.16,-0.42),'pelvis':[('x',-12),('z',8)],'spine1':[('x',12)],'spine2':[('x',10)],'chest':[('x',8)],'neck':[('x',-6)],'head':[('x',-12),('z',-18)],
    'upperarm_L':[('x',-10),('y',-20)],'forearm_L':[('x',-30)],'upperarm_R':[('x',-10),('y',22)],'forearm_R':[('x',-35)]}
legs_flat(d2,'L',-58,105); legs_flat(d2,'R',-48,96)
d3={'pel':(0.04,0.42,-0.50),'pelvis':[('x',-84),('z',10)],'spine1':[('x',-4)],'spine2':[('x',-4)],'chest':[('x',-2)],'neck':[('x',6)],'head':[('x',10),('z',-38)],
    'upperarm_L':[('y',-62),('x',-25)],'forearm_L':[('x',-25)],'upperarm_R':[('y',70),('x',-20)],'forearm_R':[('x',-30)],'hand_R':[('x',-20)],
    'thigh_L':[('x',-18),('y',-10)],'shin_L':[('x',34)],'foot_L':[('x',-16)],'thigh_R':[('x',-4),('y',12)],'shin_R':[('x',10)],'foot_R':[('x',-30)]}
d4=dict(d3); d4['pel']=(0.04,0.44,-0.52); d4['head']=[('x',14),('z',-42)]
death=keyed([(0.0,idle0()),(0.14,d1),(0.42,d2),(0.72,d3),(0.82,d4),(1.0,d4)])

CLIPS=[('Idle',72,idle_pose,True),('Walk',32,walk_pose,True),('Run',20,run_pose,True),('Attack',40,attack,False),('Hit',18,hit,False),('Death',54,death,False)]
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
acts={}
for name,n,fn,loop in CLIPS: acts[name]=make_action(name,n,fn,loop)

# ---- Attack: left hand grips the haft (IK), baked to plain keys ----
sock=rig.data.bones['hand_R_socket']
tgt=bpy.data.objects.new('IK_L_target',None); sc.collection.objects.link(tgt)
tgt.parent=rig; tgt.parent_type='BONE'; tgt.parent_bone='hand_R_socket'
tgt.location=(0,-sock.length-0.30,0)     # bone-parent offset is from the bone tail; 0.30 m down the haft
pole=bpy.data.objects.new('IK_L_pole',None); sc.collection.objects.link(pole); pole.parent=rig; pole.location=(1.4,0.6,1.0)
ik=pb['forearm_L'].constraints.new('IK'); ik.target=tgt; ik.chain_count=2; ik.pole_target=pole; ik.pole_angle=math.radians(-90)
ct=pb['hand_L'].constraints.new('DAMPED_TRACK'); ct.target=tgt; ct.track_axis='TRACK_Y'; ct.influence=0.0
rig.animation_data.action=acts['Attack']; sc.frame_start=0; sc.frame_end=40
bpy.context.view_layer.objects.active=rig; bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.select_all(action='SELECT')
bpy.ops.nla.bake(frame_start=0,frame_end=40,only_selected=False,visual_keying=True,clear_constraints=True,use_current_action=True,bake_types={'POSE'})
bpy.ops.object.mode_set(mode='OBJECT')
for o in (tgt,pole): bpy.data.objects.remove(o)
a=acts['Attack']; a.use_frame_range=True; a.frame_start=0; a.frame_end=40
# strip any keys the bake added on non-deform helpers
for fc in list(a.fcurves):
    if 'socket' in fc.data_path or '"root"' in fc.data_path: a.fcurves.remove(fc)

# ---- NLA: one track per clip so the exporter sees them all ----
ad=rig.animation_data; ad.action=None
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
for name,n,fn,loop in CLIPS:
    tr=ad.nla_tracks.new(); tr.name=name; st=tr.strips.new(name,0,acts[name]); tr.mute=True
for p in pb: p.rotation_quaternion=(1,0,0,0); p.location=(0,0,0)
for name,n,fn,loop in CLIPS: print('CLIP',name,n,'frames',round(n/30,2),'s',len(acts[name].fcurves),'curves')
bpy.ops.wm.save_as_mainfile(filepath=OUT+'/orc_warrior.blend')
if EXPORT:
    bpy.ops.export_scene.gltf(filepath=OUT+'/orc_warrior.glb',export_format='GLB',use_selection=False,export_apply=False,export_yup=True,
        export_animations=True,export_animation_mode='ACTIONS',export_force_sampling=True,export_frame_step=1,export_optimize_animation_size=True,
        export_anim_single_armature=True,export_reset_pose_bones=True,export_image_format='WEBP',export_extras=True)
    print('EXPORTED')
