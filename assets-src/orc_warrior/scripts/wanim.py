
# ================= weapon-style sets (sword / dual / bow / magic / necro) =================
# exec'd inside anim.py. Each hand is described by a spec (a, r, z, dy, de, fy, fe):
#   grip at azimuth a around the spine (0 = front, + = his left), radius r, height 0.9+z (+hips offset);
#   the weapon (socket +Y) points along yaw dy / elevation de; the forearm points along yaw fy / elevation fe.
# Specs are interpolated as numbers, so hands travel on arcs around the body. 'two' = left hand on the same shaft
# (gl metres above the right fist); 'bowR' = right hand on the bow string (0 = nocked, 1 = full draw).
FL={'R':V(0.74,-0.62,0.26).normalized(),'L':V(-0.74,-0.62,0.26).normalized()}
def frame_from(d,f,side):
    a1=V(0,1,0); a2=FL[side]-a1*FL[side].dot(a1); a2.normalize(); a3=a1.cross(a2)
    b1=d.normalized(); b2=f-b1*f.dot(b1)
    if b2.length<1e-3: b2=V(0,0,1)-b1*b1.z
    b2.normalize(); b3=b1.cross(b2)
    A=Matrix((a1,a2,a3)).transposed(); B=Matrix((b1,b2,b3)).transposed()
    return (B@A.transposed()).to_4x4()
def hand_M(spec,pel,side):
    a,r,z,dy,de,fy,fe=spec
    M=frame_from(Vd(dy,0,de),Vd(fy,0,fe),side)
    M.translation=V(r*math.sin(rad(a)),-r*math.cos(rad(a)),0.9+z)+V(pel[0],pel[1],pel[2]); return M
BOW_BR=0.17; BOW_DRAW=0.50
def string_M(Lf,k):
    p=Lf@V(BOW_BR+BOW_DRAW*k,0,0)
    d=Lf.to_3x3().col[1]; f=-Lf.to_3x3().col[0]
    M=frame_from(d,f,'R'); M.translation=p; return M
def WP_(t,fk,pel,feet,R=None,L=None,two=None,bowR=None,draw=None,root=0.0):
    p=pose(fk,pel=pel,feet=feet,root=root); p['hs']={'R':R,'L':L}; p['two']=two; p['bowR']=bowR; p['draw']=draw
    p['rw']=1.0 if (R is not None or bowR is not None) else 0.0
    p['lw']=1.0 if (L is not None or two is not None) else 0.0
    return (t,p)
def _frames(P,pel):
    R=hand_M(P['hs']['R'],pel,'R') if P['hs'].get('R') else None
    L=hand_M(P['hs']['L'],pel,'L') if P['hs'].get('L') else None
    if L is None and P.get('two') is not None and R is not None: L=R@Matrix.Translation((0,P['two'],0))@RY180
    if R is None and P.get('bowR') is not None and L is not None: R=string_M(L,P['bowR'])
    return {'R':R,'L':L}
def _mblend(Ma,Mb,x):
    if Ma is None: return Mb
    if Mb is None: return Ma
    M=Ma.to_quaternion().slerp(Mb.to_quaternion(),x).to_matrix().to_4x4(); M.translation=Ma.translation.lerp(Mb.translation,x); return M
