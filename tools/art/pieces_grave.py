# Graveyard and crypt kit
from kitlib import *
from pieces_nature import boulder, MOSS
from pieces_town import lantern_geo, window, door
import random, math
from mathutils import Vector

PIECES = {}
def piece(fn):
    PIECES[fn.__name__[2:]] = fn; return fn

BONE = '#d8d0c0'; SLATE = '#a8b0bc'; CRYPT = '#c0b4cc'; IRON = '#7c7e88'

def grave_mound(P, seed, L=1.9, W=0.9):
    g = uvsphere(1.0, 8, 4).tf(scale=(W / 2, L / 2, 0.28)).wobble(0.05, 2, seed).floor(-0.08).tf(loc=(0, -L / 2 - 0.05, 0))
    P.add(g, 'earth', '#9a8670', tex=1.5, top=('turf', '#8a9a62'), top_thresh=0.92)

@piece
def p_headstone_a():  # rounded, tilted, chipped
    P = Piece('headstone_a', 'graveyard', 400, ao=0.7)
    s = slab(arch_outline(0.95, 1.45, 0.95, 6), 0.22, 0.05).wobble(0.035, 3, 1).tf(rot=(0.12, 0.08, 0.06), loc=(0, 0, -0.12))
    P.add(s, 'rock', BONE, tex=1.2, top=MOSS, top_thresh=0.75)
    P.add(box(0.5, 0.05, 0.06, 0).tf(loc=(0, -0.15, 0.75)), 'earth', '#5a5450', hl=0)
    grave_mound(P, 2)
    return P
@piece
def p_headstone_b():  # leaning Celtic-ish cross
    P = Piece('headstone_b', 'graveyard', 400, ao=0.7)
    o = [(-0.16, 0), (0.16, 0), (0.16, 1.05), (0.5, 1.05), (0.5, 1.32), (0.16, 1.32), (0.16, 1.7), (-0.16, 1.7), (-0.16, 1.32), (-0.5, 1.32), (-0.5, 1.05), (-0.16, 1.05)]
    s = slab(o, 0.2, 0.04).wobble(0.03, 3, 2).tf(rot=(-0.1, 0, -0.16), loc=(0, 0, -0.12))
    P.add(s, 'rock', SLATE, tex=1.2, top=MOSS, top_thresh=0.75)
    P.add(box(0.75, 0.45, 0.25, 0.06).tf(loc=(0, 0, -0.08)), 'rock', '#b0b4bc')
    grave_mound(P, 3)
    return P
@piece
def p_headstone_c():  # broken pointed slab, half sunk, with a fallen shard
    P = Piece('headstone_c', 'graveyard', 400, ao=0.7)
    o = [(-0.45, 0), (0.45, 0), (0.42, 0.9), (0.15, 1.15), (0.02, 0.95), (-0.12, 1.25), (-0.42, 1.0)]
    P.add(slab(o, 0.2, 0.04).wobble(0.03, 3, 4).tf(rot=(0.2, 0, 0.12), loc=(0, 0, -0.15)), 'rock', '#c4c0b6', tex=1.2, top=MOSS, top_thresh=0.7)
    P.add(slab([(0, 0), (0.4, 0), (0.25, 0.35)], 0.15, 0.03).tf(rot=(1.4, 0, 0.6), loc=(0.55, -0.6, 0.05)), 'rock', '#c4c0b6')
    grave_mound(P, 5)
    return P

@piece
def p_grave_open():  # open grave pit: dark hole, heaped soil, planks and a shovel
    P = Piece('grave_open', 'graveyard', 700, ao=0.9)
    rim = []
    for i in range(10):
        a = 2 * math.pi * i / 10
        rim.append(Vector((math.cos(a) * 0.75, math.sin(a) * 1.2, 0)))
    pit = cyl(1.0, 0.85, 0.45, 10, 1, cap0=True, cap1=False).tf(scale=(0.7, 1.15, 1), loc=(0, 0, -0.42))
    P.add(pit, 'earth', '#3a2e28', tex=1.2, hl=0)
    P.add(box(1.1, 2.0, 0.04, 0).tf(loc=(0, 0, -0.43)), 'earth', '#221c1c', hl=0)
    lip = tube([Vector((math.cos(a) * 0.82, math.sin(a) * 1.28, 0.02)) for a in [2 * math.pi * i / 12 for i in range(13)]], [0.16] * 13, 5).tf(scale=(1, 1, 0.8))
    P.add(lip, 'earth', '#8a7258', tex=1.2)
    heap = uvsphere(1.0, 8, 4).tf(scale=(0.8, 1.2, 0.55)).wobble(0.12, 1.5, 6).floor(-0.08).tf(loc=(1.35, 0.2, 0))
    P.add(heap, 'earth', '#9a7e60', tex=1.4)
    for i in range(2):
        P.add(box(0.25, 2.4, 0.06, 0.02).tf(rot=(0, 0.05, 0.1 * i), loc=(-0.25 + i * 0.5, 0, 0.04)), 'planks', '#a08060', tex=1)
    P.add(beam((1.1, 0.3, 0.3), (1.6, -0.5, 1.5), 0.04, 4), 'timber', '#8a6a50')
    P.add(box(0.28, 0.06, 0.35, 0.02).tf(rot=(0.6, 0, 0.55), loc=(1.15, 0.38, 0.05)), 'iron', IRON)
    return P

