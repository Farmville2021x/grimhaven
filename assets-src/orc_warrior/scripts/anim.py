
# Orc warrior animation clips, v2: two-handed grip on the axe haft (both arms by IK),
# planted feet (leg IK), face-down death, skill attacks.  Run on orc_warrior.blend after build.py.
import bpy, math, sys, os, json
from mathutils import Vector, Quaternion, Matrix
OUT='/workspace/grimhaven-blender/orc-warrior'
argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
EXPORT='noexport' not in argv
ONLY=[a[5:] for a in argv if a.startswith('only=')]
ONLY=ONLY[0].split(',') if ONLY else None
sc=bpy.context.scene; sc.render.fps=30
rig=bpy.data.objects['Orc_Rig']; pb=rig.pose.bones; bones=rig.data.bones
DEF=[b.name for b in bones if b.name!='root' and not b.name.endswith('socket')]
REST={b.name:b.matrix_local.to_3x3() for b in bones}
RESTM={b.name:b.matrix_local.copy() for b in bones}
AX={'x':Vector((1,0,0)),'y':Vector((0,1,0)),'z':Vector((0,0,1))}
for p in pb: p.rotation_mode='QUATERNION'
def V(*a): return Vector(a)
def rad(d): return math.radians(d)
def lerp(a,b,t): return a+(b-a)*t
def ease(x): return x*x*(3-2*x)

def reset_pose():
    if rig.animation_data: rig.animation_data.action=None
    for p in pb: p.rotation_quaternion=(1,0,0,0); p.location=(0,0,0); p.scale=(1,1,1)
    for p in pb:
        for c in list(p.constraints): p.constraints.remove(c)
    bpy.context.view_layer.update()
reset_pose()

# ---- slide the axe in the right fist so the hand sits near the pommel (idempotent) ----
wpn=bpy.data.objects['Weapon_Axe']
S0=pb['hand_R_socket'].matrix.copy()
ys=[(S0.inverted()@(wpn.matrix_world@v.co)).y for v in wpn.data.vertices]
shift=(-0.14)-min(ys)
Yax=S0.to_3x3().col[1].normalized()
wpn.matrix_world=Matrix.Translation(Yax*shift)@wpn.matrix_world
bpy.context.view_layer.update()
HAFT_TOP=max(ys)+shift
print('AXE shift %.3f, axe spans %.2f..%.2f m along the haft from the right grip'%(shift,-0.14,HAFT_TOP))
S0i=S0.inverted()
AXE_PTS=[S0i@(wpn.matrix_world@v.co) for v in wpn.data.vertices][::3]
FLOOR=0.04
def lift_axe(S):
    """if any part of the axe would sink below the floor, pivot it up about the right-hand grip"""
    def mz(M): return min((M@v).z for v in AXE_PTS)
    if mz(S)>=FLOOR: return S
    g=S.translation.copy(); Y=S.to_3x3().col[1]; ax=Y.cross(V(0,0,1))
    if ax.length<1e-4: return S
    ax.normalize()
    def rot(a): return Matrix.Translation(g)@Matrix.Rotation(a,4,ax)@Matrix.Translation(-g)@S
    sgn=1 if mz(rot(0.05))>mz(rot(-0.05)) else -1
    lo,hi=0.0,math.radians(80)
    if mz(rot(sgn*hi))<FLOOR: return rot(sgn*hi)
    for _ in range(18):
        m=(lo+hi)/2
        if mz(rot(sgn*m))<FLOOR: lo=m
        else: hi=m
    return rot(sgn*hi)
GRIP_L=0.34    # left hand sits this far up the haft from the right hand

relR=bones['hand_R'].matrix_local.inverted()@bones['hand_R_socket'].matrix_local
relL=bones['hand_L'].matrix_local.inverted()@bones['hand_L_socket'].matrix_local
RY180=Matrix.Rotation(math.pi,4,'Y')

# ---------------- pose description helpers ----------------
def axe_frame(P,th,ph,ps,roll=0.0):
    """P = right-hand grip (rest-space coords). Haft dir Y swings in a plane: th = angle in the plane
    (0 = up, 90 = forward), ps tilts the plane about the forward axis (0 vertical chop, -90 horizontal sweep),
    ph turns the plane about Z. Blade edge faces the direction of increasing th."""
    t=rad(th); Rp=Matrix.Rotation(rad(ph),3,'Z')@Matrix.Rotation(rad(ps),3,'Y')
    Y=Rp@V(0,-math.sin(t),math.cos(t)); B=Rp@V(0,-math.cos(t),-math.sin(t))
    if roll: B=Matrix.Rotation(rad(roll),3,Y)@B
    Z=(B-Y*B.dot(Y)).normalized(); X=Y.cross(Z)
    M=Matrix((X,Y,Z)).transposed().to_4x4(); M.translation=V(*P); return M

def legs_fk(p, side, thigh, shin, foot=None):
    p['thigh_'+side]=p.get('thigh_'+side,[])+[('x',thigh)]
    p['shin_'+side]=[('x',shin)]
    p['foot_'+side]=[('x',-(thigh+shin)*0.85 if foot is None else foot)]

ANK={s:RESTM['foot_'+s].translation.copy() for s in 'LR'}   # ankle (foot head) rest positions
def stance_feet(lf=(0,0,0),rf=(0,0,0),lp=0,rp=0,ly=0,ry=0):
    return {'L':(ANK['L']+V(*lf),lp,ly),'R':(ANK['R']+V(*rf),rp,ry)}

def pose(fk=None,pel=(0,0,0),axe=None,space='chest',feet=None,lw=1.0,rw=1.0,sock=None,root=0.0):
    return dict(fk=fk or {},pel=pel,axe=axe,space=space,feet=feet,lw=lw,rw=rw,sock=sock,root=root)

def to_local(name, rots):
    q=Quaternion()
    for ax,deg in rots: q=Quaternion(AX[ax],rad(deg))@q
    M=REST[name]; return (M.inverted()@q.to_matrix()@M).to_quaternion()