def hs_clip(keys,root_fn=None,extra=None):
    body=keyed(keys)
    def at(t):
        out=body(t)
        for i in range(len(keys)-1):
            t0,A=keys[i]; t1,B=keys[i+1]
            if t<=t1 or i==len(keys)-2: break
        x=ease(0 if t1==t0 else min(1,max(0,(t-t0)/(t1-t0))))
        pel=out['pel']; HS={}
        for s_ in 'RL':
            sa=A['hs'].get(s_); sb=B['hs'].get(s_)
            if sa is not None and sb is not None: HS[s_]=hand_M(tuple(lerp(p,q,x) for p,q in zip(sa,sb)),pel,s_)
            else: HS[s_]=None
        if HS['L'] is None and A.get('two') is not None and B.get('two') is not None and HS['R'] is not None:
            HS['L']=HS['R']@Matrix.Translation((0,lerp(A['two'],B['two'],x),0))@RY180
        if HS['R'] is None and A.get('bowR') is not None and B.get('bowR') is not None and HS['L'] is not None:
            HS['R']=string_M(HS['L'],lerp(A['bowR'],B['bowR'],x))
        FA=_frames(A,pel); FB=_frames(B,pel)
        for s_ in 'RL':
            if HS[s_] is None: HS[s_]=_mblend(FA[s_],FB[s_],x)
        out['HS']=HS; out['axe']=None
        da=A.get('draw'); db=B.get('draw')
        out['draw']=None if (da is None and db is None) else lerp(da or 0.0,db or 0.0,x)
        if root_fn: out['root']=root_fn(t)
        if extra: extra(out,t)
        return out
    return at
def set_gait(run,R,L,two=None,amp=6.0,lean_add=0.0):
    def at(t):
        g=gait(t,run); s=math.sin(2*math.pi*t)
        P=pose(g['fk'],pel=g['pel'],feet=g['feet'])
        if lean_add: P['fk']=dict(P['fk']); P['fk']['spine1']=P['fk'].get('spine1',[])+[('x',lean_add)]
        Rs=None if R is None else (R[0]-amp*s,)+tuple(R[1:])
        Ls=None if L is None else (L[0]-amp*s,)+tuple(L[1:])
        P['hs']={'R':Rs,'L':Ls}; P['two']=two; P['bowR']=None; P['draw']=None
        P['rw']=1.0 if Rs else 0.0; P['lw']=1.0 if (Ls or two is not None) else 0.0
        P['HS']=_frames(P,P['pel']); P['axe']=None
        return P
    return at
def set_idle(R,L,two=None,lean=0.0,draw=None,crouch=0.0):
    def at(t):
        b=math.sin(2*math.pi*t); fk=base_fk(b)
        if lean: fk['spine1']=fk.get('spine1',[])+[('x',lean)]
        Rs=None if R is None else R[:2]+(R[2]+0.012*b,)+tuple(R[3:])
        Ls=None if L is None else L[:2]+(L[2]+0.012*b,)+tuple(L[3:])
        P=pose(fk,pel=(0,0,-0.06-crouch+0.01*b),feet=idle_feet()); P['hs']={'R':Rs,'L':Ls}; P['two']=two; P['bowR']=None; P['draw']=draw
        P['rw']=1.0 if Rs else 0.0; P['lw']=1.0 if (Ls or two is not None) else 0.0
        P['HS']=_frames(P,P['pel']); P['axe']=None
        return P
    return at
def BODY(tw=0,lean=0,extra=None):
    fk=atk_fk(tw,lean,0.45*tw)
    if extra: fk.update(extra)
    return fk
IDF=idle_feet()
def IDLEK(t,R,L,two=None,lean=0.0,crouch=0.0,bowR=None,draw=None):
    fk=base_fk(0.0)
    if lean: fk['spine1']=fk.get('spine1',[])+[('x',lean)]
    return WP_(t,fk,(0,0,-0.06-crouch),IDF,R=R,L=L,two=two,bowR=bowR,draw=draw)

