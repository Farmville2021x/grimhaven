
import bpy, bmesh, math
from mathutils import Vector, Matrix
from glib import *

# ---- joint layout (Blender: Z up, character faces -Y, left side = +X) ----
def J_side(s):
    return dict(
        clav=(0.07*s,-0.02,1.53), shoulder=(0.41*s,0.0,1.49), elbow=(0.66*s,0.05,1.12), wrist=(0.81*s,-0.04,0.80),
        hand_end=(0.87*s,-0.06,0.60),
        hip=(0.16*s,0.02,0.85), knee=(0.24*s,-0.05,0.47), ankle=(0.25*s,0.03,0.12), ball=(0.26*s,-0.13,0.04), toe=(0.265*s,-0.25,0.04))
J = dict(root=(0,0,0), pelvis=(0,0.02,0.90), spine1=(0,0.01,1.08), spine2=(0,0.03,1.23), chest=(0,0.04,1.38), neck=(0,-0.05,1.56), head=(0,-0.13,1.66), head_end=(0,-0.17,1.92))
J['L']=J_side(1); J['R']=J_side(-1)

def hand_frame(s):
    j=J['L' if s>0 else 'R']
    el,wr=Vector(j['elbow']),Vector(j['wrist'])
    d=(wr-el).normalized()
    n=Vector((-s,0,0)); n=(n-d*n.dot(d)).normalized()   # palm normal toward body
    side=d.cross(n).normalized()
    if side.y>0: side=-side   # side points forward (thumb side)
    return wr,d,n,side

def build_hand(bm, s):
    wr,d,n,side=hand_frame(s)
    palm=wr+d*0.10
    ell(bm, palm, (0.11,0.06,0.125), rot=Matrix((side,n,d)).transposed())   # width along side, thick along n, len along d
    ell(bm, wr+d*0.03, (0.08,0.06,0.07), rot=Matrix((side,n,d)).transposed())
    for i,off in enumerate([0.072,0.024,-0.024,-0.07]):
        rr=0.036 if i<3 else 0.031
        k=palm+d*0.095+side*off - n*0.008
        L=1.0 if i in (1,2) else 0.85
        p1=k+d*0.06*L+n*0.01; p2=p1+d*0.045*L+n*0.03; p3=p2+d*0.02*L+n*0.035
        tube(bm,[k,p1,p2,p3],[rr*1.05,rr,rr*0.95,rr*0.8],seg=8)
        ell(bm,k,(rr*1.15,)*3,seg=10,ring=6); ell(bm,p3,(rr*0.8,)*3,seg=8,ring=6)
        ell(bm,p1,(rr*1.02,)*3,seg=8,ring=6); ell(bm,p2,(rr*0.97,)*3,seg=8,ring=6)
    # thumb
    t0=wr+d*0.06+side*0.08+n*0.025; t1=t0+side*0.04+d*0.06+n*0.04; t2=t1+d*0.045+n*0.035
    tube(bm,[t0,t1,t2],[0.042,0.034,0.027],seg=8); ell(bm,t2,(0.027,)*3,seg=8,ring=6); ell(bm,t1,(0.035,)*3,seg=8,ring=6)
    ell(bm, t0, (0.055,0.045,0.055))

def build_arm(bm, s):
    j=J['L' if s>0 else 'R']
    sh,el,wr=Vector(j['shoulder']),Vector(j['elbow']),Vector(j['wrist'])
    ua=(el-sh); fa=(wr-el)
    R=look_rot(ua)
    # deltoid: big cap
    ell(bm, sh+Vector((0.035*s,0,0.03)), (0.165,0.17,0.16))
    ell(bm, sh+ua*0.22+Vector((0.02*s,-0.03,0)), (0.13,0.12,0.16), rot=R)
    capsule(bm, sh, el, 0.15, 0.11)
    # biceps (front) / triceps (back)
    ell(bm, sh+ua*0.55+Vector((0,-0.05,0)), (0.125,0.11,0.19), rot=R)
    ell(bm, sh+ua*0.45+Vector((0,0.055,0)), (0.11,0.105,0.2), rot=R)
    # forearm
    Rf=look_rot(fa)
    capsule(bm, el, wr, 0.115, 0.085)
    ell(bm, el+fa*0.3+Vector((0.01*s,-0.02,0)), (0.14,0.125,0.19), rot=Rf)
    ell(bm, el+fa*0.12+Vector((0.02*s,0.0,0)), (0.115,0.115,0.11), rot=Rf)
    build_hand(bm, s)