def blendp(A,B,t):
    """blend two pose dicts (t already eased)"""
    out=dict(A)
    qa={n:to_local(n,A['fk'].get(n,[])) for n in DEF}; qb={n:to_local(n,B['fk'].get(n,[])) for n in DEF}
    out['q']={n:qa[n].slerp(qb[n],t) for n in DEF}
    out['pel']=tuple(lerp(a,b,t) for a,b in zip(A['pel'],B['pel']))
    if A['axe'] and B['axe']:
        out['axe']=(tuple(lerp(a,b,t) for a,b in zip(A['axe'][0],B['axe'][0])),) + tuple(lerp(a,b,t) for a,b in zip(A['axe'][1:],B['axe'][1:]))
    if A['feet'] and B['feet']:
        out['feet']={s:(A['feet'][s][0].lerp(B['feet'][s][0],t),lerp(A['feet'][s][1],B['feet'][s][1],t),lerp(A['feet'][s][2],B['feet'][s][2],t)) for s in 'LR'}
    for k in ('lw','rw','root'): out[k]=lerp(A[k],B[k],t)
    out['sock']=(A['sock'],B['sock'],t) if (A['sock'] is not None or B['sock'] is not None) else None
    return out
def keyed(keys):
    def at(t):
        for i in range(len(keys)-1):
            t0,A=keys[i]; t1,B=keys[i+1]
            if t<=t1 or i==len(keys)-2:
                x=0 if t1==t0 else min(1,max(0,(t-t0)/(t1-t0)))
                return blendp(A,B,ease(x))
    return at

# ---------------- per-frame solver setup ----------------
def mk_empty(name):
    o=bpy.data.objects.get(name)
    if o: bpy.data.objects.remove(o)
    o=bpy.data.objects.new(name,None); sc.collection.objects.link(o); o.rotation_mode='QUATERNION'; return o
def setup_constraints():
    E={k:mk_empty('C_'+k) for k in ('hR','hL','pR','pL','fL','fR','kL','kR')}
    C={}
    for s in 'RL':
        ik=pb['forearm_'+s].constraints.new('IK'); ik.target=E['h'+s]; ik.chain_count=2; ik.pole_target=E['p'+s]; ik.pole_angle=rad(-90); ik.use_tail=True
        cr=pb['hand_'+s].constraints.new('COPY_ROTATION'); cr.target=E['h'+s]; cr.target_space='WORLD'; cr.owner_space='WORLD'
        C['ik'+s]=ik; C['cr'+s]=cr
        lk=pb['shin_'+s].constraints.new('IK'); lk.target=E['f'+s]; lk.chain_count=2; lk.pole_target=E['k'+s]; lk.pole_angle=rad(-90)
        fr=pb['foot_'+s].constraints.new('COPY_ROTATION'); fr.target=E['f'+s]; fr.target_space='WORLD'; fr.owner_space='WORLD'
        C['lk'+s]=lk; C['fr'+s]=fr
    return E,C

def key_obj(o,f):
    o.keyframe_insert('location',frame=f); o.keyframe_insert('rotation_quaternion',frame=f)
def set_mat(o,M):
    o.location=M.translation; o.rotation_quaternion=M.to_quaternion()


# ---------------- clearance solver: keep fists/forearms/axe outside the torso, head, shoulders and legs ----------------
TORSO_B={'pelvis','spine1','spine2','chest','neck','head','thigh_L','thigh_R','shin_L','shin_R','clavicle_L','clavicle_R'}
SKIN_OBJ=[o for o in sc.objects if o.type=='MESH' and (o.name=='Orc_Body' or (o.name.startswith('Body_Under') and o.name!='Body_Under_Gloves'))]
def _dom(o,v):
    best=None;w=0
    for g in v.groups:
        if g.weight>w: w=g.weight;best=o.vertex_groups[g.group].name
    return best
SKIN_MASK={}
for o in SKIN_OBJ:
    dv=[_dom(o,v) in TORSO_B for v in o.data.vertices]
    SKIN_MASK[o.name]=[p.index for p in o.data.polygons if all(dv[i] for i in p.vertices)]
def _pct(a,q):
    a=sorted(a); return a[min(len(a)-1,int(q*len(a)))]
def _segd(p,a,b):
    ab=b-a; t=max(0,min(1,(p-a).dot(ab)/ab.length_squared)); return (p-(a+ab*t)).length
_gl=bpy.data.objects['Armor_Gloves']
_fa=[_gl.matrix_world@v.co for v in _gl.data.vertices if _dom(_gl,v)=='forearm_R']
R_FORE=_pct([_segd(p,bones['forearm_R'].head_local,bones['forearm_R'].tail_local) for p in _fa],0.5)
_ha=[_gl.matrix_world@v.co for v in _gl.data.vertices if _dom(_gl,v)=='hand_R']
R_HAND=_pct([_segd(p,bones['hand_R'].head_local,bones['hand_R'].tail_local) for p in _ha],0.5) if _ha else 0.09
from mathutils.bvhtree import BVHTree
_sk=BVHTree.FromPolygons([o.matrix_world@v.co for o in SKIN_OBJ for v in o.data.vertices],[[i+sum(len(q.data.vertices) for q in SKIN_OBJ[:k]) for i in p.vertices] for k,o in enumerate(SKIN_OBJ) for p in o.data.polygons])
_ch=bpy.data.objects['Armor_Chest']
ARMOR_T=_pct([_sk.find_nearest(_ch.matrix_world@v.co)[3] for v in _ch.data.vertices],0.6)
print('CLEARANCE forearm r %.3f  hand r %.3f  chest armor %.3f'%(R_FORE,R_HAND,ARMOR_T))
CLR_FORE=R_FORE+ARMOR_T+0.04; CLR_HAND=R_HAND+ARMOR_T+0.04; CLR_AXE=ARMOR_T+0.02
def torso_bvh():
    dg=bpy.context.evaluated_depsgraph_get(); V_=[];P_=[]
    for o in SKIN_OBJ:
        e=o.evaluated_get(dg); me=e.to_mesh(); M=o.matrix_world; b=len(V_)
        V_+=[M@v.co for v in me.vertices]; P_+=[[b+i for i in me.polygons[j].vertices] for j in SKIN_MASK[o.name]]; e.to_mesh_clear()
    return BVHTree.FromPolygons(V_,P_)
def set_hands(S,gl,E):
    HR=S@relR.inverted(); SL=S@Matrix.Translation((0,gl,0))@RY180; HL=SL@relL.inverted()
    set_mat(E['hR'],HR); set_mat(E['hL'],HL)