@piece
def p_mausoleum():  # crypt entrance: squat temple with pediment, leaning columns, dark doorway, steps
    P = Piece('mausoleum', 'graveyard', 2500, ao=0.8, grad=(0.7, 1.05))
    W, D, H = 4.4, 5.4, 3.4
    P.add(box(W + 1.2, D + 1.2, 0.5, 0.12, cuts=1).wobble(0.08, 1, 1).tf(loc=(0, 0, -0.2)), 'crypt', CRYPT, tex=1.8)
    P.add(box(W, D, H, 0.1, cuts=1).wobble(0.07, 0.9, 2).tf(loc=(0, 0.3, 0.2)), 'crypt', '#c8bcd4', tex=2.0)
    for x in (-1.6, -0.6, 0.6, 1.6):
        c = cyl(0.26, 0.22, H - 0.2, 8, 2).wobble(0.03, 3, int(x * 10)).lean(0.03 * x, 0.0).tf(loc=(x, -D / 2 - 0.35, 0.25))
        P.add(c, 'crypt', '#d4c8dc', tex=1.2)
        P.add(box(0.6, 0.6, 0.22, 0.05).tf(loc=(x, -D / 2 - 0.35, 0.18)), 'crypt', '#b8acc4', tex=1)
    P.add(box(W + 0.7, 1.2, 0.4, 0.08).tf(loc=(0, -D / 2 - 0.15, H + 0.15)), 'crypt', '#c4b8d0', tex=1.6)
    ped = slab([(-W / 2 - 0.4, 0), (W / 2 + 0.4, 0), (0, 1.3)], 1.0, 0.06).tf(loc=(0, -D / 2 - 0.1, H + 0.55))
    P.add(ped, 'crypt', '#ccc0d8', tex=1.8)
    r = gable(D + 0.6, W + 0.6, 1.3, over=0.3, thick=0.3, slices=3, sag=0.1, curl=0.05, seed=9).tf(rot=(0, 0, math.pi / 2)).tf(loc=(0, 0.4, H + 0.55))
    P.add(r, 'crypt', '#a89cb4', tex=2.0, top=MOSS, top_thresh=0.9, drape=0.9)
    P.add(slab(arch_outline(1.5, 2.5, 1.8, 6), 0.2).tf(loc=(0, -D / 2 + 0.25, 0.25)), 'earth', '#201a22', hl=0)
    for i in range(3):
        P.add(box(2.4 - i * 0.2, 0.55, 0.2, 0.05).wobble(0.03, 2, i).tf(loc=(0, -D / 2 - 1.15 + i * 0.4, -0.1 + i * 0.15)), 'crypt', '#bcb0c8', tex=1.2)
    P.add(ico(0.25, 1).tf(scale=(1, 0.8, 1.1), loc=(0, -D / 2 - 0.2, H + 1.15)), 'rock', BONE)  # carved skull
    for s in (-1, 1):
        P.add(boulder(0.4, 1.2, 1.0, 0.8, 30 + s, sub=0).tf(loc=(s * 2.8, -2.6, 0)), 'rock', '#a8acb4', top=MOSS)
    deform(P, lambda p: p + Vector((0.025 * max(0, p.z) ** 1.5, 0, 0)))
    return P

