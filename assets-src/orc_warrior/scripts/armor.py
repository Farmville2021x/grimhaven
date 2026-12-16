
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from glib import *
import body as B
from body import J, hp, HC, HS

def mat(name):
    m=bpy.data.materials.get('P_'+name) or bpy.data.materials.new('P_'+name)
    return m

def part(bm, name, matname):
    ob=obj_from_bm(bm, name)
    ob.data.materials.append(mat(matname))
    return ob

def piece(name, objs):
    objs=[o for o in objs if o is not None and len(o.data.polygons)]
    ob=join(objs, name)
    shade_smooth(ob, 40)
    return ob

_bvh={}
def bvh(src):
    if src.name not in _bvh:
        dg=bpy.context.evaluated_depsgraph_get(); _bvh[src.name]=BVHTree.FromObject(src, dg)
    return _bvh[src.name]

def keep_out(ob, src, mind):
    t=bvh(src)
    for v in ob.data.vertices:
        loc,nrm,i,d=t.find_nearest(v.co)
        if loc is None: continue
        off=v.co-loc
        side=off.dot(nrm)
        if side<mind: v.co = loc + nrm*mind + (off - nrm*side)*0.5

def boundary_loops(ob):
    bm=bmesh.new(); bm.from_mesh(ob.data); bm.verts.ensure_lookup_table()
    adj={}
    for e in bm.edges:
        if e.is_boundary:
            a,b=e.verts[0].index,e.verts[1].index
            adj.setdefault(a,[]).append(b); adj.setdefault(b,[]).append(a)
    loops=[]; seen=set()
    for st in list(adj):
        if st in seen: continue
        loop=[st]; seen.add(st); prev=None; cur=st
        while True:
            nx=[n for n in adj[cur] if n!=prev and n not in seen]
            if not nx: break
            prev,cur=cur,nx[0]; loop.append(cur); seen.add(cur)
        closed = st in adj[cur] and len(loop)>2
        loops.append((loop,closed))
    bm.free(); return loops

def smooth_boundary(ob, iters=10, fac=0.5):
    me=ob.data
    for loop,closed in boundary_loops(ob):
        n=len(loop)
        if n<4: continue
        for _ in range(iters):
            co=[me.vertices[i].co.copy() for i in loop]
            for k in range(n):
                if not closed and (k==0 or k==n-1): continue
                a=co[(k-1)%n]; b=co[(k+1)%n]
                me.vertices[loop[k]].co = co[k].lerp((a+b)/2,fac)

def trim_from(ob, src, r, matname, step=2, lift=0.0):
    bm=bmesh.new(); t=bvh(src); made=False
    for loop,closed in boundary_loops(ob):
        if len(loop)<6: continue
        pts=[ob.data.vertices[i].co.copy() for i in loop][::step]
        if closed: pts.append(pts[0])
        if lift:
            pts=[p+(t.find_nearest(p)[1] or Vector((0,0,0)))*lift for p in pts]
        tube(bm,pts,[r]*len(pts),seg=5,cap=not closed); made=True
    if not made: bm.free(); return None
    return part(bm,ob.name+'_trim',matname)

def shell(src, name, pred, offset, matname, smooth=6, thick=0.012, mind=None, dec=0.5, trim=None):
    ob=extract_faces(src, name, pred, offset)
    if smooth: apply_mod(ob,'SMOOTH',factor=0.6,iterations=smooth)
    if dec and dec<1 and len(ob.data.polygons)>40: apply_mod(ob,'DECIMATE',ratio=dec,use_collapse_triangulate=True)
    smooth_boundary(ob, 12, 0.5)
    keep_out(ob, src, mind if mind is not None else offset*0.85)
    tr=None
    if trim: tr=trim_from(ob, src, trim[0], trim[1], lift=thick*0.5)
    if thick: apply_mod(ob,'SOLIDIFY',thickness=thick,offset=1.0,use_rim=True,use_even_offset=False)
    ob.data.materials.append(mat(matname))
    if tr: ob=join([ob,tr],name)
    return ob