AXE_FAR=None
def probe_points(S,P):
    out=[]
    for s_ in 'LR':
        w=P['lw'] if s_=='L' else P['rw']
        if w<0.5: continue
        ua=pb['upperarm_'+s_]; fa=pb['forearm_'+s_]; hd=pb['hand_'+s_]
        out.append((fa.head.lerp(fa.tail,0.0),CLR_FORE*0.85)); out.append((fa.head.lerp(fa.tail,0.2),CLR_FORE*0.95))
        for k in (0.45,0.75,1.0): out.append((fa.head.lerp(fa.tail,k),CLR_FORE))
        out.append((hd.head.lerp(hd.tail,0.5),CLR_HAND))
    for y in [-0.12]+[0.15+i*(HAFT_TOP-0.15)/7 for i in range(8)]: out.append((S@V(0,y,0),CLR_AXE))
    for v in AXE_PTS[::4]:
        if v.y>0.9: out.append((S@v,CLR_AXE*0.6))
    return out
CLEAR_LOG=[]; CHF=V(0,-1,0)
def solve_clear(S,gl,E,P):
    set_hands(S,gl,E)
    if P['lw']<0.5 and P['rw']<0.5: return S
    bpy.context.view_layer.update(); T=torso_bvh(); total=0.0
    global CHF
    CHF=(pb['chest'].matrix.to_3x3()@RESTM['chest'].to_3x3().inverted()@V(0,-1,0)).normalized()
    two=P['lw']>0.99 and P['rw']>0.99; ptot=0.0
    for it in range(40):
        worst=0;wn=None
        for p,c in probe_points(S,P):
            loc,nor,idx,d=T.find_nearest(p,0.8)
            if loc is None: continue
            sd=d if (p-loc).dot(nor)>=0 else -d
            if c-sd>worst:
                worst=c-sd; wn=nor.copy()
                if sd<0:   # deep inside: push straight out from the spine (never back through the body)
                    ax=pb['spine2'].head; h=V(p.x-ax.x,p.y-ax.y,0)
                    wn=h.normalized() if h.length>1e-3 else (CHF.copy())
        step=V(0,0,0)
        if worst>=0.006 and ptot<0.90: d_=wn*min(0.10,worst+0.008); step+=d_; ptot+=d_.length
        # reach: if a fist could not get to its spot on the haft, slide the axe to where the fists really are
        if two:
            eR=pb['hand_R_socket'].matrix.translation-S.translation
            eL=pb['hand_L_socket'].matrix.translation-(S@V(0,gl,0))
            e=eL if eL.length>eR.length else eR
            if e.length>0.012: step+=e*0.8
        if step.length<0.004: break
        total+=step.length
        S=Matrix.Translation(step)@S; S=lift_axe(S)
        set_hands(S,gl,E); bpy.context.view_layer.update()
    CLEAR_LOG.append(total)
    return S

LEG=0.395+0.359
def apply_frame(P,f,E,C,prevq):
    sc.frame_set(f)
    q=P.get('q') or {n:to_local(n,P['fk'].get(n,[])) for n in DEF}
    pel=V(*P['pel'])
    # keep the hips low enough that planted feet can be reached (no hyper-extension / no floating feet)
    if P['feet']:
        for s in 'LR':
            hip=RESTM['thigh_'+s].translation+pel
            a=P['feet'][s][0]; hz=math.sqrt(max(0.0,(0.97*LEG)**2-(hip.x-a.x)**2-(hip.y-a.y)**2))
            if hip.z-a.z>hz: pel.z-= (hip.z-a.z-hz)
    for n in DEF:
        qq=q[n].copy()
        if n in prevq and prevq[n].dot(qq)<0: qq.negate()
        prevq[n]=qq; pb[n].rotation_quaternion=qq; pb[n].keyframe_insert('rotation_quaternion',frame=f,group=n)
    pb['pelvis'].location=REST['pelvis'].inverted()@pel; pb['pelvis'].keyframe_insert('location',frame=f,group='pelvis')
    rq=to_local('root',[('z',P['root'])])
    if 'root' in prevq and prevq['root'].dot(rq)<0: rq.negate()
    prevq['root']=rq; pb['root'].rotation_quaternion=rq; pb['root'].keyframe_insert('rotation_quaternion',frame=f,group='root')
    bpy.context.view_layer.update()
    ROOT=pb['root'].matrix@RESTM['root'].inverted()
    if P['axe'] is not None:
        if isinstance(P['axe'],Matrix): S=ROOT@P['axe']
        else:
            Msp=pb[P['space']].matrix@RESTM[P['space']].inverted(); S=Msp@axe_frame(*P['axe'])
        S=lift_axe(S); gl=P.get('gl',GRIP_L)
        CH=pb['chest'].matrix@RESTM['chest'].inverted()
        E['pR'].location=CH@V(-1.3,0.9,0.8); E['pL'].location=CH@V(1.3,0.9,0.8)
        for s_ in 'LR':
            w=P['lw'] if s_=='L' else P['rw']; C['ik'+s_].influence=w; C['cr'+s_].influence=w
        S=solve_clear(S,gl,E,P)
    elif P.get('HS') is not None:
        CH=pb['chest'].matrix@RESTM['chest'].inverted()
        E['pR'].location=CH@V(-1.3,0.9,0.8); E['pL'].location=CH@V(1.3,0.9,0.8)
        for s_ in 'LR':
            w=P['lw'] if s_=='L' else P['rw']; C['ik'+s_].influence=w; C['cr'+s_].influence=w
        solve_hands(P['HS'],E,P,ROOT)
    for k in ('hR','hL','pR','pL'): key_obj(E[k],f)
    if P['feet']:
        for s in 'LR':
            a,pitch,yaw=P['feet'][s]
            M=Matrix.Translation(a)@(Matrix.Rotation(rad(yaw),4,'Z')@Matrix.Rotation(rad(pitch),4,'X'))@RESTM['foot_'+s].to_3x3().to_4x4()
            set_mat(E['f'+s],ROOT@M)
            E['k'+s].location=ROOT@V(a.x*1.4,-1.5,0.55)
    for k in ('fL','fR','kL','kR'): key_obj(E[k],f)
    for s in 'LR':
        w=P['lw'] if s=='L' else P['rw']
        C['ik'+s].influence=w; C['cr'+s].influence=w
        C['ik'+s].keyframe_insert('influence',frame=f); C['cr'+s].keyframe_insert('influence',frame=f)
        lw_=1.0 if P['feet'] else 0.0
        C['lk'+s].influence=lw_; C['fr'+s].influence=lw_
        C['lk'+s].keyframe_insert('influence',frame=f); C['fr'+s].keyframe_insert('influence',frame=f)
    if P.get('draw') is not None and BOWKEY is not None:
        BOWKEY.key_blocks['Draw'].value=P['draw']; BOWKEY.key_blocks['Draw'].keyframe_insert('value',frame=f)