def build_leg(bm, s):
    j=J['L' if s>0 else 'R']
    hp,kn,an,ba,to=[Vector(j[k]) for k in ('hip','knee','ankle','ball','toe')]
    th=kn-hp; sn=an-kn
    capsule(bm, hp, kn, 0.18, 0.12)
    ell(bm, hp+th*0.4+Vector((0.02*s,-0.05,0)), (0.13,0.12,0.22), rot=look_rot(th))   # quads
    ell(bm, hp+th*0.35+Vector((-0.05*s,0.02,0)), (0.11,0.12,0.2), rot=look_rot(th))   # inner thigh
    ell(bm, Vector((0.11*s,0.11,0.90)), (0.155,0.115,0.145))   # glute
    ell(bm, kn+Vector((0,-0.035,0.01)), (0.085,0.07,0.08))   # knee cap
    capsule(bm, kn, an, 0.1, 0.065)
    ell(bm, kn+sn*0.3+Vector((0.0,0.055,0)), (0.095,0.085,0.15), rot=look_rot(sn))   # calf
    # foot
    ell(bm, an+Vector((0,0.0,-0.02)), (0.075,0.08,0.07))
    ell(bm, (an+ba)/2+Vector((0,0,-0.02)), (0.088,0.13,0.06), rot=look_rot(ba-an))
    for i,off in enumerate([-0.05,-0.017,0.016,0.048]):
        b=ba+Vector((off,0,0.0)); t=b+Vector((off*0.15,-0.08+abs(off)*0.4,-0.012))
        tube(bm,[b,t],[0.03,0.024],seg=8); ell(bm,t,(0.024,0.026,0.022),seg=8,ring=6)

def build_torso(bm):
    ell(bm,(0,0.03,0.93),(0.27,0.18,0.17))           # pelvis
    ell(bm,(0,-0.04,1.10),(0.26,0.21,0.19))          # belly
    ell(bm,(0,0.02,1.36),(0.37,0.255,0.245))           # ribcage
    for s in (1,-1):
        ell(bm,(0.15*s,-0.16,1.41),(0.175,0.1,0.13),rot=eul(0,-12*s,0))   # pecs
        ell(bm,(0.19*s,0.10,1.32),(0.17,0.13,0.22),rot=eul(0,10*s,0))      # lats
        ell(bm,(0.19*s,0.07,1.57),(0.22,0.14,0.12),rot=eul(0,-22*s,0))      # traps
        ell(bm,(0.17*s,-0.10,1.17),(0.08,0.12,0.14))                        # obliques
    ell(bm,(0,0.14,1.47),(0.24,0.13,0.17))          # hunch
    ell(bm,(0,-0.19,1.15),(0.14,0.07,0.15))         # abs
    
    capsule(bm,(0,0.0,1.50),(0,-0.11,1.65),0.12,0.105)  # neck


HC=Vector((0,-0.19,1.695)); HS=1.12
def hp(x,y,z): return HC+Vector((x,y,z))*HS
def hr(*r): return tuple(v*HS for v in r)