def fur_ring(bm, center, rx, ry, n, length, rad=0.035, droop=0.6, up=0.0, jitter=0.25, seed=1, skip_front=False):
    rnd=random.Random(seed); c=Vector(center)
    for i in range(n):
        a=2*math.pi*(i+rnd.uniform(-0.3,0.3))/n
        if skip_front and math.sin(a)<-0.55: continue
        out=Vector((math.cos(a)*rx, math.sin(a)*ry, 0))
        o=out.normalized()
        L=length*(1+rnd.uniform(-jitter,jitter))
        p0=c+out; p1=p0+o*L*0.5+Vector((0,0,-droop*L*0.3+up*L*0.5)); p2=p0+o*L*0.8+Vector((0,0,-droop*L+up*L))
        tube(bm,[p0,p1,p2],[rad*(1+rnd.uniform(-0.2,0.2)),rad*0.75,0.004],seg=5,cap=True,flat=(o,0.6))

def ell_band(bm, M, zlo, zhi, seg=18, ring=12):
    """ellipsoid (unit sphere transformed by M) keeping only verts with local z in [zlo,zhi]"""
    tmp=bmesh.new(); bmesh.ops.create_uvsphere(tmp,u_segments=seg,v_segments=ring,radius=1.0)
    kill=[v for v in tmp.verts if not (zlo<=v.co.z<=zhi)]
    bmesh.ops.delete(tmp, geom=kill, context='VERTS')
    bmesh.ops.transform(tmp, matrix=M, verts=tmp.verts)
    me=bpy.data.meshes.new('t'); tmp.to_mesh(me); tmp.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)

def skull(bm_bone, bm_dark, c, fwd, up, size):
    c=Vector(c); f=Vector(fwd).normalized(); u=(Vector(up)-f*Vector(up).dot(f)).normalized(); r=u.cross(f)
    R=Matrix((r,f,u)).transposed()   # local x=r, y=fwd, z=up
    def L(x,y,z): return c+R@(Vector((x,y,z))*size)
    ell(bm_bone,L(0,0,0.15),(0.9*size,0.85*size,0.8*size),rot=R,seg=10,ring=7)
    ell(bm_bone,L(0,0.25,-0.45),(0.55*size,0.5*size,0.35*size),rot=R,seg=8,ring=5)
    for sx in (1,-1): ell(bm_dark,L(0.33*sx,0.72,0.0),(0.2*size,0.12*size,0.2*size),rot=R,seg=8,ring=6)
    ell(bm_dark,L(0,0.8,-0.25),(0.09*size,0.06*size,0.1*size),rot=R,seg=6,ring=4)

# ---------------- pieces ----------------
def shoulders():
    objs=[]
    for s in (1,-1):
        j=J['L' if s>0 else 'R']
        C=Vector(j['shoulder'])+Vector((0.05*s,0.0,0.09))
        R=eul(0,-24*s,0)
        sc=Vector((0.245,0.24,0.2))
        def Lp(v): return C+R@Vector((v.x*sc.x,v.y*sc.y,v.z*sc.z))
        M=mat4(C,R,sc)
        bm=bmesh.new(); ell_band(bm,M,-0.25,1.01,seg=14,ring=10); o=part(bm,'sd%d'%s,'iron')
        apply_mod(o,'SOLIDIFY',thickness=0.028,offset=-1.0,use_rim=True,use_even_offset=True); objs.append(o)
        # lower lame
        M2=mat4(C+R@Vector((0.03*s,0,-0.075)),R,(0.265,0.255,0.2))
        bm=bmesh.new(); ell_band(bm,M2,-0.6,-0.12,seg=14,ring=9); o=part(bm,'sl%d'%s,'iron')
        apply_mod(o,'SOLIDIFY',thickness=0.022,offset=-1.0,use_rim=True); objs.append(o)
        # brass trims
        bm=bmesh.new()
        for zl,sc2,dz in ((-0.25,1.0,0.0),(-0.6,1.0,-0.075)):
            pts=[]; rr=math.sqrt(max(0,1-zl*zl))
            for k in range(19):
                a=2*math.pi*k/18; pts.append(Vector((math.cos(a)*rr,math.sin(a)*rr,zl)))
            scl=sc if dz==0 else Vector((0.265,0.255,0.2)); cc=C if dz==0 else C+R@Vector((0.03*s,0,dz))
            wp=[cc+R@Vector((p.x*scl.x,p.y*scl.y,p.z*scl.z)) for p in pts]
            tube(bm,wp,[0.016]*len(wp),seg=5,cap=False)
        # ridge band over the top
        pts=[Vector((0, math.cos(a), math.sin(a))) for a in [math.radians(x) for x in range(-14, 195, 15)]]
        tube(bm,[Lp(p)*1.0+ (Lp(p)-C).normalized()*0.004 for p in pts],[0.02]*len(pts),seg=6,cap=True)
        # rivets
        for k in range(0):
            a=2*math.pi*k/7; rr=math.sqrt(1-0.0625)
            p=Lp(Vector((math.cos(a)*rr,math.sin(a)*rr,-0.17)))
            ell(bm,p+(p-C).normalized()*0.01,(0.014,)*3,seg=5,ring=3)
        objs.append(part(bm,'sb%d'%s,'brass'))
        # spikes along the ridge
        bm=bmesh.new()
        for a,L in ((60,0.17),(95,0.22),(130,0.15)):
            ar=math.radians(a); p=Vector((0,math.cos(ar),math.sin(ar)))
            # tilt spikes outward a bit
            p=Vector((0.25,p.y,p.z)).normalized()
            base=Lp(p); n=(R@Vector((p.x/sc.x,p.y/sc.y,p.z/sc.z))).normalized()
            cone(bm,base-n*0.01,base+n*L,0.035,seg=6)
        objs.append(part(bm,'ss%d'%s,'steel'))
        # skull emblem on the outer face, and a curved horn at the back
        bb=bmesh.new(); bd=bmesh.new()
        p=Vector((0.82,-0.45,0.15)).normalized(); base=Lp(p); n=(R@Vector((p.x/sc.x,p.y/sc.y,p.z/sc.z))).normalized()
        skull(bb,bd,base+n*0.035,n,(0,0,1),0.07)
        q=Vector((0.35,0.75,0.55)).normalized(); hb=Lp(q)
        hp_=bez(hb-Vector((0,0,0.02)),hb+Vector((0.12*s,0.12,0.2)),hb+Vector((0.24*s,0.03,0.33)),7)
        tube(bb,hp_,[0.06,0.055,0.048,0.038,0.026,0.014,0.002],seg=8)
        objs.append(part(bb,'sk%d'%s,'bone')); objs.append(part(bd,'skd%d'%s,'dark'))
    return piece('Armor_Shoulders',objs)

