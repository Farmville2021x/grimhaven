
# Placeholder weapons for every weapon style, built in their hand socket's local frame:
#   +Y = along the weapon from the grip, +X (right hand) / -X (left hand) = the knuckle side (where the forearm points),
#   so a blade's edges face +-X and its flats face +-Z. Idempotent: rebuilds every Weapon_* except Weapon_Axe.
import bpy, bmesh, math
from mathutils import Vector as V, Matrix
rig=bpy.data.objects['Orc_Rig']
PAL=[(0.30,0.31,0.34),(0.80,0.82,0.86),(0.34,0.20,0.10),(0.23,0.13,0.07),(0.86,0.80,0.64),(0.80,0.58,0.18),(0.70,0.07,0.05),(0.35,0.95,0.30),(0.62,0.35,1.0),(0.85,0.82,0.70),(0.45,0.30,0.20),(0.12,0.10,0.09)]
IRON,STEEL,WOOD,LEATHER,BONE,GOLD,RED,FEL,ARCANE,STRING,LWOOD,DARK=range(12)
# Hand-painted style atlas: 16 colour columns (32 px wide each), every column painted with a
# vertical light gradient, soft blotchy noise, and lighter worn edges toward the column sides.
import random
TW,TH,CW=512,256,32
img=bpy.data.images.get('Weapon_Paint')
if img is None or tuple(img.size)!=(TW,TH):
    if img: bpy.data.images.remove(img)
    img=bpy.data.images.new('Weapon_Paint',TW,TH)
METAL={IRON,STEEL,GOLD}
WOODS={WOOD,LWOOD,LEATHER,DARK}
rnd=random.Random(7)
def vnoise(seed,n):
    r=random.Random(seed); return [r.random() for _ in range(n+2)]
