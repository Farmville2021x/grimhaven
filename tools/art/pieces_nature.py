# Nature kit: rocks, cliffs, trees, bushes, grass, fence, log, mounds, stones, hedgerow
from kitlib import *
import random, math
from mathutils import Vector

PIECES = {}
def piece(fn):
    PIECES[fn.__name__[2:]] = fn; return fn

def boulder(r, sx, sy, sz, seed, sub=2, amp=0.28, chunk=0.12, taper=0.0, terrace=0.45):
    g = ico(r, sub).tf(scale=(sx, sy, sz))
    if taper:
        g.fn(lambda p: Vector((p.x * (1 - taper * max(0, p.z) / (r * sz)), p.y * (1 - taper * max(0, p.z) / (r * sz)), p.z)))
    g.wobble(amp * r, 0.9 / r, seed).wobble(chunk * r, 2.4 / r, seed + 5)
    # flatten into chunky stylised planes on top
    def terr(p):
        if p.z > 0.25 * r * sz:
            p.z = p.z - (p.z % (0.22 * r)) * terrace
        return p
    g.fn(terr)
    g.tf(loc=(0, 0, r * sz * 0.55)).floor(-0.08)
    return g

MOSS = ('turf', '#62784a')

@piece
def p_rock_a():
    P = Piece('rock_a', 'nature', 400)
    P.add(boulder(0.9, 1.3, 1.0, 0.85, 11), 'rock', '#9aa2ac', top=MOSS, top_thresh=0.8, drape=0.6)
    return P
@piece
def p_rock_b():
    P = Piece('rock_b', 'nature', 500)
    P.add(boulder(0.7, 1.1, 1.0, 1.3, 21), 'rock', '#a2a6ae', top=MOSS, top_thresh=0.8, drape=0.6)
    P.add(boulder(0.42, 1.2, 1.0, 0.8, 22, sub=1).tf(loc=(0.85, 0.35, 0)), 'rock', '#8e96a2', top=MOSS)
    return P
@piece
def p_rock_c():  # small scatter cluster
    P = Piece('rock_c', 'nature', 400)
    for i, (x, y, r) in enumerate([(0, 0, 0.45), (0.55, 0.25, 0.3), (-0.45, 0.3, 0.26), (0.15, -0.5, 0.22)]):
        P.add(boulder(r, 1.2, 1.0, 0.9, 30 + i, sub=1, amp=0.3).tf(loc=(x, y, 0)), 'rock', '#9ca2aa', top=MOSS, top_thresh=0.8, drape=0.6)
    return P
@piece
def p_outcrop():
    P = Piece('outcrop', 'nature', 1200, ao=0.85)
    P.add(boulder(1.6, 1.5, 1.0, 1.25, 41, amp=0.25).lean(0.12, 0.05), 'rock', '#98a0ac', top=MOSS, top_thresh=0.8, drape=0.6)
    P.add(boulder(1.0, 1.0, 1.1, 1.8, 42).tf(loc=(1.7, 0.6, 0)).lean(0.15, 0), 'rock', '#8c94a0', top=MOSS)
    P.add(boulder(0.75, 1.4, 1.0, 0.7, 43).tf(loc=(-1.9, -0.5, 0)), 'rock', '#a4aab2', top=MOSS)
    P.add(boulder(0.45, 1.2, 1.0, 0.8, 44, sub=1).tf(loc=(0.4, -1.6, 0)), 'rock', '#9aa0a8', top=MOSS)
    return P

