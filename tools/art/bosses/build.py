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


def blade(sc, bone, a, b, width, thick, style, seed, px=(44, 120)):
    a = Vector(a)
    b = Vector(b)
    direction = b - a
    quat = Vector((0, 0, 1)).rotation_difference(direction.normalized())
    euler = tuple(math.degrees(v) for v in quat.to_euler("XYZ"))
    sc.box(bone, (a + b) * 0.5, (width, thick, direction.length), style, px, rot=euler, bevel=min(0.012, thick * 0.35), seed=seed)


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
    J["fore_R"] = (0.68, -0.02, 1.58)
    J["hand_R"] = (0.58, -0.08, 1.92)
    J["hand_R_end"] = (0.70, -0.16, 2.02)
    return J


def sculpt_warden(sc, J):
    chest = Vector(J["chest"])
    head = Vector(J["head"])
    pelvis = Vector(J["pelvis"])
    sc.box("chest", chest + Vector((0, -0.08, -0.02)), (0.72, 0.46, 0.52), "iron", (128, 112), bevel=0.05, seed=1)
    sc.box("chest", chest + Vector((0, -0.26, 0.02)), (0.46, 0.12, 0.34), "iron_dark", (72, 64), bevel=0.02, seed=11)
    sc.box("chest", chest + Vector((0, -0.16, -0.24)), (0.76, 0.18, 0.07), "bronze", (96, 36), bevel=0.01, seed=2)
    sc.box("chest", chest + Vector((0, 0.16, 0.0)), (0.58, 0.14, 0.42), "iron_dark", (80, 80), bevel=0.012, seed=3)
    sc.box("chest", chest + Vector((0, -0.30, 0.08)), (0.16, 0.06, 0.34), "bronze", (36, 64), bevel=0.006, seed=4)
    sc.box("pelvis", pelvis + Vector((0, 0.0, -0.02)), (0.58, 0.36, 0.28), "iron_dark", (80, 64), bevel=0.014, seed=5)
    sc.box("pelvis", pelvis + Vector((0, -0.08, -0.16)), (0.64, 0.22, 0.08), "bronze", (72, 32), bevel=0.008, seed=6)
    # Burial tabard. A plain hanging cloth reads cleaner than a twisted strip, and the
    # hem is lighter so it separates from a dark crypt floor.
    sc.box("pelvis", pelvis + Vector((0, -0.20, -0.18)), (0.34, 0.045, 0.46), "cloth", (64, 96), bevel=0.012, seed=7)
    sc.box("pelvis", pelvis + Vector((0.04, -0.22, -0.46)), (0.26, 0.04, 0.18), "cloth_hem", (48, 36), rot=(10, 0, 6), bevel=0.008, seed=8)
    sc.box("cloth", Vector(J["cloth"]) + Vector((0, 0.05, -0.12)), (0.42, 0.04, 0.40), "cloth", (64, 72), bevel=0.01, seed=10)
    for side, sign in (("L", 1), ("R", -1)):
        shoulder = Vector(J[f"upper_{side}"])
        sc.sphere(f"clav_{side}", shoulder + Vector((0.14 * sign, -0.02, 0.12)), (0.56, 0.46, 0.36), "iron", (96, 72), seed=11 + sign)
        sc.box(f"clav_{side}", shoulder + Vector((0.18 * sign, -0.08, 0.26)), (0.40, 0.28, 0.10), "iron_dark", (64, 40), rot=(14, 0, 10 * sign), bevel=0.02, seed=13 + sign)
        sc.cyl(f"clav_{side}", shoulder + Vector((0.16 * sign, -0.04, 0.28)), shoulder + Vector((0.28 * sign, -0.10, 0.52)), 0.06, 0.015, "bronze", (28, 48), seed=15 + sign)
        hip = Vector(J[f"thigh_{side}"])
        knee = Vector(J[f"shin_{side}"])
        ankle = Vector(J[f"ankle_{side}"])
        foot = Vector(J[f"foot_{side}"])
        sc.cyl(f"thigh_{side}", hip + Vector((0, 0, -0.02)), knee, 0.16, 0.13, "iron", (64, 84), seed=20 + sign)
        sc.box(f"thigh_{side}", (hip + knee) * 0.5 + Vector((0.04 * sign, -0.09, 0)), (0.18, 0.10, 0.34), "iron_dark", (48, 64), seed=22 + sign)
        sc.sphere(f"shin_{side}", knee + Vector((0, -0.03, 0)), (0.18, 0.15, 0.16), "bronze", (40, 40), seed=24 + sign)
        sc.cyl(f"shin_{side}", knee + Vector((0, 0, -0.02)), ankle, 0.12, 0.10, "iron", (56, 72), seed=26 + sign)
        sc.box(f"shin_{side}", (knee + ankle) * 0.5 + Vector((0.05 * sign, -0.06, 0)), (0.10, 0.06, 0.28), "iron_dark", (36, 56), seed=28 + sign)
        sc.box(f"foot_{side}", foot + Vector((0, -0.08, 0.055)), (0.20, 0.30, 0.11), "iron_dark", (48, 40), bevel=0.01, seed=30 + sign)
        sc.box(f"foot_{side}", foot + Vector((0, -0.20, 0.07)), (0.18, 0.10, 0.06), "bronze", (36, 28), seed=32 + sign)
    sc.cyl("upper_L", J["upper_L"], J["fore_L"], 0.13, 0.11, "iron", (56, 72), seed=40)
    sc.sphere("fore_L", J["fore_L"], (0.16, 0.14, 0.14), "bronze", (36, 36), seed=41)
    sc.cyl("fore_L", J["fore_L"], J["hand_L"], 0.10, 0.08, "iron_dark", (48, 64), seed=42)
    sc.box("hand_L", Vector(J["hand_L"]) + Vector((0.02, -0.04, -0.02)), (0.12, 0.10, 0.12), "iron", (36, 36), bevel=0.008, seed=43)
    sc.cyl("upper_R", J["upper_R"], J["fore_R"], 0.14, 0.12, "iron", (56, 72), seed=44)
    sc.sphere("fore_R", J["fore_R"], (0.16, 0.15, 0.15), "bronze", (36, 36), seed=45)
    sc.cyl("fore_R", J["fore_R"], J["hand_R"], 0.11, 0.09, "iron_dark", (48, 64), seed=46)
    sc.box("hand_R", J["hand_R"], (0.12, 0.11, 0.12), "iron", (36, 36), bevel=0.008, seed=47)
    # Horned crown and a bone jaw, so he reads as a tomb guardian rather than a living knight.
    sc.cyl("neck", Vector(J["neck"]) + Vector((0, -0.02, -0.06)), head + Vector((0, -0.04, -0.08)), 0.11, 0.13, "bone", (36, 48), segs=8, seed=49)
    sc.cyl("head", head + Vector((0, -0.04, -0.02)), head + Vector((0, -0.06, 0.30)), 0.23, 0.20, "iron", (96, 80), segs=8, seed=50)
    sc.box("head", head + Vector((0, -0.06, 0.32)), (0.50, 0.46, 0.08), "bronze", (72, 32), bevel=0.016, seed=51)
    sc.box("head", head + Vector((0, -0.22, 0.16)), (0.40, 0.10, 0.10), "iron_dark", (56, 28), bevel=0.01, seed=52)
    sc.box("head", head + Vector((0, -0.16, -0.16)), (0.28, 0.20, 0.14), "bone", (56, 40), bevel=0.01, seed=53)
    sc.box("head", head + Vector((-0.06, -0.20, -0.26)), (0.05, 0.04, 0.05), "bone", (24, 24), seed=54)
    sc.box("head", head + Vector((0.06, -0.20, -0.26)), (0.05, 0.04, 0.05), "bone", (24, 24), seed=55)
    for sign in (1, -1):
        base = head + Vector((0.16 * sign, 0.04, 0.30))
        mid = head + Vector((0.34 * sign, 0.08, 0.52))
        tip = head + Vector((0.42 * sign, 0.02, 0.74))
        sc.tube("head", [base, mid, tip], [0.075, 0.05, 0.018], "bone", (40, 72), seed=56 + sign)
    sc.cyl("head", head + Vector((0, -0.02, 0.40)), head + Vector((0, -0.06, 0.70)), 0.045, 0.012, "bronze", (28, 56), seed=58)
    sc.box("head", head + Vector((0, -0.30, 0.045)), (0.30, 0.05, 0.07), "iron_dark", (40, 24), seed=58)
    sc.box("head", head + Vector((0, -0.345, 0.05)), (0.22, 0.025, 0.028), "iron", (28, 20), mat="eye", seed=59)
    grip = Vector(J["hand_R"])
    direction = Vector((0.42, -0.28, 0.86)).normalized()
    guard = grip + direction * 0.16
    tip = grip + direction * 1.48
    side = direction.cross(Vector((0, 0, 1)))
    if side.length < 1e-4:
        side = Vector((1, 0, 0))
    side.normalize()
    sc.cyl("hand_R", grip - direction * 0.08, guard, 0.05, 0.042, "leather", (32, 40), segs=6, seed=70)
    sc.sphere("hand_R", grip - direction * 0.10, (0.09, 0.09, 0.09), "bronze", (28, 28), seed=71)
    sc.cyl("hand_R", guard - side * 0.30, guard + side * 0.30, 0.055, 0.04, "bronze", (56, 28), segs=6, seed=72)
    blade(sc, "hand_R", guard + direction * 0.06, tip - direction * 0.18, 0.22, 0.05, "blade", 73)
    blade(sc, "hand_R", tip - direction * 0.28, tip, 0.10, 0.035, "blade", 75, px=(28, 48))
    blade(sc, "hand_R", guard + direction * 0.1, tip - direction * 0.22, 0.05, 0.02, "steel", 74, px=(24, 90))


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
    sc.sphere("spine", spine + Vector((0, -0.10, -0.02)), (0.62, 0.46, 0.40), "leather", (96, 80), seed=1)
    sc.box("chest", chest + Vector((0, -0.06, 0.06)), (0.70, 0.36, 0.36), "shirt", (100, 80), bevel=0.012, seed=2)
    sc.box("chest", chest + Vector((0, 0.16, 0.02)), (0.78, 0.20, 0.40), "hat", (80, 72), bevel=0.012, seed=3)
    sc.box("pelvis", pelvis + Vector((0, 0.02, 0.0)), (0.64, 0.42, 0.30), "mud", (80, 64), bevel=0.012, seed=4)
    # Coat tails and a muddy apron. The pale shirt is the part that reads in a dark yard.
    sc.ribbon(
        "chest",
        [chest + Vector((0.22, 0.10, -0.05)), chest + Vector((0.30, 0.16, -0.32)), pelvis + Vector((0.34, 0.12, -0.55))],
        [0.16, 0.18, 0.12],
        "hat",
        (48, 100),
        thick=0.03,
        seed=5,
    )
    sc.ribbon(
        "chest",
        [chest + Vector((-0.22, 0.10, -0.05)), chest + Vector((-0.32, 0.14, -0.34)), pelvis + Vector((-0.28, 0.10, -0.58))],
        [0.16, 0.18, 0.11],
        "hat",
        (48, 100),
        thick=0.03,
        seed=6,
    )
    sc.ribbon(
        "pelvis",
        [pelvis + Vector((0, -0.20, 0.16)), pelvis + Vector((0.02, -0.24, -0.16)), pelvis + Vector((-0.02, -0.20, -0.42))],
        [0.32, 0.36, 0.30],
        "mud",
        (80, 110),
        thick=0.035,
        seed=7,
    )
    sc.tube(
        "pelvis",
        [pelvis + Vector((-0.28, -0.08, 0.06)), pelvis + Vector((0, -0.16, 0.02)), pelvis + Vector((0.28, -0.06, 0.06))],
        0.035,
        "rope",
        (48, 32),
        segs=5,
        seed=8,
    )
    for side, sign in (("L", 1), ("R", -1)):
        shoulder = Vector(J[f"upper_{side}"])
        sc.sphere(f"upper_{side}", shoulder + Vector((0.04 * sign, -0.02, 0.04)), (0.28, 0.24, 0.22), "hat", (56, 48), seed=10 + sign)
        hip = Vector(J[f"thigh_{side}"])
        knee = Vector(J[f"shin_{side}"])
        ankle = Vector(J[f"ankle_{side}"])
        foot = Vector(J[f"foot_{side}"])
        sc.cyl(f"thigh_{side}", hip, knee, 0.18, 0.14, "mud", (64, 80), seed=12 + sign)
        sc.sphere(f"shin_{side}", knee, (0.16, 0.14, 0.14), "leather", (36, 36), seed=14 + sign)
        sc.cyl(f"shin_{side}", knee, ankle, 0.13, 0.11, "leather", (56, 64), seed=16 + sign)
        sc.box(f"foot_{side}", foot + Vector((0, -0.08, 0.06)), (0.22, 0.32, 0.12), "mud", (48, 40), bevel=0.01, seed=18 + sign)
    sc.cyl("upper_L", J["upper_L"], J["fore_L"], 0.14, 0.12, "hat", (56, 64), seed=30)
    sc.cyl("fore_L", J["fore_L"], J["hand_L"], 0.11, 0.10, "leather", (48, 56), seed=31)
    sc.box("hand_L", J["hand_L"], (0.12, 0.10, 0.11), "leather", (32, 32), seed=32)
    sc.cyl("upper_R", J["upper_R"], J["fore_R"], 0.15, 0.13, "hat", (56, 64), seed=33)
    sc.cyl("fore_R", J["fore_R"], J["hand_R"], 0.12, 0.10, "leather", (48, 56), seed=34)
    sc.box("hand_R", J["hand_R"], (0.13, 0.11, 0.12), "leather", (32, 32), seed=35)
    # Heavy brow, bulbous nose, battered slouch hat.
    sc.sphere("head", head + Vector((0, -0.02, 0.02)), (0.40, 0.36, 0.36), "skin", (80, 72), seed=40)
    sc.box("head", head + Vector((0, -0.16, 0.10)), (0.36, 0.12, 0.10), "hat", (48, 28), seed=41)
    sc.sphere("head", head + Vector((0, -0.22, 0.0)), (0.12, 0.14, 0.12), "skin", (32, 32), seed=42)
    sc.box("head", head + Vector((0, -0.10, -0.12)), (0.28, 0.16, 0.16), "skin", (48, 36), seed=43)
    sc.sphere("head", head + Vector((0.03, 0.02, 0.22)), (0.42, 0.40, 0.26), "hat", (72, 56), seed=44)
    sc.box("head", head + Vector((0.06, -0.04, 0.14)), (0.92, 0.78, 0.05), "hat", (96, 48), rot=(12, -8, 6), bevel=0.008, seed=45)
    sc.box("head", head + Vector((0.28, -0.16, 0.06)), (0.22, 0.28, 0.04), "hat", (36, 36), rot=(28, 0, 12), seed=46)
    # Shovel: wood shaft through both hands, iron-shod blade on the ground.
    grip_top = Vector((0.02, -0.28, 1.40))
    grip_low = Vector(J["hand_R"])
    blade_neck = Vector((0.12, -0.92, 0.20))
    sc.cyl("hand_R", grip_top, blade_neck, 0.045, 0.05, "wood", (36, 120), segs=6, seed=50)
    sc.cyl("hand_R", blade_neck + Vector((0, 0.04, 0.06)), blade_neck + Vector((0, -0.02, -0.02)), 0.07, 0.08, "iron", (32, 32), segs=6, seed=51)
    blade(sc, "hand_R", blade_neck + Vector((0, -0.02, -0.02)), blade_neck + Vector((0.02, -0.16, -0.16)), 0.46, 0.035, "steel", 52, px=(80, 48))
    blade(sc, "hand_R", blade_neck + Vector((0, -0.04, -0.04)), blade_neck + Vector((0.02, -0.14, -0.12)), 0.10, 0.02, "iron_dark", 53, px=(28, 40))
    # Hip lantern. The flame is emissive; the cage is iron.
    lamp = Vector(J["lantern"])
    for ox, oy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        sc.cyl(
            "lantern",
            lamp + Vector((ox * 0.06, oy * 0.05, -0.08)),
            lamp + Vector((ox * 0.06, oy * 0.05, 0.08)),
            0.012,
            0.012,
            "iron",
            (20, 36),
            segs=4,
            seed=60 + ox + oy,
        )
    sc.box("lantern", lamp + Vector((0, 0, 0.09)), (0.16, 0.14, 0.025), "iron_dark", (32, 24), seed=66)
    sc.sphere("lantern", lamp + Vector((0, -0.04, 0.0)), (0.10, 0.08, 0.12), "shirt", (24, 24), mat="flame", seed=67)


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
    sc.box("chest", chest + Vector((0, -0.07, 0.0)), (0.66, 0.42, 0.50), "iron_dark", (120, 100), bevel=0.018, seed=1)
    sc.box("chest", chest + Vector((0.04, -0.16, 0.06)), (0.28, 0.10, 0.22), "iron", (48, 48), rot=(0, 0, -8), bevel=0.008, seed=2)
    sc.box("chest", chest + Vector((0, -0.28, 0.02)), (0.10, 0.05, 0.36), "bronze", (28, 64), seed=3)
    sc.box("pelvis", pelvis + Vector((0, 0.0, -0.02)), (0.56, 0.34, 0.26), "iron", (72, 56), bevel=0.012, seed=4)
    sc.ribbon(
        "pelvis",
        [pelvis + Vector((0, -0.16, 0.08)), pelvis + Vector((0, -0.18, -0.22)), pelvis + Vector((0.04, -0.14, -0.40))],
        [0.22, 0.24, 0.16],
        "crimson",
        (64, 90),
        thick=0.028,
        seed=5,
    )
    sc.ribbon(
        "cloth",
        [
            Vector(J["cloth"]) + Vector((0, 0.02, 0.08)),
            Vector(J["cloth"]) + Vector((0.02, 0.08, -0.28)),
            Vector(J["cloth_end"]),
        ],
        [0.46, 0.50, 0.28],
        "crimson",
        (96, 120),
        thick=0.035,
        seed=6,
    )
    sc.box("clav_L", Vector(J["upper_L"]) + Vector((-0.02, -0.08, -0.20)), (0.10, 0.04, 0.42), "crimson", (36, 64), bevel=0.008, seed=8)
    sc.box("clav_R", Vector(J["upper_R"]) + Vector((0.02, -0.08, -0.20)), (0.10, 0.04, 0.42), "crimson", (36, 64), bevel=0.008, seed=9)
    sc.box("cloth", Vector(J["cloth_end"]) + Vector((-0.12, 0.08, 0.08)), (0.14, 0.03, 0.18), "crimson", (32, 36), rot=(16, 0, -10), seed=7)
    for side, sign in (("L", 1), ("R", -1)):
        shoulder = Vector(J[f"upper_{side}"])
        sc.sphere(f"clav_{side}", shoulder + Vector((0.12 * sign, -0.02, 0.10)), (0.48, 0.40, 0.30), "iron_dark", (80, 64), seed=10 + sign)
        sc.cyl(f"clav_{side}", shoulder + Vector((0.14 * sign, -0.04, 0.22)), shoulder + Vector((0.26 * sign, -0.08, 0.42)), 0.05, 0.012, "iron", (24, 40), seed=12 + sign)
        hip = Vector(J[f"thigh_{side}"])
        knee = Vector(J[f"shin_{side}"])
        ankle = Vector(J[f"ankle_{side}"])
        foot = Vector(J[f"foot_{side}"])
        sc.cyl(f"thigh_{side}", hip, knee, 0.15, 0.12, "iron", (60, 76), seed=14 + sign)
        sc.box(f"thigh_{side}", (hip + knee) * 0.5 + Vector((0.05 * sign, -0.07, 0)), (0.12, 0.07, 0.30), "iron_dark", (40, 56), seed=16 + sign)
        sc.sphere(f"shin_{side}", knee + Vector((0, -0.02, 0)), (0.16, 0.14, 0.15), "iron", (36, 36), seed=18 + sign)
        sc.cyl(f"shin_{side}", knee, ankle, 0.11, 0.09, "iron_dark", (52, 64), seed=20 + sign)
        sc.box(f"foot_{side}", foot + Vector((0, -0.08, 0.055)), (0.18, 0.28, 0.11), "iron", (44, 36), bevel=0.008, seed=22 + sign)
    sc.cyl("upper_L", J["upper_L"], J["fore_L"], 0.12, 0.10, "iron_dark", (52, 64), seed=30)
    sc.cyl("fore_L", J["fore_L"], J["hand_L"], 0.09, 0.08, "iron", (44, 56), seed=31)
    sc.box("hand_L", J["hand_L"], (0.11, 0.09, 0.11), "iron_dark", (32, 32), seed=32)
    sc.cyl("upper_R", J["upper_R"], J["fore_R"], 0.13, 0.11, "iron_dark", (52, 64), seed=33)
    sc.cyl("fore_R", J["fore_R"], J["hand_R"], 0.10, 0.085, "iron", (44, 56), seed=34)
    sc.box("hand_R", J["hand_R"], (0.12, 0.10, 0.11), "iron_dark", (32, 32), seed=35)
    # Barred executioner helm.
    sc.cyl("neck", Vector(J["neck"]), head + Vector((0, -0.02, -0.08)), 0.11, 0.12, "iron_dark", (32, 40), segs=8, seed=39)
    sc.cyl("head", head + Vector((0, -0.04, -0.04)), head + Vector((0, -0.05, 0.28)), 0.22, 0.21, "iron_dark", (96, 80), segs=8, seed=40)
    sc.box("head", head + Vector((0, -0.04, 0.30)), (0.48, 0.46, 0.08), "iron", (72, 32), bevel=0.012, seed=41)
    sc.box("head", head + Vector((0, -0.24, 0.06)), (0.36, 0.08, 0.20), "iron", (56, 36), bevel=0.008, seed=42)
    for i, x in enumerate((-0.12, -0.06, 0.0, 0.06, 0.12)):
        sc.box("head", head + Vector((x, -0.27, 0.04)), (0.02, 0.035, 0.22), "iron", (20, 36), seed=43 + i)
    # Coiled rope over the left shoulder, with the noose hanging on the chest.
    shoulder = Vector(J["upper_L"])
    coil = []
    for i in range(18):
        t = i / 17
        ang = t * 2.15 * math.tau
        coil.append(shoulder + Vector((math.cos(ang) * 0.11, -0.04 + math.sin(ang) * 0.07, 0.10 + t * 0.02)))
    sc.tube("clav_L", coil, 0.028, "rope", (56, 48), segs=5, seed=50)
    sc.tube(
        "chest",
        [shoulder + Vector((0.08, -0.10, 0.02)), chest + Vector((-0.16, -0.16, 0.05)), chest + Vector((-0.06, -0.20, -0.12))],
        0.026,
        "rope",
        (36, 64),
        segs=5,
        seed=51,
    )
    loop = []
    center = chest + Vector((-0.02, -0.22, -0.02))
    for i in range(14):
        ang = i / 13 * math.tau
        loop.append(center + Vector((math.cos(ang) * 0.09, -0.02, math.sin(ang) * 0.11)))
    sc.tube("chest", loop, 0.022, "rope", (40, 40), segs=5, seed=52)
    # Notched executioner blade. The edge is three separate plates so the gaps read as chips.
    grip = Vector(J["hand_R"])
    direction = Vector((0.28, -0.72, -0.42)).normalized()
    length = 0.98
    guard = grip + direction * 0.14
    tip = grip + direction * length
    side = direction.cross(Vector((0, 0, 1)))
    if side.length < 1e-4:
        side = Vector((1, 0, 0))
    side.normalize()
    sc.cyl("hand_R", grip - direction * 0.06, guard, 0.048, 0.04, "leather", (28, 36), segs=6, seed=60)
    sc.cyl("hand_R", guard - side * 0.16, guard + side * 0.16, 0.04, 0.04, "iron", (40, 24), segs=6, seed=61)
    blade(sc, "hand_R", guard + direction * 0.04, tip - direction * 0.12, 0.32, 0.055, "blade", 62, px=(64, 100))
    blade(sc, "hand_R", tip - direction * 0.18, tip, 0.16, 0.04, "steel", 66, px=(28, 40))
    for i, t in enumerate((0.28, 0.48, 0.70)):
        a = guard + direction * (length * t)
        b = a + direction * (length * 0.12)
        blade(sc, "hand_R", a + side * 0.09, b + side * 0.11, 0.045, 0.02, "steel", 63 + i, px=(24, 36))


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