# ---------------- SWORD (one-handed, right hand; left fist up as a guard) ----------------
S_R=(-38,0.52,0.20, 5,42,-25,-12); S_L=(30,0.50,0.32, 15,75,30,8)
SWF2=stance_feet(lf=(0.06,-0.20,0),rf=(-0.06,0.18,0),ly=12,ry=-18)
LUN=stance_feet(lf=(0.06,-0.36,0),rf=(-0.06,0.24,0),ly=6,ry=-20)
idle_sword=set_idle(S_R,S_L)
walk_sword=set_gait(False,(-44,0.50,0.12, 0,32,-25,-25),(38,0.48,0.14, 10,70,28,-15))
run_sword=set_gait(True,(-40,0.54,0.22, 0,18,-15,-10),(36,0.52,0.26, 10,70,25,-5),amp=10)
atk_sword=hs_clip([IDLEK(0.0,S_R,S_L),
    WP_(0.30,BODY(-40,-4),(0,0.03,-0.08),SWF2,R=(-78,0.44,0.86,-150,50,-70,55),L=(28,0.52,0.36,15,70,30,10)),
    WP_(0.38,BODY(-44,-5),(0,0.03,-0.08),SWF2,R=(-84,0.44,0.88,-155,52,-74,56),L=(28,0.52,0.36,15,70,30,10)),
    WP_(0.50,BODY(4,12),(0,-0.05,-0.13),SWF2,R=(8,0.68,0.34,25,-12,5,-8),L=(42,0.46,0.26,20,70,35,-5)),
    WP_(0.62,BODY(34,14),(0,-0.05,-0.14),SWF2,R=(48,0.54,0.06,115,-35,55,-30),L=(55,0.44,0.24,20,70,40,-5)),
    WP_(0.74,BODY(36,14),(0,-0.05,-0.14),SWF2,R=(50,0.54,0.06,117,-36,56,-30),L=(55,0.44,0.24,20,70,40,-5)),
    IDLEK(1.0,S_R,S_L)])
atk_sword_slash=hs_clip([IDLEK(0.0,S_R,S_L),
    WP_(0.30,BODY(-50,-2),(0,0.02,-0.10),SWF2,R=(-104,0.50,0.40,-165,5,-110,5),L=(32,0.50,0.34,15,70,30,8)),
    WP_(0.38,BODY(-54,-2),(0,0.02,-0.10),SWF2,R=(-110,0.50,0.40,-170,5,-115,5),L=(32,0.50,0.34,15,70,30,8)),
    WP_(0.50,BODY(0,8),(0,-0.04,-0.13),SWF2,R=(0,0.70,0.32,5,0,0,0),L=(45,0.46,0.28,20,70,40,0)),
    WP_(0.62,BODY(46,8),(0,-0.04,-0.13),SWF2,R=(82,0.52,0.32,150,0,95,0),L=(60,0.42,0.24,20,70,45,0)),
    WP_(0.74,BODY(48,8),(0,-0.04,-0.13),SWF2,R=(84,0.52,0.32,152,0,96,0),L=(60,0.42,0.24,20,70,45,0)),
    IDLEK(1.0,S_R,S_L)])
atk_sword_thrust=hs_clip([IDLEK(0.0,S_R,S_L),
    WP_(0.32,BODY(-30,-4),(0,0.04,-0.10),SWF2,R=(-82,0.44,0.26,-4,2,-25,0),L=(30,0.52,0.36,15,75,30,10)),
    WP_(0.40,BODY(-32,-4),(0,0.05,-0.10),SWF2,R=(-84,0.44,0.26,-4,2,-25,0),L=(30,0.52,0.36,15,75,30,10)),
    WP_(0.50,BODY(14,16),(0,-0.12,-0.15),LUN,R=(-8,0.90,0.40,0,-3,0,0),L=(60,0.40,0.30,20,70,45,0)),
    WP_(0.66,BODY(14,16),(0,-0.12,-0.15),LUN,R=(-8,0.90,0.40,0,-3,0,0),L=(60,0.40,0.30,20,70,45,0)),
    IDLEK(1.0,S_R,S_L)])

