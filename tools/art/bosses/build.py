# Sculpts the three Act 1 bosses and writes meshopt glbs into client/models.
# Run from the repo:
#   blender --background --python tools/art/bosses/build.py -- all
# One boss at a time: warden, tom, knight.

import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from libboss import (
    FPS,
    SIZE,
    Atlas,
    Sculpt,
    cap,
    ell,
    align_feet,
    bake_action,
    bake_ao,
    build_armature,
    calib_names,
    calibrate,
    export_glb,
    humanoid,
    join_meshes,
    make_materials,
    measure_stride,
    mesh_height,
    new_scene,
    pack_glb,
    preview,
    sample_keys,
    skin_to,
)

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
RAW = "/tmp/boss_raw"
PREVIEW = "/tmp/boss_preview"


def blade(sc, bone, a, b, width, thick, style, seed, px=(48, 100)):
    # A flattened, tapered tube. Wide in one axis, thin in the other, pointed at the tip.
    a = Vector(a)
    b = Vector(b)
    steps = (0.0, 0.18, 0.4, 0.62, 0.82, 1.0)
    pts = [a.lerp(b, t) for t in steps]
    radii = [width * s for s in (0.5, 0.48, 0.4, 0.28, 0.14, 0.012)]
    flat = min(0.86, max(0.45, 1.0 - thick / max(width, 0.02)))
    sc.tube(bone, pts, radii, style, px, segs=10, seed=seed, flat=flat)


def warden_joints():
    J = {
        "pelvis": (0.0, 0.02, 1.22),
        "spine": (0.0, 0.0, 1.42),
        "chest": (0.0, -0.04, 1.68),
        "neck": (0.0, -0.06, 1.98),
        "head": (0.0, -0.08, 2.14),
        "head_end": (0.0, -0.10, 2.50),
        "cloth": (0.0, 0.14, 1.52),
        "cloth_end": (0.0, 0.22, 0.78),
    }
    for side, sign in (("L", 1), ("R", -1)):
        J[f"clav_{side}"] = (0.18 * sign, -0.05, 1.90)
        J[f"upper_{side}"] = (0.42 * sign, -0.06, 1.86)
        J[f"thigh_{side}"] = (0.17 * sign, 0.02, 1.16)
        J[f"shin_{side}"] = (0.18 * sign, 0.04, 0.64)
        J[f"ankle_{side}"] = (0.17 * sign, 0.02, 0.16)
        J[f"foot_{side}"] = (0.17 * sign, -0.02, 0.02)
        J[f"toe_{side}"] = (0.17 * sign, -0.24, 0.025)
    J["fore_L"] = (0.62, -0.16, 1.50)
    J["hand_L"] = (0.72, -0.28, 1.24)
    J["hand_L_end"] = (0.76, -0.36, 1.12)
    # Sword hand sits outside the right pauldron, so the blade clears the horns.
    J["fore_R"] = (0.66, -0.12, 1.52)
    J["hand_R"] = (0.78, -0.28, 1.58)
    J["hand_R_end"] = (0.92, -0.40, 1.62)
    return J