def make_clip(name,nframes,pose_at,loop,sock_fn=None):
    reset_pose(); CLEAR_LOG.clear()
    act=bpy.data.actions.new(name); act.use_fake_user=True
    rig.animation_data_create(); rig.animation_data.action=act
    E,C=setup_constraints()
    prevq={}
    for f in range(nframes+1):
        t=0.0 if (loop and f==nframes) else f/nframes
        apply_frame(pose_at(t),f,E,C,prevq)
    for o in E.values():
        if o.animation_data and o.animation_data.action:
            for fc in o.animation_data.action.fcurves:
                for k in fc.keyframe_points: k.interpolation='LINEAR'
    for fc in act.fcurves:
        for k in fc.keyframe_points: k.interpolation='LINEAR'
    sc.frame_start=0; sc.frame_end=nframes
    bpy.context.view_layer.objects.active=rig; rig.select_set(True)
    bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.select_all(action='SELECT')
    bpy.ops.nla.bake(frame_start=0,frame_end=nframes,only_selected=False,visual_keying=True,clear_constraints=True,use_current_action=True,bake_types={'POSE'})
    bpy.ops.object.mode_set(mode='OBJECT')
    # reach check: how far each hand's grip ended up from where the haft wants it
    err=0.0
    for f in range(0,nframes+1,2):
        sc.frame_set(f)
        if E['hR'].animation_data:
            pass
    for o in list(E.values()):
        a=o.animation_data.action if o.animation_data else None
        bpy.data.objects.remove(o)
        if a: bpy.data.actions.remove(a)
    act=bpy.data.actions[name]
    if sock_fn: sock_fn(act,nframes)
    keep_loc={'pelvis','root','hand_R_socket'}
    for fc in list(act.fcurves):
        dp=fc.data_path
        bn=dp.split('"')[1] if '"' in dp else ''
        if dp.endswith('scale'): act.fcurves.remove(fc); continue
        if dp.endswith('location') and bn not in keep_loc: act.fcurves.remove(fc); continue
        if bn=='hand_L_socket': act.fcurves.remove(fc); continue
    act.use_frame_range=True; act.frame_start=0; act.frame_end=nframes
    if loop: act.use_cyclic=True
    for fc in act.fcurves:
        for k in fc.keyframe_points: k.interpolation='LINEAR'
    return act

def grip_error(act,nframes,want_two=True):
    """max distance between the left hand's grip point and the haft line, over the clip"""
    rig.animation_data.action=act; worst=0.0
    for f in range(0,nframes+1,2):
        sc.frame_set(f)
        S=pb['hand_R_socket'].matrix; L=pb['hand_L_socket'].matrix
        o=S.translation; d=S.to_3x3().col[1].normalized(); p=L.translation
        dist=((p-o)-d*(p-o).dot(d)).length; worst=max(worst,dist)
    return worst

# ================= poses =================
READY_AXE=((-0.24,-0.44,0.96),-14,0,54)     # pommel hand at the right hip, haft rising across the body, blade up by the left shoulder
def base_fk(b=0.0, crouch=1.0):
    p={}
    p['spine1']=[('x',4+1.0*b)]; p['spine2']=[('x',3+1.0*b),('z',-6)]; p['chest']=[('x',-1.5*b),('z',-4)]
    p['neck']=[('x',-3)]; p['head']=[('x',-5+2*b),('z',8)]
    p['clavicle_L']=[('y',-2.0*b)]; p['clavicle_R']=[('y',2.0*b)]
    p['pelvis']=[('z',-8)]
    return p
def idle_feet(): return stance_feet(lf=(0.03,-0.10,0),rf=(-0.02,0.10,0),ly=8,ry=-14)

def idle_at(t):
    b=math.sin(2*math.pi*t)
    P,th,ph,ps=READY_AXE
    return pose(base_fk(b),pel=(0,0,-0.06+0.01*b),axe=((P[0],P[1],P[2]+0.012*b),th+1.5*b,ph,ps),feet=idle_feet())

def gait(t, run=False):
    T=1.0; a=2*math.pi*t; s=math.sin(a); c=math.cos(a)
    stride=0.62 if run else 0.46; duty=0.42 if run else 0.62; lift=0.24 if run else 0.13
    feet={}
    for side,ph in (('L',0.0),('R',0.5)):
        u=(t+ph)%1.0; x=ANK[side].x
        if u<duty:                       # planted: slides back at constant speed (matches ground speed)
            k=u/duty; y=-stride/2+stride*k; z=0.0; pitch=lerp(-12,0,min(1,k*3)) if k<0.33 else lerp(0,22,max(0,(k-0.7)/0.3))
        else:                            # swing forward
            k=(u-duty)/(1-duty); e=ease(k); y=stride/2-stride*e; z=lift*math.sin(math.pi*k)**0.8; pitch=lerp(22,-12,e)
        feet[side]=(V(x*(0.92 if run else 1.0),ANK[side].y+y,ANK[side].z+z),pitch,0.0)
    bob=(0.035 if run else 0.02)*abs(math.sin(a))
    lean=15 if run else 7
    p={'pelvis':[('z',(9 if run else 6)*s)],'spine1':[('x',lean*0.6),('z',-(4 if run else 3)*s)],'spine2':[('x',lean*0.4),('z',-(3 if run else 2)*s)],
       'chest':[('x',2),('z',-(3 if run else 2)*s)],'neck':[('x',-lean*0.5)],'head':[('x',-lean*0.4),('z',3*s)]}
    pel=(0.018*s*(0.5 if run else 1),0,(-0.05 if run else -0.03)+bob)
    if run: axe=((-0.30,-0.40,0.92),40,0,58)      # heavy two-hander carried low and forward
    else:   axe=(READY_AXE[0],READY_AXE[1]+2*s,0,READY_AXE[3])
    return pose(p,pel=pel,axe=axe,feet=feet)

# ---- generic Attack: overhead chop (1.33 s, impact 0.58) ----
def atk_fk(twist=0,lean=0,pz=0):
    return {'pelvis':[('z',pz)],'spine1':[('x',lean*0.5),('z',twist*0.3)],'spine2':[('x',lean*0.3),('z',twist*0.4)],'chest':[('x',lean*0.2),('z',twist*0.3)],'neck':[('x',-lean*0.4)],'head':[('x',-lean*0.3),('z',-twist*0.4)]}
