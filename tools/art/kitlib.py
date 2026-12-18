# Grimhaven kit library for Blender 4.2 (headless). Builds organic low-poly pieces that share one painted atlas.
# Conventions: Blender Z-up meters, exported Y-up glTF. 1 m = 21 game units (2 m hero = 42 units, 1 tile = 1.524 m).
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

KIT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ATLAS = os.path.join(KIT, 'models', 'kit_atlas.jpg')
ORDER = ['planks', 'timber', 'plaster', 'roof', 'slate', 'stone', 'rock', 'crypt',
         'turf', 'leaf', 'pine', 'iron', 'brass', 'cloth', 'canvas', 'earth']
CELL = {k: i for i, k in enumerate(ORDER)}
INSET = 4.0 / 512.0
TILE = 1.524

def srgb(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))

# ------------------------------------------------------------------ geometry wrapper
class Geo:
    def __init__(self, bm=None):
        self.bm = bm if bm is not None else bmesh.new()
    def copy(self):
        return Geo(self.bm.copy())
    def tf(self, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
        if isinstance(scale, (int, float)): scale = (scale, scale, scale)
        M = Matrix.Translation(Vector(loc)) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1))
        bmesh.ops.transform(self.bm, matrix=M, verts=self.bm.verts[:])
        return self
    def fn(self, f):
        for v in self.bm.verts:
            v.co = f(v.co.copy())
        return self
    def lean(self, ax=0.0, ay=0.0, z0=0.0, power=1.0):
        def f(p):
            t = max(0.0, p.z - z0)
            t = t ** power
            return p + Vector((ax * t, ay * t, 0))
        return self.fn(f)
    def wobble(self, amp, freq=1.0, seed=0, zlock=None):
        off = Vector((seed * 13.1, seed * 7.7, seed * 3.3))
        def f(p):
            d = noise.noise_vector(p * freq + off) * amp
            if zlock is not None and p.z <= zlock:
                d.z = 0
            return p + d
        return self.fn(f)
    def jitter(self, amp, seed=0):
        r = random.Random(seed)
        for v in self.bm.verts:
            v.co += Vector((r.uniform(-amp, amp), r.uniform(-amp, amp), r.uniform(-amp, amp)))
        return self
    def bevel(self, w, segs=1):
        if w <= 0: return self
        bmesh.ops.bevel(self.bm, geom=self.bm.edges[:] + self.bm.verts[:], offset=w, segments=segs,
                        profile=0.5, affect='EDGES', clamp_overlap=True)
        return self
    def subdiv(self, cuts=1, smooth=0.0):
        bmesh.ops.subdivide_edges(self.bm, edges=self.bm.edges[:], cuts=cuts, use_grid_fill=True, smooth=smooth)
        return self
    def floor(self, z=-0.08):
        # flatten anything below z so the piece sits on the ground with a slight sink
        for v in self.bm.verts:
            if v.co.z < z: v.co.z = z
        return self
    def bend(self, k, axis='x'):
        # bow along an axis: z += k*(1-(t)^2)
        return self

def box(sx, sy, sz, bevel=0.0, base=True, cuts=0):
    g = Geo(); bmesh.ops.create_cube(g.bm, size=1.0)
    if cuts: g.subdiv(cuts)
    g.tf(scale=(sx, sy, sz)); g.bevel(bevel)
    if base: g.tf(loc=(0, 0, sz / 2))
    return g

def cyl(r0, r1, h, segs=8, rings=1, cap0=True, cap1=True, rot=0.0):
    g = Geo(); bm = g.bm; rows = []
    for j in range(rings + 1):
        t = j / rings; r = r0 + (r1 - r0) * t
        row = []
        for i in range(segs):
            a = rot + 2 * math.pi * i / segs
            row.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, h * t)))
        rows.append(row)
    for j in range(rings):
        for i in range(segs):
            a, b = rows[j][i], rows[j][(i + 1) % segs]; c, d = rows[j + 1][(i + 1) % segs], rows[j + 1][i]
            bm.faces.new((a, b, c, d))
    if cap0: bm.faces.new(list(reversed(rows[0])))
    if cap1 and r1 > 1e-4: bm.faces.new(rows[-1])
    if r1 <= 1e-4:
        bmesh.ops.remove_doubles(bm, verts=rows[-1], dist=1e-4)
    return g