def sculpt_warden(sc, J):
    chest = Vector(J["chest"])
    head = Vector(J["head"])
    pelvis = Vector(J["pelvis"])
    neck = Vector(J["neck"])

    def torso(bm):
        ell(bm, chest + Vector((0, -0.04, 0.02)), (0.70, 0.48, 0.56))
        ell(bm, chest + Vector((0, -0.16, 0.04)), (0.50, 0.32, 0.42))
        ell(bm, chest + Vector((0, 0.10, 0.0)), (0.58, 0.30, 0.46))
        ell(bm, pelvis, (0.52, 0.38, 0.30))
        ell(bm, pelvis + Vector((0, -0.06, -0.08)), (0.46, 0.30, 0.22))
        cap(bm, neck, head + Vector((0, -0.02, -0.06)), 0.11, 0.13)
    sc.volume("chest", "steel", torso, (120, 100), seed=1, voxel=0.022)

    # Tarnished bronze rim, bowed out in front of the breastplate.
    rim = []
    for i in range(12):
        ang = math.pi * i / 11
        rim.append(chest + Vector((math.cos(ang) * 0.32, -0.16 - math.sin(ang) * 0.12, -0.16)))
    sc.tube("chest", rim, 0.032, "bronze", (72, 28), segs=8, seed=2)

    def tabard(bm):
        for i in range(4):
            ell(bm, pelvis + Vector((0.0, -0.20, -0.02 - 0.18 * i)), (0.40 - 0.04 * i, 0.07, 0.26))
    sc.volume("pelvis", "cloth", tabard, (72, 96), seed=7, voxel=0.018)

    def cape(bm):
        origin = Vector(J["cloth"])
        for i in range(4):
            ell(bm, origin + Vector((math.sin(i) * 0.04, 0.06, -0.06 - 0.16 * i)), (0.36 - 0.04 * i, 0.12, 0.18))
    sc.volume("cloth", "cloth", cape, (64, 80), seed=12, voxel=0.02)

    for side, sign in (("L", 1), ("R", -1)):
        shoulder = Vector(J[f"upper_{side}"])
        hip = Vector(J[f"thigh_{side}"])
        knee = Vector(J[f"shin_{side}"])
        ankle = Vector(J[f"ankle_{side}"])
        foot = Vector(J[f"foot_{side}"])

        def pauldron(bm, shoulder=shoulder, sign=sign):
            ell(bm, shoulder + Vector((0.10 * sign, -0.02, 0.10)), (0.46, 0.40, 0.32))
            ell(bm, shoulder + Vector((0.16 * sign, -0.06, 0.20)), (0.28, 0.24, 0.16))
        sc.volume(f"clav_{side}", "steel", pauldron, (80, 64), seed=11 + sign, voxel=0.02)
        sc.tube(
            f"clav_{side}",
            [shoulder + Vector((0.08 * sign, -0.02, 0.22)), shoulder + Vector((0.20 * sign, -0.08, 0.40)), shoulder + Vector((0.26 * sign, -0.06, 0.52))],
            [0.06, 0.04, 0.015],
            "bronze",
            (32, 48),
            segs=8,
            seed=15 + sign,
        )

        def leg(bm, hip=hip, knee=knee, ankle=ankle, foot=foot):
            cap(bm, hip, knee, 0.15, 0.12)
            cap(bm, knee, ankle, 0.12, 0.09)
            ell(bm, knee + Vector((0, -0.02, 0)), (0.20, 0.16, 0.18))
            ell(bm, foot + Vector((0, -0.10, 0.06)), (0.20, 0.32, 0.14))
            ell(bm, foot + Vector((0, -0.22, 0.05)), (0.16, 0.12, 0.10))
        sc.volume(f"thigh_{side}", "steel", leg, (72, 96), seed=20 + sign, voxel=0.02)

    def arm(side, seed):
        upper = Vector(J[f"upper_{side}"])
        fore = Vector(J[f"fore_{side}"])
        hand = Vector(J[f"hand_{side}"])

        def build(bm, upper=upper, fore=fore, hand=hand):
            cap(bm, upper, fore, 0.13, 0.11)
            cap(bm, fore, hand, 0.10, 0.08)
            ell(bm, fore, (0.18, 0.16, 0.16))
            ell(bm, hand, (0.14, 0.12, 0.13))
        sc.volume(f"upper_{side}", "steel", build, (64, 72), seed=seed, voxel=0.018)
        sc.sphere(f"fore_{side}", Vector(J[f"fore_{side}"]), (0.16, 0.14, 0.14), "bronze", (36, 36), seed=seed + 3)

    arm("L", 40)
    arm("R", 44)

    def helm(bm):
        ell(bm, head + Vector((0, -0.02, 0.08)), (0.44, 0.46, 0.50))
        ell(bm, head + Vector((0, -0.06, 0.24)), (0.40, 0.38, 0.28))
        ell(bm, head + Vector((0, -0.14, -0.08)), (0.30, 0.22, 0.18))
        ell(bm, head + Vector((0, -0.16, -0.18)), (0.26, 0.18, 0.14))
    sc.volume("head", "steel", helm, (100, 90), seed=50, voxel=0.018)
    band = []
    for i in range(16):
        ang = i / 16 * math.tau
        band.append(head + Vector((math.cos(ang) * 0.20, -0.04 + math.sin(ang) * 0.18, 0.22)))
    band.append(band[0])
    sc.tube("head", band, 0.028, "bronze", (64, 28), segs=6, seed=51)
    for sign in (1, -1):
        base = head + Vector((0.12 * sign, 0.02, 0.30))
        mid = head + Vector((0.28 * sign, 0.04, 0.52))
        tip = head + Vector((0.38 * sign, -0.02, 0.72))
        sc.tube("head", [base, mid, tip], [0.07, 0.045, 0.012], "bone", (36, 64), segs=8, seed=56 + sign)
    sc.tube("head", [head + Vector((0, -0.02, 0.36)), head + Vector((0, -0.04, 0.58))], [0.04, 0.01], "bronze", (24, 40), segs=6, seed=58)
    sc.sphere("head", head + Vector((-0.07, -0.26, 0.06)), (0.07, 0.05, 0.05), "steel", (24, 24), mat="eye", seed=59)
    sc.sphere("head", head + Vector((0.07, -0.26, 0.06)), (0.07, 0.05, 0.05), "steel", (24, 24), mat="eye", seed=60)

    grip = Vector(J["hand_R"])
    direction = Vector((0.72, -0.48, 0.42)).normalized()
    guard = grip + direction * 0.14
    tip = grip + direction * 1.25
    side = direction.cross(Vector((0, 0, 1)))
    if side.length < 1e-4:
        side = Vector((1, 0, 0))
    side.normalize()
    sc.tube("hand_R", [grip - direction * 0.08, guard], [0.045, 0.038], "leather", (28, 36), segs=8, seed=70)
    sc.sphere("hand_R", grip - direction * 0.1, (0.09, 0.09, 0.09), "bronze", (28, 28), seed=71)
    sc.tube("hand_R", [guard - side * 0.22, guard + side * 0.22], 0.04, "bronze", (48, 24), segs=8, seed=72)
    blade(sc, "hand_R", guard + direction * 0.04, tip, 0.20, 0.045, "blade", 73)
    blade(sc, "hand_R", guard + direction * 0.08, tip - direction * 0.08, 0.06, 0.02, "steel", 74, px=(24, 80))