def chest(src):
    objs=[]
    def jerk(c,n):
        if c.z<0.93 or c.z>1.62: return False
        if abs(c.x)>0.42: return False
        if c.z>1.44 and abs(c.x)>0.34: return False
        if c.z>1.50 and abs(c.x)<0.17 and c.y<0.06: return False   # neck opening
        return True
    objs.append(shell(src,'cj',jerk,0.03,'leather',smooth=8,thick=0.0,dec=0.45,mind=0.026,trim=(0.012,'leather_dark')))
    # modelled breastplate: a curved oval cut from an ellipsoid, plus a red enamel panel
    for nm,mt,rad,cut,th in (('cp','steel',(0.31,0.31,0.21),-0.5,0.02),('cr','red',(0.315,0.322,0.214),-0.8,0.006)):
        tmp=bmesh.new(); bmesh.ops.create_uvsphere(tmp,u_segments=28,v_segments=18,radius=1.0)
        bmesh.ops.delete(tmp,geom=[v for v in tmp.verts if v.co.y>cut],context='VERTS')
        bmesh.ops.transform(tmp,matrix=mat4((0,-0.03,1.30),eul(-8,0,0),rad),verts=tmp.verts)
        o=part(tmp,nm,mt)
        tr=trim_from(o,src,0.016,'brass',step=1,lift=0.0) if mt=='steel' else None
        apply_mod(o,'SOLIDIFY',thickness=th,offset=1.0,use_rim=True)
        objs.append(o)
        if tr: objs.append(tr)

    bm=bmesh.new()
    # central boss with a skull and spike
    c=Vector((0,-0.365,1.31))
    bb=bmesh.new(); bd=bmesh.new(); skull(bb,bd,c,(0,-1,0.15),(0,0,1),0.075)
    objs.append(part(bb,'csk','bone')); objs.append(part(bd,'cskd','dark'))
    # straps over shoulders (leather) and buckles
    bm=bmesh.new()

    # fur mantle around the neck
    bm=bmesh.new(); fur_ring(bm,(0,0.05,1.57),0.25,0.23,14,0.16,rad=0.085,droop=0.8,up=0.2,seed=3)
    fur_ring(bm,(0,0.06,1.53),0.31,0.28,13,0.15,rad=0.08,droop=1.2,seed=7)
    objs.append(part(bm,'cf','fur'))
    return piece('Armor_Chest',objs)