def cliff_chunks(P, seed, L=6.1, H=4.2, tint='#98a2b0', grass='#7a8c52'):
    """Border cliff along X built from leaning, terraced rock chunks. The ends step down low so
    chained pieces overlap and read as one continuous ridge (no straight seams)."""
    rr = random.Random(seed)
    n = 4
    for i in range(n):
        t = (i + 0.5) / n * 2 - 1
        x = t * L * 0.42 + rr.uniform(-0.2, 0.2)
        h = H * (1 - 0.45 * abs(t) ** 2) * rr.uniform(0.85, 1.05)
        r = 1.25
        g = boulder(r * 1.15, rr.uniform(1.1, 1.35), rr.uniform(0.9, 1.1), h / (r * 1.8), seed * 10 + i, sub=1, amp=0.26, chunk=0.14, taper=0.22, terrace=0.6)
        g.lean(rr.uniform(-0.14, 0.14), rr.uniform(0.05, 0.16), power=1.3).tf(rot=(0, 0, rr.uniform(-0.5, 0.5)), loc=(x, rr.uniform(-0.3, 0.3), 0))
        P.add(g, 'rock', tint, tex=2.2, top=('turf', grass), top_thresh=0.72, drape=0.55)
        # a lower shelf in front of each chunk gives the layered, stepped silhouette
        s = boulder(r * 0.85, 1.4, 1.0, h * 0.4 / (r * 1.3), seed * 10 + 20 + i, sub=1, amp=0.3, chunk=0.15, taper=0.3, terrace=0.75)
        P.add(s.tf(loc=(x + rr.uniform(-0.6, 0.6), -1.05 + rr.uniform(-0.2, 0.2), 0)), 'rock', '#a2aab4', tex=2.2, top=('turf', grass), top_thresh=0.72, drape=0.5)
    for i in range(6):
        x = rr.uniform(-L * 0.5, L * 0.5)
        P.add(boulder(rr.uniform(0.22, 0.45), 1.3, 1.0, 0.75, seed * 10 + 40 + i, sub=0, amp=0.3).tf(loc=(x, -1.9 + rr.uniform(-0.4, 0.3), 0)), 'rock', '#a4aab2', top=MOSS, top_thresh=0.8)
    # grassy crown along the top so the ridge reads continuous
    
@piece
def p_cliff_a():
    P = Piece('cliff_a', 'nature', 1500, ao=0.85, grad=(0.55, 1.05))
    cliff_chunks(P, 51)
    return P
@piece
def p_cliff_b():  # curved variant (bends ~30 degrees) for organic border chains
    P = Piece('cliff_b', 'nature', 1500, ao=0.85, grad=(0.55, 1.05))
    cliff_chunks(P, 61, H=4.8)
    deform(P, bend_arc(11.0))
    return P
@piece
def p_cliff_end():  # low tapering end / corner cap
    P = Piece('cliff_end', 'nature', 1000, ao=0.85, grad=(0.55, 1.05))
    cliff_chunks(P, 71, L=3.6, H=2.8)
    return P

def trunk_geo(h, r0, r1, seed, bend=(0.3, 0.1), segs=7, n=5, wig=0.15):
    pts = curve((0, 0, -0.1), (bend[0], bend[1], h), (bend[1] * 0.5, -bend[0] * 0.5, 0), n, wig, seed)
    radii = [r0 + (r1 - r0) * (i / n) ** 0.8 for i in range(n + 1)]
    radii[0] *= 1.35
    return tube(pts, radii, segs, cap0=False, twist=0.1), pts

def roots(P, r0, seed, count=4, mat='timber', tint='#7a6450'):
    rr = random.Random(seed)
    for i in range(count):
        a = 2 * math.pi * i / count + rr.uniform(-0.3, 0.3)
        d = Vector((math.cos(a), math.sin(a), 0))
        pts = [d * r0 * 0.3 + Vector((0, 0, 0.7)), d * r0 * 1.2 + Vector((0, 0, 0.25)), d * r0 * 2.2 + Vector((0, 0, -0.05))]
        P.add(tube(pts, [r0 * 0.45, r0 * 0.3, r0 * 0.12], 5), mat, tint, tex=1.5)

def canopy(P, centers, seed, mat='leaf', tints=('#7a9458', '#6e8a50', '#86985e'), sub=1, flat=0.78):
    rr = random.Random(seed)
    for i, (c, r) in enumerate(centers):
        g = ico(r, sub).tf(scale=(1, 1, flat)).wobble(r * 0.22, 1.1 / r, seed + i).tf(loc=c)
        P.add(g, mat, tints[i % len(tints)], tex=1.6, hl=1.3)

@piece
def p_tree_oak():
    P = Piece('tree_oak', 'nature', 1500, ao=0.9, grad=(0.45, 1.05))
    t, pts = trunk_geo(3.6, 0.55, 0.32, 81, bend=(0.35, 0.2))
    P.add(t, 'timber', '#8a7058', tex=1.6)
    roots(P, 0.55, 82)
    top = pts[-1]; rr = random.Random(83); centers = [(top + Vector((0, 0, 1.3)), 1.9)]
    for i in range(4):
        a = 2 * math.pi * i / 4 + 0.4
        end = top + Vector((math.cos(a) * 2.0, math.sin(a) * 2.0, rr.uniform(0.2, 0.9)))
        P.add(tube(curve(top - Vector((0, 0, 0.9)), end, (0, 0, 0.5), 3, 0.1, i), [0.26, 0.18, 0.12, 0.08], 5), 'timber', '#7e6650', tex=1.6)
        centers.append((end + Vector((0, 0, 0.5)), rr.uniform(1.35, 1.65)))
    canopy(P, centers, 84)
    return P