def tom_joints():
    J = {
        "pelvis": (0.0, 0.08, 1.00),
        "spine": (0.0, -0.02, 1.16),
        "chest": (0.0, -0.18, 1.32),
        "neck": (0.0, -0.30, 1.44),
        "head": (0.0, -0.38, 1.56),
        "head_end": (0.0, -0.42, 1.84),
        "lantern": (-0.32, 0.02, 0.86),
        "lantern_end": (-0.36, 0.04, 0.66),
    }
    for side, sign in (("L", 1), ("R", -1)):
        J[f"clav_{side}"] = (0.20 * sign, -0.20, 1.46)
        J[f"upper_{side}"] = (0.46 * sign, -0.24, 1.40)
        J[f"thigh_{side}"] = (0.18 * sign, 0.06, 0.94)
        J[f"shin_{side}"] = (0.20 * sign, 0.10, 0.50)
        J[f"ankle_{side}"] = (0.18 * sign, 0.04, 0.14)
        J[f"foot_{side}"] = (0.18 * sign, -0.02, 0.02)
        J[f"toe_{side}"] = (0.18 * sign, -0.26, 0.02)
    # Both hands sit on the shovel shaft.
    J["fore_L"] = (0.30, -0.34, 1.24)
    J["hand_L"] = (0.06, -0.46, 1.12)
    J["hand_L_end"] = (0.02, -0.52, 1.04)
    J["fore_R"] = (0.34, -0.46, 0.98)
    J["hand_R"] = (0.10, -0.64, 0.78)
    J["hand_R_end"] = (0.08, -0.70, 0.70)
    return J