STANCE_W=stance_feet(lf=(0.06,-0.22,0),rf=(-0.04,0.20,0),ly=10,ry=-18)
READY=pose(base_fk(),pel=(0,0,-0.06),axe=READY_AXE,feet=idle_feet())
# ================= two-handed SIDE swings (pass 4) =================
# The axe is described in root space by where the pommel (right) fist sits around the body: azimuth a (deg, 0 = in front,
# + = his left side, - = his right side), radius r from the spine, height z (above the hips' current height), and the haft
# direction (yaw offset yo from that azimuth, elevation el). Interpolating these numbers moves the fists on an ARC around
# the body (never through it). He keeps the right fist at the pommel and the left fist above it, so the natural power side
# is his LEFT shoulder: every swing loads over/beside the left shoulder with the hips and chest wound back, then whips
# around in front and finishes on his right side. The blade edge always faces the direction of travel.
def Vd(a,yo,el):
    h=rad(a+yo); e=rad(el); return V(math.sin(h)*math.cos(e),-math.cos(h)*math.cos(e),math.sin(e))
def swing_M(k,pel,N):
    a,r,z=k['a'],k['r'],k['z']
    g=V(r*math.sin(rad(a)),-r*math.cos(rad(a)),0.9+z)+V(pel[0],pel[1],pel[2])
    d=Vd(a,k['yo'],k['el']).normalized(); e=N.cross(d)
    if e.length<1e-3: e=V(0,0,-1).cross(d)
    e=(e-d*e.dot(d)).normalized(); X=d.cross(e)
    M=Matrix((X,d,e)).transposed().to_4x4(); M.translation=g; return M
def _ready_M():
    reset_pose()
    for n in DEF: pb[n].rotation_quaternion=to_local(n,READY['fk'].get(n,[]))
    pb['pelvis'].location=REST['pelvis'].inverted()@V(*READY['pel']); bpy.context.view_layer.update()
    Msp=pb['chest'].matrix@RESTM['chest'].inverted(); M=Msp@axe_frame(*READY_AXE); reset_pose(); return M
READY_M=_ready_M()
def SK(t,a,r,z,yo,el,tw,lean,pel,feet,gl=0.30,extra=None):
    fk=atk_fk(tw,lean,0.45*tw)
    if extra: fk.update(extra)
    p=pose(fk,pel=pel,feet=feet); p['swing']=dict(a=a,r=r,z=z,yo=yo,el=el); p['gl']=gl; return (t,p)
def OUTK(t,feet): return SK(t, 18,0.60,0.30,72,40, 14,2,(0,0,-0.07),feet,gl=0.32)
def swing_clip(keys,plane=None,root_fn=None):
    """keys: list of (t, pose); poses with 'swing' are arc keys, others (READY) are blended as matrices"""
    body=keyed(keys)
    sw=[p['swing'] for t,p in keys if 'swing' in p]
    if plane is None:
        W=max(sw,key=lambda k:k['a']); I=min(sw,key=lambda k:abs(k['a']))
        N=Vd(W['a'],W['yo'],W['el']).cross(Vd(I['a'],I['yo'],I['el'])).normalized()
    else: N=V(*plane).normalized()
    def at(t):
        out=body(t)
        for i in range(len(keys)-1):
            t0,A=keys[i]; t1,B=keys[i+1]
            if t<=t1 or i==len(keys)-2: break
        x=ease(0 if t1==t0 else min(1,max(0,(t-t0)/(t1-t0))))
        pel=out['pel']
        if 'swing' in A and 'swing' in B:
            M=swing_M({kk:lerp(A['swing'][kk],B['swing'][kk],x) for kk in ('a','r','z','yo','el')},pel,N)
        else:
            Ma=swing_M(A['swing'],pel,N) if 'swing' in A else READY_M
            Mb=swing_M(B['swing'],pel,N) if 'swing' in B else READY_M
            M=Ma.to_quaternion().slerp(Mb.to_quaternion(),x).to_matrix().to_4x4(); M.translation=Ma.translation.lerp(Mb.translation,x)
        out['axe']=M; out['space']='root'
        out['gl']=lerp(A.get('gl',GRIP_L),B.get('gl',GRIP_L),x)
        if root_fn: out['root']=root_fn(t)
        return out
    return at

# ---- Attack (generic): strong two-handed side swing, left shoulder -> across the front -> right hip (1.33 s, impact 0.58) ----
SWF=stance_feet(lf=(0.08,-0.20,0),rf=(-0.08,0.18,0),ly=18,ry=-22)
attack=swing_clip([(0.0,READY),
    OUTK(0.135,SWF),
    SK(0.30,  70,0.62,0.82, 44, 40,  55,-6,(0,0.03,-0.08),SWF),
    SK(0.44,  76,0.62,0.86, 50, 44,  60,-8,(0,0.04,-0.08),SWF),
    SK(0.58,  -4,0.52,0.30,  0, -6,  -8,10,(0,-0.05,-0.14),SWF),
    SK(0.70, -62,0.56,0.22,-24,-12, -52,12,(0,-0.05,-0.15),SWF),
    SK(0.80, -66,0.56,0.22,-26,-13, -54,12,(0,-0.05,-0.15),SWF),
    SK(0.92, -42,0.50,0.00,105, 28, -10, 2,(0,0,-0.08),SWF,gl=0.32),
    (1.0,READY)])

# ---- Attack_heavy: big diagonal cleave, high over the left shoulder -> low past the right knee (1.4 s, impact 0.5) ----
heavy=swing_clip([(0.0,READY),
    OUTK(0.162,SWF),
    SK(0.36,  68,0.62,0.98, 66, 60,  50,-10,(0,0.04,-0.07),SWF,gl=0.28),
    SK(0.44,  74,0.62,1.02, 72, 64,  55,-12,(0,0.05,-0.07),SWF,gl=0.28),
    SK(0.50, -12,0.60,0.24,  0,-28, -16, 22,(0,-0.07,-0.18),SWF),
    SK(0.60, -58,0.60,0.08,-15,-48, -50, 28,(0,-0.07,-0.20),SWF),
    SK(0.74, -60,0.60,0.08,-16,-48, -52, 28,(0,-0.07,-0.20),SWF),
    SK(0.90, -42,0.50,0.00,105, 28, -10, 2,(0,0,-0.08),SWF,gl=0.32),
    (1.0,READY)])

