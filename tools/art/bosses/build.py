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


def belt_ring(center, rx, ry, z=0.0, n=16):
    pts = []
    for i in range(n + 1):
        ang = i / n * math.tau
        pts.append(Vector(center) + Vector((math.cos(ang) * rx, math.sin(ang) * ry, z)))
    return pts


def sculpt_warden(sc, J):
    chest = Vector(J["chest"])
    head = Vector(J["head"])
    pelvis = Vector(J["pelvis"])
    neck = Vector(J["neck"])

    sc.cyl("chest", pelvis + Vector((0, 0.0, 0.02)), neck + Vector((0, 0, 0.02)), 0.26, 0.22, "iron_dark", (48, 56), seed=1)
    sc.sphere("chest", chest + Vector((0, 0.02, 0.0)), (0.58, 0.40, 0.46), "iron_dark", (48, 40), seed=2)
    sc.cuirass("chest", chest + Vector((0, -0.04, 0.02)), 0.64, 0.22, 0.50, "plate", seed=3, px=(72, 56))
    sc.plate("chest", chest + Vector((0, 0.10, 0.0)), (0.56, 0.28, 0.44), "iron_dark", keep="back", thick=0.018, bevel=0.006, seed=4, px=(48, 40))
    rim = []
    for i in range(13):
        ang = math.pi * i / 12
        rim.append(chest + Vector((math.cos(ang) * 0.30, -0.16 - math.sin(ang) * 0.06, -0.16 + 0.04 * math.sin(ang))))
    sc.tube("chest", rim, 0.02, "bronze", (52, 18), segs=6, seed=5)
    sc.tube("chest", [chest + Vector((0, -0.26, 0.20)), chest + Vector((0, -0.28, 0.02)), chest + Vector((0, -0.24, -0.16))], [0.02, 0.024, 0.018], "bronze", (18, 36), segs=6, seed=6)
    sc.cyl("neck", neck + Vector((0, -0.02, -0.02)), head + Vector((0, -0.02, -0.10)), 0.11, 0.12, "iron_dark", (24, 24), seed=7)

    sc.tube("pelvis", belt_ring(pelvis + Vector((0, 0, 0.02)), 0.30, 0.22), 0.042, "leather", (52, 18), segs=6, seed=8)
    sc.box("pelvis", pelvis + Vector((0, -0.24, 0.02)), (0.14, 0.05, 0.11), "bronze", (24, 22), bevel=0.008, seed=9)
    sc.sheet("pelvis", pelvis + Vector((0, -0.18, 0.0)), 0.36, 0.62, "cloth", curl=0.06, sway=0.02, thick=0.008, seed=10, px=(44, 68))
    for sign in (1, -1):
        sc.plate("pelvis", pelvis + Vector((0.16 * sign, -0.04, -0.10)), (0.22, 0.16, 0.22), "plate", keep="front", thick=0.014, bevel=0.005, seed=11 + sign, px=(28, 28))

    for side, sign in (("L", 1), ("R", -1)):
        shoulder = Vector(J[f"upper_{side}"])
        hip = Vector(J[f"thigh_{side}"])
        knee = Vector(J[f"shin_{side}"])
        ankle = Vector(J[f"ankle_{side}"])
        foot = Vector(J[f"foot_{side}"])
        fore = Vector(J[f"fore_{side}"])
        hand = Vector(J[f"hand_{side}"])

        sc.plate(f"clav_{side}", shoulder + Vector((0.10 * sign, -0.02, 0.08)), (0.50, 0.42, 0.32), "plate", keep="cap", thick=0.022, bevel=0.008, seed=14 + sign, px=(52, 40), rot=(6, -20 * sign, 0))
        sc.plate(f"clav_{side}", shoulder + Vector((0.14 * sign, -0.02, -0.04)), (0.44, 0.36, 0.20), "iron", keep="band", thick=0.016, bevel=0.006, seed=16 + sign, px=(44, 32), rot=(10, -14 * sign, 0))
        rim = []
        for i in range(12):
            ang = math.pi * i / 11
            rim.append(shoulder + Vector((0.12 * sign + math.cos(ang) * 0.20 * sign, -0.02 - math.sin(ang) * 0.16, 0.0)))
        sc.tube(f"clav_{side}", rim, 0.026, "bronze", (40, 14), segs=6, seed=18 + sign)
        for k, (dx, dz, length) in enumerate(((0.04, 0.16, 0.18), (0.12, 0.22, 0.24), (0.20, 0.14, 0.16))):
            base = shoulder + Vector((dx * sign, -0.02, dz))
            sc.tube(f"clav_{side}", [base, base + Vector((0.05 * sign, -0.03, length))], [0.032, 0.007], "bronze", (18, 26), segs=6, seed=20 + sign + k)
        sc.tube(
            f"clav_{side}",
            [shoulder + Vector((0.18 * sign, 0.08, 0.08)), shoulder + Vector((0.30 * sign, 0.12, 0.22)), shoulder + Vector((0.36 * sign, 0.04, 0.36))],
            [0.045, 0.03, 0.008],
            "bone",
            (22, 32),
            segs=6,
            seed=24 + sign,
        )

        sc.cyl(f"thigh_{side}", hip, knee, 0.13, 0.11, "iron_dark", (32, 44), seed=26 + sign)
        sc.plate(f"thigh_{side}", hip.lerp(knee, 0.42) + Vector((0, -0.05, 0)), (0.28, 0.16, 0.38), "plate", keep="front", thick=0.016, bevel=0.005, seed=28 + sign, px=(36, 44))
        sc.cyl(f"shin_{side}", knee, ankle, 0.11, 0.09, "iron_dark", (28, 40), seed=30 + sign)
        sc.plate(f"shin_{side}", knee.lerp(ankle, 0.38) + Vector((0, -0.04, 0)), (0.24, 0.14, 0.36), "plate", keep="front", thick=0.016, bevel=0.005, seed=32 + sign, px=(32, 40))
        sc.plate(f"shin_{side}", knee + Vector((0, -0.05, 0.0)), (0.22, 0.16, 0.16), "bronze", keep="front", thick=0.012, bevel=0.004, seed=34 + sign, px=(26, 22))
        sc.cyl(f"foot_{side}", ankle + Vector((0, 0.02, 0.02)), foot + Vector((0, -0.16, 0.04)), 0.09, 0.07, "plate", (28, 24), seed=36 + sign)
        sc.sphere(f"foot_{side}", foot + Vector((0, -0.20, 0.04)), (0.14, 0.12, 0.09), "iron_dark", (22, 18), seed=38 + sign)
        sc.plate(f"foot_{side}", ankle + Vector((0, 0, 0.05)), (0.22, 0.20, 0.12), "bronze", keep="band", thick=0.012, bevel=0.004, seed=40 + sign, px=(26, 18))

        sc.cyl(f"upper_{side}", shoulder, fore, 0.11, 0.09, "iron_dark", (28, 36), seed=42 + sign)
        sc.plate(f"upper_{side}", shoulder.lerp(fore, 0.45), (0.24, 0.18, 0.28), "plate", keep="front", thick=0.014, bevel=0.005, seed=44 + sign, px=(28, 32))
        sc.cyl(f"fore_{side}", fore, hand, 0.09, 0.08, "iron_dark", (24, 32), seed=46 + sign)
        sc.plate(f"fore_{side}", fore.lerp(hand, 0.4), (0.20, 0.16, 0.22), "iron", keep="front", thick=0.014, bevel=0.005, seed=48 + sign, px=(26, 28))
        sc.plate(f"fore_{side}", fore.lerp(hand, 0.85), (0.20, 0.18, 0.12), "bronze", keep="band", thick=0.012, bevel=0.004, seed=50 + sign, px=(26, 18))
        sc.box(f"hand_{side}", hand, (0.13, 0.12, 0.12), "iron_dark", (22, 22), bevel=0.012, seed=52 + sign)

    sc.cyl("head", head + Vector((0, -0.02, -0.10)), head + Vector((0, -0.02, 0.26)), 0.19, 0.17, "plate", (48, 44), segs=10, seed=60)
    sc.sphere("head", head + Vector((0, -0.02, 0.26)), (0.34, 0.34, 0.16), "plate", (36, 28), seed=61)
    sc.box("head", head + Vector((0, -0.18, 0.02)), (0.30, 0.06, 0.22), "iron_dark", (32, 24), bevel=0.012, seed=62)
    sc.box("head", head + Vector((0, -0.22, 0.07)), (0.24, 0.03, 0.035), "iron_dark", (22, 12), bevel=0.003, seed=63)
    sc.tube("head", belt_ring(head + Vector((0, -0.02, 0.16)), 0.19, 0.19), 0.02, "bronze", (40, 14), segs=6, seed=64)
    for sign in (1, -1):
        base = head + Vector((0.14 * sign, 0.0, 0.24))
        mid = head + Vector((0.28 * sign, 0.02, 0.44))
        tip = head + Vector((0.36 * sign, -0.04, 0.64))
        sc.tube("head", [base, mid, tip], [0.055, 0.034, 0.01], "bone", (24, 44), segs=7, seed=64 + sign)
    sc.tube("head", [head + Vector((0, -0.02, 0.30)), head + Vector((0, -0.04, 0.50))], [0.026, 0.008], "bronze", (18, 28), segs=6, seed=66)
    sc.sphere("head", head + Vector((-0.06, -0.26, 0.06)), (0.05, 0.035, 0.035), "steel", (16, 16), mat="eye", seed=67)
    sc.sphere("head", head + Vector((0.06, -0.26, 0.06)), (0.05, 0.035, 0.035), "steel", (16, 16), mat="eye", seed=68)

    grip = Vector(J["hand_R"])
    direction = Vector((0.72, -0.48, 0.42)).normalized()
    guard = grip + direction * 0.16
    tip = grip + direction * 1.32
    side = direction.cross(Vector((0, 0, 1)))
    if side.length < 1e-4:
        side = Vector((1, 0, 0))
    side.normalize()
    sc.tube("hand_R", [grip - direction * 0.10, guard], [0.04, 0.034], "leather", (22, 28), segs=8, seed=70)
    sc.sphere("hand_R", grip - direction * 0.12, (0.08, 0.08, 0.08), "bronze", (20, 20), seed=71)
    sc.tube("hand_R", [guard - side * 0.26, guard + side * 0.26], 0.026, "bronze", (36, 16), segs=7, seed=72)
    sc.box("hand_R", guard, (0.07, 0.05, 0.05), "bronze", (18, 14), bevel=0.006, seed=73)
    sc.cleaver("hand_R", guard + direction * 0.04, tip, 0.16, 0.018, "blade", seed=74, px=(40, 72))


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

    sc.cyl("chest", pelvis + Vector((0, 0.0, 0.0)), Vector(J["neck"]), 0.26, 0.22, "coat", (44, 48), seed=1)
    sc.sphere("chest", chest + Vector((0, -0.02, 0.0)), (0.58, 0.42, 0.40), "coat", (48, 40), seed=2)
    sc.cuirass("chest", chest + Vector((0, -0.04, 0.02)), 0.58, 0.16, 0.38, "coat", seed=3, px=(56, 44), thick=0.016)
    sc.plate("chest", chest + Vector((0, 0.10, 0.0)), (0.58, 0.30, 0.38), "coat", keep="back", thick=0.014, bevel=0.005, seed=4, px=(44, 36))
    sc.plate("chest", chest + Vector((0, -0.14, 0.10)), (0.26, 0.12, 0.16), "shirt", keep="front", thick=0.01, bevel=0.003, seed=5, px=(32, 24))
    sc.sheet("chest", chest + Vector((0.20, 0.12, -0.04)), 0.20, 0.46, "coat", curl=-0.05, sway=0.02, thick=0.01, seed=6, px=(28, 44))
    sc.sheet("chest", chest + Vector((-0.20, 0.12, -0.04)), 0.20, 0.46, "coat", curl=-0.05, sway=0.02, thick=0.01, seed=7, px=(28, 44))

    sc.sheet("pelvis", pelvis + Vector((0, -0.26, 0.10)), 0.48, 0.58, "leather", curl=0.03, sway=0.015, thick=0.012, seed=8, px=(44, 60))
    sc.tube("pelvis", belt_ring(pelvis + Vector((0, 0, 0.04)), 0.28, 0.20), 0.034, "leather", (44, 16), segs=6, seed=9)
    sc.box("pelvis", pelvis + Vector((0, -0.22, 0.04)), (0.12, 0.045, 0.09), "bronze", (22, 18), bevel=0.006, seed=10)

    for side, sign in (("L", 1), ("R", -1)):
        shoulder = Vector(J[f"upper_{side}"])
        hip = Vector(J[f"thigh_{side}"])
        knee = Vector(J[f"shin_{side}"])
        ankle = Vector(J[f"ankle_{side}"])
        foot = Vector(J[f"foot_{side}"])
        fore = Vector(J[f"fore_{side}"])
        hand = Vector(J[f"hand_{side}"])

        # Sloped coat shoulder blending into the torso, then a tapered sleeve, elbow crease, folded cuff, and glove.
        root = Vector(J[f"clav_{side}"]).lerp(shoulder, 0.35) + Vector((0, 0.01, 0.03))
        sc.sleeve(f"upper_{side}", root, shoulder.lerp(fore, 0.22), 0.155, 0.125, "coat", swell=0.016, seed=12 + sign, px=(32, 30))
        sc.sleeve(f"upper_{side}", shoulder.lerp(root, 0.15), fore, 0.128, 0.10, "coat", swell=0.02, seed=14 + sign, px=(32, 40))
        sc.sleeve(f"fore_{side}", fore + Vector((0, 0.0, 0.015)), fore.lerp(hand, 0.22), 0.118, 0.10, "coat", swell=0.01, seed=15 + sign, px=(26, 20))
        sc.sleeve(f"fore_{side}", fore, hand.lerp(fore, 0.16), 0.098, 0.08, "coat", swell=0.014, seed=16 + sign, px=(28, 34))
        cuff = hand.lerp(fore, 0.2)
        sc.sleeve(f"hand_{side}", cuff, hand.lerp(fore, 0.04), 0.108, 0.096, "coat", swell=0.006, seed=18 + sign, px=(24, 16))
        sc.sleeve(f"hand_{side}", cuff + (fore - hand).normalized() * 0.01, cuff.lerp(hand, 0.4), 0.116, 0.104, "leather", swell=0.003, seed=19 + sign, px=(22, 14))
        shaft = (Vector(J["hand_R"]) - Vector((0.02, -0.28, 1.40))).normalized()
        sc.sphere(f"hand_{side}", hand, (0.145, 0.12, 0.125), "leather", (22, 20), seed=20 + sign)
        sc.sleeve(f"hand_{side}", hand - shaft * 0.055, hand + shaft * 0.07, 0.062, 0.052, "leather", swell=0.003, seed=21 + sign, px=(18, 16), segs=8)
        sc.sphere(f"hand_{side}", hand + Vector((0.025 * sign, -0.045, -0.015)), (0.065, 0.055, 0.05), "leather", (14, 14), seed=22 + sign)

        sc.cyl(f"thigh_{side}", hip, knee, 0.14, 0.12, "mud", (28, 40), seed=22 + sign)
        sc.cyl(f"shin_{side}", knee, ankle, 0.11, 0.09, "mud", (24, 36), seed=24 + sign)
        sc.cyl(f"foot_{side}", ankle + Vector((0, 0.02, 0.02)), foot + Vector((0, -0.16, 0.04)), 0.09, 0.07, "iron_dark", (24, 22), seed=26 + sign)
        sc.sphere(f"foot_{side}", foot + Vector((0, -0.20, 0.04)), (0.14, 0.12, 0.09), "iron_dark", (20, 16), seed=28 + sign)
        sc.plate(f"foot_{side}", ankle + Vector((0, 0, 0.06)), (0.22, 0.20, 0.12), "leather", keep="band", thick=0.012, bevel=0.004, seed=30 + sign, px=(24, 16))

    sc.sphere("head", head + Vector((0, -0.16, -0.10)), (0.28, 0.24, 0.26), "skin", (44, 40), seed=40)
    sc.sphere("head", head + Vector((0, -0.28, -0.12)), (0.08, 0.09, 0.08), "skin", (20, 20), seed=41)
    sc.sphere("head", head + Vector((-0.05, -0.28, -0.04)), (0.032, 0.026, 0.026), "iron_dark", (14, 14), mat="eye", seed=42)
    sc.sphere("head", head + Vector((0.05, -0.28, -0.04)), (0.032, 0.026, 0.026), "iron_dark", (14, 14), mat="eye", seed=43)
    crown = head + Vector((0.01, -0.04, 0.16))
    sc.cyl("head", crown + Vector((0, 0, -0.02)), crown + Vector((0.02, -0.02, 0.14)), 0.14, 0.12, "felt", (36, 28), seed=44)
    sc.sphere("head", crown + Vector((0.02, -0.02, 0.14)), (0.24, 0.22, 0.08), "felt", (32, 24), seed=45)
    sc.tube("head", belt_ring(crown + Vector((0, 0, 0.0)), 0.15, 0.13), 0.014, "leather", (32, 12), segs=5, seed=46)
    sc.brim("head", crown + Vector((0, -0.01, 0.0)), 0.14, 0.32, "felt", droop=0.08, thick=0.009, seed=47, px=(64, 32))

    grip_top = Vector((0.02, -0.28, 1.40))
    blade_neck = Vector((0.12, -0.95, 0.18))
    sc.tube("hand_R", [grip_top, Vector(J["hand_L"]), Vector(J["hand_R"]), blade_neck], [0.036, 0.038, 0.04, 0.044], "wood", (24, 80), segs=8, seed=50)
    sc.box("hand_R", blade_neck, (0.08, 0.08, 0.07), "iron", (18, 16), bevel=0.008, seed=51)
    sc.cleaver("hand_R", blade_neck + Vector((0, -0.02, -0.02)), blade_neck + Vector((0.02, -0.28, -0.18)), 0.22, 0.016, "blade", seed=52, px=(40, 28))

    lamp = Vector(J["lantern"])
    sc.box("lantern", lamp, (0.12, 0.10, 0.16), "iron", (22, 24), bevel=0.008, seed=59)
    sc.box("lantern", lamp + Vector((0, 0, 0.10)), (0.14, 0.12, 0.03), "bronze", (18, 12), bevel=0.004, seed=64)
    sc.sphere("lantern", lamp + Vector((0, -0.06, 0.0)), (0.08, 0.06, 0.09), "shirt", (16, 16), mat="flame", seed=67)
    sc.tube("pelvis", [pelvis + Vector((-0.16, 0.0, 0.02)), lamp + Vector((0, 0, 0.08))], 0.012, "iron", (18, 22), segs=5, seed=68)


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

    sc.cyl("chest", pelvis + Vector((0, 0, 0.02)), neck, 0.24, 0.20, "iron_dark", (40, 48), seed=1)
    sc.sphere("chest", chest + Vector((0, 0.02, 0.0)), (0.54, 0.38, 0.42), "iron_dark", (44, 36), seed=2)
    sc.cuirass("chest", chest + Vector((0, -0.04, 0.02)), 0.58, 0.20, 0.46, "plate", seed=3, px=(64, 52))
    sc.plate("chest", chest + Vector((0, 0.10, 0.0)), (0.52, 0.26, 0.40), "iron_dark", keep="back", thick=0.016, bevel=0.005, seed=4, px=(44, 36))
    sc.tube("chest", [chest + Vector((0, -0.16, 0.18)), chest + Vector((0, -0.18, 0.0)), chest + Vector((0, -0.14, -0.16))], [0.016, 0.02, 0.014], "silver", (16, 32), segs=6, seed=5)
    rim = []
    for i in range(13):
        ang = math.pi * i / 12
        rim.append(chest + Vector((math.cos(ang) * 0.27, -0.14 - math.sin(ang) * 0.05, -0.14)))
    sc.tube("chest", rim, 0.016, "silver", (44, 14), segs=5, seed=6)
    for i, x in enumerate((-0.16, 0.16)):
        sc.sphere("chest", chest + Vector((x, -0.16, 0.10)), (0.028, 0.028, 0.028), "silver", (14, 14), seed=7 + i)
    sc.cyl("neck", neck + Vector((0, 0, -0.02)), head + Vector((0, -0.02, -0.08)), 0.10, 0.11, "iron_dark", (22, 22), seed=9)

    sc.tube("pelvis", belt_ring(pelvis + Vector((0, 0, 0.02)), 0.26, 0.18), 0.032, "leather", (40, 14), segs=6, seed=10)
    sc.box("pelvis", pelvis + Vector((0, -0.20, 0.02)), (0.11, 0.04, 0.08), "silver", (18, 16), bevel=0.005, seed=11)
    sc.cloak("cloth", neck + Vector((0, 0.10, -0.02)), 0.58, 1.22, "crimson", folds=5, flare=0.38, seed=12, px=(64, 96))
    sc.cloak("cloth", neck + Vector((0.16, 0.06, 0.0)), 0.16, 0.42, "crimson", folds=2, flare=0.2, seed=15, px=(24, 36))
    sc.cloak("cloth", neck + Vector((-0.16, 0.06, 0.0)), 0.16, 0.42, "crimson", folds=2, flare=0.2, seed=16, px=(24, 36))
    sc.tube("cloth", belt_ring(neck + Vector((0, 0.02, -0.04)), 0.15, 0.11), 0.014, "leather", (28, 12), segs=6, seed=13)
    for sign in (1, -1):
        sc.sphere("cloth", neck + Vector((0.11 * sign, 0.0, -0.03)), (0.032, 0.028, 0.028), "silver", (12, 12), seed=17 + sign)

    for side, sign in (("L", 1), ("R", -1)):
        shoulder = Vector(J[f"upper_{side}"])
        hip = Vector(J[f"thigh_{side}"])
        knee = Vector(J[f"shin_{side}"])
        ankle = Vector(J[f"ankle_{side}"])
        foot = Vector(J[f"foot_{side}"])
        fore = Vector(J[f"fore_{side}"])
        hand = Vector(J[f"hand_{side}"])

        # Three overlapping gothic lames, fitted to the shoulder instead of a round dome.
        sc.lame(f"clav_{side}", shoulder + Vector((-0.01 * sign, -0.01, 0.06)), sign, 0.16, 0.17, 0.14, "plate", seed=14 + sign, px=(36, 28), thick=0.02)
        sc.lame(f"clav_{side}", shoulder + Vector((0.01 * sign, -0.01, 0.0)), sign, 0.18, 0.18, 0.17, "iron", seed=16 + sign, px=(36, 28), thick=0.018)
        sc.lame(f"clav_{side}", shoulder + Vector((0.02 * sign, -0.01, -0.06)), sign, 0.19, 0.185, 0.18, "plate", seed=18 + sign, px=(36, 28), thick=0.016)
        for tier, (dx, dz, reach) in enumerate(((0.14, -0.06, 0.16), (0.16, -0.14, 0.17), (0.17, -0.20, 0.175))):
            rim = []
            for i in range(9):
                v = i / 8 * 2 - 1
                rim.append(shoulder + Vector((dx * sign, v * reach, dz - 0.03 * v * v)))
            sc.tube(f"clav_{side}", rim, 0.011, "silver", (28, 12), segs=5, seed=20 + sign + tier)
            for k, v in enumerate((-0.65, 0.0, 0.65)):
                sc.sphere(f"clav_{side}", shoulder + Vector(((dx - 0.015) * sign, v * reach * 0.8, dz + 0.012)), (0.016, 0.016, 0.016), "bronze", (10, 10), seed=24 + sign + tier * 3 + k)

        sc.cyl(f"thigh_{side}", hip, knee, 0.12, 0.10, "iron_dark", (28, 40), seed=22 + sign)
        sc.plate(f"thigh_{side}", hip.lerp(knee, 0.4) + Vector((0, -0.04, 0)), (0.24, 0.14, 0.32), "plate", keep="front", thick=0.014, bevel=0.005, seed=24 + sign, px=(32, 36))
        sc.cyl(f"shin_{side}", knee, ankle, 0.10, 0.08, "iron_dark", (24, 36), seed=26 + sign)
        sc.plate(f"shin_{side}", knee.lerp(ankle, 0.36) + Vector((0, -0.03, 0)), (0.20, 0.13, 0.30), "plate", keep="front", thick=0.014, bevel=0.005, seed=28 + sign, px=(28, 32))
        sc.cyl(f"foot_{side}", ankle + Vector((0, 0.02, 0.02)), foot + Vector((0, -0.15, 0.04)), 0.085, 0.065, "plate", (24, 20), seed=30 + sign)
        sc.sphere(f"foot_{side}", foot + Vector((0, -0.18, 0.035)), (0.13, 0.11, 0.08), "iron_dark", (18, 16), seed=32 + sign)

        sc.cyl(f"upper_{side}", shoulder, fore, 0.10, 0.08, "iron_dark", (24, 32), seed=34 + sign)
        sc.plate(f"upper_{side}", shoulder.lerp(fore, 0.42), (0.20, 0.16, 0.24), "plate", keep="front", thick=0.012, bevel=0.004, seed=36 + sign, px=(24, 28))
        sc.cyl(f"fore_{side}", fore, hand, 0.08, 0.07, "iron_dark", (22, 28), seed=38 + sign)
        sc.plate(f"fore_{side}", fore.lerp(hand, 0.4), (0.17, 0.14, 0.18), "iron", keep="front", thick=0.012, bevel=0.004, seed=40 + sign, px=(22, 24))
        sc.box(f"hand_{side}", hand, (0.11, 0.10, 0.10), "iron_dark", (18, 18), bevel=0.01, seed=42 + sign)

    sc.cyl("head", head + Vector((0, -0.02, -0.10)), head + Vector((0, -0.02, 0.24)), 0.17, 0.155, "plate", (40, 40), segs=10, seed=50)
    sc.sphere("head", head + Vector((0, -0.02, 0.24)), (0.32, 0.32, 0.14), "plate", (32, 24), seed=51)
    sc.box("head", head + Vector((0, -0.16, 0.0)), (0.28, 0.05, 0.22), "iron_dark", (28, 22), bevel=0.008, seed=52)
    sc.tube("head", belt_ring(head + Vector((0, -0.02, 0.14)), 0.175, 0.175), 0.016, "silver", (36, 12), segs=6, seed=53)
    for i, x in enumerate((-0.08, -0.04, 0.0, 0.04, 0.08)):
        sc.tube("head", [head + Vector((x, -0.20, 0.08)), head + Vector((x * 0.8, -0.21, -0.08))], 0.01, "silver", (12, 20), segs=5, seed=54 + i)
    sc.tube("head", [head + Vector((-0.11, -0.20, 0.0)), head + Vector((0.11, -0.20, 0.0))], 0.01, "silver", (22, 10), segs=5, seed=59)

    shoulder = Vector(J["upper_L"])
    coil = []
    for i in range(24):
        t = i / 23
        ang = t * 2.6 * math.tau
        coil.append(shoulder + Vector((0.10 + math.cos(ang) * 0.11, -0.12 + math.sin(ang) * 0.07, 0.12)))
    sc.tube("clav_L", coil, 0.042, "rope", (44, 32), segs=7, seed=60)
    sc.tube("chest", [shoulder + Vector((0.02, -0.08, 0.0)), chest + Vector((-0.04, -0.18, 0.04)), chest + Vector((0.04, -0.20, -0.12))], [0.028, 0.026, 0.024], "rope", (28, 48), segs=7, seed=61)
    knot = chest + Vector((0.0, -0.20, -0.02))
    sc.tube(
        "chest",
        [knot + Vector((-0.06, -0.02, 0.05)), knot + Vector((0.0, -0.03, 0.09)), knot + Vector((0.06, -0.02, 0.04)), knot + Vector((0.03, -0.02, -0.05)), knot + Vector((-0.03, -0.02, -0.08))],
        0.02,
        "rope",
        (28, 32),
        segs=6,
        seed=62,
    )

    grip = Vector(J["hand_R"])
    direction = Vector((0.28, -0.82, -0.42)).normalized()
    guard = grip + direction * 0.12
    tip = grip + direction * 1.02
    side = direction.cross(Vector((0, 0, 1)))
    if side.length < 1e-4:
        side = Vector((1, 0, 0))
    side.normalize()
    sc.tube("hand_R", [grip - direction * 0.06, guard], [0.034, 0.03], "leather", (18, 24), segs=7, seed=70)
    sc.tube("hand_R", [guard - side * 0.18, guard + side * 0.18], 0.02, "silver", (32, 14), segs=6, seed=71)
    sc.cleaver("hand_R", guard + direction * 0.03, tip, 0.28, 0.02, "blade", seed=72, px=(44, 64))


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