def sculpt_tom(sc, J):
    chest = Vector(J["chest"])
    head = Vector(J["head"])
    pelvis = Vector(J["pelvis"])
    spine = Vector(J["spine"])

    def body(bm):
        ell(bm, spine + Vector((0, -0.08, 0.0)), (0.66, 0.50, 0.42))
        ell(bm, chest + Vector((0, -0.08, 0.04)), (0.62, 0.40, 0.36))
        ell(bm, chest + Vector((0, 0.10, 0.02)), (0.70, 0.36, 0.40))
        ell(bm, pelvis, (0.58, 0.42, 0.32))
        cap(bm, Vector(J["neck"]), head + Vector((0, 0.02, -0.08)), 0.12, 0.11)
    sc.volume("chest", "coat", body, (110, 90), seed=1, voxel=0.022)
    # Lighter shirt and a tan apron, both rounded, so he is not one dark mass.
    sc.sphere("chest", chest + Vector((0, -0.16, 0.08)), (0.36, 0.22, 0.24), "shirt", (72, 56), seed=2)

    def apron(bm):
        for i in range(4):
            t = (i + 0.3) / 4
            ell(bm, pelvis + Vector((math.sin(i) * 0.02, -0.22, 0.06 - 0.16 * i)), (0.38 - 0.04 * i, 0.12, 0.18))
    sc.volume("pelvis", "leather", apron, (72, 80), seed=7, voxel=0.02)

    def tails(bm):
        for sign in (1, -1):
            for i in range(3):
                ell(bm, chest + Vector((0.26 * sign, 0.10, -0.06 - 0.18 * i)), (0.18, 0.12, 0.18))
    sc.volume("chest", "coat", tails, (64, 72), seed=5, voxel=0.022)

    for side, sign in (("L", 1), ("R", -1)):
        shoulder = Vector(J[f"upper_{side}"])
        hip = Vector(J[f"thigh_{side}"])
        knee = Vector(J[f"shin_{side}"])
        ankle = Vector(J[f"ankle_{side}"])
        foot = Vector(J[f"foot_{side}"])

        def pauldron(bm, shoulder=shoulder):
            ell(bm, shoulder + Vector((0.04 * sign, -0.02, 0.04)), (0.32, 0.28, 0.26))
        sc.volume(f"upper_{side}", "coat", pauldron, (48, 48), seed=10 + sign, voxel=0.02)

        def leg(bm, hip=hip, knee=knee, ankle=ankle, foot=foot):
            cap(bm, hip, knee, 0.16, 0.13)
            cap(bm, knee, ankle, 0.12, 0.10)
            ell(bm, foot + Vector((0, -0.10, 0.06)), (0.22, 0.34, 0.15))
        sc.volume(f"thigh_{side}", "mud", leg, (64, 80), seed=20 + sign, voxel=0.02)

    def arm(side, seed):
        upper = Vector(J[f"upper_{side}"])
        fore = Vector(J[f"fore_{side}"])
        hand = Vector(J[f"hand_{side}"])

        def build(bm, upper=upper, fore=fore, hand=hand):
            cap(bm, upper, fore, 0.13, 0.11)
            cap(bm, fore, hand, 0.10, 0.085)
            ell(bm, hand, (0.13, 0.11, 0.12))
        sc.volume(f"fore_{side}", "leather", build, (56, 64), seed=seed, voxel=0.018)
    arm("L", 30)
    arm("R", 33)

    def face(bm):
        ell(bm, head + Vector((0, -0.02, 0.02)), (0.36, 0.32, 0.34))
        ell(bm, head + Vector((0, -0.14, 0.08)), (0.30, 0.14, 0.10))
        ell(bm, head + Vector((0, -0.18, 0.0)), (0.12, 0.14, 0.12))
        ell(bm, head + Vector((0, -0.10, -0.12)), (0.28, 0.18, 0.16))
    sc.volume("head", "skin", face, (72, 64), seed=40, voxel=0.016)
    # Round crown and a drooping brim. The brim is a tube around an ellipse, lower in front.
    def hat(bm):
        crown = head + Vector((0.02, -0.04, 0.18))
        ell(bm, crown, (0.36, 0.34, 0.32))
        ell(bm, crown + Vector((0.05, -0.02, 0.04)), (0.24, 0.20, 0.16))
        # One continuous brim: two surfaces, a little apart, sagging toward the front.
        segs = 24
        levels = ((0.18, 0.05), (0.30, 0.0), (0.42, -0.06), (0.50, -0.14))
        sheets = []
        for lift in (0.0, -0.025):
            rings = []
            for rad, zoff in levels:
                ring = []
                for s in range(segs):
                    ang = s / segs * math.tau
                    front = max(0.0, -math.sin(ang))
                    side = abs(math.cos(ang))
                    co = head + Vector((
                        math.cos(ang) * rad,
                        math.sin(ang) * rad * 0.82,
                        0.06 + zoff - 0.10 * front - 0.04 * side + lift,
                    ))
                    ring.append(bm.verts.new(co))
                rings.append(ring)
            for i in range(len(rings) - 1):
                for s in range(segs):
                    a, b = rings[i][s], rings[i][(s + 1) % segs]
                    c, d = rings[i + 1][(s + 1) % segs], rings[i + 1][s]
                    bm.faces.new((a, b, c, d))
            sheets.append(rings)
        # Close the outer edge so the brim has a rounded lip.
        outer_a, outer_b = sheets[0][-1], sheets[1][-1]
        for s in range(segs):
            bm.faces.new((outer_a[s], outer_a[(s + 1) % segs], outer_b[(s + 1) % segs], outer_b[s]))
    sc.volume("head", "felt", hat, (96, 72), seed=44, voxel=0.014)

    grip_top = Vector((0.02, -0.28, 1.40))
    blade_neck = Vector((0.12, -0.95, 0.18))
    sc.tube("hand_R", [grip_top, Vector(J["hand_L"]), Vector(J["hand_R"]), blade_neck], [0.04, 0.042, 0.045, 0.05], "wood", (32, 100), segs=8, seed=50)
    sc.sphere("hand_R", blade_neck, (0.12, 0.10, 0.10), "iron", (28, 28), seed=51)
    # Wide shovel blade, flat, sitting on the ground in front of him.
    blade(sc, "hand_R", blade_neck + Vector((0, -0.02, -0.02)), blade_neck + Vector((0.02, -0.20, -0.16)), 0.42, 0.04, "steel", 52, px=(72, 40))

    lamp = Vector(J["lantern"])
    for ox, oy, seed in ((-1, 0, 60), (1, 0, 61), (0, -1, 62), (0, 1, 63)):
        sc.tube(
            "lantern",
            [lamp + Vector((ox * 0.055, oy * 0.045, -0.07)), lamp + Vector((ox * 0.055, oy * 0.045, 0.07))],
            0.012,
            "iron",
            (20, 28),
            segs=5,
            seed=seed,
        )
    sc.sphere("lantern", lamp + Vector((0, -0.02, 0.0)), (0.11, 0.09, 0.13), "shirt", (24, 24), mat="flame", seed=67)