def belt(src):
    objs=[]
    def band(c,n): return 0.9<c.z<1.03 and abs(c.x)<0.45
    objs.append(shell(src,'bb',band,0.055,'leather_dark',smooth=10,thick=0.02,dec=0.35))
    # buckle: brass plate + skull
    bm=bmesh.new(); ell(bm,(0,-0.27,0.97),(0.11,0.03,0.08),seg=12,ring=8); objs.append(part(bm,'bk','brass'))
    bb=bmesh.new(); bd=bmesh.new(); skull(bb,bd,(0,-0.295,0.975),(0,-1,0),(0,0,1),0.06)
    objs.append(part(bb,'bks','bone')); objs.append(part(bd,'bksd','dark'))
    # front loin flap (red cloth) with iron trim
    bm=bmesh.new()
    cols=7; rows=6; W=0.30; H=0.42
    vs=[]
    for r in range(rows+1):
        row=[]
        for k in range(cols+1):
            u=k/cols-0.5; v=r/rows
            x=u*W*(1-0.25*v); z=0.94-v*H; y=-0.26-0.0*v+abs(u)*0.08 - 0.03*math.sin(v*math.pi)
            row.append(bm.verts.new((x,y,z)))
        vs.append(row)
    for r in range(rows):
        for k in range(cols): bm.faces.new((vs[r][k],vs[r][k+1],vs[r+1][k+1],vs[r+1][k]))
    o=part(bm,'bf','red'); apply_mod(o,'SOLIDIFY',thickness=0.012,offset=0.0,use_rim=True); objs.append(o)
    bm=bmesh.new(); tube(bm,[Vector((x,-0.265+abs(x/W)*0.08,0.94-H)) for x in [ -W*0.375, 0, W*0.375]],[0.016]*3,seg=6); objs.append(part(bm,'bft','iron'))
    # side tassets: iron plates on the hips
    for s in (1,-1):
        def tas(c,n,s=s): return 0.72<c.z<0.93 and 0.16<c.x*s<0.45 and n.x*s>0.35 and c.y<0.12
        objs.append(shell(src,'bt%d'%s,tas,0.07,'iron',smooth=8,thick=0.016,trim=(0.011,'brass')))
    # hanging chain on the left hip
    bm=bmesh.new()
    for i in range(6):
        c=Vector((0.3,-0.16+0.045*i,0.93-0.06*math.sin(math.pi*i/5)))
        R=eul(90 if i%2 else 0,0,90)
        ell(bm,c,(0.03,0.018,0.008),rot=R,seg=6,ring=3)
    objs.append(part(bm,'bch','steel'))
    return piece('Armor_Belt',objs)

def legs(src):
    objs=[]
    def pants(c,n): return 0.28<c.z<0.98 and abs(c.x)<0.48
    objs.append(shell(src,'lp',pants,0.033,'leather',smooth=4,thick=0.0,mind=0.029,dec=0.5))
    for s in (1,-1):
        j=J['L' if s>0 else 'R']; kn=Vector(j['knee'])
        c=kn+Vector((0.005*s,-0.085,0.015)); R=eul(-12,0,0)
        bm=bmesh.new(); ell_band(bm,mat4(c,R,(0.115,0.075,0.12)),-1.01,1.01,seg=12,ring=8)
        # keep front half
        o=part(bm,'kc%d'%s,'iron')
        bm2=bmesh.new(); bm2.from_mesh(o.data); bmesh.ops.delete(bm2,geom=[v for v in bm2.verts if v.co.y>c.y+0.02],context='VERTS'); bm2.to_mesh(o.data); bm2.free()
        apply_mod(o,'SOLIDIFY',thickness=0.018,offset=-1.0,use_rim=True); objs.append(o)
        bm=bmesh.new(); cone(bm,c+Vector((0,-0.06,0)),c+Vector((0,-0.17,0.03)),0.03,seg=6); objs.append(part(bm,'ks%d'%s,'steel'))
        # thigh wraps
        bm=bmesh.new(); hp_=Vector(j['hip'])
        for t in (0.35,0.6):
            p=hp_.lerp(kn,t); r=0.19-0.06*t
            ring=[p+Vector((math.cos(a)*r*1.05,math.sin(a)*r,0.03*math.sin(a))) for a in [2*math.pi*k/14 for k in range(15)]]
            tube(bm,ring,[0.02]*15,seg=5,cap=False,flat=((0,0,1),0.5))
        objs.append(part(bm,'lw%d'%s,'leather_dark'))
    return piece('Armor_Legs',objs)