# ---- Attack_sweep: wide flat cleave at waist height, all the way round from his left to his right (1.4 s, impact 0.5) ----
SPW=stance_feet(lf=(0.12,-0.14,0),rf=(-0.12,0.14,0),ly=22,ry=-25)
sweep=swing_clip([(0.0,READY),
    OUTK(0.171,SPW),
    SK(0.38,  96,0.60,0.44, 46,  8,  70,-4,(0,0.03,-0.13),SPW),
    SK(0.44, 100,0.60,0.44, 50,  8,  74,-4,(0,0.03,-0.13),SPW),
    SK(0.50,   0,0.60,0.22,  0, -4,   0, 8,(0,-0.03,-0.17),SPW),
    SK(0.60, -88,0.56,0.24,-36,  2, -68, 8,(0,-0.02,-0.17),SPW),
    SK(0.74, -90,0.56,0.24,-36,  2, -70, 8,(0,-0.02,-0.17),SPW),
    SK(0.90, -42,0.50,0.00,105, 28, -10, 2,(0,0,-0.08),SPW,gl=0.32),
    (1.0,READY)],plane=(0,0,-1))

# ---- Attack_slam: load the axe back over the LEFT shoulder, heave it up and over, smash it into the ground in front (1.5 s, impact 0.45) ----
SLF=stance_feet(lf=(0.10,-0.10,0),rf=(-0.10,0.10,0),ly=18,ry=-18)
slam=swing_clip([(0.0,READY),
    OUTK(0.135,SLF),
    SK(0.30,  50,0.62,0.94,120, 38,  30,-10,(0,0.04,-0.05),SLF,gl=0.28),
    SK(0.38,  56,0.62,0.98,126, 42,  34,-12,(0,0.05,-0.05),SLF,gl=0.28),
    SK(0.42,  22,0.36,1.06,160, 74,  10, -8,(0,0.0,-0.08),SLF,gl=0.28),
    SK(0.45,   0,0.72,0.12,  0,-38,   0, 28,(0,-0.10,-0.34),SLF),
    SK(0.62,   0,0.72,0.10,  0,-40,   0, 30,(0,-0.10,-0.36),SLF),
    SK(0.74,   0,0.66,0.16,  0,-34,   0, 24,(0,-0.08,-0.30),SLF),
    (1.0,READY)],plane=(1,0,0))

# ---- Attack_spin: load to the left, then one full turn to his right with the axe held out flat (1.6 s, impact 0.5, hits 0.44-0.78) ----
SPF=stance_feet(lf=(0.12,-0.06,0),rf=(-0.12,0.06,0),ly=15,ry=-15)
def _spin_root(t):
    if t<0.46: return 0.0
    if t<0.78: return -360*ease((t-0.46)/0.32)
    return -360.0
spin=swing_clip([(0.0,READY),
    OUTK(0.162,SPF),
    SK(0.36,  96,0.60,0.44, 46,  6,  70,-4,(0,0.02,-0.14),SPF),
    SK(0.44, 100,0.60,0.44, 50,  6,  74,-4,(0,0.02,-0.14),SPF),
    SK(0.50, -20,0.56,0.26, -8, -2, -10, 6,(0,0,-0.16),SPF),
    SK(0.78, -24,0.56,0.26,-10, -2, -12, 6,(0,0,-0.16),SPF),
    SK(0.86, -45,0.56,0.22,-20, -8, -38, 6,(0,0,-0.15),SPF),
    SK(0.94, -42,0.50,0.00,105, 28, -10, 2,(0,0,-0.08),SPF,gl=0.32),
    (1.0,READY)],plane=(0,0,-1),root_fn=_spin_root)

# ---- Attack_leap: crouch with the axe loaded over the left shoulder, jump, smash down on landing (1.6 s, impact 0.62) ----
JF=stance_feet(lf=(0.06,-0.12,0),rf=(-0.06,0.12,0),ly=12,ry=-12)
leap=swing_clip([(0.0,READY),
    OUTK(0.108,JF),
    SK(0.24,  50,0.62,0.84,118, 36,  30, 18,(0,0.06,-0.30),JF,gl=0.28),
    SK(0.32,  56,0.62,0.86,122, 38,  32, 20,(0,0.06,-0.30),JF,gl=0.28),
    SK(0.44,  30,0.38,1.02,150, 66,  14,-12,(0,0.0,0.32),stance_feet(lf=(0.06,0.05,0.26),rf=(-0.06,0.25,0.36),lp=30,rp=40),gl=0.28),
    SK(0.56,  10,0.40,1.10,175, 80,   4, -6,(0,-0.05,0.22),stance_feet(lf=(0.06,-0.10,0.18),rf=(-0.06,0.10,0.2),lp=10,rp=15),gl=0.28),
    SK(0.62,   0,0.72,0.12,  0,-38,   0, 30,(0,-0.10,-0.34),JF),
    SK(0.76,   0,0.72,0.10,  0,-40,   0, 32,(0,-0.10,-0.36),JF),
    (1.0,READY)],plane=(1,0,0))

# ---- Hit: heavy flinch, keeps both hands on the haft ----
HR_=pose({'pelvis':[('z',-6)],'spine1':[('x',-10),('z',5)],'spine2':[('x',-8),('y',4)],'chest':[('x',-6)],'neck':[('x',8)],'head':[('x',14),('z',-10),('y',6)]},
         pel=(0.01,0.08,-0.10),axe=((-0.24,-0.30,1.06),8,0,58),feet=idle_feet())
hit=keyed([(0.0,READY),(0.18,HR_),(0.36,HR_),(1.0,READY)])

# ---- Death: stagger, knees, falls face-down; axe slips out of the hands ----
D1=pose({'pelvis':[('z',-6)],'spine1':[('x',-10)],'spine2':[('x',-10)],'chest':[('x',-8)],'neck':[('x',10)],'head':[('x',20),('z',-10)]},
        pel=(0,0.07,-0.08),axe=((-0.24,-0.28,1.06),5,0,58),feet=idle_feet())
def kneel_fk(lean):
    p={'spine1':[('x',lean*0.5)],'spine2':[('x',lean*0.3)],'chest':[('x',lean*0.2)],'neck':[('x',-8)],'head':[('x',-10),('z',-20)],
       'upperarm_L':[('x',-10),('y',-8)],'forearm_L':[('x',-20)],'upperarm_R':[('x',-8),('y',10)],'forearm_R':[('x',-25)]}
    legs_fk(p,'L',-2,92,foot=40); legs_fk(p,'R',-6,95,foot=40); return p