def knight_joints():
    J = {
        "pelvis": (0.0, 0.02, 1.12),
        "spine": (0.0, 0.0, 1.30),
        "chest": (0.0, -0.04, 1.54),
        "neck": (0.0, -0.05, 1.80),
        "head": (0.0, -0.06, 1.94),
        "head_end": (0.0, -0.07, 2.30),
        "cloth": (0.0, 0.16, 1.46),
        "cloth_end": (0.0, 0.26, 0.42),
    }
    for side, sign in (("L", 1), ("R", -1)):
        J[f"clav_{side}"] = (0.16 * sign, -0.04, 1.72)
        J[f"upper_{side}"] = (0.40 * sign, -0.05, 1.68)
        J[f"thigh_{side}"] = (0.16 * sign, 0.02, 1.06)
        J[f"shin_{side}"] = (0.17 * sign, 0.04, 0.56)
        J[f"ankle_{side}"] = (0.16 * sign, 0.02, 0.15)
        J[f"foot_{side}"] = (0.16 * sign, -0.02, 0.02)
        J[f"toe_{side}"] = (0.16 * sign, -0.24, 0.02)
    J["fore_L"] = (-0.58, -0.10, 1.36)
    J["hand_L"] = (-0.64, -0.18, 1.10)
    J["hand_L_end"] = (-0.66, -0.24, 0.98)
    J["fore_R"] = (0.46, -0.24, 1.28)
    J["hand_R"] = (0.30, -0.42, 1.02)
    J["hand_R_end"] = (0.24, -0.50, 0.92)
    return J


