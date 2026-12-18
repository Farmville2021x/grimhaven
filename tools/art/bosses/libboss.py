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

STYLES = {
    "iron": dict(base=(62, 66, 74), hi=(132, 138, 148), lo=(34, 36, 42), fleck=(138, 82, 52), flecks=7, scratch=True),
    "iron_dark": dict(base=(40, 42, 48), hi=(96, 100, 108), lo=(20, 22, 26), fleck=(110, 64, 42), flecks=6, scratch=True),
    "bronze": dict(base=(128, 98, 58), hi=(176, 146, 92), lo=(78, 56, 32), fleck=(86, 104, 70), flecks=8, scratch=True),
    "rust": dict(base=(112, 68, 44), hi=(154, 96, 62), lo=(68, 40, 28), fleck=(70, 48, 36), flecks=8, scratch=True),
    "steel": dict(base=(154, 152, 146), hi=(206, 204, 196), lo=(86, 84, 80), fleck=(140, 86, 56), flecks=5, scratch=True),
    "blade": dict(base=(108, 96, 88), hi=(168, 158, 146), lo=(52, 42, 38), fleck=(150, 78, 46), flecks=8, scratch=True),
    "cloth": dict(base=(68, 56, 64), hi=(118, 104, 110), lo=(36, 28, 36), fleck=(86, 72, 64), flecks=4, scratch=False),
    "cloth_hem": dict(base=(108, 100, 88), hi=(156, 146, 128), lo=(70, 64, 54), fleck=(80, 70, 58), flecks=5, scratch=False),
    "crimson": dict(base=(104, 32, 40), hi=(156, 64, 70), lo=(58, 18, 26), fleck=(70, 36, 32), flecks=4, scratch=False),
    "leather": dict(base=(96, 66, 42), hi=(142, 102, 68), lo=(54, 36, 24), fleck=(70, 56, 36), flecks=6, scratch=False),
    "mud": dict(base=(74, 58, 40), hi=(108, 88, 62), lo=(42, 34, 26), fleck=(62, 70, 42), flecks=9, scratch=False),
    "shirt": dict(base=(142, 132, 116), hi=(186, 176, 156), lo=(96, 88, 74), fleck=(110, 96, 74), flecks=4, scratch=False),
    "skin": dict(base=(154, 112, 90), hi=(196, 156, 128), lo=(102, 70, 56), fleck=(120, 78, 64), flecks=3, scratch=False),
    "bone": dict(base=(186, 174, 146), hi=(220, 210, 186), lo=(124, 112, 90), fleck=(140, 124, 100), flecks=4, scratch=True),
    "wood": dict(base=(96, 66, 40), hi=(132, 94, 58), lo=(54, 36, 22), fleck=(70, 50, 32), flecks=5, scratch=False),
    "rope": dict(base=(142, 118, 78), hi=(176, 152, 108), lo=(90, 72, 46), fleck=(110, 90, 58), flecks=4, scratch=False),
    "hat": dict(base=(36, 32, 30), hi=(72, 66, 60), lo=(18, 16, 16), fleck=(80, 64, 44), flecks=5, scratch=False),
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
    grad = np.linspace(1.22, 0.66, h, dtype=np.float32)[:, None, None]
    img[y : y + h, x : x + w, :3] *= grad
    # Soft corner shade. A hard edge would read as an ink outline.
    yy = np.linspace(-1, 1, h)[:, None]
    xx = np.linspace(-1, 1, w)[None, :]
    vig = 1 - 0.16 * np.clip(xx * xx + yy * yy - 0.35, 0, 1)
    img[y : y + h, x : x + w, :3] *= vig[..., None]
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
        factor = np.clip(0.50 + 0.50 * ao, 0.35, 1.05)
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

    def cyl(self, bone, a, b, r0, r1, style, px=(56, 64), segs=8, mat="body", seed=0):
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

    def sphere(self, bone, center, size, style, px=(64, 64), rot=(0, 0, 0), segs=(10, 8), mat="body", seed=0):
        transform = Matrix.Translation(Vector(center)) @ Euler(tuple(math.radians(a) for a in rot), "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal(Vector(size).to_4d())
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=segs[0], v_segments=segs[1], radius=0.5, matrix=transform)
        uv = self.atlas.claim(self._next(bone), px, style, seed or self._n)
        obj = _finish(bm, self._next("sph"), bone, self.mats[mat], uv)
        (self.glow if mat != "body" else self.body).append(obj)
        return obj

    def tube(self, bone, points, radius, style, px=(48, 48), segs=6, mat="body", seed=0):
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
                ring.append(bm.verts.new(p + (side * math.cos(ang) + lift * math.sin(ang)) * radii[i]))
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
    eye, _ = principled("Eye", (0.08, 0.22, 0.18), (0.25, 0.72, 0.55), 1.15)
    flame, _ = principled("Flame", (0.45, 0.16, 0.04), (1.0, 0.48, 0.12), 3.2)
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