# ---------------- DUAL (dagger in each hand) ----------------
D_R=(-30,0.52,0.22,-5,40,-15,-10); D_L=(30,0.52,0.22,5,40,15,-10)
idle_dual=set_idle(D_R,D_L,lean=8,crouch=0.04)
walk_dual=set_gait(False,(-36,0.50,0.16,-5,35,-20,-20),(36,0.50,0.16,5,35,20,-20))
run_dual=set_gait(True,(-34,0.54,0.24,-5,25,-15,-10),(34,0.54,0.24,5,25,15,-10),amp=10)
DSF=stance_feet(lf=(0.08,-0.14,0),rf=(-0.08,0.14,0),ly=14,ry=-16)
RW=(-80,0.44,0.76,-140,50,-65,50); RH=(18,0.68,0.30,40,-20,15,-10)
LW=(80,0.44,0.76,140,50,65,50);   LH=(-18,0.68,0.30,-40,-20,-15,-10)
atk_dual=hs_clip([IDLEK(0.0,D_R,D_L,lean=8,crouch=0.04),
    WP_(0.18,BODY(-25,6),(0,0.02,-0.12),DSF,R=RW,L=D_L),
    WP_(0.33,BODY(8,12),(0,-0.04,-0.14),DSF,R=RH,L=(60,0.46,0.55,90,45,50,30)),
    WP_(0.48,BODY(25,8),(0,-0.02,-0.13),DSF,R=D_R,L=LW),
    WP_(0.67,BODY(-10,12),(0,-0.04,-0.14),DSF,R=(-45,0.48,0.26,-10,40,-20,-10),L=LH),
    WP_(0.80,BODY(-12,12),(0,-0.04,-0.14),DSF,R=(-45,0.48,0.26,-10,40,-20,-10),L=LH),
    IDLEK(1.0,D_R,D_L,lean=8,crouch=0.04)])
ER=(-6,0.86,0.42,0,-4,0,0); EL=(6,0.86,0.42,0,-4,0,0); CR=(-42,0.44,0.30,-5,8,-15,0); CL=(42,0.44,0.30,5,8,15,0)
FF=stance_feet(lf=(0.08,-0.22,0),rf=(-0.08,0.16,0),ly=10,ry=-16)
fl=[IDLEK(0.0,D_R,D_L,lean=8,crouch=0.04),WP_(0.12,BODY(-12,10),(0,0,-0.13),FF,R=CR,L=CL)]
for k,tk in enumerate((0.22,0.42,0.62,0.82)):
    right=(k%2==0)
    fl.append(WP_(tk,BODY(10 if right else -10,15),(0,-0.06,-0.14),FF,R=ER if right else CR,L=CL if right else EL))
    if k<3: fl.append(WP_(tk+0.10,BODY(0,12),(0,-0.03,-0.13),FF,R=CR,L=CL))
fl+= [WP_(0.90,BODY(0,10),(0,-0.03,-0.13),FF,R=CR,L=CL),IDLEK(1.0,D_R,D_L,lean=8,crouch=0.04)]
atk_dual_flurry=hs_clip(fl)

# ---------------- BOW (bow in LEFT hand = hand_L_socket; right hand draws the string) ----------------
B_L=(44,0.52,0.05,12,62,30,-45); B_R=(-38,0.46,0.10,0,80,-25,-45)
idle_bow=set_idle(B_R,B_L)
walk_bow=set_gait(False,(-40,0.46,0.06,0,80,-25,-45),(44,0.52,0.04,12,62,30,-45))
run_bow=set_gait(True,(-38,0.50,0.18,0,70,-20,-25),(44,0.56,0.14,12,55,30,-30),amp=10)
ARF=stance_feet(lf=(0.10,-0.14,0),rf=(-0.10,0.14,0),ly=40,ry=20)
def bow_keys(cant):
    BL=(-6,0.86,0.66, -90 if cant else 0, 45 if cant else 88, 0,2)
    return [IDLEK(0.0,B_R,B_L),
        WP_(0.24,BODY(-45,-2),(0,0.02,-0.08),ARF,L=BL,bowR=0.0,draw=0.0),
        WP_(0.30,BODY(-45,-2),(0,0.02,-0.08),ARF,L=BL,bowR=0.0,draw=0.0),
        WP_(0.55,BODY(-48,-4),(0,0.03,-0.08),ARF,L=BL,bowR=1.0,draw=1.0),
        WP_(0.60,BODY(-48,-4),(0,0.03,-0.08),ARF,L=BL,bowR=1.0,draw=1.0),
        WP_(0.62,BODY(-48,-4),(0,0.03,-0.08),ARF,L=BL,bowR=1.25,draw=0.0),
        WP_(0.78,BODY(-46,-3),(0,0.02,-0.08),ARF,L=BL,bowR=1.25,draw=0.0),
        IDLEK(1.0,B_R,B_L,draw=0.0)]