D2=pose(kneel_fk(18),pel=(0,0.02,-0.42),lw=0,rw=0)
def prone_fk():
    p={'pelvis':[('x',84),('z',4)],'spine1':[('x',2)],'spine2':[('x',2)],'chest':[('x',2)],'neck':[('x',-14)],'head':[('x',-16),('z',-62)],
       'clavicle_L':[('y',-8)],'clavicle_R':[('y',8)],
       'upperarm_L':[('x',8),('y',-30)],'forearm_L':[('x',-15)],'hand_L':[('x',-10)],
       'upperarm_R':[('x',4),('y',36)],'forearm_R':[('x',-10)],'hand_R':[('x',-10)]}
    legs_fk(p,'L',-6,10,foot=60); legs_fk(p,'R',-10,14,foot=55); return p
D3=pose(prone_fk(),pel=(0.02,-0.30,-0.70),lw=0,rw=0)
D4=pose(prone_fk(),pel=(0.02,-0.31,-0.71),lw=0,rw=0)
D4['fk']=dict(D4['fk']); D4['fk']['head']=[('x',-18),('z',-66)]
death=keyed([(0.0,READY),(0.12,D1),(0.40,D2),(0.70,D3),(0.80,D4),(1.0,D4)])

def death_sock(act,n):
    """axe slips from the fist from 0.42 and comes to rest flat on the ground beside him"""
    rig.animation_data.action=act
    g0=int(n*0.42); g1=int(n*0.72)
    # resting place: right of the body, haft pointing forward, lying flat
    Y=V(0.15,-1,0).normalized(); Z=V(-1,-0.1,0); Z=(Z-Y*Z.dot(Y)).normalized(); X=Y.cross(Z)
    if X.z>0: Z=-Z; X=Y.cross(Z)
    REST_M=Matrix((X,Y,Z)).transposed().to_4x4(); REST_M.translation=V(-0.78,-0.55,0.10)
    sc.frame_set(g0); start=pb['hand_R_socket'].matrix.copy()
    q0=start.to_quaternion(); q1=REST_M.to_quaternion()
    for f in range(g0,n+1):
        k=min(1.0,(f-g0)/(g1-g0)); e=k*k        # falls with gravity
        M=Matrix.Translation(start.translation.lerp(REST_M.translation,e)+V(0,0,0.25*math.sin(math.pi*min(1,k*1.2))*(1-k)))@q0.slerp(q1,ease(k)).to_matrix().to_4x4()
        sc.frame_set(f)
        pb['hand_R_socket'].matrix=M
        bpy.context.view_layer.update()
        pb['hand_R_socket'].keyframe_insert('location',frame=f,group='hand_R_socket'); pb['hand_R_socket'].keyframe_insert('rotation_quaternion',frame=f,group='hand_R_socket')

def ground_fix(act,n,meshes,lo=0.0,settle_from=None):
    """push the pelvis up wherever any body/armor vertex would go below the floor; after settle_from, rest exactly on it"""
    rig.animation_data.action=act
    fcs={i:act.fcurves.find('pose.bones["pelvis"].location',index=i) for i in range(3)}
    for f in range(n+1):
        sc.frame_set(f); dg=bpy.context.evaluated_depsgraph_get(); mz=9
        for o in meshes:
            e=o.evaluated_get(dg); me=e.to_mesh(); mz=min(mz,min((o.matrix_world@v.co).z for v in me.vertices)); e.to_mesh_clear()
        dz=0.0
        if mz<lo: dz=lo-mz
        elif settle_from is not None and f>=settle_from: dz=lo-mz
        if abs(dz)>1e-4:
            d=REST['pelvis'].inverted()@V(0,0,dz)
            for i in range(3):
                fc=fcs[i]
                for k in fc.keyframe_points:
                    if int(round(k.co.x))==f: k.co.y+=d[i]; k.handle_left.y+=d[i]; k.handle_right.y+=d[i]

exec(open('/workspace/grimhaven-blender/orc-warrior/scripts/wanim.py').read())
CLIPS=[('Idle',72,idle_at,True,None,None),('Walk',32,gait,True,None,None),('Run',20,lambda t:gait(t,True),True,None,None),
       ('Attack',40,attack,False,None,0.58),('Attack_heavy',42,heavy,False,None,0.50),('Attack_sweep',42,sweep,False,None,0.50),
       ('Attack_slam',45,slam,False,None,0.45),('Attack_spin',48,spin,False,None,0.50),('Attack_leap',48,leap,False,None,0.62),
       ('Hit',18,hit,False,None,None),('Death',60,death,False,death_sock,None)]
CLIP_STYLE={c[0]:'axe' for c in CLIPS}
for c in WCLIPS: CLIPS.append((c[0],c[1],c[2],c[3],None,c[4])); CLIP_STYLE[c[0]]=c[6]
CLIP_STYLE['Hit']='shared'; CLIP_STYLE['Death']='shared'
if ONLY: CLIPS=[c for c in CLIPS if c[0] in ONLY]
for c in CLIPS:
    a=bpy.data.actions.get(c[0])
    if a: bpy.data.actions.remove(a)
if not ONLY:
    for a in list(bpy.data.actions): bpy.data.actions.remove(a)
acts={}
body_meshes=[o for o in sc.objects if o.type=='MESH' and not o.name.startswith('Weapon_') and not o.name.startswith('X_')]
if BOWKEY is not None:
    BOWKEY.animation_data_create()
    for a in list(bpy.data.actions):
        if a.name.startswith('SK_') and (not ONLY or a.name[3:] in ONLY): bpy.data.actions.remove(a)
for name,n,fn,loop,sockfn,imp in CLIPS:
    st=STYLE_WPN.get(CLIP_STYLE.get(name),{})
    WP={'R':WPTS.get(st.get('R'),[]),'L':WPTS.get(st.get('L'),[])}
    if BOWKEY is not None:
        if CLIP_STYLE.get(name)=='bow':
            ka=bpy.data.actions.new('SK_'+name); ka.use_fake_user=True; BOWKEY.animation_data.action=ka
        else: BOWKEY.animation_data.action=None
    acts[name]=make_clip(name,n,fn,loop,sockfn)
    if BOWKEY is not None: BOWKEY.animation_data.action=None
    if name=='Death': ground_fix(acts[name],n,body_meshes,lo=0.0,settle_from=int(n*0.72))
    ge=grip_error(acts[name],n)
    print('CLIP %-13s %3d frames %.2f s  left-hand off haft max %.3f m  clearance push max %.3f m'%(name,n,n/30,ge,max(CLEAR_LOG) if CLEAR_LOG else 0))