@piece
def p_tree_dead():
    P = Piece('tree_dead', 'nature', 1000, ao=0.7, grad=(0.5, 1.0))
    t, pts = trunk_geo(4.2, 0.42, 0.12, 91, bend=(0.6, -0.3), wig=0.25)
    P.add(t, 'timber', '#7c7468', tex=1.6)
    roots(P, 0.42, 92, 4, tint='#706858')
    rr = random.Random(93)
    def branch(p0, d, length, r, depth, s):
        if depth == 0 or r < 0.03: return
        end = p0 + d * length
        mid_bow = Vector((rr.uniform(-0.4, 0.4), rr.uniform(-0.4, 0.4), rr.uniform(-0.1, 0.3))) * length * 0.5
        P.add(tube(curve(p0, end, mid_bow, 3, length * 0.08, s), [r, r * 0.75, r * 0.5, r * 0.15], 5, cap1=False), 'timber', '#7a7266', tex=1.4)
        for k in range(2):
            nd = (d + Vector((rr.uniform(-0.9, 0.9), rr.uniform(-0.9, 0.9), rr.uniform(-0.2, 0.6)))).normalized()
            branch(end - d * length * 0.15, nd, length * 0.6, r * 0.5, depth - 1, s * 3 + k)
    for i, a in enumerate([0.3, 2.3, 4.1]):
        d = Vector((math.cos(a), math.sin(a), 0.7)).normalized()
        branch(pts[-2 - (i % 2)], d, 1.9, 0.16, 3, 100 + i)
    return P

@piece
def p_tree_pine():
    P = Piece('tree_pine', 'nature', 1200, ao=0.6, grad=(0.6, 1.1))
    t, pts = trunk_geo(6.5, 0.4, 0.12, 101, bend=(0.15, 0.1), n=4)
    P.add(t, 'timber', '#8a6c58', tex=1.6)
    roots(P, 0.4, 104, 3)
    z = 1.2; r = 2.5
    for i in range(5):
        h = 2.2 - i * 0.2
        g = cyl(r, r * 0.18, h, 9, 2, cap0=True, cap1=True, rot=i * 0.6)
        def shape(p, r=r, h=h):
            d = math.hypot(p.x, p.y)
            p.z -= 0.55 * (d / r) ** 2           # drooping skirt
            if p.z < 0.05: p.z -= 0.25 * math.sin(math.atan2(p.y, p.x) * 9) ** 2   # jagged hem
            return p
        g.fn(shape).wobble(0.12, 1.2, 103 + i).tf(loc=(pts[min(4, 1 + i)].x * 0.6, pts[min(4, 1 + i)].y * 0.6, z))
        P.add(g, 'pine', ('#7a9c70', '#74966a', '#80a274')[i % 3], tex=1.4, hl=1.6,
              top=('pine', '#b8d090'), top_thresh=0.35)
        z += 1.05; r *= 0.74
    P.add(cyl(0.5, 0.0, 1.1, 6).wobble(0.05, 2, 9).tf(loc=(pts[-1].x * 0.6, pts[-1].y * 0.6, z - 0.2)), 'pine', '#90b07c', tex=1.2, hl=1.5)
    return P

@piece
def p_tree_yew():  # graveyard yew: dark, broad, shaggy dome on a fat twisted trunk
    P = Piece('tree_yew', 'nature', 1500, ao=0.95, grad=(0.4, 1.0))
    for i, a in enumerate([0, 2.1, 4.2]):
        pts = curve((math.cos(a) * 0.35, math.sin(a) * 0.35, -0.1), (math.cos(a) * 0.6, math.sin(a) * 0.6, 2.4), (math.cos(a + 1.2) * 0.3, math.sin(a + 1.2) * 0.3, 0), 3, 0.08, i)
        P.add(tube(pts, [0.45, 0.32, 0.26, 0.2], 6, cap0=False), 'timber', '#6e4e40', tex=1.4)
    roots(P, 0.7, 111, 5, tint='#644838')
    rr = random.Random(112); centers = [(Vector((0, 0, 3.6)), 2.3)]
    for i in range(6):
        a = 2 * math.pi * i / 6
        centers.append((Vector((math.cos(a) * 2.0, math.sin(a) * 2.0, rr.uniform(2.2, 3.3))), rr.uniform(1.3, 1.7)))
    canopy(P, centers, 113, 'pine', ('#4e6a4c', '#56724e', '#4a6448'), flat=0.72)
    return P