atk_bow=hs_clip(bow_keys(False))
atk_bow_multi=hs_clip(bow_keys(True))

# ---------------- MAGIC (staff; one hand, both hands for the bash) ----------------
M_R=(-52,0.64,0.12,-5,82,-20,-20); M_L=(34,0.48,0.26,10,75,30,-10)
idle_magic=set_idle(M_R,M_L)
walk_magic=set_gait(False,(-52,0.64,0.12,-5,78,-22,-22),(36,0.48,0.18,10,72,28,-15))
run_magic=set_gait(True,(-38,0.54,0.24,0,40,-15,-10),(36,0.52,0.26,10,70,25,-5),amp=10)
cast_magic=hs_clip([IDLEK(0.0,M_R,M_L),
    WP_(0.28,BODY(-20,-6),(0,0.03,-0.07),SWF2,R=(-62,0.44,0.56,-15,75,-40,10),L=(40,0.40,0.46,20,70,40,20)),
    WP_(0.45,BODY(8,10),(0,-0.06,-0.12),SWF2,R=(-16,0.74,0.46,0,72,-5,5),L=(16,0.80,0.52,0,85,5,5)),
    WP_(0.62,BODY(8,10),(0,-0.06,-0.12),SWF2,R=(-16,0.74,0.46,0,72,-5,5),L=(16,0.80,0.52,0,85,5,5)),
    IDLEK(1.0,M_R,M_L)])
def chan_at(t):
    w_=math.sin(2*math.pi*t); w2=math.sin(4*math.pi*t)
    fk=BODY(2,6); fk['head']=fk.get('head',[])+[('x',-4*w_)]
    P=pose(fk,pel=(0,-0.02,-0.10+0.01*w_),feet=SWF2)
    P['hs']={'R':(-24,0.62,0.78+0.02*w_,0,78,-10,30),'L':(20+3*w2,0.74+0.02*w_,0.48,0,82,8,8)}
    P['two']=None; P['bowR']=None; P['draw']=None; P['rw']=1.0; P['lw']=1.0
    P['HS']=_frames(P,P['pel']); P['axe']=None; return P
bash_magic=hs_clip([IDLEK(0.0,M_R,M_L),
    WP_(0.16,BODY(14,2),(0,0,-0.07),SWF2,R=(18,0.60,0.30,72,40,30,-10),two=0.36),
    WP_(0.34,BODY(55,-6),(0,0.03,-0.08),SWF2,R=(70,0.60,0.80,115,42,40,30),two=0.36),
    WP_(0.42,BODY(60,-8),(0,0.04,-0.08),SWF2,R=(76,0.60,0.84,120,44,45,30),two=0.36),
    WP_(0.50,BODY(-8,10),(0,-0.05,-0.14),SWF2,R=(0,0.64,0.30,0,-6,0,-10),two=0.36),
    WP_(0.64,BODY(-50,12),(0,-0.05,-0.15),SWF2,R=(-62,0.58,0.22,-85,-12,-40,-15),two=0.36),
    WP_(0.76,BODY(-52,12),(0,-0.05,-0.15),SWF2,R=(-64,0.58,0.22,-87,-12,-42,-15),two=0.36),
    IDLEK(1.0,M_R,M_L)])

