# Shared sculpt, paint, rig, and export for the Act 1 bosses.
# Blender is Z-up; the glTF export is Y-up. Characters face -Y, which becomes
# glTF +Z, the direction the game already treats as forward.

import math
import os
import random
import subprocess

import bpy
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Vector

SIZE = 512
FPS = 24

# Midtones stay high on purpose. The crypt and the chapel are dim, and the
# client keeps metalness near zero, so the paint itself has to carry the highlight.
STYLES = {
    "plate": dict(base=(96, 100, 112), hi=(176, 182, 194), lo=(52, 54, 62), fleck=(150, 96, 62), flecks=3, scratch=True),
    "iron": dict(base=(118, 122, 132), hi=(198, 204, 214), lo=(64, 68, 76), fleck=(170, 110, 68), flecks=3, scratch=True),
    "iron_dark": dict(base=(70, 72, 80), hi=(140, 144, 154), lo=(40, 42, 48), fleck=(140, 86, 54), flecks=3, scratch=True),
    "bronze": dict(base=(196, 148, 74), hi=(244, 206, 128), lo=(132, 90, 46), fleck=(120, 150, 96), flecks=7, scratch=True),
    "rust": dict(base=(168, 104, 68), hi=(214, 146, 96), lo=(110, 64, 42), fleck=(120, 78, 52), flecks=6, scratch=True),
    "steel": dict(base=(176, 178, 184), hi=(236, 236, 232), lo=(112, 114, 122), fleck=(186, 120, 74), flecks=5, scratch=True),
    "silver": dict(base=(198, 204, 212), hi=(242, 244, 248), lo=(132, 138, 148), fleck=(170, 176, 186), flecks=2, scratch=True),
    "blade": dict(base=(168, 170, 176), hi=(242, 242, 236), lo=(96, 98, 106), fleck=(190, 110, 64), flecks=6, scratch=True),
    "cloth": dict(base=(126, 148, 142), hi=(188, 214, 200), lo=(74, 96, 90), fleck=(150, 140, 110), flecks=4, scratch=False),
    "cloth_hem": dict(base=(186, 176, 150), hi=(228, 218, 190), lo=(120, 108, 86), fleck=(140, 120, 90), flecks=4, scratch=False),
    "crimson": dict(base=(168, 52, 62), hi=(226, 112, 108), lo=(102, 32, 42), fleck=(140, 70, 60), flecks=4, scratch=False),
    "leather": dict(base=(176, 128, 78), hi=(226, 178, 120), lo=(118, 80, 48), fleck=(140, 110, 70), flecks=5, scratch=False),
    "mud": dict(base=(150, 118, 78), hi=(198, 164, 114), lo=(96, 74, 48), fleck=(110, 130, 78), flecks=7, scratch=False),
    "shirt": dict(base=(196, 184, 160), hi=(236, 226, 204), lo=(140, 126, 104), fleck=(160, 140, 110), flecks=3, scratch=False),
    "skin": dict(base=(190, 146, 116), hi=(228, 186, 154), lo=(130, 92, 72), fleck=(160, 110, 86), flecks=3, scratch=False),
    "bone": dict(base=(214, 200, 168), hi=(242, 232, 206), lo=(150, 136, 110), fleck=(170, 150, 120), flecks=4, scratch=True),
    "wood": dict(base=(156, 110, 68), hi=(206, 156, 100), lo=(96, 66, 40), fleck=(120, 86, 52), flecks=4, scratch=False),
    "rope": dict(base=(214, 184, 124), hi=(244, 224, 176), lo=(160, 128, 78), fleck=(180, 150, 96), flecks=4, scratch=False),
    "hat": dict(base=(118, 90, 66), hi=(176, 142, 106), lo=(72, 54, 40), fleck=(140, 110, 74), flecks=5, scratch=False),
    "felt": dict(base=(92, 68, 50), hi=(158, 124, 90), lo=(54, 40, 30), fleck=(120, 92, 64), flecks=4, scratch=False),
    "coat": dict(base=(92, 70, 54), hi=(150, 118, 88), lo=(54, 40, 32), fleck=(110, 84, 62), flecks=5, scratch=False),
}


def _disc(img, cx, cy, rx, ry, color, alpha):
    if rx < 0.6 or ry < 0.6 or alpha <= 0:
        return
    h, w, _ = img.shape
    x0 = max(0, int(cx - rx))
    x1 = min(w, int(cx + rx + 1))
    y0 = max(0, int(cy - ry))
    y1 = min(h, int(cy + ry + 1))
    if x0 >= x1 or y0 >= y1:
        return
    ys = np.arange(y0, y1)[:, None]
    xs = np.arange(x0, x1)[None, :]
    mask = 1 - ((xs - cx) / rx) ** 2 - ((ys - cy) / ry) ** 2
    mask = np.clip(mask, 0, 1) ** 1.35 * alpha
    patch = img[y0:y1, x0:x1, :3]
    img[y0:y1, x0:x1, :3] = patch * (1 - mask[..., None]) + color * mask[..., None]