@piece
def p_iron_fence():  # 3 m section on a low stone kerb; bars lean a little, spear tips
    P = Piece('iron_fence', 'graveyard', 700, ao=0.6)
    P.add(box(3.1, 0.4, 0.3, 0.08, cuts=1).wobble(0.04, 1.5, 1).tf(loc=(0, 0, -0.1)), 'rock', '#a8acb4', tex=1.5)
    rr = random.Random(2)
    for s in (-1, 1):
        P.add(box(0.36, 0.36, 1.7, 0.06).tf(loc=(s * 1.5, 0, 0)), 'rock', '#b0b4bc', tex=1)
        P.add(cyl(0.24, 0.0, 0.3, 4, rot=0.785).tf(loc=(s * 1.5, 0, 1.7)), 'rock', '#b0b4bc')
    for z in (0.45, 1.25):
        P.add(beam((-1.4, 0, z), (1.4, 0, z + rr.uniform(-0.04, 0.04)), 0.035, 4), 'iron', IRON)
    for i in range(9):
        x = -1.2 + i * 0.3
        lean = rr.uniform(-0.06, 0.06)
        P.add(beam((x, 0, 0.15), (x + lean, 0, 1.45), 0.03, 4), 'iron', IRON)
        P.add(cyl(0.06, 0.0, 0.16, 4).tf(loc=(x + lean, 0, 1.45)), 'iron', '#8a8c96')
    return P

def stone_block(w, d, h, seed, bev=0.12):
    return box(w, d, h, bev).wobble(0.05, 2.0, seed).fn(lambda p: p)

@piece
def p_crypt_wall():  # 6.1 m rough-cut stone wall: uneven courses, chipped bevels, root-free; ends ragged to overlap
    P = Piece('crypt_wall', 'crypt', 1500, ao=0.8, grad=(0.62, 1.05))
    rr = random.Random(401)
    P.add(box(6.2, 1.2, 3.9, 0.15, cuts=2).wobble(0.1, 0.8, 400).tf(loc=(0, 0.25, -0.1)), 'crypt', '#9a90a8', tex=2.2)
    z = -0.1; course = 0
    for hgt in (1.2, 1.0, 0.95, 0.85):
        x = -3.2 + rr.uniform(0, 0.5) - (course % 2) * 0.6
        while x < 3.1:
            w = rr.uniform(1.2, 2.0)
            if not (course == 3 and rr.random() < 0.25):  # a few missing top stones = crumbling crown
                b = stone_block(w * 0.98, 0.55, hgt * 0.97, int(x * 13) + course).tf(rot=(rr.uniform(-0.04, 0.04), 0, rr.uniform(-0.03, 0.03)), loc=(min(x + w / 2, 3.0), -0.32 + rr.uniform(-0.06, 0.06), z))
                P.add(b, 'crypt', ('#c4b8d0', '#b8acc6', '#ccc0d6', '#b4a8c0')[rr.randrange(4)], tex=1.6, hl=1.2)
            x += w
        z += hgt; course += 1
    for i in range(5):
        P.add(boulder(rr.uniform(0.18, 0.35), 1.3, 1.0, 0.8, 410 + i, sub=0).tf(loc=(rr.uniform(-3, 3), -0.95 + rr.uniform(-0.2, 0.1), 0)), 'crypt', '#b0a4bc')
    P.add(ico(0.6, 1).tf(scale=(1.6, 0.4, 0.5), loc=(1.2, -0.62, 2.6)).wobble(0.08, 2, 7), 'turf', '#6e8458', tex=1.0, hl=0.6)
    return P

@piece
def p_crypt_pillar():
    P = Piece('crypt_pillar', 'crypt', 700, ao=0.7)
    P.add(box(1.5, 1.5, 0.5, 0.14).wobble(0.04, 2, 1).tf(loc=(0, 0, -0.1)), 'crypt', '#b8acc4', tex=1.2)
    z = 0.4
    for i in range(4):
        h = 0.95
        P.add(cyl(0.55 - i * 0.03, 0.52 - i * 0.03, h * 0.96, 8, 1, rot=i * 0.4).wobble(0.04, 3, i).tf(rot=(0, 0, i * 0.2), loc=(0.02 * i, 0, z)), 'crypt', '#ccc0d8', tex=1.2, hl=1.3)
        z += h
    P.add(box(1.4, 1.4, 0.45, 0.14).wobble(0.05, 2, 9).tf(rot=(0.03, 0.02, 0.1), loc=(0.08, 0, z)), 'crypt', '#bcb0c8', tex=1.2)
    for i in range(3):
        P.add(boulder(0.18, 1.3, 1, 0.8, 20 + i, sub=0).tf(loc=(0.9 * math.cos(i * 2), 0.9 * math.sin(i * 2), 0)), 'crypt', '#b0a4bc')
    return P