def ico(r, sub=1):
    g = Geo(); bmesh.ops.create_icosphere(g.bm, subdivisions=sub + 1, radius=r); return g

def uvsphere(r, segs=8, rings=5):
    g = Geo(); bmesh.ops.create_uvsphere(g.bm, u_segments=segs, v_segments=rings, radius=r); return g

def tube(pts, radii, segs=6, cap0=True, cap1=True, twist=0.0):
    pts = [Vector(p) for p in pts]
    g = Geo(); bm = g.bm; rows = []
    n = len(pts)
    up = Vector((0, 0, 1))
    prev_side = None
    for i, p in enumerate(pts):
        if i == 0: t = (pts[1] - pts[0])
        elif i == n - 1: t = (pts[-1] - pts[-2])
        else: t = (pts[i + 1] - pts[i - 1])
        t.normalize()
        ref = up if abs(t.dot(up)) < 0.9 else Vector((1, 0, 0))
        side = t.cross(ref).normalized() if prev_side is None else (prev_side - t * prev_side.dot(t)).normalized()
        prev_side = side
        other = t.cross(side).normalized()
        r = radii[i]; row = []
        for k in range(segs):
            a = 2 * math.pi * k / segs + twist * i
            row.append(bm.verts.new(p + (side * math.cos(a) + other * math.sin(a)) * r))
        rows.append(row)
    for j in range(n - 1):
        for k in range(segs):
            a, b = rows[j][k], rows[j][(k + 1) % segs]; c, d = rows[j + 1][(k + 1) % segs], rows[j + 1][k]
            try: bm.faces.new((a, d, c, b))
            except ValueError: pass
    if cap0: bm.faces.new(rows[0])
    if cap1 and radii[-1] > 1e-3: bm.faces.new(list(reversed(rows[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return g

def curve(p0, p1, bow=(0, 0, 0), n=4, wig=0.0, seed=0):
    p0, p1, bow = Vector(p0), Vector(p1), Vector(bow); r = random.Random(seed); out = []
    for i in range(n + 1):
        t = i / n
        p = p0.lerp(p1, t) + bow * (4 * t * (1 - t))
        if 0 < i < n and wig: p += Vector((r.uniform(-wig, wig), r.uniform(-wig, wig), r.uniform(-wig, wig) * 0.5))
        out.append(p)
    return out

def gable(w, d, h, over=0.5, thick=0.22, slices=4, sag=0.12, curl=0.18, seed=0):
    """Gable roof, ridge along X. w = length along x, d = depth (y). Origin at eave base center.
    Organic: ridge sags in the middle, eave corners curl up, everything slightly uneven."""
    g = Geo(); bm = g.bm; r = random.Random(seed)
    L = w + over * 2; D = d / 2 + over
    secs = []
    for i in range(slices + 1):
        t = i / slices; x = -L / 2 + L * t
        mid = 4 * t * (1 - t)
        ridge = h - sag * mid + r.uniform(-0.03, 0.03)
        endc = curl * (1 - mid)
        eave_z = -over * h / (d / 2) * 0.55 + endc
        outer = [Vector((x, -D, eave_z)), Vector((x, 0, ridge + thick)), Vector((x, D, eave_z))]
        inner = [Vector((x, D - 0.02, eave_z - thick)), Vector((x, 0, ridge - thick * 0.4)), Vector((x, -D + 0.02, eave_z - thick))]
        secs.append([bm.verts.new(p) for p in outer + inner])
    m = 6
    for i in range(slices):
        A, B = secs[i], secs[i + 1]
        for k in range(m):
            a, b = A[k], A[(k + 1) % m]; c, d_ = B[(k + 1) % m], B[k]
            bm.faces.new((a, d_, c, b))
    bm.faces.new(list(reversed(secs[0]))); bm.faces.new(secs[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return g

def merge(*geos):
    g = Geo()
    for o in geos:
        me = bpy.data.meshes.new('tmp'); o.bm.to_mesh(me); g.bm.from_mesh(me); bpy.data.meshes.remove(me)
    return g

# ------------------------------------------------------------------ piece builder
class Piece:
    def __init__(self, name, cat='prop', budget=500, ao=0.75, grad=(0.68, 1.04)):
        self.name, self.cat, self.budget, self.ao, self.grad = name, cat, budget, ao, grad
        self.bm = bmesh.new()
        L = self.bm.faces.layers
        self.L_cell = L.int.new('cell'); self.L_part = L.int.new('part')
        self.L_r = L.float.new('tr'); self.L_g = L.float.new('tg'); self.L_b = L.float.new('tb')
        self.L_tm = L.float.new('tm'); self.L_hl = L.float.new('hl'); self.L_fine = L.int.new('fine')
        self.parts = 0
        self.seed = abs(hash(name)) % 10000
    def add(self, geo, mat, tint='#ffffff', tex=2.5, top=None, top_thresh=0.7, vary=0.05, hl=1.0, smooth=True, drape=None, fine=False):
        """top=(mat, tint): faces facing up get that material (grass on cliffs, moss on rocks, snow...)."""
        r = random.Random(self.seed + self.parts * 31)
        tc = srgb(tint) if isinstance(tint, str) else tint
        tc = tone(tc) if hl >= 0 else tc
        k = 1 + r.uniform(-vary, vary)
        tc = tuple(min(1.2, c * k * (1 + r.uniform(-vary, vary) * 0.4)) for c in tc)
        tt = None
        if top:
            tt = tone(srgb(top[1]) if isinstance(top[1], str) else top[1])
        vmap = {}
        for v in geo.bm.verts:
            vmap[v.index if False else v] = self.bm.verts.new(v.co)
        geo.bm.normal_update()
        gz = [v.co.z for v in geo.bm.verts] or [0]
        gz0, gz1 = min(gz), max(gz)
        for f in geo.bm.faces:
            try:
                nf = self.bm.faces.new([vmap[v] for v in f.verts])
            except ValueError:
                continue
            nf.smooth = smooth
            use_top = top and (f.normal.z > top_thresh or (drape is not None and f.normal.z > top_thresh - 0.3 and (f.calc_center_median().z - gz0) / max(1e-3, gz1 - gz0) > drape and noise.noise(f.calc_center_median() * 1.7) > 0.2))
            nf[self.L_cell] = CELL[top[0]] if use_top else CELL[mat]
            col = tt if use_top else tc
            nf[self.L_r], nf[self.L_g], nf[self.L_b] = col
            nf[self.L_part] = self.parts * 2 + (1 if use_top else 0)
            nf[self.L_tm] = tex; nf[self.L_hl] = hl; nf[self.L_fine] = 1 if fine else 0
        self.parts += 1
        geo.bm.free()
        return self

    # ---------------------------------------------------------- finalize
    def build(self):
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0005)
        bm.normal_update()
        # sharp edges by angle so chunky facets read but round things stay soft
        for e in bm.edges:
            if len(e.link_faces) == 2:
                a = e.link_faces[0].normal.angle(e.link_faces[1].normal, 0)
                e.smooth = a < math.radians(52)
                if e.link_faces[0][self.L_part] != e.link_faces[1][self.L_part]: e.smooth = False
        for it in range(3):
            long = []
            for e in bm.edges:
                tms = [f[self.L_tm] for f in e.link_faces]
                if tms and all(f[self.L_fine] for f in e.link_faces) and e.calc_length() > min(tms) * 1.0:
                    long.append(e)
            if not long: break
            bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
        bm.normal_update()
        self._uv(bm); self._colors(bm)
        me = bpy.data.meshes.new(self.name)
        bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new(self.name, me)
        me.materials.append(kit_material())
        ob['cat'] = self.cat; ob['budget'] = self.budget
        return ob

    def _uv(self, bm):
        uvl = bm.loops.layers.uv.new('UVMap')
        groups = {}
        for f in bm.faces:
            n = f.normal
            if abs(n.z) > 0.72:
                ua, va = Vector((1, 0, 0)), Vector((0, 1, 0)); key = 'top' if n.z > 0 else 'bot'
            else:
                h = Vector((n.x, n.y, 0)).normalized()
                ua = Vector((-h.y, h.x, 0)); va = n.cross(ua).normalized()
                if va.z < 0: va = -va
                key = int(round(math.atan2(h.y, h.x) / (math.pi / 4))) % 8
            tm = f[self.L_tm]
            uv = [(l.vert.co.dot(ua) / tm, l.vert.co.dot(va) / tm) for l in f.loops]
            groups.setdefault((f[self.L_part], key), []).append((f, uv))
        for (part, key), items in groups.items():
            us = [u for _, uv in items for u, _ in uv]; vs = [v for _, uv in items for _, v in uv]
            u0, v0 = math.floor(min(us)), math.floor(min(vs))
            su = max(1.0, max(us) - u0); sv = max(1.0, max(vs) - v0)
            s = 1.0 / max(su, sv)
            for f, uv in items:
                c = f[self.L_cell]; cx, cy = c % 4, 3 - c // 4
                fu0 = math.floor(min(u for u, _ in uv)); fv0 = math.floor(min(v for _, v in uv))
                fu1 = max(u for u, _ in uv) - fu0; fv1 = max(v for _, v in uv) - fv0
                du = fu0 + max(0.0, fu1 - 1.0); dv = fv0 + max(0.0, fv1 - 1.0)
                k = 1.0 / max(1.0, fu1 - (du - fu0), fv1 - (dv - fv0))
                for l, (u, v) in zip(f.loops, uv):
                    uu = min(1.0, max(0.0, (u - du) * k)); vv = min(1.0, max(0.0, (v - dv) * k))
                    l[uvl].uv = ((cx + INSET * 4 + uu * (1 - 8 * INSET)) / 4, (cy + INSET * 4 + vv * (1 - 8 * INSET)) / 4)

    def _colors(self, bm):
        bm.verts.ensure_lookup_table()
        tri = bm.copy(); bmesh.ops.triangulate(tri, faces=tri.faces[:])
        bvh = BVHTree.FromBMesh(tri); tri.free()
        zs = [v.co.z for v in bm.verts]; zmin, zmax = min(zs), max(zs)
        xs = [v.co.x for v in bm.verts]; ys = [v.co.y for v in bm.verts]
        size = max(max(xs) - min(xs), max(ys) - min(ys), zmax - zmin)
        dist = min(1.3, max(0.35, size * 0.2))
        r = random.Random(7)
        dirs = []
        for i in range(20):  # cosine-ish hemisphere directions (z-up), rotated per vertex normal
            u1, u2 = (i + 0.5) / 20, (i * 0.618034) % 1
            rr = math.sqrt(u1); th = 2 * math.pi * u2
            dirs.append(Vector((rr * math.cos(th), rr * math.sin(th), math.sqrt(max(0, 1 - u1)))))
        ao = {}
        for v in bm.verts:
            n = v.normal if v.normal.length > 0 else Vector((0, 0, 1))
            q = Vector((0, 0, 1)).rotation_difference(n)
            hits = 0.0
            o = v.co + n * 0.015
            for d in dirs:
                dd = q @ d
                hit = bvh.ray_cast(o, dd, dist)[0]
                if hit is not None: hits += 1
                elif dd.z < -0.05 and o.z > -0.05:
                    tg = (o.z + 0.0) / -dd.z
                    if tg < dist: hits += 1
            occ = hits / len(dirs)
            # contact shadow right at the ground
            near = max(0.0, 1 - max(0.0, v.co.z) / max(0.25, size * 0.08))
            ao[v] = max(0.35, 1 - self.ao * occ ** 1.3 - 0.22 * near)
        conv = {}
        for v in bm.verts:
            if not v.link_edges: conv[v] = 0; continue
            s = 0
            for e in v.link_edges:
                o = e.other_vert(v).co - v.co
                if o.length > 1e-6: s += v.normal.dot(o.normalized())
            conv[v] = s / len(v.link_edges)
        col = bm.loops.layers.float_color.new('Col')
        g0, g1 = self.grad
        rp = random.Random(self.seed)
        for f in bm.faces:
            base = Vector((f[self.L_r], f[self.L_g], f[self.L_b]))
            hl = f[self.L_hl]
            if hl < 0:
                lin = [max(0.0, min(1.0, x)) ** 2.2 for x in base]
                for l in f.loops: l[col] = (lin[0], lin[1], lin[2], 1.0)
                continue
            for l in f.loops:
                v = l.vert
                hz = (v.co.z - zmin) / max(1e-4, zmax - zmin)
                n = v.normal
                grad = g0 + (g1 - g0) * (hz ** 0.7)
                top = 0.92 + 0.14 * max(0.0, n.z) - 0.12 * max(0.0, -n.z) + 0.05 * max(0.0, n.x * 0.5 - n.y * 0.5)
                shade = ao[v] * grad * top
                edge = max(0.0, min(0.22, -conv[v] * 0.55)) * hl
                c = base * shade
                # warm light / cool shadow shift
                w = max(0.0, min(1.0, (shade - 0.45) / 0.55))
                c = Vector((c.x * (0.86 + 0.2 * w), c.y * (0.92 + 0.08 * w), c.z * (1.1 - 0.16 * w)))
                c += Vector((1.0, 0.95, 0.82)) * edge * (0.4 + 0.6 * max(0.0, n.z))
                c *= 1.0
                lin = [max(0.0, min(1.0, x)) ** 2.2 for x in c]
                l[col] = (lin[0], lin[1], lin[2], 1.0)

def tone(c):
    """Tints multiply the painted atlas, so keep their hue but lift them toward 1 (dark tints still darken)."""
    m = max(c) or 1e-3
    k = (0.62 + 0.38 * m) / m
    return tuple(x * k for x in c)

_MAT = None
def kit_material():
    global _MAT
    if _MAT and _MAT.name in bpy.data.materials: return _MAT
    m = bpy.data.materials.new('kit_atlas'); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    img = bpy.data.images.load(ATLAS, check_existing=True)
    tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; tex.interpolation = 'Linear'
    vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
    mul = nt.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'
    mul.inputs['Factor'].default_value = 1.0
    nt.links.new(tex.outputs['Color'], mul.inputs[6]); nt.links.new(vc.outputs['Color'], mul.inputs[7])
    nt.links.new(mul.outputs[2], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.88; bsdf.inputs['Metallic'].default_value = 0.0
    _MAT = m
    return m

def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def bend_arc(radius):
    """Bend a piece that runs along X into an arc around a vertical axis (radius>0 curves toward +Y)."""
    def f(p):
        a = p.x / radius
        rr = radius - p.y
        return Vector((rr * math.sin(a), radius - rr * math.cos(a), p.z))
    return f

def slab(outline, thick, bevel=0.0, plane='xz'):
    """Extrude a 2D outline (list of (a,b)) into a slab. plane 'xz': outline in x/z, thickness along y."""
    g = Geo(); bm = g.bm
    vs = [bm.verts.new((a, -thick / 2, b) if plane == 'xz' else (a, b, 0)) for a, b in outline]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    nv = [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=nv, vec=(0, thick, 0) if plane == 'xz' else (0, 0, thick))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    g.bevel(bevel)
    return g

def arch_outline(w, h, spring, segs=6, base=0.0):
    """Rounded-top outline: rectangle w x spring with a half-round (slightly pointed) top up to h."""
    pts = [(-w / 2, base), (w / 2, base), (w / 2, spring)]
    rx = w / 2; ry = h - spring
    for i in range(1, segs):
        a = math.pi * i / segs
        pts.append((math.cos(a) * rx, spring + math.sin(a) * ry))
    pts.append((-w / 2, spring))
    return pts

def deform(piece, f):
    for v in piece.bm.verts: v.co = f(v.co.copy())
    return piece


def beam(p0, p1, t, segs=4):
    """Square-ish timber beam between two points."""
    return tube([p0, p1], [t, t], segs, twist=0.0)

def glow(c='#ffc46a'):
    return c