def paint_swatch(img, rect, style_name, seed):
    st = STYLES[style_name]
    rng = random.Random(seed)
    x, y, w, h = rect
    base = np.array(st["base"], np.float32) / 255.0
    hi = np.array(st["hi"], np.float32) / 255.0
    lo = np.array(st["lo"], np.float32) / 255.0
    fleck = np.array(st["fleck"], np.float32) / 255.0
    img[y : y + h, x : x + w, :3] = base
    strokes = 8 + (w * h) // 700
    for i in range(strokes):
        col = hi if rng.random() > 0.42 else lo
        col = np.clip(col * rng.uniform(0.92, 1.08), 0, 1)
        cx = x + rng.uniform(0.08, 0.92) * w
        cy = y + rng.uniform(0.08, 0.92) * h
        ang = rng.uniform(-0.8, 0.8)
        length = rng.uniform(0.28, 0.72) * w
        thick = rng.uniform(0.08, 0.2) * h
        steps = 5
        for s in range(steps):
            t = s / max(1, steps - 1) - 0.5
            _disc(
                img,
                cx + math.cos(ang) * length * t,
                cy + math.sin(ang) * length * t,
                thick * (0.55 + 0.45 * (1 - abs(t * 2))),
                thick * 0.55,
                col,
                0.34,
            )
    if st.get("scratch"):
        for _ in range(3):
            cx = x + rng.uniform(0.15, 0.85) * w
            cy = y + rng.uniform(0.15, 0.85) * h
            ang = rng.uniform(-0.4, 0.4)
            length = rng.uniform(0.35, 0.8) * w
            for s in range(7):
                t = s / 6 - 0.5
                _disc(img, cx + math.cos(ang) * length * t, cy + math.sin(ang) * length * t * 0.35, 1.4, 1.1, lo * 0.85, 0.35)
    for _ in range(st["flecks"]):
        _disc(
            img,
            x + rng.uniform(0.1, 0.9) * w,
            y + rng.uniform(0.1, 0.9) * h,
            rng.uniform(1.5, 4.5),
            rng.uniform(1.2, 3.5),
            fleck,
            0.45,
        )
    grad = np.linspace(1.16, 0.9, h, dtype=np.float32)[:, None, None]
    img[y : y + h, x : x + w, :3] *= grad
    # A soft lighter rim, the way a painted plate catches light. Not an ink line.
    yy = np.linspace(-1, 1, h)[:, None]
    xx = np.linspace(-1, 1, w)[None, :]
    edge = np.clip(np.sqrt(xx * xx + yy * yy) - 0.45, 0, 1)
    img[y : y + h, x : x + w, :3] *= (1 + 0.34 * edge)[..., None]
    np.clip(img[y : y + h, x : x + w, :3], 0, 1, out=img[y : y + h, x : x + w, :3])
    img[y : y + h, x : x + w, 3] = 1


class Atlas:
    def __init__(self, size=SIZE):
        self.size = size
        self.px = np.zeros((size, size, 4), np.float32)
        self.px[..., 3] = 1
        self.x = 2
        self.y = 2
        self.row_h = 0

    def claim(self, key, wh, style, seed):
        # Swatches share one 512 sheet. The requested size is the upper bound;
        # a slightly smaller cell still reads as a painted plate at game scale.
        w = max(20, int(wh[0] * 0.7))
        h = max(20, int(wh[1] * 0.7))
        pad = 2
        if self.x + w + pad > self.size:
            self.x = 2
            self.y += self.row_h + pad
            self.row_h = 0
        if self.y + h + pad > self.size:
            raise RuntimeError(f"boss atlas ran out of room on {key} ({w}x{h} at {self.x},{self.y})")
        rect = (self.x, self.y, w, h)
        paint_swatch(self.px, rect, style, seed)
        self.x += w + pad
        self.row_h = max(self.row_h, h)
        return self._uv(rect)

    def _uv(self, rect, inset=2):
        x, y, w, h = rect
        x += inset
        y += inset
        w -= inset * 2
        h -= inset * 2
        u0 = x / self.size
        u1 = (x + w) / self.size
        v1 = 1 - y / self.size
        v0 = 1 - (y + h) / self.size
        return (u0, v0, u1, v1)

    def to_image(self, name):
        img = bpy.data.images.new(name, self.size, self.size, alpha=False, float_buffer=False)
        img.colorspace_settings.name = "sRGB"
        flat = np.ascontiguousarray(np.flipud(self.px).reshape(-1), dtype=np.float32)
        img.pixels.foreach_set(flat)
        img.pack()
        img.update()
        return img

    def multiply_ao(self, ao_img, name):
        raw = np.array(ao_img.pixels[:], dtype=np.float32).reshape((self.size, self.size, 4))
        ao = np.flipud(raw[..., 0])
        ao = _blur(ao, 2)
        factor = np.clip(0.84 + 0.16 * ao, 0.72, 1.06)
        self.px[..., :3] *= factor[..., None]
        np.clip(self.px[..., :3], 0, 1, out=self.px[..., :3])
        flat = np.ascontiguousarray(np.flipud(self.px).reshape(-1), dtype=np.float32)
        target = bpy.data.images[name]
        target.pixels.foreach_set(flat)
        target.pack()
        target.update()


def _blur(channel, radius):
    r = radius
    padded = np.pad(channel, r, mode="edge")
    acc = np.zeros_like(channel)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            acc += padded[r + dy : r + dy + channel.shape[0], r + dx : r + dx + channel.shape[1]]
    return acc / ((2 * r + 1) ** 2)


def _uv_faces(bm, uvrect):
    bm.faces.ensure_lookup_table()
    bm.normal_update()
    layer = bm.loops.layers.uv.new("UVMap")
    faces = list(bm.faces)
    cols = max(1, math.ceil(math.sqrt(len(faces))))
    rows = max(1, math.ceil(len(faces) / cols))
    u0, v0, u1, v1 = uvrect
    du = (u1 - u0) / cols
    dv = (v1 - v0) / rows
    for i, face in enumerate(faces):
        c = i % cols
        r = i // cols
        su0 = u0 + c * du + du * 0.06
        sv0 = v0 + r * dv + dv * 0.06
        su1 = u0 + (c + 1) * du - du * 0.06
        sv1 = v0 + (r + 1) * dv - dv * 0.06
        axis = max(range(3), key=lambda k: abs(face.normal[k]))
        pts = []
        for loop in face.loops:
            co = loop.vert.co
            pts.append([co[k] for k in range(3) if k != axis])
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        minx, maxx = min(xs), max(xs)
        miny, maxy = min(ys), max(ys)
        dx = max(1e-6, maxx - minx)
        dy = max(1e-6, maxy - miny)
        for loop, (px, py) in zip(face.loops, pts):
            loop[layer].uv = (su0 + (su1 - su0) * (px - minx) / dx, sv0 + (sv1 - sv0) * (py - miny) / dy)