@piece
def p_crypt_arch():  # doorway between rooms: two rough jambs + voussoir arch, a slipped keystone
    P = Piece('crypt_arch', 'crypt', 1400, ao=0.8)
    for s in (-1, 1):
        z = -0.1
        for i, h in enumerate((1.0, 0.9, 0.85)):
            P.add(stone_block(1.0, 1.2, h * 0.97, s * 10 + i).tf(rot=(0, 0, 0.04 * s * i), loc=(s * 2.0, 0, z)), 'crypt', '#c4b8d0', tex=1.2, hl=1.2)
            z += h
    n = 7
    for i in range(n + 1):
        a = math.pi * i / n
        p = Vector((math.cos(a) * 2.0, 0, 2.7 + math.sin(a) * 1.5))
        drop = -0.18 if i == n // 2 + 0 and False else 0
        blk = box(0.85, 1.2, 0.6, 0.1).tf(loc=(0, 0, -0.3)).tf(rot=(0, -(a - math.pi / 2), 0)).wobble(0.04, 2, i).tf(loc=p + Vector((0, 0, -0.15 if i == 4 else 0)))
        P.add(blk, 'crypt', '#ccc0d8', tex=1.2, hl=1.2)
    for i in range(3):
        P.add(boulder(0.22, 1.3, 1, 0.8, 30 + i, sub=0).tf(loc=(-1.2 + i * 1.3, -0.9, 0)), 'crypt', '#b0a4bc')
    return P

@piece
def p_sarcophagus():
    P = Piece('sarcophagus', 'crypt', 700, ao=0.75)
    P.add(box(1.3, 2.4, 0.85, 0.1, cuts=1).fn(lambda p: Vector((p.x * (1 + 0.08 * (0.85 - p.z)), p.y, p.z))).wobble(0.03, 2, 1), 'crypt', '#c8bcd4', tex=1.4)
    lid = box(1.45, 2.55, 0.25, 0.1).tf(rot=(0, 0, 0.12), loc=(0.12, -0.1, 0.85))
    P.add(lid, 'crypt', '#d4c8de', tex=1.4)
    eff = tube([(0.12, -1.0, 1.15), (0.12, -0.2, 1.2), (0.12, 0.7, 1.15)], [0.22, 0.3, 0.26], 6).tf(loc=(0, -0.0, 0))
    P.add(eff.tf(rot=(0, 0, 0.12)), 'crypt', '#ddd2e4', tex=1.0, hl=1.4)
    P.add(ico(0.2, 1).tf(loc=(0.22, 0.95, 1.25)), 'crypt', '#ddd2e4', hl=1.4)
    lantern_geo(P, (0.7, -1.4, 1.0), 0.8)
    return P

@piece
def p_gibbet():  # crooked post, arm, chain and a hanging iron cage
    P = Piece('gibbet', 'gallows', 1000, ao=0.6)
    P.add(tube(curve((0, 0, -0.1), (0.1, 0.05, 4.4), (0.15, 0, 0), 3, 0.05, 1), [0.2, 0.18, 0.17, 0.16], 6), 'timber', '#7a6a5a', tex=1.4)
    P.add(tube(curve((0.0, 0, 4.2), (1.9, 0, 4.35), (0, 0, 0.12), 2, 0, 2), [0.14, 0.13, 0.12], 5), 'timber', '#7a6a5a', tex=1.4)
    P.add(beam((0.15, 0, 3.4), (0.95, 0, 4.25), 0.08), 'timber', '#6a5a4a')
    for i in range(4):
        P.add(beam((1.75, 0, 4.25 - i * 0.22), (1.75, 0, 4.07 - i * 0.22), 0.035, 3), 'iron', IRON)
    cage_geo(P, (1.75, 0, 1.6), 0.55, 1.7)
    P.add(boulder(0.5, 1.4, 1.2, 0.5, 9, sub=0), 'rock', '#9a9ea6')
    return P