def sculpt_knight(sc, J):
    chest = Vector(J["chest"])
    head = Vector(J["head"])
    pelvis = Vector(J["pelvis"])
    neck = Vector(J["neck"])

    def torso(bm):
        ell(bm, chest + Vector((0, -0.06, 0.02)), (0.66, 0.46, 0.54))
        ell(bm, chest + Vector((0, -0.16, 0.06)), (0.42, 0.26, 0.40))
        ell(bm, chest + Vector((0, 0.10, 0.0)), (0.56, 0.28, 0.44))
        ell(bm, pelvis, (0.50, 0.36, 0.28))
        cap(bm, neck, head + Vector((0, -0.02, -0.06)), 0.11, 0.12)
    sc.volume("chest", "steel", torso, (110, 96), seed=1, voxel=0.02)
    # A bright bronze ridge down the breastplate.
    sc.tube(
        "chest",
        [chest + Vector((0, -0.22, 0.16)), chest + Vector((0, -0.24, 0.0)), chest + Vector((0, -0.18, -0.14))],
        [0.035, 0.04, 0.03],
        "bronze",
        (28, 56),
        segs=8,
        seed=3,
    )

    def cloak(bm):
        for i in range(5):
            ell(bm, Vector(J["cloth"]) + Vector((0.0, 0.10, 0.06 - 0.18 * i)), (0.52 - 0.04 * i, 0.08, 0.22))
        for i in range(3):
            ell(bm, pelvis + Vector((0, -0.18, 0.0 - 0.14 * i)), (0.34 - 0.04 * i, 0.07, 0.18))
    sc.volume("cloth", "crimson", cloak, (80, 100), seed=5, voxel=0.018)

    for side, sign in (("L", 1), ("R", -1)):
        shoulder = Vector(J[f"upper_{side}"])
        hip = Vector(J[f"thigh_{side}"])
        knee = Vector(J[f"shin_{side}"])
        ankle = Vector(J[f"ankle_{side}"])
        foot = Vector(J[f"foot_{side}"])

        def pauldron(bm, shoulder=shoulder, sign=sign):
            ell(bm, shoulder + Vector((0.08 * sign, -0.02, 0.08)), (0.42, 0.36, 0.30))
        sc.volume(f"clav_{side}", "steel", pauldron, (72, 56), seed=10 + sign, voxel=0.02)
        sc.tube(
            f"clav_{side}",
            [shoulder + Vector((0.06 * sign, -0.02, 0.18)), shoulder + Vector((0.16 * sign, -0.06, 0.34))],
            [0.045, 0.012],
            "bronze",
            (24, 36),
            segs=6,
            seed=12 + sign,
        )

        def leg(bm, hip=hip, knee=knee, ankle=ankle, foot=foot):
            cap(bm, hip, knee, 0.14, 0.11)
            cap(bm, knee, ankle, 0.11, 0.085)
            ell(bm, knee, (0.16, 0.14, 0.15))
            ell(bm, foot + Vector((0, -0.10, 0.055)), (0.18, 0.30, 0.13))
        sc.volume(f"thigh_{side}", "steel", leg, (64, 80), seed=20 + sign, voxel=0.02)

    def arm(side, seed):
        upper = Vector(J[f"upper_{side}"])
        fore = Vector(J[f"fore_{side}"])
        hand = Vector(J[f"hand_{side}"])

        def build(bm, upper=upper, fore=fore, hand=hand):
            cap(bm, upper, fore, 0.12, 0.10)
            cap(bm, fore, hand, 0.09, 0.075)
            ell(bm, hand, (0.12, 0.10, 0.11))
        sc.volume(f"upper_{side}", "steel", build, (56, 64), seed=seed, voxel=0.018)
    arm("L", 30)
    arm("R", 33)

    def helm(bm):
        ell(bm, head + Vector((0, -0.03, 0.08)), (0.40, 0.42, 0.46))
        ell(bm, head + Vector((0, -0.04, 0.26)), (0.36, 0.34, 0.22))
        ell(bm, head + Vector((0, -0.16, 0.02)), (0.32, 0.18, 0.22))
    sc.volume("head", "steel", helm, (90, 80), seed=40, voxel=0.016)
    # Rounded visor bars, not a flat grated box.
    for i, x in enumerate((-0.10, -0.05, 0.0, 0.05, 0.10)):
        top = head + Vector((x, -0.20, 0.12))
        bot = head + Vector((x * 0.8, -0.24, -0.04))
        sc.tube("head", [top, bot], 0.012, "bronze", (16, 28), segs=5, seed=43 + i)
    # Light hemp rope, thick enough to read, coiled on the left shoulder and hanging in front.
    shoulder = Vector(J["upper_L"])
    coil = []
    for i in range(16):
        t = i / 15
        ang = t * 1.8 * math.tau
        coil.append(shoulder + Vector((0.14 + math.cos(ang) * 0.11, -0.16 + math.sin(ang) * 0.07, 0.16)))
    sc.tube("clav_L", coil, 0.05, "rope", (56, 40), segs=7, seed=50)
    sc.tube(
        "chest",
        [shoulder + Vector((0.06, -0.12, 0.02)), chest + Vector((-0.08, -0.22, 0.08)), chest + Vector((0.02, -0.26, -0.16))],
        [0.036, 0.034, 0.03],
        "rope",
        (36, 64),
        segs=7,
        seed=51,
    )
    # A short noose, open at the bottom, hanging on the chest rather than a closed ring.
    knot = chest + Vector((-0.02, -0.22, 0.02))
    sc.tube(
        "chest",
        [
            knot + Vector((-0.07, -0.02, 0.06)),
            knot + Vector((0.0, -0.04, 0.10)),
            knot + Vector((0.07, -0.02, 0.05)),
            knot + Vector((0.04, -0.03, -0.06)),
            knot + Vector((-0.04, -0.03, -0.10)),
        ],
        0.026,
        "rope",
        (36, 40),
        segs=6,
        seed=52,
    )

    grip = Vector(J["hand_R"])
    direction = Vector((0.35, -0.78, -0.38)).normalized()
    length = 0.92
    guard = grip + direction * 0.12
    tip = grip + direction * length
    side = direction.cross(Vector((0, 0, 1)))
    if side.length < 1e-4:
        side = Vector((1, 0, 0))
    side.normalize()
    sc.tube("hand_R", [grip - direction * 0.05, guard], [0.042, 0.036], "leather", (24, 32), segs=7, seed=60)
    sc.tube("hand_R", [guard - side * 0.16, guard + side * 0.16], 0.032, "bronze", (40, 20), segs=7, seed=61)
    # Wide cleaver, pinched once so the edge reads as notched.
    pts = [guard.lerp(tip, t) for t in (0.05, 0.22, 0.4, 0.58, 0.78, 1.0)]
    radii = [0.16, 0.17, 0.11, 0.15, 0.10, 0.02]
    sc.tube("hand_R", pts, radii, "blade", (64, 90), segs=8, seed=62, flat=0.78)


