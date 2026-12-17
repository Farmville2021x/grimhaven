
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, Euler, Quaternion

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for c in list(bpy.data.collections): bpy.data.collections.remove(c)

def V(*a):
    return Vector(a if len(a)==3 else a[0])

def look_rot(d, up=Vector((0,0,1))):
    """rotation matrix 3x3 whose Z axis = d"""
    d = Vector(d).normalized()
    if abs(d.dot(up))>0.95: up = Vector((0,1,0))
    x = up.cross(d).normalized(); y = d.cross(x)
    m = Matrix((x,y,d)).transposed()
    return m

def mat4(c, rot3=None, scale=(1,1,1)):
    T = Matrix.Translation(Vector(c))
    R = (rot3 or Matrix.Identity(3)).to_4x4()
    S = Matrix.Diagonal((scale[0],scale[1],scale[2],1))
    return T @ R @ S

def eul(rx=0,ry=0,rz=0):
    return Euler((math.radians(rx),math.radians(ry),math.radians(rz))).to_matrix()

def ell(bm, c, r, rot=None, seg=20, ring=12):
    M = mat4(c, rot if rot is not None else None, r)
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=1.0, matrix=M)

def tube(bm, pts, radii, seg=10, cap=True, flat=None, round_caps=False, twist=0.0):
    """polyline tube with per-point radii. flat=(normal Vector, factor) squashes. returns list of new verts"""
    pts=[Vector(p) for p in pts]; n=len(pts)
    # tangents
    tans=[]
    for i in range(n):
        if i==0: t=pts[1]-pts[0]
        elif i==n-1: t=pts[-1]-pts[-2]
        else: t=(pts[i+1]-pts[i-1])
        tans.append(t.normalized())
    # parallel transport frame
    up=Vector((0,0,1)) if abs(tans[0].z)<0.9 else Vector((1,0,0))
    nrm=(up - tans[0]*up.dot(tans[0])).normalized()
    rings=[]; newv=[]
    for i in range(n):
        if i>0:
            nrm=(nrm - tans[i]*nrm.dot(tans[i])).normalized()
        b=tans[i].cross(nrm)
        ring=[]
        for k in range(seg):
            a=2*math.pi*k/seg + twist*i
            r = radii[i] if not callable(radii[i]) else radii[i](a)
            off = nrm*math.cos(a)*r + b*math.sin(a)*r
            if flat is not None:
                fn,ff=flat; fn=Vector(fn).normalized(); off = off - fn*off.dot(fn)*ff
            v=bm.verts.new(pts[i]+off); ring.append(v); newv.append(v)
        rings.append(ring)
    for i in range(n-1):
        for k in range(seg):
            a,b_=rings[i][k],rings[i][(k+1)%seg]; c,d=rings[i+1][(k+1)%seg],rings[i+1][k]
            bm.faces.new((a,b_,c,d))
    if cap:
        if radii[0]>1e-4: bm.faces.new(list(reversed(rings[0])))
        if radii[-1]>1e-4: bm.faces.new(rings[-1])
        else:
            pass
    return newv

def cone(bm, base, tip, r, seg=6):
    """spike: base center, tip point"""
    base=Vector(base); tip=Vector(tip); d=tip-base
    R=look_rot(d); 
    ring=[bm.verts.new(base + R@Vector((math.cos(2*math.pi*k/seg)*r, math.sin(2*math.pi*k/seg)*r,0))) for k in range(seg)]
    t=bm.verts.new(tip)
    for k in range(seg): bm.faces.new((ring[k],ring[(k+1)%seg],t))
    bm.faces.new(list(reversed(ring)))

def capsule(bm, a, b, ra, rb, seg=16):
    a=Vector(a); b=Vector(b)
    tube(bm,[a,b],[ra,rb],seg=seg)
    ell(bm,a,(ra,ra,ra),seg=seg,ring=10); ell(bm,b,(rb,rb,rb),seg=seg,ring=10)

def bez(p0,p1,p2,n):
    p0,p1,p2=Vector(p0),Vector(p1),Vector(p2)
    return [ (1-t)**2*p0 + 2*(1-t)*t*p1 + t*t*p2 for t in [i/(n-1) for i in range(n)] ]

def obj_from_bm(bm, name, coll=None):
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob=bpy.data.objects.new(name, me)
    (coll or bpy.context.scene.collection).objects.link(ob)
    return ob

def activate(ob):
    for o in list(bpy.context.scene.objects):
        if o is not None:
            try: o.select_set(False)
            except Exception: pass
    bpy.context.view_layer.objects.active=ob; ob.select_set(True)

def apply_mod(ob, mtype, **kw):
    activate(ob)
    m=ob.modifiers.new("m", mtype)
    for k,v in kw.items(): setattr(m,k,v)
    bpy.ops.object.modifier_apply(modifier=m.name)

def remesh(ob, voxel):
    activate(ob); ob.data.remesh_voxel_size=voxel; ob.data.remesh_voxel_adaptivity=0
    bpy.ops.object.voxel_remesh()

def tris(ob):
    return sum(len(p.vertices)-2 for p in ob.data.polygons)

def decimate_to(ob, target):
    t=tris(ob)
    if t>target: apply_mod(ob,'DECIMATE',ratio=target/t, use_collapse_triangulate=True)

def shade_smooth(ob, angle=None):
    for p in ob.data.polygons: p.use_smooth=True
    if angle is not None:
        activate(ob)
        try: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
        except Exception as e: print('smooth by angle fail',e)

def join(objs, name=None):
    activate(objs[0])
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    bpy.ops.object.join()
    if name: objs[0].name=name; objs[0].data.name=name
    return objs[0]

def smart_uv(ob, angle=66, margin=0.006):
    activate(ob); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')

def extract_faces(src, name, pred, offset=0.0, coll=None):
    """copy faces of src whose center passes pred(center, normal) into a new object, pushed along normals"""
    bm=bmesh.new(); bm.from_mesh(src.data)
    bm.normal_update()
    kill=[f for f in bm.faces if not pred(f.calc_center_median(), f.normal)]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.normal_update()
    if offset:
        for v in bm.verts:
            v.co += v.normal*offset
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob=bpy.data.objects.new(name,me); (coll or bpy.context.scene.collection).objects.link(ob)
    ob.matrix_world=src.matrix_world.copy()
    return ob