@piece
def p_bush_a():
    P = Piece('bush_a', 'nature', 400, ao=0.9, grad=(0.45, 1.05))
    canopy(P, [(Vector((0, 0, 0.55)), 0.85), (Vector((0.75, 0.2, 0.4)), 0.6), (Vector((-0.6, 0.35, 0.4)), 0.55)], 121, flat=0.8)
    return P
@piece
def p_bush_b():  # thorny, darker, with a few bare twigs
    P = Piece('bush_b', 'nature', 450, ao=0.9, grad=(0.45, 1.05))
    canopy(P, [(Vector((0, 0, 0.5)), 0.75), (Vector((-0.6, -0.3, 0.35)), 0.5)], 131, 'pine', ('#5c7650', '#667e56'), flat=0.85)
    for i in range(3):
        a = i * 2.2
        P.add(tube(curve((0, 0, 0.6), (math.cos(a) * 1.1, math.sin(a) * 1.1, 1.3), (0, 0, 0.2), 2, 0.05, i), [0.06, 0.04, 0.01], 4, cap1=False), 'timber', '#6a5848', tex=1)
    return P
@piece
def p_grass_tufts():
    P = Piece('grass_tufts', 'nature', 320, ao=0.3, grad=(0.62, 1.15))
    rr = random.Random(141)
    for c in range(4):
        cx, cy = rr.uniform(-0.9, 0.9), rr.uniform(-0.9, 0.9)
        for b in range(6):
            a = 2 * math.pi * b / 6 + rr.uniform(-0.3, 0.3)
            h = rr.uniform(0.8, 1.35)
            g = cyl(0.16, 0.0, h, 3, 2, cap0=False, rot=a).lean(math.cos(a) * 0.45, math.sin(a) * 0.45, power=1.7).tf(loc=(cx, cy, -0.05))
            P.add(g, 'turf', ('#a4bc70', '#94ae62', '#b4c478')[b % 3], tex=1.0, hl=0.6)
    return P

@piece
def p_fence_wood():  # chunky crooked split-rail fence, 3 m segment, posts lean
    P = Piece('fence_wood', 'nature', 450)
    rr = random.Random(151)
    for i, x in enumerate([-1.5, 0.0, 1.5]):
        P.add(box(0.34, 0.34, 1.75, 0.07).wobble(0.06, 2, i).lean(rr.uniform(-0.08, 0.08), rr.uniform(-0.06, 0.06)).tf(loc=(x, 0, -0.1)), 'timber', '#9a8064', tex=1.2)
        P.add(cyl(0.2, 0.05, 0.25, 5).tf(loc=(x, 0, 1.6)), 'timber', '#8a7058', tex=1)
    for z in (0.6, 1.2):
        P.add(tube(curve((-1.75, 0.05, z), (1.75, 0.05, z + rr.uniform(-0.12, 0.12)), (0, 0.06, -0.1), 3, 0.04, int(z * 10)), [0.13, 0.15, 0.14, 0.12], 5), 'timber', '#a88a68', tex=1.4)
    for x in (-1.5, 0, 1.5):
        P.add(boulder(0.22, 1.3, 1.0, 0.6, 160 + int(x * 3), sub=0).tf(loc=(x + 0.2, -0.15, 0)), 'turf', '#8aa060')
    return P

@piece
def p_log():
    P = Piece('log', 'nature', 450)
    P.add(tube(curve((-1.8, 0, 0.48), (1.8, 0.25, 0.42), (0, 0.2, 0.06), 4, 0.05, 1), [0.5, 0.55, 0.52, 0.5, 0.45], 8), 'timber', '#9a7c60', tex=1.4)
    P.add(cyl(0.44, 0.44, 0.04, 8).tf(rot=(0, math.pi / 2, 0), loc=(1.82, 0.25, 0.42)), 'planks', '#d0a878', tex=1.0)
    P.add(tube(curve((0.3, 0.3, 0.8), (0.7, 1.0, 1.4), (0, 0, 0.1), 2, 0, 2), [0.12, 0.07, 0.01], 4, cap1=False), 'timber', '#8a6c54', tex=1)
    P.add(ico(0.5, 1).tf(scale=(1.4, 1.0, 0.35), loc=(-0.7, 0.0, 0.92)).wobble(0.06, 3, 3), 'turf', '#7e9858', tex=1.0)
    P.add(boulder(0.25, 1.3, 1.0, 0.6, 77, sub=0).tf(loc=(-1.2, -0.5, 0)), 'rock', '#a0a8b0')
    return P