def idle_pose(t):
    wave = math.sin(t * math.tau)
    return {
        "spine": {"swing": 2.4 * wave},
        "chest": {"swing": 1.6 * wave, "twist": 1.2 * wave},
        "head": {"swing": -1.1 * wave, "twist": 1.5 * wave},
        "cloth": {"twist": 4.5 * wave, "swing": 2.2 * wave},
        "lantern": {"swing": 2.4 * math.sin(t * math.tau * 2), "twist": 3.0 * wave},
    }


def gait(t, scale=1.0, arm=18, weapon=12, together=False):
    s = math.sin(t * math.tau)
    c = math.cos(t * math.tau)
    left = max(0.0, c)
    right = max(0.0, -c)
    arm_l = (-arm * s) if not together else (4 * scale * s)
    arm_r = (weapon * s) if not together else (4 * scale * s)
    return {
        "thigh_L": {"swing": 30 * scale * s},
        "thigh_R": {"swing": -30 * scale * s},
        "shin_L": {"swing": -42 * scale * left},
        "shin_R": {"swing": -42 * scale * right},
        "foot_L": {"lift": 12 * left - 10 * s},
        "foot_R": {"lift": 12 * right + 10 * s},
        "upper_L": {"swing": arm_l},
        "upper_R": {"swing": arm_r},
        "fore_L": {"swing": -6 * scale * s},
        "fore_R": {"swing": 5 * scale * s},
        "spine": {"twist": 6 * scale * s, "swing": 5 * scale},
        "chest": {"twist": 4 * scale * s},
        "head": {"twist": -3 * s},
        "cloth": {"twist": 8 * s, "swing": 3},
        "lantern": {"swing": 5 * s},
    }


def chop_attack(t):
    keys = [
        (0.0, {}),
        (0.20, {
            "upper_R": {"swing": -42, "lift": 36},
            "fore_R": {"swing": -20},
            "spine": {"twist": -18, "swing": -6},
            "chest": {"twist": -12},
            "head": {"twist": -8},
        }),
        (0.48, {
            "upper_R": {"swing": 68, "lift": -22},
            "fore_R": {"swing": 26},
            "spine": {"twist": 26, "swing": 16},
            "chest": {"twist": 16, "swing": 8},
            "head": {"twist": 10},
        }),
        (0.72, {
            "upper_R": {"swing": 30, "lift": -30},
            "fore_R": {"swing": 8},
            "spine": {"twist": 8, "swing": 6},
        }),
        (1.0, {}),
    ]
    return sample_keys(keys, t)


def shovel_attack(t):
    keys = [
        (0.0, {}),
        (0.20, {
            "upper_R": {"swing": -18, "lift": 22},
            "upper_L": {"swing": -14, "lift": 16},
            "spine": {"twist": -28, "swing": -4},
            "chest": {"twist": -16},
        }),
        (0.50, {
            "upper_R": {"swing": 34, "lift": -8},
            "upper_L": {"swing": 28, "lift": -4},
            "spine": {"twist": 32, "swing": 12},
            "chest": {"twist": 18, "swing": 6},
        }),
        (0.74, {
            "upper_R": {"swing": 16, "lift": -14},
            "upper_L": {"swing": 12},
            "spine": {"twist": 10, "swing": 4},
        }),
        (1.0, {}),
    ]
    return sample_keys(keys, t)