def _uv_bounds(bm, uvrect):
    # One paint swatch stretched over the whole sculpt, so strokes follow the form
    # instead of repeating as a stripe on every tiny face.
    bm.verts.ensure_lookup_table()
    layer = bm.loops.layers.uv.new("UVMap") if len(bm.loops.layers.uv) == 0 else bm.loops.layers.uv[0]
    xs = [v.co.x for v in bm.verts]
    zs = [v.co.z for v in bm.verts]
    minx, maxx = min(xs), max(xs)
    minz, maxz = min(zs), max(zs)
    dx = max(1e-4, maxx - minx)
    dz = max(1e-4, maxz - minz)
    u0, v0, u1, v1 = uvrect
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            loop[layer].uv = (
                u0 + (u1 - u0) * (0.08 + 0.84 * (co.x - minx) / dx),
                v0 + (v1 - v0) * (0.08 + 0.84 * (co.z - minz) / dz),
            )


def _finish(bm, name, bone, mat, uvrect):
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    _uv_faces(bm, uvrect)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    group = obj.vertex_groups.new(name=bone)
    group.add(list(range(len(me.vertices))), 1.0, "REPLACE")
    for poly in me.polygons:
        poly.use_smooth = True
    return obj


class Sculpt:
    def __init__(self, atlas, mats):
        self.atlas = atlas
        self.mats = mats
        self.body = []
        self.glow = []
        self._n = 0

    def _next(self, prefix):
        self._n += 1
        return f"{prefix}_{self._n}"

    def box(self, bone, center, size, style, px=(64, 64), rot=(0, 0, 0), bevel=0.012, mat="body", seed=0):
        bm = bmesh.new()
        transform = Matrix.Translation(Vector(center)) @ Euler(tuple(math.radians(a) for a in rot), "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal(Vector(size).to_4d())
        bmesh.ops.create_cube(bm, size=1.0, matrix=transform)
        if bevel and min(size) > 0.05:
            try:
                bmesh.ops.bevel(
                    bm,
                    geom=list(bm.edges),
                    offset=min(bevel, min(size) * 0.22),
                    segments=2,
                    affect="EDGES",
                    clamp_overlap=True,
                )
            except RuntimeError:
                pass
        uv = self.atlas.claim(self._next(bone), px, style, seed or self._n)
        obj = _finish(bm, self._next("box"), bone, self.mats[mat], uv)
        (self.glow if mat != "body" else self.body).append(obj)
        return obj

    def cyl(self, bone, a, b, r0, r1, style, px=(56, 64), segs=12, mat="body", seed=0):
        a = Vector(a)
        b = Vector(b)
        direction = b - a
        length = max(0.02, direction.length)
        quat = Vector((0, 0, 1)).rotation_difference(direction.normalized())
        transform = Matrix.Translation((a + b) * 0.5) @ quat.to_matrix().to_4x4()
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r0, radius2=r1, depth=length, matrix=transform)
        uv = self.atlas.claim(self._next(bone), px, style, seed or self._n)
        obj = _finish(bm, self._next("cyl"), bone, self.mats[mat], uv)
        (self.glow if mat != "body" else self.body).append(obj)
        return obj

    def sphere(self, bone, center, size, style, px=(64, 64), rot=(0, 0, 0), segs=(16, 12), mat="body", seed=0):
        transform = Matrix.Translation(Vector(center)) @ Euler(tuple(math.radians(a) for a in rot), "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal(Vector(size).to_4d())
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=segs[0], v_segments=segs[1], radius=0.5, matrix=transform)
        uv = self.atlas.claim(self._next(bone), px, style, seed or self._n)
        obj = _finish(bm, self._next("sph"), bone, self.mats[mat], uv)
        (self.glow if mat != "body" else self.body).append(obj)
        return obj

    def tube(self, bone, points, radius, style, px=(48, 48), segs=8, mat="body", seed=0, flat=0.0):
        pts = [Vector(p) for p in points]
        radii = radius if isinstance(radius, (list, tuple)) else [radius] * len(pts)
        bm = bmesh.new()
        rings = []
        for i, p in enumerate(pts):
            if i == 0:
                tangent = pts[1] - pts[0]
            elif i == len(pts) - 1:
                tangent = pts[-1] - pts[-2]
            else:
                tangent = pts[i + 1] - pts[i - 1]
            if tangent.length < 1e-6:
                tangent = Vector((0, 0, 1))
            tangent.normalize()
            up = Vector((0, 0, 1))
            if abs(tangent.dot(up)) > 0.92:
                up = Vector((0, 1, 0))
            side = tangent.cross(up).normalized()
            lift = side.cross(tangent).normalized()
            ring = []
            for s in range(segs):
                ang = s / segs * math.tau
                thin = max(0.08, 1.0 - flat)
                ring.append(bm.verts.new(p + side * math.cos(ang) * radii[i] + lift * math.sin(ang) * radii[i] * thin))
            rings.append(ring)
        bm.verts.ensure_lookup_table()
        for i in range(len(rings) - 1):
            for s in range(segs):
                v1 = rings[i][s]
                v2 = rings[i][(s + 1) % segs]
                v3 = rings[i + 1][(s + 1) % segs]
                v4 = rings[i + 1][s]
                bm.faces.new((v1, v2, v3, v4))
        bm.faces.new(tuple(rings[0]))
        bm.faces.new(tuple(reversed(rings[-1])))
        uv = self.atlas.claim(self._next(bone), px, style, seed or self._n)
        obj = _finish(bm, self._next("tube"), bone, self.mats[mat], uv)
        (self.glow if mat != "body" else self.body).append(obj)
        return obj

    def ribbon(self, bone, points, widths, style, px=(64, 96), thick=0.025, mat="body", seed=0):
        pts = [Vector(p) for p in points]
        bm = bmesh.new()
        sections = []
        for i, p in enumerate(pts):
            if i == 0:
                tangent = pts[1] - pts[0]
            elif i == len(pts) - 1:
                tangent = pts[-1] - pts[-2]
            else:
                tangent = pts[i + 1] - pts[i - 1]
            if tangent.length < 1e-6:
                tangent = Vector((0, 0, -1))
            tangent.normalize()
            side = tangent.cross(Vector((0, 0, 1)))
            if side.length < 1e-4:
                side = Vector((1, 0, 0))
            side.normalize()
            half = widths[i] if isinstance(widths, (list, tuple)) else widths
            normal = side.cross(tangent).normalized()
            sections.append((p, side * half, normal * (thick * 0.5)))
        verts = []
        for p, side, normal in sections:
            verts.append([
                bm.verts.new(p + side + normal),
                bm.verts.new(p - side + normal),
                bm.verts.new(p - side - normal),
                bm.verts.new(p + side - normal),
            ])
        bm.verts.ensure_lookup_table()
        for i in range(len(verts) - 1):
            a = verts[i]
            b = verts[i + 1]
            for s in range(4):
                n = (s + 1) % 4
                bm.faces.new((a[s], a[n], b[n], b[s]))
        bm.faces.new(tuple(verts[0]))
        bm.faces.new(tuple(reversed(verts[-1])))
        uv = self.atlas.claim(self._next(bone), px, style, seed or self._n)
        obj = _finish(bm, self._next("rib"), bone, self.mats[mat], uv)
        (self.glow if mat != "body" else self.body).append(obj)
        return obj

    def volume(self, bone, style, builder, px=(96, 80), seed=0, mat="body", voxel=0.02):
        # Several rounded forms, fused and smoothed, then weighted to one bone.
        # This is the same ellipsoid-then-remesh path the player body uses.
        bm = bmesh.new()
        builder(bm)
        if not bm.verts:
            bm.free()
            return None
        me = bpy.data.meshes.new(self._next("volmesh"))
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(self._next("vol"), me)
        bpy.context.collection.objects.link(obj)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        try:
            obj.data.remesh_voxel_size = voxel
            obj.data.remesh_voxel_adaptivity = 0.15
            bpy.ops.object.voxel_remesh()
            smooth = obj.modifiers.new("Smooth", "SMOOTH")
            smooth.factor = 0.5
            smooth.iterations = 4
            bpy.ops.object.modifier_apply(modifier=smooth.name)
            before = len(obj.data.polygons)
            if before > 1800:
                dec = obj.modifiers.new("Decimate", "DECIMATE")
                dec.ratio = min(0.45, 1600 / before)
                dec.use_collapse_triangulate = True
                bpy.ops.object.modifier_apply(modifier=dec.name)
        except Exception as exc:
            print("  volume remesh skipped:", exc)
        uv = self.atlas.claim(self._next(bone), px, style, seed or self._n)
        baked = bmesh.new()
        baked.from_mesh(obj.data)
        bmesh.ops.recalc_face_normals(baked, faces=list(baked.faces))
        _uv_bounds(baked, uv)
        baked.to_mesh(obj.data)
        baked.free()
        obj.data.materials.append(self.mats[mat])
        group = obj.vertex_groups.new(name=bone)
        group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
        for poly in obj.data.polygons:
            poly.use_smooth = True
        (self.glow if mat != "body" else self.body).append(obj)
        return obj

    def _harden(self, obj, thick, bevel):
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        if bpy.context.object.mode != "OBJECT":
            bpy.ops.object.mode_set(mode="OBJECT")
        if thick:
            solid = obj.modifiers.new("Solid", "SOLIDIFY")
            solid.thickness = thick
            solid.offset = 1.0
            solid.use_rim = True
            bpy.ops.object.modifier_apply(modifier=solid.name)
        if bevel:
            edge = obj.modifiers.new("Bevel", "BEVEL")
            edge.width = bevel
            edge.segments = 2
            edge.limit_method = "ANGLE"
            edge.angle_limit = math.radians(42)
            bpy.ops.object.modifier_apply(modifier=edge.name)
        try:
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(52))
        except Exception:
            for poly in obj.data.polygons:
                poly.use_smooth = True

    def _paint_obj(self, obj, bone, style, px, seed, mat):
        uv = self.atlas.claim(self._next(bone), px, style, seed or self._n)
        baked = bmesh.new()
        baked.from_mesh(obj.data)
        bmesh.ops.recalc_face_normals(baked, faces=list(baked.faces))
        _uv_bounds(baked, uv)
        baked.to_mesh(obj.data)
        baked.free()
        obj.data.materials.append(self.mats[mat])
        group = obj.vertex_groups.new(name=bone)
        group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
        (self.glow if mat != "body" else self.body).append(obj)
        return obj

    def plate(self, bone, center, radii, style, keep="front", thick=0.016, bevel=0.006, seed=0, px=(80, 64), rot=(0, 0, 0), mat="body"):
        # A curved slice of an ellipsoid, given a rim. This is a plate, not a solid ball.
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=22, v_segments=14, radius=1.0)
        if keep == "front":
            kill = [v for v in bm.verts if v.co.y > 0.05]
        elif keep == "back":
            kill = [v for v in bm.verts if v.co.y < -0.05]
        elif keep == "cap":
            kill = [v for v in bm.verts if v.co.z < -0.05]
        elif keep == "bowl":
            kill = [v for v in bm.verts if v.co.z < 0.15]
        elif keep == "band":
            kill = [v for v in bm.verts if not (-0.25 <= v.co.z <= 0.55)]
        else:
            kill = []
        if kill:
            bmesh.ops.delete(bm, geom=kill, context="VERTS")
        if not bm.verts:
            bm.free()
            return None
        scale = Vector(radii) * 0.5
        transform = Matrix.Translation(Vector(center)) @ Euler(tuple(math.radians(a) for a in rot), "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal(scale.to_4d())
        bmesh.ops.transform(bm, matrix=transform, verts=list(bm.verts))
        me = bpy.data.meshes.new(self._next("plate"))
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(self._next("plt"), me)
        bpy.context.collection.objects.link(obj)
        self._harden(obj, thick, bevel)
        return self._paint_obj(obj, bone, style, px, seed, mat)

    def sheet(self, bone, origin, width, drop, style, curl=0.08, sway=0.0, thick=0.007, seed=0, px=(64, 96), mat="body"):
        # A thin cloth panel. Width runs sideways, drop runs down, curl bends it.
        nu, nv = 8, 11
        bm = bmesh.new()
        grid = []
        origin = Vector(origin)
        for j in range(nv):
            v = j / (nv - 1)
            row = []
            for i in range(nu):
                u = i / (nu - 1) - 0.5
                taper = 1 - 0.22 * v
                x = u * width * taper
                z = -drop * v
                if j == nv - 1:
                    z += 0.035 * math.sin(i * 1.7)
                y = -curl * v * v + math.sin(u * math.pi) * sway * v
                row.append(bm.verts.new(origin + Vector((x, y, z))))
            grid.append(row)
        for j in range(nv - 1):
            for i in range(nu - 1):
                bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
        me = bpy.data.meshes.new(self._next("cloth"))
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(self._next("sheet"), me)
        bpy.context.collection.objects.link(obj)
        self._harden(obj, thick, 0.0)
        return self._paint_obj(obj, bone, style, px, seed, mat)

    def brim(self, bone, center, inner, outer, style, droop=0.14, thick=0.01, seed=0, px=(96, 48), mat="body"):
        # A thin, creased hat brim. The front sags more than the sides.
        segs = 28
        bm = bmesh.new()
        rings = []
        center = Vector(center)
        for rad in (inner, (inner + outer) * 0.5, outer):
            t = (rad - inner) / max(0.001, outer - inner)
            ring = []
            for s in range(segs):
                ang = s / segs * math.tau
                front = max(0.0, -math.sin(ang))
                side = abs(math.cos(ang))
                crease = 0.014 * math.sin(ang * 3.0) * t
                z = -droop * t * (0.28 + 0.72 * front) - 0.035 * t * side + crease
                ring.append(bm.verts.new(center + Vector((math.cos(ang) * rad, math.sin(ang) * rad * 0.88, z))))
            rings.append(ring)
        for i in range(len(rings) - 1):
            for s in range(segs):
                a, b = rings[i][s], rings[i][(s + 1) % segs]
                c, d = rings[i + 1][(s + 1) % segs], rings[i + 1][s]
                bm.faces.new((a, b, c, d))
        me = bpy.data.meshes.new(self._next("brim"))
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(self._next("hat"), me)
        bpy.context.collection.objects.link(obj)
        self._harden(obj, thick, 0.0)
        return self._paint_obj(obj, bone, style, px, seed, mat)

    def sleeve(self, bone, a, b, r0, r1, style, swell=0.018, seed=0, px=(36, 44), segs=10, mat="body"):
        # A tapered cloth sleeve. The radius swells toward the far end so the elbow can crease.
        a = Vector(a)
        b = Vector(b)
        direction = b - a
        if direction.length < 0.02:
            return None
        tangent = direction.normalized()
        up = Vector((0, 0, 1))
        if abs(tangent.dot(up)) > 0.92:
            up = Vector((0, 1, 0))
        side = tangent.cross(up).normalized()
        lift = side.cross(tangent).normalized()
        rings_n = 7
        bm = bmesh.new()
        rings = []
        for i in range(rings_n):
            t = i / (rings_n - 1)
            radius = r0 + (r1 - r0) * t + swell * math.sin(t * math.pi)
            p = a.lerp(b, t)
            ring = []
            for s in range(segs):
                ang = s / segs * math.tau
                wobble = 1.0 + 0.05 * math.sin(ang * 3.0 + t * 5.0)
                ring.append(bm.verts.new(
                    p
                    + side * math.cos(ang) * radius * wobble
                    + lift * math.sin(ang) * radius * 0.9 * wobble
                ))
            rings.append(ring)
        for i in range(rings_n - 1):
            for s in range(segs):
                bm.faces.new((rings[i][s], rings[i][(s + 1) % segs], rings[i + 1][(s + 1) % segs], rings[i + 1][s]))
        bm.faces.new(tuple(reversed(rings[0])))
        bm.faces.new(tuple(rings[-1]))
        uv = self.atlas.claim(self._next(bone), px, style, seed or self._n)
        obj = _finish(bm, self._next("sleeve"), bone, self.mats[mat], uv)
        (self.glow if mat != "body" else self.body).append(obj)
        return obj

    def lame(self, bone, center, sign, width, depth, drop, style, seed=0, px=(40, 28), thick=0.014, mat="body"):
        # A sloped shoulder plate: narrow at the neck, wider and lower at the outer lip.
        nu, nv = 7, 6
        bm = bmesh.new()
        grid = []
        center = Vector(center)
        for j in range(nv):
            v = j / (nv - 1) * 2 - 1
            row = []
            for i in range(nu):
                u = i / (nu - 1)
                x = sign * (0.01 + u * width * (1.0 - 0.15 * u))
                y = v * depth * (0.85 + 0.15 * u)
                # Hang the plate down the outside of the arm so the camera sees a face, not a fin edge.
                z = 0.03 - drop * (u ** 0.9) - 0.05 * v * v
                row.append(bm.verts.new(center + Vector((x, y, z))))
            grid.append(row)
        for j in range(nv - 1):
            for i in range(nu - 1):
                bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
        me = bpy.data.meshes.new(self._next("lame"))
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(self._next("pauldron"), me)
        bpy.context.collection.objects.link(obj)
        self._harden(obj, thick, 0.005)
        return self._paint_obj(obj, bone, style, px, seed, mat)

    def cloak(self, bone, origin, width, drop, style, folds=5, flare=0.28, seed=0, px=(64, 96), thick=0.008, mat="body"):
        # A draped cloak with vertical folds, a wider hem, and a tattered lower edge.
        nu = folds * 2 + 1
        nv = 13
        bm = bmesh.new()
        grid = []
        origin = Vector(origin)
        for j in range(nv):
            v = j / (nv - 1)
            row = []
            half = width * 0.5 * (1.0 + flare * v)
            for i in range(nu):
                u = i / (nu - 1) - 0.5
                fold = math.sin(u * folds * math.pi) * (0.03 + 0.07 * v)
                x = u * half * 2
                z = -drop * v
                if j == nv - 1:
                    z += 0.05 * math.sin(i * 1.9) + 0.025 * math.sin(i * 3.3)
                # Folds push backward so the drape reads from the side and from above.
                y = 0.04 * v + fold
                row.append(bm.verts.new(origin + Vector((x, y, z))))
            grid.append(row)
        for j in range(nv - 1):
            for i in range(nu - 1):
                bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
        me = bpy.data.meshes.new(self._next("cloak"))
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(self._next("drape"), me)
        bpy.context.collection.objects.link(obj)
        self._harden(obj, thick, 0.0)
        return self._paint_obj(obj, bone, style, px, seed, mat)

    def cuirass(self, bone, center, width, depth, height, style, seed=0, px=(72, 64), thick=0.02, mat="body"):
        # A bowed breastplate: wider at the chest, narrower at the waist, with a center ridge.
        nu, nv = 9, 8
        bm = bmesh.new()
        grid = []
        center = Vector(center)
        for j in range(nv):
            v = j / (nv - 1)
            row = []
            half = width * 0.5 * (1.0 - 0.22 * v)
            for i in range(nu):
                u = i / (nu - 1) - 0.5
                x = u * half * 2
                z = height * (0.5 - v)
                bow = depth * (1.0 - (2 * u) ** 2) * (0.62 + 0.38 * (1 - v))
                ridge = 0.025 * (1.0 - abs(2 * u)) * (1.0 - 0.4 * v)
                row.append(bm.verts.new(center + Vector((x, -bow - ridge, z))))
            grid.append(row)
        for j in range(nv - 1):
            for i in range(nu - 1):
                bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
        me = bpy.data.meshes.new(self._next("cuirass"))
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(self._next("chestplate"), me)
        bpy.context.collection.objects.link(obj)
        self._harden(obj, thick, 0.007)
        return self._paint_obj(obj, bone, style, px, seed, mat)

    def cleaver(self, bone, a, b, width, thick, style, seed=0, px=(48, 80), mat="body"):
        # A flat blade with a notched edge, thick at the spine and thin at the edge.
        a = Vector(a)
        b = Vector(b)
        direction = b - a
        length = max(0.05, direction.length)
        direction.normalize()
        side = direction.cross(Vector((0, 0, 1)))
        if side.length < 1e-4:
            side = Vector((1, 0, 0))
        side.normalize()
        lift = side.cross(direction).normalized()
        profile = (
            (0.00, 0.42),
            (0.18, 0.50),
            (0.36, 0.46),
            (0.48, 0.28),
            (0.62, 0.44),
            (0.78, 0.34),
            (1.00, 0.04),
            (0.78, -0.16),
            (0.55, -0.22),
            (0.30, -0.18),
            (0.08, -0.10),
        )
        bm = bmesh.new()
        front = []
        back = []
        for t, w in profile:
            taper = thick * (1.0 - 0.65 * max(0.0, w))
            p = a.lerp(b, t) + side * (w * width)
            front.append(bm.verts.new(p + lift * taper))
            back.append(bm.verts.new(p - lift * taper))
        bm.faces.new(front)
        bm.faces.new(list(reversed(back)))
        n = len(profile)
        for i in range(n):
            bm.faces.new((front[i], back[i], back[(i + 1) % n], front[(i + 1) % n]))
        me = bpy.data.meshes.new(self._next("cleaver"))
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(self._next("blade"), me)
        bpy.context.collection.objects.link(obj)
        self._harden(obj, 0.0, 0.004)
        return self._paint_obj(obj, bone, style, px, seed, mat)


def ell(bm, center, radii, seg=16, ring=10):
    # radii are full widths, matching the old box sizes, so a chest of 0.6 is 0.6 across.
    scale = Vector(radii) * 0.5
    transform = Matrix.Translation(Vector(center)) @ Matrix.Diagonal(scale.to_4d())
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=1.0, matrix=transform)