@piece
def p_burial_mound():  # Barrow Downs: grassy mound with a stone-lined entrance
    P = Piece('burial_mound', 'nature', 1400, ao=0.8, grad=(0.55, 1.05))
    g = uvsphere(4.0, 16, 7).tf(scale=(1.0, 0.8, 0.42)).wobble(0.35, 0.35, 161).floor(-0.15)
    P.add(g, 'turf', '#7e9058', tex=3.5, hl=0.6)
    # entrance: lintel stones and dark opening, facing -Y
    P.add(box(0.5, 0.6, 1.6, 0.06).tf(loc=(-0.85, -3.05, -0.1)).wobble(0.05, 2, 1), 'rock', '#8a929e')
    P.add(box(0.5, 0.6, 1.6, 0.06).tf(loc=(0.85, -3.05, -0.1)).wobble(0.05, 2, 2), 'rock', '#8a929e')
    P.add(box(2.4, 0.7, 0.45, 0.08).tf(loc=(0, -3.05, 1.45)).wobble(0.06, 2, 3).lean(0, 0, 0), 'rock', '#9aa2ac')
    P.add(box(1.2, 0.3, 1.45, 0).tf(loc=(0, -2.85, -0.1)), 'earth', '#2e2a2c', hl=0)
    for i in range(4):
        a = -0.6 + i * 0.4
        P.add(boulder(0.25, 1.2, 1.0, 1.4, 165 + i, sub=1).tf(loc=(math.sin(a) * 4.1, -math.cos(a) * 3.3, 0)), 'rock', '#9aa0a8', top=MOSS)
    return P

@piece
def p_standing_stone():
    P = Piece('standing_stone', 'nature', 500, ao=0.7)
    g = boulder(0.6, 1.1, 0.75, 3.2, 171, sub=1, amp=0.2, chunk=0.12).lean(0.12, 0.04)
    P.add(g, 'rock', '#a0a8b2', tex=2.0, top=MOSS, top_thresh=0.8, drape=0.6)
    P.add(boulder(0.3, 1.3, 1.0, 0.7, 172, sub=1).tf(loc=(0.6, 0.3, 0)), 'rock', '#8e96a0', top=MOSS)
    return P
@piece
def p_standing_stone_pair():  # two uprights and a fallen capstone (dolmen ruin)
    P = Piece('standing_stone_pair', 'nature', 900, ao=0.8)
    for i, x in enumerate((-1.1, 1.1)):
        g = boulder(0.55, 1.2, 0.8, 2.6 + i * 0.5, 180 + i, sub=1, amp=0.2).lean(0.06 * (1 - 2 * i), 0.03).tf(loc=(x, 0, 0))
        P.add(g, 'rock', '#9aa2ac', tex=2.0, top=MOSS, top_thresh=0.8, drape=0.6)
    P.add(boulder(0.7, 2.0, 0.7, 0.55, 183, sub=1).tf(rot=(0.15, 0.25, 0.3), loc=(0.6, 1.3, 0.05)), 'rock', '#929aa6', tex=2.0, top=MOSS, top_thresh=0.8, drape=0.6)
    return P

@piece
def p_hedgerow():  # Gibbet Fields border: 6.1 m (4 tiles) long hedge on an earth bank, tapered ends
    P = Piece('hedgerow', 'nature', 1400, ao=0.9, grad=(0.45, 1.05))
    bank = uvsphere(1.0, 12, 5).tf(scale=(3.4, 1.15, 0.55)).wobble(0.1, 0.9, 191).floor(-0.1)
    P.add(bank, 'earth', '#8a7660', tex=2.5, top=('turf', '#7a8c56'), top_thresh=0.6)
    rr = random.Random(192); centers = []
    for i in range(7):
        x = -2.7 + i * 0.9
        end = 1 - (abs(x) / 3.2) ** 2 * 0.5
        centers.append((Vector((x, rr.uniform(-0.15, 0.15), 0.9 + 0.5 * end)), (0.85 + rr.uniform(-0.1, 0.15)) * end))
    canopy(P, centers, 193, 'leaf', ('#6c8a4c', '#64804a', '#74924e'), flat=0.85)
    return P