def cage_geo(P, base, r, h, bars=8, rot=0.0):
    bx, by, bz = base
    for k in range(bars):
        a = 2 * math.pi * k / bars + rot
        pts = [Vector((bx + math.cos(a) * r * f, by + math.sin(a) * r * f, bz + h * t)) for t, f in ((0, 0.75), (0.15, 1.0), (0.85, 1.0), (1.0, 0.3))]
        P.add(tube(pts, [r * 0.05] * 4, 4), 'iron', IRON)
    for t, f in ((0.15, 1.0), (0.85, 1.0)):
        ring = [Vector((bx + math.cos(a) * r * f, by + math.sin(a) * r * f, bz + h * t)) for a in [2 * math.pi * i / 10 for i in range(11)]]
        P.add(tube(ring, [r * 0.06] * 11, 4), 'iron', '#6a6c76')
    P.add(cyl(r * 0.75, r * 0.75, r * 0.08, bars).tf(loc=(bx, by, bz)), 'iron', '#5e6068')

@piece
def p_hanging_rope():  # noose; origin at the base of the loop, the rope's top end is at z = 2.85 (tie it to a branch/rafter)
    P = Piece('hanging_rope', 'gallows', 300, ao=0.3, grad=(0.85, 1.0))
    pts = curve((0, 0, 2.85), (0.08, 0.04, 0.65), (0.06, 0, 0), 4, 0.03, 1)
    P.add(tube(pts, [0.06] * len(pts), 5), 'canvas', '#b8a080', tex=0.8)
    loop = [Vector((0.08 + math.sin(a) * 0.28, 0.04, 0.33 + math.cos(a) * 0.32)) for a in [2 * math.pi * i / 10 for i in range(11)]]
    P.add(tube(loop, [0.055] * 11, 4), 'canvas', '#b09878', tex=0.8)
    P.add(cyl(0.1, 0.09, 0.25, 6).tf(loc=(0.08, 0.04, 0.62)), 'canvas', '#a08868')
    return P

@piece
def p_campfire():
    P = Piece('campfire', 'camp', 600, ao=0.6)
    rr = random.Random(5)
    for i in range(9):
        a = 2 * math.pi * i / 9
        P.add(boulder(rr.uniform(0.2, 0.28), 1.3, 1, 0.75, 50 + i, sub=0).tf(loc=(math.cos(a) * 0.85, math.sin(a) * 0.85, 0)), 'rock', '#8e9098')
    for i in range(4):
        a = i * math.pi / 2 + 0.3
        P.add(tube([(math.cos(a) * 0.7, math.sin(a) * 0.7, 0.05), (math.cos(a) * 0.05, math.sin(a) * 0.05, 0.55)], [0.1, 0.07], 5), 'timber', '#5a4434', tex=1)
    P.add(cyl(0.55, 0.55, 0.06, 8).tf(loc=(0, 0, -0.02)), 'earth', '#3a2a22', hl=0)
    P.add(cyl(0.42, 0.0, 1.1, 6).wobble(0.08, 3, 1).tf(loc=(0, 0, 0.1)), 'canvas', '#ff8a34', hl=-1)
    P.add(cyl(0.22, 0.0, 0.8, 5).wobble(0.05, 4, 2).tf(loc=(0.05, 0.05, 0.15)), 'canvas', '#ffd890', hl=-1)
    return P

@piece
def p_shrine():  # checkpoint: weathered plinth, standing stele, cold blue crystal (glows), candles
    P = Piece('shrine', 'graveyard', 900, ao=0.7)
    P.add(cyl(1.4, 1.2, 0.4, 8, 1).wobble(0.06, 1.5, 1).tf(loc=(0, 0, -0.12)), 'rock', '#b0b6c0', tex=1.6, top=MOSS, top_thresh=0.9)
    P.add(cyl(0.9, 0.8, 0.35, 8, 1).wobble(0.04, 2, 2).tf(loc=(0, 0, 0.25)), 'rock', '#bcc2cc', tex=1.2)
    st = slab(arch_outline(0.9, 2.6, 2.0, 6), 0.4, 0.06).wobble(0.04, 2, 3).tf(loc=(0, 0.25, 0.55))
    P.add(st, 'rock', '#c4cad2', tex=1.4)
    P.add(ico(0.32, 1).tf(scale=(0.8, 0.8, 1.5), loc=(0, -0.05, 2.0)).wobble(0.04, 4, 4), 'canvas', '#9fdcff', hl=-1)
    P.add(slab([(-0.35, 0), (0.35, 0), (0, 0.5)], 0.06).tf(loc=(0, -0.0, 1.45)), 'canvas', '#7ab8e8', hl=-1)
    for i, (x, y) in enumerate([(-0.65, -0.55), (0.6, -0.6), (0.75, 0.0)]):
        P.add(cyl(0.07, 0.07, 0.25 + i * 0.06, 5).tf(loc=(x, y, 0.55)), 'canvas', '#eee4cc', hl=0.4)
        P.add(cyl(0.05, 0.0, 0.12, 4).tf(loc=(x, y, 0.82 + i * 0.06)), 'canvas', '#ffc860', hl=-1)
    return P