def cap(bm, a, b, ra, rb, seg=12):
    a = Vector(a)
    b = Vector(b)
    direction = b - a
    length = max(0.02, direction.length)
    quat = Vector((0, 0, 1)).rotation_difference(direction.normalized())
    transform = Matrix.Translation((a + b) * 0.5) @ quat.to_matrix().to_4x4()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=seg,
        radius1=ra,
        radius2=rb,
        depth=length,
        matrix=transform,
    )
    ell(bm, a, (ra * 2, ra * 2, ra * 2), seg=seg, ring=8)
    ell(bm, b, (rb * 2, rb * 2, rb * 2), seg=seg, ring=8)


def new_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    if scene.world is None:
        scene.world = bpy.data.worlds.new("World")
    scene.world.color = (0.05, 0.055, 0.07)


def make_materials(atlas_image):
    def principled(name, color, emission=None, strength=0):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.use_backface_culling = False
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (*color, 1)
        bsdf.inputs["Roughness"].default_value = 0.86
        bsdf.inputs["Metallic"].default_value = 0.0
        if emission:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1)
            bsdf.inputs["Emission Strength"].default_value = strength
        return mat, bsdf

    body, bsdf = principled("Body", (1, 1, 1))
    tex = body.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = atlas_image
    tex.interpolation = "Closest" if False else "Linear"
    body.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    eye, _ = principled("Eye", (0.16, 0.42, 0.38), (0.45, 1.0, 0.82), 1.8)
    flame, _ = principled("Flame", (0.85, 0.42, 0.1), (1.0, 0.62, 0.16), 2.6)
    return {"body": body, "eye": eye, "flame": flame}