def build_head(bm):
    ell(bm,hp(0,0.035,0.085),hr(0.118,0.135,0.105),rot=eul(-20,0,0))   # cranium
    ell(bm,hp(0,0.09,0.04),hr(0.108,0.1,0.1))                           # back of skull
    ell(bm,hp(0,-0.04,0.0),hr(0.112,0.1,0.1))                           # face block
    ell(bm,hp(0,-0.08,0.095),hr(0.1,0.06,0.055),rot=eul(-35,0,0))       # sloped forehead
    for s in (1,-1):
        ell(bm,hp(0.05*s,-0.118,0.058),hr(0.064,0.045,0.03),rot=eul(15,-24*s,0))  # angry brows
        ell(bm,hp(0.075*s,-0.098,0.0),hr(0.046,0.045,0.036))                    # cheekbones
        ell(bm,hp(0.10*s,-0.02,-0.06),hr(0.046,0.062,0.065))                    # masseter
        ell(bm,hp(0.028*s,-0.142,-0.03),hr(0.025,0.026,0.021))                  # nostrils
        base=hp(0.105*s,0.0,0.015); tip=hp(0.215*s,0.1,0.11)
        tube(bm,[base,base.lerp(tip,0.45)+Vector((0,0,0.012)),tip],[0.038*HS,0.026*HS,0.002],seg=10,flat=((0.25*s,-0.9,0.35),0.65))
    ell(bm,hp(0,-0.124,0.044),hr(0.03,0.035,0.03))                      # glabella
    ell(bm,hp(0,-0.132,0.01),hr(0.03,0.035,0.045),rot=eul(-20,0,0))     # nose bridge
    ell(bm,hp(0,-0.15,-0.022),hr(0.042,0.036,0.03))                     # nose tip
    ell(bm,hp(0,-0.112,-0.055),hr(0.088,0.062,0.042))                   # muzzle
    ell(bm,hp(0,-0.07,-0.1),hr(0.128,0.1,0.062))                        # jaw
    ell(bm,hp(0,-0.14,-0.112),hr(0.088,0.058,0.052))                    # chin (underbite)
    ell(bm,hp(0,-0.162,-0.07),hr(0.074,0.032,0.022))                    # lower lip

def head_cutters(bm):
    for s in (1,-1): ell(bm,hp(0.046*s,-0.135,0.022),hr(0.03,0.03,0.022),seg=16,ring=10)
    ell(bm,hp(0,-0.17,-0.051),hr(0.062,0.03,0.006),seg=16,ring=8)

def head_extras(bm):
    for s in (1,-1):
        ell(bm,hp(0.046*s,-0.113,0.022),hr(0.018,0.013,0.013),seg=12,ring=8)
        pts=bez(hp(0.05*s,-0.15,-0.085),hp(0.07*s,-0.2,-0.04),hp(0.088*s,-0.19,0.02),6)
        tube(bm,pts,[0.022*HS,0.02*HS,0.017*HS,0.012*HS,0.007*HS,0.0015],seg=8)
        cone(bm,hp(0.022*s,-0.165,-0.062),hp(0.024*s,-0.17,-0.04),0.008,seg=5)

def build_body():
    bm=bmesh.new()
    build_torso(bm); build_head(bm)
    for s in (1,-1): build_arm(bm,s); build_leg(bm,s)
    ob=obj_from_bm(bm,'Orc_Body')
    remesh(ob,0.0065)
    bmc=bmesh.new(); head_cutters(bmc); cut=obj_from_bm(bmc,'cut')
    activate(ob); m=ob.modifiers.new('b','BOOLEAN'); m.object=cut; m.operation='DIFFERENCE'; m.solver='EXACT'
    bpy.ops.object.modifier_apply(modifier=m.name); bpy.data.objects.remove(cut)
    apply_mod(ob,'LAPLACIANSMOOTH',lambda_factor=0.8,iterations=5,use_volume_preserve=True)
    apply_mod(ob,'SMOOTH',factor=0.5,iterations=2)
    # flatten soles
    for v in ob.data.vertices:
        if v.co.z<0.0: v.co.z=0.0
    vg=ob.vertex_groups.new(name='detail')
    for v in ob.data.vertices:
        w=1.0
        if v.co.z>1.52 and v.co.y<-0.08: w=0.15
        elif v.co.z<0.85 and abs(v.co.x)>0.72: w=0.35
        elif v.co.z<0.12: w=0.4
        vg.add([v.index],w,'REPLACE')
    activate(ob); m=ob.modifiers.new('d','DECIMATE'); m.ratio=4300/tris(ob); m.vertex_group='detail'; m.vertex_group_factor=1.0; m.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=m.name)
    g=ob.vertex_groups.get('detail')
    if g: ob.vertex_groups.remove(g)
    shade_smooth(ob)
    bmx=bmesh.new(); head_extras(bmx); ex=obj_from_bm(bmx,'Orc_HeadExtras'); shade_smooth(ex)
    return ob, ex