def boots(src):
    objs=[]
    def b(c,n): return c.z<0.46 and abs(c.x)<0.5
    o=shell(src,'bo',b,0.04,'leather_dark',smooth=12,thick=0.0,mind=0.032,dec=0.55)
    for v in o.data.vertices:
        if v.co.z<-0.012: v.co.z=-0.012
    objs.append(o)
    for s in (1,-1):
        j=J['L' if s>0 else 'R']; an=Vector(j['ankle']); kn=Vector(j['knee'])
        def gr(c,n,s=s): return 0.15<c.z<0.43 and n.y<-0.15 and abs(abs(c.x)-0.24)<0.13 and c.x*s>0
        objs.append(shell(src,'gr%d'%s,gr,0.065,'iron',smooth=10,thick=0.016,trim=(0.012,'steel')))
        def grr(c,n,s=s): return 0.2<c.z<0.39 and n.y<-0.6 and abs(abs(c.x)-0.24)<0.07 and c.x*s>0
        objs.append(shell(src,'grr%d'%s,grr,0.084,'red',smooth=10,thick=0.006))
        bm=bmesh.new()
        p=an.lerp(kn,0.45)+Vector((0,-0.14,0)); cone(bm,p,p+Vector((0,-0.12,0.05)),0.028,seg=6)
        objs.append(part(bm,'bs%d'%s,'steel'))

        bm=bmesh.new(); top=an.lerp(kn,0.72); fur_ring(bm,(top.x,top.y+0.01,top.z),0.13,0.13,9,0.1,rad=0.065,droop=1.1,seed=11+s)
        objs.append(part(bm,'bf%d'%s,'fur'))
    return piece('Armor_Boots',objs)

def gloves(src):
    objs=[]
    for s in (1,-1):
        j=J['L' if s>0 else 'R']; el,wr=Vector(j['elbow']),Vector(j['wrist']); fa=wr-el; d=fa.normalized(); Lf=fa.length
        def t_of(c): return (c-el).dot(d)/Lf
        def hand(c,n,s=s): return c.x*s>0.3 and t_of(c)>0.96 and c.z<0.95 and (c-wr).length<0.42 and ((c-el)-d*(c-el).dot(d)).length<0.24
        objs.append(shell(src,'gh%d'%s,hand,0.019,'leather_dark',smooth=1,thick=0.0,mind=0.016,dec=0.42))
        def brc(c,n,s=s): return c.x*s>0.3 and 0.3<t_of(c)<0.99 and ((c-el)-d*(c-el).dot(d)).length<0.2
        objs.append(shell(src,'gb%d'%s,brc,0.032,'iron',smooth=10,thick=0.016,dec=0.4,trim=(0.013,'brass')))
        out=Vector((s,0,0)); out=(out-d*out.dot(d)).normalized()
        def brr(c,n,s=s,out=out): return c.x*s>0.3 and 0.4<t_of(c)<0.93 and n.dot(out)>0.55 and ((c-el)-d*(c-el).dot(d)).length<0.2
        objs.append(shell(src,'gr%d'%s,brr,0.05,'red',smooth=8,thick=0.006))
        bm=bmesh.new()
        for t in (0.5,0.68,0.86):
            p=el+fa*t; tt=bvh(src).find_nearest(p+out*0.3)
            base=tt[0]+out*0.035
            cone(bm,base,base+out*0.12-d*0.03,0.026,seg=6)
        objs.append(part(bm,'gs%d'%s,'steel'))
        # knuckle studs on the back of the hand
        wr_,dd,nn,side=B.hand_frame(s)
        bm=bmesh.new()
        for off in (0.072,0.024,-0.024,-0.07):
            k=wr_+dd*0.195+side*off-nn*0.045
            cone(bm,k,k-nn*0.04+dd*0.01,0.014,seg=5)
        objs.append(part(bm,'gk%d'%s,'steel'))
        # cuff band at the wrist
        bm=bmesh.new(); c=el+fa*0.98; R=look_rot(d)
        ring=[c+R@Vector((math.cos(a)*0.1,math.sin(a)*0.095,0)) for a in [2*math.pi*k/14 for k in range(15)]]
        tube(bm,ring,[0.02]*15,seg=5,cap=False); objs.append(part(bm,'gc%d'%s,'brass'))
    return piece('Armor_Gloves',objs)