def build_armature(bones):
    arm_data = bpy.data.armatures.new("Armature")
    arm = bpy.data.objects.new("Armature", arm_data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    edit = arm_data.edit_bones
    for name, head, tail, parent in bones:
        bone = edit.new(name)
        bone.head = Vector(head)
        bone.tail = Vector(tail)
        if (bone.tail - bone.head).length < 0.05:
            bone.tail = bone.head + Vector((0, -0.08, 0.02))
        if parent:
            bone.parent = edit[parent]
        try:
            bone.align_roll(Vector((0, -1, 0)))
        except ValueError:
            bone.align_roll(Vector((0, 0, 1)))
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def _pose_delta(arm, bone, axis, sign):
    for pb in arm.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
    pb = arm.pose.bones[bone]
    euler = [0.0, 0.0, 0.0]
    euler[axis] = math.radians(28) * sign
    pb.rotation_euler = Euler(euler, "XYZ")
    bpy.context.view_layer.update()
    return pb.tail.copy()


def calibrate(arm, names):
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    rest = {}
    for name in names:
        rest[name] = arm.pose.bones[name].tail.copy()
    calib = {}
    for name in names:
        samples = {}
        for axis in range(3):
            for sign in (1, -1):
                samples[(axis, sign)] = _pose_delta(arm, name, axis, sign) - rest[name]
        used = set()

        def pick(want):
            best = None
            for (axis, sign), delta in samples.items():
                if axis in used:
                    continue
                score = delta.dot(want)
                if best is None or score > best[0]:
                    best = (score, axis, sign)
            used.add(best[1])
            return (best[1], best[2])

        swing = pick(Vector((0, -1, 0)))
        lift = pick(Vector((0, 0, 1)))
        twist_axis = ({0, 1, 2} - used).pop()
        calib[name] = {"swing": swing, "lift": lift, "twist": (twist_axis, 1)}
        delta = samples[swing]
        print(f"  bone {name} swing-axis {swing[0]}{'+' if swing[1] > 0 else '-'} moves {delta.length:.3f}")
    for pb in arm.pose.bones:
        pb.rotation_euler = (0, 0, 0)
    bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode="OBJECT")
    return calib