# ---------------- NECRO (bone wand, right hand; left hand a clawed casting hand) ----------------
N_R=(-38,0.52,0.16,0,-15,-25,-25); N_L=(40,0.54,0.26,20,70,35,-5)
idle_necro=set_idle(N_R,N_L,lean=6)
walk_necro=set_gait(False,(-42,0.50,0.12,0,-10,-25,-30),(40,0.50,0.18,20,70,32,-15))
run_necro=set_gait(True,(-38,0.54,0.22,0,10,-15,-10),(36,0.52,0.24,15,70,25,-5),amp=10)
cast_necro=hs_clip([IDLEK(0.0,N_R,N_L,lean=6),
    WP_(0.28,BODY(-30,-4),(0,0.03,-0.08),SWF2,R=(-76,0.42,0.80,-160,40,-60,55),L=(40,0.50,0.34,20,70,35,0)),
    WP_(0.45,BODY(8,10),(0,-0.06,-0.12),SWF2,R=(-8,0.84,0.48,0,0,0,0),L=(50,0.44,0.28,20,70,40,-5)),
    WP_(0.60,BODY(8,10),(0,-0.06,-0.12),SWF2,R=(-8,0.84,0.48,0,0,0,0),L=(50,0.44,0.28,20,70,40,-5)),
    IDLEK(1.0,N_R,N_L,lean=6)])
SUF=stance_feet(lf=(0.12,-0.10,0),rf=(-0.12,0.10,0),ly=18,ry=-18)
summon_necro=hs_clip([IDLEK(0.0,N_R,N_L,lean=6),
    WP_(0.38,BODY(0,-12),(0,0.03,-0.04),SUF,R=(-30,0.46,1.06,0,85,-25,60),L=(30,0.46,1.06,0,85,25,60)),
    WP_(0.46,BODY(0,-14),(0,0.04,-0.03),SUF,R=(-30,0.46,1.10,0,85,-25,62),L=(30,0.46,1.10,0,85,25,62)),
    WP_(0.60,BODY(0,30),(0,-0.08,-0.26),SUF,R=(-30,0.74,0.08,-10,-60,-15,-40),L=(30,0.74,0.08,10,-60,15,-40)),
    WP_(0.78,BODY(0,30),(0,-0.08,-0.26),SUF,R=(-30,0.74,0.08,-10,-60,-15,-40),L=(30,0.74,0.08,10,-60,15,-40)),
    IDLEK(1.0,N_R,N_L,lean=6)])

# name, frames, fn, loop, impact (main), impacts list, style
WCLIPS=[('Idle_sword',72,idle_sword,True,None,None,'sword'),('Walk_sword',32,walk_sword,True,None,None,'sword'),('Run_sword',20,run_sword,True,None,None,'sword'),
  ('Attack_sword',30,atk_sword,False,0.50,None,'sword'),('Attack_sword_slash',30,atk_sword_slash,False,0.50,None,'sword'),('Attack_sword_thrust',27,atk_sword_thrust,False,0.50,None,'sword'),
  ('Idle_dual',72,idle_dual,True,None,None,'dual'),('Walk_dual',32,walk_dual,True,None,None,'dual'),('Run_dual',20,run_dual,True,None,None,'dual'),
  ('Attack_dual',30,atk_dual,False,0.33,[0.33,0.67],'dual'),('Attack_dual_flurry',36,atk_dual_flurry,False,0.22,[0.22,0.42,0.62,0.82],'dual'),
  ('Idle_bow',72,idle_bow,True,None,None,'bow'),('Walk_bow',32,walk_bow,True,None,None,'bow'),('Run_bow',20,run_bow,True,None,None,'bow'),
  ('Attack_bow',36,atk_bow,False,0.62,None,'bow'),('Attack_bow_multishot',42,atk_bow_multi,False,0.62,None,'bow'),
  ('Idle_magic',72,idle_magic,True,None,None,'magic'),('Walk_magic',32,walk_magic,True,None,None,'magic'),('Run_magic',20,run_magic,True,None,None,'magic'),
  ('Cast_magic',27,cast_magic,False,0.45,None,'magic'),('Attack_magic_bash',33,bash_magic,False,0.50,None,'magic'),('Channel_magic',48,chan_at,True,None,None,'magic'),
  ('Idle_necro',72,idle_necro,True,None,None,'necro'),('Walk_necro',32,walk_necro,True,None,None,'necro'),('Run_necro',20,run_necro,True,None,None,'necro'),
  ('Cast_necro',24,cast_necro,False,0.45,None,'necro'),('Summon_necro',42,summon_necro,False,0.60,None,'necro')]