@piece
def p_exit_arch():  # zone exit: crooked stone arch with gold-trimmed keystone and a pale glowing veil
    P = Piece('exit_arch', 'graveyard', 1600, ao=0.75)
    for s in (-1, 1):
        z = -0.1
        for i, h in enumerate((1.1, 1.0, 0.9)):
            P.add(stone_block(1.0, 1.0, h * 0.97, 60 + s * 5 + i).tf(rot=(0, 0, 0.05 * s * i), loc=(s * 1.9, 0, z)), 'rock', '#b8bec8', tex=1.2, hl=1.2)
            z += h
    n = 7
    for i in range(n + 1):
        a = math.pi * i / n
        p = Vector((math.cos(a) * 1.9, 0, 2.9 + math.sin(a) * 1.6))
        blk = box(0.85, 1.0, 0.6, 0.1).tf(loc=(0, 0, -0.3)).tf(rot=(0, -(a - math.pi / 2), 0)).wobble(0.04, 2, i).tf(loc=p)
        P.add(blk, 'brass' if i == n // 2 + 0 or i == (n + 1) // 2 else 'rock', '#f0c868' if i in (n // 2, (n + 1) // 2) else '#c0c6d0', tex=1.2, hl=1.4)
    for s in (-1, 1):  # warm braziers at the feet mark it as an exit from far away
        P.add(cyl(0.35, 0.25, 0.9, 6).tf(loc=(s * 1.9, -0.95, -0.05)), 'iron', IRON)
        P.add(cyl(0.45, 0.38, 0.22, 8).tf(loc=(s * 1.9, -0.95, 0.85)), 'brass', '#e0b060')
        P.add(cyl(0.32, 0.0, 0.7, 6).wobble(0.05, 4, s).tf(loc=(s * 1.9, -0.95, 1.0)), 'canvas', '#ffb050', hl=-1)
    for s in (-1, 1):
        P.add(boulder(0.35, 1.3, 1, 0.8, 70 + s, sub=0).tf(loc=(s * 2.7, -0.6, 0)), 'rock', '#a8aeb8', top=MOSS)
    return P

@piece
def p_bridge_wood():  # 6.1 m long, 3 m wide plank bridge with a gentle arch and leaning rails
    P = Piece('bridge_wood', 'road', 1500, ao=0.7)
    L, W = 6.4, 3.0
    arch = lambda p: Vector((p.x, p.y, p.z + 0.45 * (1 - (2 * p.x / L) ** 2)))
    rr = random.Random(7)
    for i in range(11):
        x = -L / 2 + (i + 0.5) * L / 11
        pl = box(L / 11 * 0.92, W + rr.uniform(-0.1, 0.2), 0.16, 0.03).tf(rot=(0, 0, rr.uniform(-0.04, 0.04)), loc=(x, rr.uniform(-0.08, 0.08), 0.45))
        P.add(pl.fn(arch), 'timber', ('#c09a72', '#b08a62', '#c8a47c')[i % 3], tex=1.6)
    for s in (-1, 1):
        P.add(tube([arch(Vector((x, s * W * 0.45, 0.38))) for x in (-L / 2, -L / 4, 0, L / 4, L / 2)], [0.14] * 5, 5), 'timber', '#7a5a44', tex=1.4)
        for x in (-L / 2 + 0.2, 0, L / 2 - 0.2):
            base = arch(Vector((x, s * (W / 2 + 0.1), 0)))
            P.add(beam(Vector((x, s * (W / 2 + 0.1), -0.6)), base + Vector((rr.uniform(-0.05, 0.05), 0, 1.2)), 0.13), 'timber', '#7a5a44', tex=1.2)
        P.add(tube([arch(Vector((x, s * (W / 2 + 0.1), 1.15 + rr.uniform(-0.06, 0.06)))) for x in (-L / 2, -L / 4, 0, L / 4, L / 2)], [0.08] * 5, 4), 'timber', '#8a6a50', tex=1.2)
    return P