def _lerp_pose(a, b, u):
    names = set(a) | set(b)
    out = {}
    for name in names:
        ca = a.get(name, {})
        cb = b.get(name, {})
        channels = set(ca) | set(cb)
        out[name] = {ch: ca.get(ch, 0) * (1 - u) + cb.get(ch, 0) * u for ch in channels}
    return out


def sample_keys(keys, t):
    if t <= keys[0][0]:
        return keys[0][1]
    if t >= keys[-1][0]:
        return keys[-1][1]
    for (t0, p0), (t1, p1) in zip(keys, keys[1:]):
        if t0 <= t <= t1:
            u = (t - t0) / max(1e-6, t1 - t0)
            u = u * u * (3 - 2 * u)
            return _lerp_pose(p0, p1, u)
    return keys[-1][1]


def bake_action(arm, name, seconds, fn, calib):
    if arm.animation_data is None:
        arm.animation_data_create()
    action = bpy.data.actions.new(name)
    arm.animation_data.action = action
    frames = max(4, int(round(seconds * FPS)))
    step = 2
    indexes = list(range(0, frames + 1, step))
    if indexes[-1] != frames:
        indexes.append(frames)
    bpy.context.view_layer.objects.active = arm
    if bpy.context.object.mode != "POSE":
        bpy.ops.object.mode_set(mode="POSE")
    for i in indexes:
        t = i / frames
        pose = fn(t)
        for bone, channels in pose.items():
            if bone not in arm.pose.bones or bone not in calib:
                continue
            pb = arm.pose.bones[bone]
            pb.rotation_mode = "XYZ"
            euler = [0.0, 0.0, 0.0]
            for channel, degrees in channels.items():
                if channel not in calib[bone]:
                    continue
                axis, sign = calib[bone][channel]
                euler[axis] += math.radians(degrees) * sign
            pb.rotation_euler = Euler(euler, "XYZ")
            pb.keyframe_insert(data_path="rotation_euler", frame=1 + i)
    if action.fcurves:
        for curve in action.fcurves:
            for key in curve.keyframe_points:
                key.interpolation = "BEZIER"
                key.handle_left_type = "AUTO_CLAMPED"
                key.handle_right_type = "AUTO_CLAMPED"
    track = arm.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, int(action.frame_range[0]), action)
    arm.animation_data.action = None
    bpy.ops.object.mode_set(mode="OBJECT")
    return action, frames / FPS