# ---- NLA tracks + sidecar timing data ----
reset_pose()
ad=rig.animation_data
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
for a in sorted(bpy.data.actions,key=lambda a:a.name):
    if a.name.startswith('C_') or a.name.startswith('SK_'): continue
    tr=ad.nla_tracks.new(); tr.name=a.name; tr.strips.new(a.name,0,a); tr.mute=True
ad.action=None
if BOWKEY is not None:
    kad=BOWKEY.animation_data_create(); kad.action=None
    for t in list(kad.nla_tracks): kad.nla_tracks.remove(t)
    for a in sorted(bpy.data.actions,key=lambda a:a.name):
        if a.name.startswith('SK_'):
            tr=kad.nla_tracks.new(); tr.name=a.name[3:]; tr.strips.new(a.name,0,a); tr.mute=True
SKILLSRC={'heavy':'data/enemies.json L6/L8/L28 (windup 0.62-0.7 s); server/behaviors.js L630',
          'sweep':'data/enemies.json L25/L31/L99 (windup 0.6-0.8 s, arc 1.8-2.4); server/behaviors.js L645',
          'slam':'data/enemies.json L16 (windup 0.6 s, radius 70); server/behaviors.js L641',
          'spin':'data/enemies.json L37 (windup 0.7 s, radius 52); server/behaviors.js L641',
          'leap':'data/enemies.json L7/L30/L34 (windup 0.4-0.6 s); server/behaviors.js L445/L576'}
info={'fps':30,'note':'Durations are base speed (timeScale 1). Scale playback with action.timeScale = baseDuration / wantedDuration; impact time scales with it. Attacks are authored to read at timeScale 0.6-2.0.','attackTimeScaleRange':[0.6,2.0],'clips':{}}
allc=[('Idle',72,True,None),('Walk',32,True,None),('Run',20,True,None),('Attack',40,False,0.58),('Attack_heavy',42,False,0.50),('Attack_sweep',42,False,0.50),
      ('Attack_slam',45,False,0.45),('Attack_spin',48,False,0.50),('Attack_leap',48,False,0.62),('Hit',18,False,None),('Death',60,False,None)]
WIMP={c[0]:c[5] for c in WCLIPS}
for c in WCLIPS: allc.append((c[0],c[1],c[3],c[4]))
for name,n,loop,imp in allc:
    d={'duration':round(n/30,3),'loop':loop}
    if imp is not None: d['impact']=imp; d['impactTime']=round(imp*n/30,3)
    if name=='Attack_spin': d['hitWindow']=[0.44,0.78]
    if name=='Walk': d['groundSpeed_mps']=round(0.46/(0.62*n/30),2)
    if name=='Run': d['groundSpeed_mps']=round(0.62/(0.42*n/30),2)
    if name=='Death': d['holdLastFrame']=True
    if name.startswith('Attack_') and CLIP_STYLE.get(name,'axe')=='axe': d['skillEffect']=name[7:]; d['source']=SKILLSRC.get(name[7:])
    info['clips'][name]=d
    a=bpy.data.actions.get(name)
    if a and imp is not None: a['impact']=imp
    if name in WIMP and WIMP[name]:
        d['impacts']=WIMP[name]
        if a: a['impacts']=WIMP[name]
    if name.startswith('Cast_') or name.startswith('Summon_') or name.startswith('Attack_bow'): d['releaseIsImpact']=True
    if name.startswith('Channel_'): d['channel']=True
    d['style']=CLIP_STYLE.get(name,'axe')
def _set(style,idle,walk,run,attacks,casts=None,sockets=None):
    return {'idle':idle,'walk':walk,'run':run,'attacks':attacks,'casts':casts or [],'hit':'Hit','death':'Death','weaponMeshes':sockets}
info['sets']={
 'axe':_set('axe','Idle','Walk','Run',['Attack','Attack_heavy','Attack_sweep','Attack_slam','Attack_spin','Attack_leap'],sockets={'Weapon_Axe':'hand_R_socket'}),
 'sword':_set('sword','Idle_sword','Walk_sword','Run_sword',['Attack_sword','Attack_sword_slash','Attack_sword_thrust'],sockets={'Weapon_Sword':'hand_R_socket'}),
 'dual':_set('dual','Idle_dual','Walk_dual','Run_dual',['Attack_dual','Attack_dual_flurry'],sockets={'Weapon_DaggerR':'hand_R_socket','Weapon_DaggerL':'hand_L_socket'}),
 'bow':_set('bow','Idle_bow','Walk_bow','Run_bow',['Attack_bow','Attack_bow_multishot'],sockets={'Weapon_Bow':'hand_L_socket'}),
 'magic':_set('magic','Idle_magic','Walk_magic','Run_magic',['Attack_magic_bash'],casts=['Cast_magic','Channel_magic'],sockets={'Weapon_Staff':'hand_R_socket'}),
 'necro':_set('necro','Idle_necro','Walk_necro','Run_necro',[],casts=['Cast_necro','Summon_necro'],sockets={'Weapon_Wand':'hand_R_socket'})}
info['weaponMeshNote']='The GLB contains every Weapon_* mesh; show only the equipped style\'s meshes (all others visible=false). The bow string bends via the Weapon_Bow morph target "Draw", animated inside Attack_bow / Attack_bow_multishot.'
json.dump(info,open(OUT+'/orc_warrior_weapons.anim.json','w'),indent=2)
bpy.ops.wm.save_as_mainfile(filepath=OUT+'/orc_warrior.blend')
if EXPORT:
    bpy.ops.export_scene.gltf(filepath=OUT+'/orc_warrior_weapons.glb',export_format='GLB',use_selection=False,export_apply=False,export_yup=True,
        export_animations=True,export_animation_mode='ACTIONS',export_force_sampling=True,export_frame_step=1,export_optimize_animation_size=True,
        export_anim_single_armature=True,export_reset_pose_bones=True,export_image_format='WEBP',export_extras=True)
    print('EXPORTED')