def build_one(name, spec):
    print(f"\n=== {name} ===")
    new_scene()
    atlas = Atlas()
    image = bpy.data.images.new("Atlas", SIZE, SIZE, alpha=False)
    image.colorspace_settings.name = "sRGB"
    mats = make_materials(image)
    sculpt = Sculpt(atlas, mats)
    joints = spec["joints"]()
    spec["sculpt"](sculpt, joints)
    import numpy as np

    flat = np.ascontiguousarray(np.flipud(atlas.px).reshape(-1), dtype=np.float32)
    image.pixels.foreach_set(flat)
    image.pack()
    image.update()

    extras = []
    if "cloth" in joints:
        extras.append(("cloth", joints["cloth"], joints["cloth_end"], "chest"))
    if "lantern" in joints:
        extras.append(("lantern", joints["lantern"], joints["lantern_end"], "pelvis"))
    arm = build_armature(humanoid(joints, extras))
    body = join_meshes(sculpt.body, "Body")
    glow = join_meshes(sculpt.glow, "Glow") if sculpt.glow else None
    align_feet(arm, [obj for obj in (body, glow) if obj])
    names = calib_names()
    if "cloth" in joints:
        names.append("cloth")
    if "lantern" in joints:
        names.append("lantern")
    calib = calibrate(arm, names)
    skin_to(body, arm)
    skin_to(glow, arm)

    height, minz = mesh_height([obj for obj in (body, glow) if obj])
    print(f"  mesh height {height:.3f} sole {minz:.4f}")

    def clip(fn):
        return lambda t: fn(t)

    bake_action(arm, "Idle", 2.4, idle_pose, calib)
    stride = spec.get("stride", 1.0)
    bake_action(arm, "Walking_A", 1.05, lambda t: gait(t, stride, spec["arm"], spec["weapon"], spec.get("together")), calib)
    bake_action(arm, "Running_A", 0.58, lambda t: gait(t, stride * 1.35, spec["arm"] + 8, spec["weapon"] + 6, spec.get("together")), calib)
    bake_action(arm, spec["attack"], 1.05, spec["attack_fn"], calib)

    try:
        ao = bake_ao(body, "Atlas", SIZE)
        atlas.multiply_ao(ao, "Atlas")
        print("  baked AO")
    except Exception as exc:
        print("  AO bake skipped:", exc)

    os.makedirs(PREVIEW, exist_ok=True)
    try:
        preview(arm, os.path.join(PREVIEW, f"{name}.png"), (0, -0.15, height * 0.48))
        print("  preview", os.path.join(PREVIEW, f"{name}.png"))
    except Exception as exc:
        print("  preview skipped:", exc)
        for track in arm.animation_data.nla_tracks:
            track.mute = False

    walk_ups, _ = measure_stride(arm, "Walking_A")
    run_ups, _ = measure_stride(arm, "Running_A")
    scale = spec["game_height"] / max(0.001, height)
    world_walk = walk_ups * scale
    rate = spec["speed"] / world_walk if world_walk > 0.05 else float("inf")
    print(f"  walk {walk_ups:.3f} u/s  run {run_ups:.3f} u/s  worldWalk {world_walk:.1f}  playRate {rate:.2f}")

    for obj in list(bpy.data.objects):
        if obj.name.startswith("PREVIEW") or obj.type in {"CAMERA", "LIGHT"}:
            bpy.data.objects.remove(obj, do_unlink=True)
    os.makedirs(RAW, exist_ok=True)
    raw = os.path.join(RAW, spec["file"])
    export_glb(raw)
    dest = os.path.join(REPO, "client", "models", spec["file"])
    pack_glb(raw, dest)
    return {"height": height, "walk": walk_ups, "run": run_ups, "game_height": spec["game_height"], "speed": spec["speed"]}


BOSSES = {
    "warden": dict(
        file="crypt_warden.glb",
        game_height=74,
        speed=78,
        arm=16,
        weapon=8,
        attack="1H_Melee_Attack_Chop",
        attack_fn=chop_attack,
        joints=warden_joints,
        sculpt=sculpt_warden,
    ),
    "tom": dict(
        file="old_tom.glb",
        game_height=122.5,
        speed=70,
        arm=4,
        weapon=4,
        together=True,
        stride=0.52,
        attack="2H_Melee_Attack_Chop",
        attack_fn=shovel_attack,
        joints=tom_joints,
        sculpt=sculpt_tom,
    ),
    "knight": dict(
        file="gallows_knight.glb",
        game_height=56 * 1.55,
        speed=78,
        arm=14,
        weapon=7,
        attack="Dualwield_Melee_Attack_Chop",
        attack_fn=chop_attack,
        joints=knight_joints,
        sculpt=sculpt_knight,
    ),
}


def main():
    argv = sys.argv
    picked = argv[argv.index("--") + 1 :] if "--" in argv else ["all"]
    if not picked or picked == ["all"]:
        picked = list(BOSSES)
    os.chdir(REPO)
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    for name in picked:
        if name not in BOSSES:
            raise SystemExit(f"unknown boss {name}")
        build_one(name, BOSSES[name])


if __name__ == "__main__":
    main()