def measure_stride(arm, action_name):
    action = bpy.data.actions[action_name]
    for track in arm.animation_data.nla_tracks:
        track.mute = track.name != action_name
    arm.animation_data.action = None
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    start = int(action.frame_range[0])
    end = int(action.frame_range[1])
    ys = []
    for frame in range(start, end + 1, 2):
        bpy.context.scene.frame_set(frame)
        bpy.context.view_layer.update()
        ys.append(arm.pose.bones["foot_L"].head.y)
    bpy.ops.object.mode_set(mode="OBJECT")
    for track in arm.animation_data.nla_tracks:
        track.mute = False
    travel = max(ys) - min(ys) if ys else 0
    duration = max(1 / FPS, (end - start) / FPS)
    # Two plants per cycle. The in-place foot range is one plant-to-plant step.
    return (2 * travel) / duration, duration


def join_meshes(objs, name):
    if not objs:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    return obj


def skin_to(obj, arm):
    if obj is None:
        return
    obj.parent = arm
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    mod.use_vertex_groups = True


def align_feet(arm, objs):
    verts = [(obj, v) for obj in objs if obj for v in obj.data.vertices]
    minz = min(v.co.z for _, v in verts)
    feet = [v.co.x for _, v in verts if v.co.z < minz + 0.07]
    cx = sum(feet) / len(feet) if feet else 0
    for _, v in verts:
        v.co.x -= cx
        v.co.z -= minz
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for bone in arm.data.edit_bones:
        bone.head.x -= cx
        bone.tail.x -= cx
        bone.head.z -= minz
        bone.tail.z -= minz
    bpy.ops.object.mode_set(mode="OBJECT")