STYLE_WPN={'axe':{'R':'Weapon_Axe'},'sword':{'R':'Weapon_Sword'},'dual':{'R':'Weapon_DaggerR','L':'Weapon_DaggerL'},'bow':{'L':'Weapon_Bow'},'magic':{'R':'Weapon_Staff'},'necro':{'R':'Weapon_Wand'}}
def _wpts(name):
    o=bpy.data.objects.get(name)
    if not o: return []
    bpy.context.view_layer.update()
    Si=pb[o.parent_bone].matrix.inverted(); M=o.matrix_world
    return [Si@(M@v.co) for v in o.data.vertices][::2]
reset_pose()
WPTS={n:_wpts(n) for st in STYLE_WPN.values() for n in st.values()}
WP={'R':[],'L':[]}
BOWKEY=bpy.data.objects['Weapon_Bow'].data.shape_keys if 'Weapon_Bow' in bpy.data.objects else None
CLR_W=0.03
def solve_hands(HS,E,P,ROOT):
    S={s_:(ROOT@HS[s_]) if HS.get(s_) is not None else None for s_ in 'RL'}
    linked=(P.get('two') is not None) or (P.get('bowR') is not None)
    def put():
        if S['R'] is not None: set_mat(E['hR'],S['R']@relR.inverted())
        if S['L'] is not None: set_mat(E['hL'],S['L']@relL.inverted())
    put()
    if P['lw']<0.5 and P['rw']<0.5: return
    bpy.context.view_layer.update(); T=torso_bvh(); tot={'R':0.0,'L':0.0}
    for it in range(30):
        steps={}
        for s_ in 'RL':
            w=P['lw'] if s_=='L' else P['rw']
            if S[s_] is None or w<0.5: continue
            fa=pb['forearm_'+s_]; hd=pb['hand_'+s_]
            pts=[(fa.head.lerp(fa.tail,0.35),R_FORE*0.85)]+[(fa.head.lerp(fa.tail,k),R_FORE+0.025) for k in (0.65,1.0)]
            pts.append((hd.head.lerp(hd.tail,0.5),R_HAND+0.025))
            pts+=[(S[s_]@v,CLR_W) for v in WP[s_]]
            worst=0;wn=None
            for p,c in pts:
                if p.z<0.03 and 0.03-p.z>worst: worst=0.03-p.z; wn=V(0,0,1)
                loc,nor,idx,d=T.find_nearest(p,0.8)
                if loc is None: continue
                sd=d if (p-loc).dot(nor)>=0 else -d
                if c-sd>worst:
                    worst=c-sd; wn=nor.copy()
                    if sd<0:
                        ax=pb['spine2'].head; h=V(p.x-ax.x,p.y-ax.y,0); wn=h.normalized() if h.length>1e-3 else CHF.copy()
            if worst>0.006 and tot[s_]<0.6: steps[s_]=wn*min(0.08,worst+0.008)
        if not steps: break
        if linked:
            st=max(steps.values(),key=lambda v:v.length)
            for s_ in 'RL':
                if S[s_] is not None: S[s_]=Matrix.Translation(st)@S[s_]; tot[s_]+=st.length
        else:
            for s_,st in steps.items(): S[s_]=Matrix.Translation(st)@S[s_]; tot[s_]+=st.length
        put(); bpy.context.view_layer.update()
    CLEAR_LOG.append(max(tot.values()))