def helm(src):
    objs=[]
    def cap(c,n): return c.z>HC.z+0.06*HS and c.y>HC.y-0.13*HS and abs(c.x)<0.2
    o=shell(src,'hc',cap,0.022,'iron',smooth=8,thick=0.016,dec=0.35,trim=(0.018,'brass')); objs.append(o)
    t=bvh(src)
    bm=bmesh.new()
    for a,L in ((-55,0.11),(-20,0.15),(20,0.15),(55,0.11)):   # mohawk of spikes front to back
        ar=math.radians(a); probe=hp(0,0.035+math.sin(ar)*0.12,0.085+math.cos(ar)*0.2)
        hit=t.ray_cast(probe+Vector((0,0,0.3)),Vector((0,0,-1)))
        base=(hit[0] if hit[0] is not None else probe)+Vector((0,0,0.02)); n=Vector((0,math.sin(ar)*0.6,1)).normalized()
        cone(bm,base,base+n*L,0.03,seg=6)
    objs.append(part(bm,'hs','steel'))
    return piece('Armor_Helm',objs)

def axe():
    """built in socket space: +Y along the haft (bone axis), origin = grip, +X = blade side"""
    objs=[]
    bm=bmesh.new(); tube(bm,[(0,-0.42,0),(0,0.0,0),(0,0.9,0)],[0.03,0.032,0.03],seg=8); objs.append(part(bm,'ah','wood'))
    bm=bmesh.new()
    for y in [ -0.12+0.032*i for i in range(9)]:
        tube(bm,[(0,y-0.012,0),(0,y+0.012,0)],[0.037,0.037],seg=8)
    for y in (0.3,0.42):
        tube(bm,[(0,y-0.01,0),(0,y+0.01,0)],[0.035,0.035],seg=8)
    objs.append(part(bm,'aw','leather_dark'))
    bm=bmesh.new()
    tube(bm,[(0,-0.46,0),(0,-0.40,0),(0,-0.36,0)],[0.03,0.05,0.04],seg=8)
    cone(bm,(0,-0.45,0),(0,-0.6,0),0.03,seg=6)
    tube(bm,[(0,0.72,0),(0,0.76,0),(0,1.0,0),(0,1.04,0)],[0.045,0.055,0.055,0.045],seg=8)
    cone(bm,(0,1.03,0),(0,1.2,0),0.035,seg=6)
    cone(bm,(-0.04,0.9,0),(-0.24,0.87,0),0.04,seg=6)
    objs.append(part(bm,'ac','iron'))
    # blade profile (x,y), extruded thick at the spine thin at the edge
    prof=[(0.04,1.02),(0.10,1.06),(0.2,1.1),(0.32,1.17),(0.44,1.28),(0.52,1.2),(0.58,1.08),(0.61,0.95),(0.61,0.82),(0.57,0.68),(0.5,0.56),(0.4,0.45),(0.35,0.55),(0.27,0.64),(0.16,0.7),(0.04,0.74)]
    def blade(profile, zt, inset=0.0, name='ab', m='steel', yz=0.0):
        bm=bmesh.new()
        f=[bm.verts.new((x,y,zt)) for x,y in profile]; b=[bm.verts.new((x,y,-zt)) for x,y in profile]
        bm.faces.new(f); bm.faces.new(list(reversed(b)))
        n=len(profile)
        for i in range(n): bm.faces.new((f[i],b[i],b[(i+1)%n],f[(i+1)%n]))
        for v in bm.verts:
            k=max(0.0,min(1.0,(v.co.x-0.08)/0.45)); v.co.z*= (1.0-0.8*k)
        bmesh.ops.triangulate(bm,faces=bm.faces[:])
        return part(bm,name,m)
    def sc_(pl): return [(0.04+(x-0.04)*1.12, 0.88+(y-0.88)*1.1) for x,y in pl]
    prof=sc_(prof)
    objs.append(blade(prof,0.03))
    # brass inlay band near the spine + red runes plate
    inl=[(0.07,1.0),(0.2,1.06),(0.34,1.12),(0.36,0.66),(0.2,0.73),(0.07,0.77)]
    inl=sc_(inl); objs.append(blade(inl,0.034,name='ai',m='brass'))
    inr=[(0.12,0.97),(0.2,1.0),(0.29,1.03),(0.3,0.75),(0.2,0.79),(0.12,0.81)]
    inr=sc_(inr); objs.append(blade(inr,0.036,name='ar',m='red'))
    o=piece('Weapon_Axe',objs)
    return o