def mesh_height(objs):
    zs = [v.co.z for obj in objs if obj for v in obj.data.vertices]
    return max(zs) - min(zs), min(zs)


def bake_ao(body, image_name, size):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 6
    scene.render.bake.use_clear = True
    ao = bpy.data.images.new("AO", size, size, alpha=False, float_buffer=True)
    ao.colorspace_settings.name = "Non-Color"
    mat = body.data.materials[0]
    node = mat.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = ao
    mat.node_tree.nodes.active = node
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.bake(type="AO")
    mat.node_tree.nodes.remove(node)
    return ao


def preview(arm, path, target):
    scene = bpy.context.scene
    try:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
        scene.eevee.taa_render_samples = 16
    except Exception:
        pass
    idle = None
    for track in arm.animation_data.nla_tracks:
        track.mute = track.name != "Idle"
        if track.name == "Idle":
            idle = track
    if idle:
        idle.mute = False
    scene.frame_set(1)
    bpy.context.view_layer.update()

    ground = bpy.data.meshes.new("PREVIEW_ground")
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=6)
    bm.to_mesh(ground)
    bm.free()
    ground_obj = bpy.data.objects.new("PREVIEW_ground", ground)
    bpy.context.collection.objects.link(ground_obj)
    mat = bpy.data.materials.new("PREVIEW_ground")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.09, 0.08, 0.07, 1)
    mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.95
    ground_obj.data.materials.append(mat)

    cam_data = bpy.data.cameras.new("PREVIEW_cam")
    cam = bpy.data.objects.new("PREVIEW_cam", cam_data)
    bpy.context.collection.objects.link(cam)
    # Front-right, a little above the chest. Close to the game camera, low enough to see a face.
    cam.location = Vector((2.15, -3.35, 2.05))
    direction = Vector(target) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam_data.lens = 48
    scene.camera = cam

    sun_data = bpy.data.lights.new("PREVIEW_sun", "SUN")
    sun_data.energy = 3.4
    sun_data.color = (1.0, 0.94, 0.86)
    sun_data.angle = math.radians(8)
    sun = bpy.data.objects.new("PREVIEW_sun", sun_data)
    sun.rotation_euler = (math.radians(52), math.radians(8), math.radians(35))
    bpy.context.collection.objects.link(sun)
    fill_data = bpy.data.lights.new("PREVIEW_fill", "AREA")
    fill_data.energy = 180
    fill_data.color = (0.75, 0.82, 0.95)
    fill_data.size = 4
    fill = bpy.data.objects.new("PREVIEW_fill", fill_data)
    fill.location = (-3.2, 2.4, 2.6)
    fill.rotation_euler = (math.radians(60), 0, math.radians(-140))
    bpy.context.collection.objects.link(fill)

    scene.render.resolution_x = 720
    scene.render.resolution_y = 900
    scene.render.film_transparent = False
    scene.render.filepath = path
    scene.render.image_settings.file_format = "PNG"
    bpy.ops.render.render(write_still=True)
    for obj in (ground_obj, cam, sun, fill):
        bpy.data.objects.remove(obj, do_unlink=True)
    for track in arm.animation_data.nla_tracks:
        track.mute = False


def export_glb(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_anim_single_armature=True,
        export_optimize_animation_size=True,
        export_optimize_animation_keep_anim_armature=True,
        export_skins=True,
        export_morph=False,
        export_lights=False,
        export_cameras=False,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_jpeg_quality=84,
        export_image_quality=84,
    )


def pack_glb(src, dst):
    # Node resolves the packer's imports from the script's folder, not NODE_PATH.
    script_src = os.path.join(os.path.dirname(os.path.abspath(__file__)), "pack.mjs")
    script = "/tmp/gltftools/pack.mjs"
    os.makedirs("/tmp/gltftools", exist_ok=True)
    with open(script_src, "r", encoding="utf-8") as src_file, open(script, "w", encoding="utf-8") as dst_file:
        dst_file.write(src_file.read())
    subprocess.check_call(["node", script, src, dst])


def humanoid(J, extras=()):
    bones = [
        ("root", (0, 0, 0), (0, 0, 0.12), None),
        ("pelvis", J["pelvis"], J["spine"], "root"),
        ("spine", J["spine"], J["chest"], "pelvis"),
        ("chest", J["chest"], J["neck"], "spine"),
        ("neck", J["neck"], J["head"], "chest"),
        ("head", J["head"], J["head_end"], "neck"),
    ]
    for side in ("L", "R"):
        bones += [
            (f"clav_{side}", J[f"clav_{side}"], J[f"upper_{side}"], "chest"),
            (f"upper_{side}", J[f"upper_{side}"], J[f"fore_{side}"], f"clav_{side}"),
            (f"fore_{side}", J[f"fore_{side}"], J[f"hand_{side}"], f"upper_{side}"),
            (f"hand_{side}", J[f"hand_{side}"], J[f"hand_{side}_end"], f"fore_{side}"),
            (f"thigh_{side}", J[f"thigh_{side}"], J[f"shin_{side}"], "pelvis"),
            (f"shin_{side}", J[f"shin_{side}"], J[f"ankle_{side}"], f"thigh_{side}"),
            (f"foot_{side}", J[f"foot_{side}"], J[f"toe_{side}"], f"shin_{side}"),
        ]
    bones.extend(extras)
    return bones


def calib_names():
    names = ["pelvis", "spine", "chest", "neck", "head"]
    for side in ("L", "R"):
        names += [f"clav_{side}", f"upper_{side}", f"fore_{side}", f"hand_{side}", f"thigh_{side}", f"shin_{side}", f"foot_{side}"]
    return names