px=[0.0]*(TW*TH*4)
for ci in range(16):
    c=PAL[ci] if ci<len(PAL) else (1,0,1)
    nA=vnoise(ci*11+1,TH//16); nB=vnoise(ci*13+5,TH//6)
    grain=[rnd.random() for _ in range(CW)]
    for y in range(TH):
        v=y/(TH-1)
        fy=y/16; i0=int(fy); t=fy-i0; t=t*t*(3-2*t); na=nA[i0]*(1-t)+nA[i0+1]*t
        fy2=y/6; j0=int(fy2); t2=fy2-j0; nb=nB[j0]*(1-t2)+nB[j0+1]*t2
        for x in range(CW):
            e=abs((x+0.5)/CW-0.5)*2  # 0 centre .. 1 column side (= weapon edge)
            g=0.62+0.55*v            # darker at the grip end, warmer/lighter toward the tip
            g*=0.88+0.22*na+0.08*(nb-0.5)
            if ci in WOODS: g*=0.86+0.24*grain[x]*(0.7+0.3*nb)
            col=[c[k]*g for k in range(3)]
            if ci in METAL:
                wear=max(0.0,(e-0.62)/0.38)**1.5*(0.6+0.5*nb)
                col=[col[k]+(0.95-col[k])*wear*0.75 for k in range(3)]
                if e<0.25: col=[q*0.9 for q in col]
            else:
                wear=max(0.0,(e-0.7)/0.3)*(0.5+0.5*na)
                col=[col[k]*(1+0.35*wear)+0.04*wear for k in range(3)]
            col=[col[0]*1.03,col[1]*1.0,col[2]*0.95]  # warm tint
            o=((y*TW)+ci*CW+x)*4
            px[o:o+4]=[min(1,col[0]),min(1,col[1]),min(1,col[2]),1.0]
img.pixels=px; img.pack()
for o in [o for o in bpy.data.objects if o.name.startswith('Weapon_') and o.name!='Weapon_Axe']:
    me=o.data; bpy.data.objects.remove(o); 
    if me and me.users==0: bpy.data.meshes.remove(me)
col=bpy.data.collections.get('Weapons')
if col is None:
    col=bpy.data.collections.new('Weapons'); bpy.context.scene.collection.children.link(col)
def mat(name):
    m=bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes=True
    N=m.node_tree.nodes; L=m.node_tree.links; N.clear()
    t=N.new('ShaderNodeTexImage'); t.image=img; t.interpolation='Linear'
    b=N.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value=0.8
    o=N.new('ShaderNodeOutputMaterial'); L.new(t.outputs[0],b.inputs[0]); L.new(b.outputs[0],o.inputs[0]); return m
class W:
    def __init__(s): s.bm=bmesh.new(); s.cols=[]
    def _tag(s,faces,c):
        for f in faces: f[s.cl]=c
    def start(s):
        s.cl=s.bm.faces.layers.int.new('pal'); return s
    def add_geom(s,geom,c):
        fs=[g for g in geom if isinstance(g,bmesh.types.BMFace)]
        if not fs:
            vs=[g for g in geom if isinstance(g,bmesh.types.BMVert)]
            fs=list({f for v in vs for f in v.link_faces})
        s._tag(fs,c)
    def tube(s,pts,radii,c,seg=8,caps=True,rot=0.0):
        """ring tube through pts (list of V), radius per point"""
        rings=[]
        for i,p in enumerate(pts):
            d=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
            a=V((0,0,1)) if abs(d.z)<0.9 else V((1,0,0)); u=d.cross(a).normalized(); w=d.cross(u)
            rings.append([s.bm.verts.new(p+(u*math.cos(2*math.pi*k/seg+rot)+w*math.sin(2*math.pi*k/seg+rot))*radii[i]) for k in range(seg)])
        fs=[]
        for a,b in zip(rings,rings[1:]):
            for k in range(seg): fs.append(s.bm.faces.new((a[k],a[(k+1)%seg],b[(k+1)%seg],b[k])))
        if caps:
            fs.append(s.bm.faces.new(list(reversed(rings[0])))); fs.append(s.bm.faces.new(rings[-1]))
        s._tag(fs,c); return rings
    def box(s,c0,size,c,M=None):
        r=bmesh.ops.create_cube(s.bm,size=1.0,matrix=(M or Matrix.Identity(4))@Matrix.Translation(c0)@Matrix.Diagonal((size[0],size[1],size[2],1)))
        s.add_geom(r['verts'],c)
    def sphere(s,c0,r,c,sub=1,sc=(1,1,1)):
        g=bmesh.ops.create_icosphere(s.bm,subdivisions=sub,radius=r,matrix=Matrix.Translation(c0)@Matrix.Diagonal((sc[0],sc[1],sc[2],1)))
        s.add_geom(g['verts'],c)
    def cone(s,c0,r1,r2,h,c,seg=6,M=None):
        g=bmesh.ops.create_cone(s.bm,cap_ends=True,segments=seg,radius1=r1,radius2=r2,depth=h,matrix=(M or Matrix.Identity(4))@Matrix.Translation(c0)@Matrix.Rotation(-math.pi/2,4,'X'))
        s.add_geom(g['verts'],c)
    def blade(s,y0,y1,w0,w1,th,tip,c,ec=None):
        """flat blade along +Y, edges toward +-X, flats +-Z, diamond cross-section"""
        def sec(y,w,t): return [s.bm.verts.new((w/2,y,0)),s.bm.verts.new((0,y,t/2)),s.bm.verts.new((-w/2,y,0)),s.bm.verts.new((0,y,-t/2))]
        a=sec(y0,w0,th); b=sec(y1,w1,th*0.85); tp=s.bm.verts.new((0,y1+tip,0))
        fs=[s.bm.faces.new((a[k],a[(k+1)%4],b[(k+1)%4],b[k])) for k in range(4)]
        fs+=[s.bm.faces.new((b[k],b[(k+1)%4],tp)) for k in range(4)]
        fs.append(s.bm.faces.new(list(reversed(a)))); s._tag(fs,c)
    def finish(s,name,bone,slot):
        bm=s.bm; bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
        uv=bm.loops.layers.uv.new('UVMap')
        # painted UVs: u inside the colour's column (side of column = outer edge of the part),
        # v = position along the weapon (grip end dark -> tip light)
        grp={}
        for f in bm.faces: grp.setdefault(f[s.cl],[]).append(f)
        for ci,fs in grp.items():
            vs={v for f in fs for v in f.verts}
            ys=[v.co.y for v in vs]; y0=min(ys); y1=max(ys); xm=max(max(abs(v.co.x),abs(v.co.z)) for v in vs) or 1
            for f in fs:
                for l in f.loops:
                    p=l.vert.co; e=min(1.0,max(abs(p.x),abs(p.z))/xm)
                    side=1 if (p.x+p.z)>=0 else -1
                    u=(ci+0.5+side*0.5*0.86*e)/16
                    l[uv].uv=(u,0.03+0.94*((p.y-y0)/(y1-y0) if y1-y0>1e-4 else 0.5))
        me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
        for p in me.polygons: p.use_smooth=False
        o=bpy.data.objects.new(name,me); col.objects.link(o); me.materials.append(mat('M_'+name))
        o.parent=rig; o.parent_type='BONE'; o.parent_bone=bone
        L=rig.data.bones[bone].length; o.matrix_parent_inverse=Matrix.Identity(4); o.matrix_basis=Matrix.Translation((0,-L,0))
        o['slot']=slot; o['weaponStyle']=slot.split('_',1)[1]
        print('WEAPON',name,bone,len(me.polygons),'faces',sum(len(p.vertices)-2 for p in me.polygons),'tris')
        return o
def sword(name,bone,slot,blen=0.84,bw=0.11,gw=0.30,pom=0.045):
    w=W().start()
    w.sphere(V((0,-0.135,0)),pom,GOLD,sub=1)
    w.tube([V((0,-0.11,0)),V((0,0.0,0)),V((0,0.09,0))],[0.029,0.031,0.029],LEATHER,seg=6)
    w.box(V((0,0.11,0)),(gw,0.05,0.07),IRON)
    w.sphere(V((gw/2,0.11,0)),0.03,GOLD,sub=1); w.sphere(V((-gw/2,0.11,0)),0.03,GOLD,sub=1)
    w.blade(0.135,0.135+blen,bw,bw*0.78,0.03,0.15*blen/0.84+0.02,STEEL)
    w.box(V((0,0.135+0.18*blen,0)),(bw*0.22,0.36*blen,0.034),IRON)   # dark fuller strip
    return w.finish(name,bone,slot)
sword('Weapon_Sword','hand_R_socket','weapon_sword')
sword('Weapon_DaggerR','hand_R_socket','weapon_dual',blen=0.40,bw=0.085,gw=0.17,pom=0.035)
sword('Weapon_DaggerL','hand_L_socket','weapon_dual',blen=0.40,bw=0.085,gw=0.17,pom=0.035)
# ---- bow (LEFT hand): limbs along +Y/-Y, shoots toward -X (left knuckles), string on +X; shape key 'Draw' pulls the string 0.50 m
w=W().start()
w.tube([V((0,-0.12,0)),V((0,0,0)),V((0,0.12,0))],[0.036,0.04,0.036],LEATHER,seg=6)
BR=0.17
for sgn in (1,-1):
    pts=[];rad=[]
    for i in range(7):
        t=i/6; y=sgn*(0.11+0.72*t); x=BR*(t**1.7)-0.02*math.sin(math.pi*t)
        pts.append(V((x,y,0))); rad.append(0.034-0.016*t)
    w.tube(pts,rad,DARK if False else LWOOD,seg=6)
    w.cone(V((BR,sgn*0.86,0)),0.022,0.0,0.08,BONE,seg=5,M=Matrix.Rotation(0 if sgn>0 else math.pi,4,'X'))
top=V((BR,0.83,0)); bot=V((BR,-0.83,0)); mid=V((BR,0,0))
rings=w.tube([top,mid,bot],[0.007,0.007,0.007],STRING,seg=4,caps=True)
MIDV=rings[1]
bow=w.finish('Weapon_Bow','hand_L_socket','weapon_bow')
# shape key: draw the string back (toward +X, the archer) by 0.50 m
bow.shape_key_add(name='Basis'); kd=bow.shape_key_add(name='Draw')
mids=[v.index for v in bow.data.vertices if abs(v.co.y)<0.02 and v.co.x>BR-0.02]
for i in mids: kd.data[i].co=bow.data.vertices[i].co+V((0.50,0,0))
print('BOW string mid verts',len(mids))
# ---- staff (two-handed, right hand grip at origin; left hand ~0.38 m up the shaft)
w=W().start()
w.tube([V((0,-0.80,0)),V((0,0.2,0)),V((0,1.15,0))],[0.032,0.036,0.04],WOOD,seg=6)
for y in (-0.78,0.55,1.12): w.tube([V((0,y-0.03,0)),V((0,y+0.03,0))],[0.045,0.045],GOLD if y>0 else IRON,seg=6)
w.tube([V((0,-0.86,0)),V((0,-0.80,0))],[0.02,0.04],IRON,seg=6)
for k in range(3):
    a=2*math.pi*k/3
    p0=V((0.05*math.cos(a),1.16,0.05*math.sin(a))); p1=V((0.13*math.cos(a),1.32,0.13*math.sin(a))); p2=V((0.06*math.cos(a),1.50,0.06*math.sin(a)))
    w.tube([p0,p1,p2],[0.025,0.022,0.008],DARK,seg=5)
w.sphere(V((0,1.33,0)),0.085,ARCANE,sub=1,sc=(1,1.35,1))
w.finish('Weapon_Staff','hand_R_socket','weapon_magic')
# ---- bone wand (one hand) with a small skull and fel-green eyes
w=W().start()
w.tube([V((0,-0.12,0)),V((0,0.1,0)),V((0,0.25,0)),V((0,0.40,0))],[0.024,0.026,0.022,0.02],BONE,seg=6)
for y in (-0.12,0.12,0.30): w.sphere(V((0,y,0)),0.034,BONE,sub=1,sc=(1,0.7,1))
w.tube([V((0,-0.06,0)),V((0,0.06,0))],[0.031,0.031],LEATHER,seg=6)
w.sphere(V((0,0.49,0)),0.075,BONE,sub=1,sc=(0.95,1.0,1.05))
w.box(V((0.045,0.445,0)),(0.05,0.05,0.07),BONE)
w.sphere(V((0.06,0.50,0.03)),0.018,FEL,sub=1); w.sphere(V((0.06,0.50,-0.03)),0.018,FEL,sub=1)
w.finish('Weapon_Wand','hand_R_socket','weapon_necro')
bpy.ops.wm.save_as_mainfile(filepath='/workspace/grimhaven-blender/orc-warrior/orc_warrior.blend')
print('WEAPONS DONE')
