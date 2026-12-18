# Zone set-dressing requested by Grimhaven World: cart, tent, palisade, barn ruin, mill wheel, rotting timber wall,
# dungeon edge pieces (roots, collapsed rubble), giant hanging cage, broken stained-glass window
from kitlib import *
from pieces_nature import boulder, MOSS, canopy
from pieces_town import barrel_geo, lantern_geo
from pieces_grave import cage_geo, stone_block, IRON
import random, math
from mathutils import Vector

PIECES = {}
def piece(fn):
    PIECES[fn.__name__[2:]] = fn; return fn

WOOD = '#9a7a5a'; ROT = '#7a7064'

def wheel(P, c, r, spokes=8, w=0.22, broken=0, tint=WOOD, rot=(0, 0, 0)):
    """Wooden wheel in the XZ plane centred at c. broken = number of missing rim segments."""
    segs = 16
    M = Euler(rot).to_matrix()
    pts = []
    for i in range(segs + 1 - broken):
        a = 2 * math.pi * i / segs
        pts.append(Vector(c) + M @ Vector((math.cos(a) * r, 0, math.sin(a) * r)))
    P.add(tube(pts, [w * 0.5] * len(pts), 4), 'timber', tint, tex=1.4)
    for k in range(spokes):
        a = 2 * math.pi * k / spokes
        if broken and a > 2 * math.pi * (segs - broken) / segs: continue
        P.add(beam(Vector(c), Vector(c) + M @ Vector((math.cos(a) * r, 0, math.sin(a) * r)), w * 0.3), 'timber', tint, tex=1.2)
    P.add(cyl(w * 0.9, w * 0.9, w * 1.4, 8).tf(rot=(math.pi / 2, 0, 0)).tf(rot=rot).tf(loc=Vector(c) + M @ Vector((0, w * 0.7, 0))), 'timber', '#6a5040')

@piece
def p_cart_broken():  # tipped farm cart with a broken wheel and spilled sacks
    P = Piece('cart_broken', 'road', 1300, ao=0.75)
    bed = box(2.6, 1.6, 0.18, 0.04).tf(loc=(0, 0, 0))
    sides = [box(2.6, 0.12, 0.55, 0.03).tf(loc=(0, s * 0.78, 0.15)) for s in (-1, 1)] + [box(0.12, 1.6, 0.55, 0.03).tf(loc=(-1.25, 0, 0.15))]
    for g in [bed] + sides:
        P.add(g.tf(rot=(0.32, -0.12, 0.2)).tf(loc=(0, 0, 0.7)), 'planks', '#a88460', tex=1.2)
    wheel(P, (0.1, -1.05, 0.62), 0.62, broken=4, rot=(0, 0, 0.2))
    wheel(P, (0.9, 1.7, 0.1), 0.62, rot=(math.pi / 2 - 0.05, 0, 0.6))
    P.add(beam((1.3, -0.3, 0.9), (3.2, -0.6, 0.05), 0.08), 'timber', WOOD)
    P.add(beam((1.3, 0.4, 0.9), (3.2, 0.9, 0.05), 0.08), 'timber', WOOD)
    for i, (x, y) in enumerate([(-1.6, -0.6), (-1.9, 0.3), (-1.2, -1.3)]):
        P.add(uvsphere(0.4, 8, 5).tf(scale=(1.2, 0.9, 0.6)).wobble(0.05, 3, i).floor(-0.05).tf(loc=(x, y, 0.15)), 'canvas', '#c8b898', tex=1)
    barrel_geo(P, (1.6, -1.6, 0), 0.8, 2)
    return P

@piece
def p_tent():  # bandit camp tent: patched canvas over crooked poles, flap open
    P = Piece('tent', 'camp', 900, ao=0.8)
    L, W, H = 3.6, 3.0, 2.3
    g = Geo(); bm = g.bm
    rows = []
    for i in range(5):
        x = -L / 2 + L * i / 4
        sag = 0.18 * math.sin(math.pi * i / 4)
        rows.append([bm.verts.new((x, -W / 2 - 0.2, -0.05)), bm.verts.new((x, -W / 4, H * 0.62 - sag * 0.5)), bm.verts.new((x, 0, H - sag)), bm.verts.new((x, W / 4, H * 0.62 - sag * 0.5)), bm.verts.new((x, W / 2 + 0.2, -0.05))])
    for i in range(4):
        for k in range(4):
            bm.faces.new((rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]))
    bm.faces.new([rows[-1][k] for k in range(5)])  # back wall
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    P.add(g.wobble(0.06, 1.2, 3), 'canvas', '#b8a888', tex=1.8)
    P.add(slab([(-W / 2 - 0.2, -0.05), (-0.15, -0.05), (0, H)], 0.04).tf(rot=(0, 0, math.pi / 2 + 0.5)).tf(loc=(-L / 2 - 0.3, -0.2, 0)), 'canvas', '#a89070', tex=1.5)
    P.add(slab([(0, 0), (0.9, 0), (0.9, 0.8), (0, 0.8)], 0.03).tf(rot=(0, 0, math.pi / 2)).tf(rot=(0.6, 0, 0)).tf(loc=(0.4, -0.95, 1.2)), 'cloth', '#8a3a30', tex=1)
    for x in (-L / 2 - 0.1, L / 2 + 0.1):
        P.add(beam((x, 0, -0.1), (x, 0, H + 0.3), 0.07), 'timber', WOOD)
    P.add(beam((-L / 2 - 0.2, 0, H + 0.05), (L / 2 + 0.2, 0, H + 0.02), 0.06), 'timber', WOOD)
    for s in (-1, 1):
        P.add(beam((-L / 2 - 0.1, 0, H + 0.2), (-L / 2 - 1.0, s * 1.2, -0.05), 0.025, 3), 'canvas', '#a89070')
    return P

@piece
def p_palisade():  # 6.1 m stake wall, sharpened logs of uneven height, leaning, lashed rails
    P = Piece('palisade', 'camp', 1500, ao=0.75)
    rr = random.Random(11)
    n = 13
    for i in range(n):
        x = -3.05 + (i + 0.5) * 6.1 / n
        h = rr.uniform(2.6, 3.4); r = rr.uniform(0.2, 0.26)
        g = cyl(r, r * 0.9, h, 6, 1, rot=rr.uniform(0, 1)).tf(loc=(0, 0, -0.2))
        P.add(g.lean(rr.uniform(-0.05, 0.05), rr.uniform(-0.04, 0.08)).tf(loc=(x, 0, 0)), 'timber', ('#9a7c60', '#8a6e54', '#a4866a')[i % 3], tex=1.6)
        P.add(cyl(r * 0.9, 0.0, 0.5, 6).tf(loc=(x + rr.uniform(-0.05, 0.05), 0, h - 0.2)), 'planks', '#c8a47c', tex=0.8)
    for z in (0.7, 2.0):
        P.add(tube(curve((-3.1, -0.28, z), (3.1, -0.28, z + rr.uniform(-0.1, 0.1)), (0, -0.05, -0.08), 4, 0.03, int(z * 10)), [0.09] * 5, 4), 'timber', '#7a5e48', tex=1.4)
    P.add(uvsphere(1.0, 10, 4).tf(scale=(3.3, 0.7, 0.35)).wobble(0.06, 1, 3).floor(-0.08), 'earth', '#8a7258', tex=2.0, top=('turf', '#7e9052'), top_thresh=0.8)
    return P

@piece
def p_barn_ruin():  # Gibbet Fields: burnt barn, charred frame, half-collapsed roof, stone footing
    P = Piece('barn_ruin', 'fields', 1500, ao=0.8)
    W, D = 7.0, 5.0
    rr = random.Random(21)
    P.add(box(W + 0.4, D + 0.4, 0.6, 0.15, cuts=1).wobble(0.1, 1, 1).tf(loc=(0, 0, -0.2)), 'stone', '#a09a90', tex=1.8)
    for x in (-W / 2, -W / 6, W / 6, W / 2):
        for y in (-D / 2, D / 2):
            h = rr.uniform(1.8, 4.2) if not (x == -W / 2 and y == D / 2) else 4.2
            P.add(beam((x, y, 0.3), (x + rr.uniform(-0.15, 0.15), y, 0.3 + h), 0.2), 'timber', '#4a3a34', tex=1.2)
    P.add(beam((-W / 2, D / 2, 4.4), (W / 6, D / 2, 4.3), 0.18), 'timber', '#4a3a34', tex=1.2)
    P.add(beam((-W / 2, -D / 2, 4.0), (-W / 2, D / 2, 4.4), 0.18), 'timber', '#4a3a34', tex=1.2)
    for i in range(6):
        y = -D / 2 + i * D / 5
        P.add(beam((-W / 2, y, 4.0 + 0.08 * i), (-W / 2 + rr.uniform(1.5, 3.0), y, 5.6 - rr.uniform(0, 0.6)), 0.1), 'timber', '#3e3230', tex=1)
    # collapsed roof slab leaning into the barn
    roof = box(3.6, 4.4, 0.25, 0.05, cuts=1).wobble(0.08, 1.5, 3).tf(rot=(0, 0.55, 0.1), loc=(1.6, 0.1, 1.2))
    P.add(roof, 'roof', '#6a5a48', tex=2.0)
    for i in range(7):
        P.add(box(rr.uniform(0.9, 2.0), 0.2, 0.2, 0.03).tf(rot=(rr.uniform(-0.2, 0.2), 0, rr.uniform(0, 3)), loc=(rr.uniform(-2.5, 2.5), rr.uniform(-2, 2), 0.25)), 'timber', '#3a3030', tex=1)
    for i in range(3):
        P.add(slab([(0, 0), (rr.uniform(1.5, 2.5), 0), (rr.uniform(1.0, 2.0), rr.uniform(1.0, 2.2)), (0, rr.uniform(1.5, 2.6))], 0.12).tf(loc=(-W / 2 + 0.2 + i * 2.2, -D / 2 - 0.05, 0.3)), 'planks', '#5a4a40', tex=1.4)
    P.add(uvsphere(1.0, 8, 4).tf(scale=(1.5, 1.2, 0.4)).wobble(0.1, 2, 9).floor(-0.05).tf(loc=(-1.6, 0.6, 0.25)), 'earth', '#3c3230', tex=1.2, hl=0.3)
    return P

@piece
def p_mill_wheel_broken():  # Drowned Mill: huge broken undershot wheel half-sunk, paddles snapped
    P = Piece('mill_wheel_broken', 'mill', 1500, ao=0.75)
    R = 3.2
    wheel(P, (0, 0, 2.2), R, spokes=8, w=0.34, broken=3, tint=ROT, rot=(0, 0.25, 0))
    wheel(P, (0, 1.3, 2.2), R, spokes=8, w=0.3, broken=5, tint=ROT, rot=(0, 0.25, 0))
    rr = random.Random(5)
    for i in range(13):
        a = 2 * math.pi * i / 16 + 0.25
        p = Vector((math.cos(a) * R, 0.65, 2.2 + math.sin(a) * R))
        pad = box(0.9 if i % 4 else 0.5, 1.5, 0.08, 0.02).tf(loc=(0, 0, -0.04)).tf(rot=(0, -a, 0)).tf(loc=p)
        P.add(pad, 'planks', '#857a68', tex=1.2)
    P.add(beam((0, -0.8, 2.2), (0, 2.6, 2.2), 0.28), 'timber', '#5a4a40', tex=1.6)
    for y in (-0.9, 2.5):
        P.add(box(0.8, 0.6, 2.6, 0.1).wobble(0.05, 2, int(y)).tf(loc=(0, y, -0.4)), 'stone', '#8a8a80', tex=1.4, top=('turf', '#5e7048'), top_thresh=0.8)
    P.add(cyl(4.3, 4.3, 0.06, 12).tf(scale=(1.0, 0.7, 1), loc=(0, 0.6, 0.0)), 'iron', '#3c5660', hl=0.1)  # flood water disc
    return P

@piece
def p_timber_wall_rotting():  # 6.1 m wall of rotting planks on posts, sagging, gaps, moss at the foot
    P = Piece('timber_wall_rotting', 'mill', 1200, ao=0.8, grad=(0.6, 1.05))
    rr = random.Random(31)
    for x in (-3.0, -1.0, 1.0, 3.0):
        P.add(beam((x, 0.2, -0.2), (x + rr.uniform(-0.15, 0.15), 0.2, 3.6), 0.22), 'timber', '#5e5448', tex=1.4)
    for i in range(9):
        z = 0.05 + i * 0.4
        if rr.random() < 0.15: continue
        L = 6.2 if rr.random() > 0.3 else rr.uniform(2.5, 4.5)
        x0 = -3.1 if rr.random() > 0.5 else 3.1 - L
        pl = box(L, 0.1, 0.36, 0.03, cuts=1).fn(lambda p, i=i: Vector((p.x, p.y, p.z - 0.12 * (1 - (2 * p.x / 6.2) ** 2) * (i / 9)))).tf(rot=(0, rr.uniform(-0.04, 0.04), 0), loc=(x0 + L / 2, 0, z))
        P.add(pl, 'planks', ('#857868', '#7a6e60', '#8e8070')[i % 3], tex=1.6, top=('turf', '#5e7048'), top_thresh=0.85)
    P.add(tube(curve((-3.1, -0.3, 0.05), (3.1, -0.3, 0.05), (0, -0.1, 0), 4, 0.1, 1), [0.25, 0.4, 0.3, 0.4, 0.25], 6).tf(scale=(1, 1, 0.5)), 'turf', '#5e7048', tex=1.2, hl=0.4)
    return P

@piece
def p_roots_edge():  # dungeon edge: earth bank with thick gnarled roots spilling over carved stone, 6.1 m
    P = Piece('roots_edge', 'crypt', 1400, ao=0.85, grad=(0.55, 1.05))
    rr = random.Random(41)
    for i in range(4):  # lumpy earth bank made of overlapping mounds, stepping down at the ends
        x = -2.4 + i * 1.6
        hh = 3.4 * (1 - 0.35 * abs(x) / 2.4)
        lump = boulder(1.3, 1.1, 1.0, hh / 2.0, 40 + i, sub=1, amp=0.3, chunk=0.08, taper=0.2, terrace=0.0).lean(0, 0.12)
        P.add(lump.tf(loc=(x, 0.5, 0)), 'earth', '#7a6250', tex=2.2, top=('turf', '#5e7048'), top_thresh=0.75, drape=0.75)
    for i in range(6):
        x = -2.8 + i * 1.1 + rr.uniform(-0.2, 0.2)
        pts = curve((x, -0.5, 3.4), (x + rr.uniform(-0.8, 0.8), -1.8, -0.05), (0, -0.6, 0.2), 4, 0.15, i)
        P.add(tube(pts, [0.24, 0.2, 0.16, 0.1, 0.04], 5, cap1=False), 'timber', '#6e5644', tex=1.4)
    for i in range(4):
        P.add(stone_block(rr.uniform(0.8, 1.4), 0.6, rr.uniform(0.5, 0.9), 50 + i).tf(rot=(0.1, 0.1, rr.uniform(-0.3, 0.3)), loc=(rr.uniform(-2.6, 2.6), -0.7, -0.1)), 'crypt', '#b0a4bc', tex=1.2)
    return P

@piece
def p_rubble_edge():  # collapsed-stone edge: heaped broken blocks that soften a room wall, 6.1 m
    P = Piece('rubble_edge', 'crypt', 1400, ao=0.85)
    rr = random.Random(51)
    P.add(uvsphere(1.0, 12, 5).tf(scale=(3.3, 1.4, 0.9)).wobble(0.15, 1, 50).floor(-0.1), 'earth', '#8a7a7e', tex=2.4)
    for i in range(14):
        x = rr.uniform(-3, 3); y = rr.uniform(-1.2, 0.6)
        h = 1.1 * (1 - (x / 3.4) ** 2) * (1 - (y + 0.3) ** 2 * 0.3)
        b = stone_block(rr.uniform(0.8, 1.4), rr.uniform(0.6, 1.0), rr.uniform(0.45, 0.75), 60 + i).tf(rot=(rr.uniform(-0.5, 0.5), rr.uniform(-0.5, 0.5), rr.uniform(0, 3)), loc=(x, y, max(-0.1, h * rr.uniform(0.3, 1.0))))
        P.add(b, 'crypt', ('#c4b8d0', '#b4a8c0', '#ccc0d6')[i % 3], tex=1.2, hl=1.2)
    P.add(beam((-1.5, -0.2, 1.2), (0.8, -1.3, 0.2), 0.14), 'timber', '#5a4a40')
    return P

@piece
def p_hanging_cage_giant():  # Hanging Chapel boss: huge cage on chains, origin at the cage base; chains rise to z = 12
    P = Piece('hanging_cage_giant', 'chapel', 1500, ao=0.5)
    cage_geo(P, (0, 0, 0.0), 2.2, 4.2, bars=12)
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        p0 = Vector((math.cos(a) * 1.0, math.sin(a) * 1.0, 4.3))
        pts = [p0.lerp(Vector((0, 0, 12.0)), t) for t in (0, 0.33, 0.66, 1.0)]
        P.add(tube(pts, [0.07] * 4, 4), 'iron', '#5e6068')
    P.add(cyl(0.5, 0.2, 0.8, 8).tf(loc=(0, 0, 4.2)), 'iron', '#6a6c76')
    P.add(ico(0.35, 1).tf(scale=(1, 0.8, 1.1), loc=(0.6, -0.4, 0.35)), 'rock', '#d8d0c0', hl=1.2)
    P.add(tube([(0.2, -0.3, 0.15), (-0.6, 0.4, 0.2), (-1.1, 0.2, 0.15)], [0.09, 0.08, 0.07], 4), 'rock', '#d0c8b8')
    return P

@piece
def p_window_broken():  # broken stained-glass lancet window (glass faces glow), for chapel walls
    P = Piece('window_broken', 'chapel', 900, ao=0.6)
    fr = slab(arch_outline(2.2, 5.2, 3.6, 8), 0.5, 0.06)
    P.add(fr.wobble(0.03, 2, 1), 'crypt', '#c4b8d0', tex=1.6)
    cols = ['#d04a48', '#3a78c8', '#e0b040', '#4aa070', '#8a50b0']
    rr = random.Random(5)
    ys = [0.2, 1.1, 2.0, 2.9, 3.7]
    for j, z in enumerate(ys):
        for i, x in enumerate((-0.45, 0.45)):
            if rr.random() < 0.35: continue  # smashed panes
            w = 0.82 if z < 3.6 else 0.6
            pane = slab([(-w / 2, 0), (w / 2, 0), (w / 2, 0.82), (-w / 2, 0.85 + rr.uniform(-0.2, 0.05))], 0.06).tf(loc=(x * (0.9 if z < 3.6 else 0.6), -0.3, z))
            P.add(pane, 'canvas', cols[(i + j * 2) % 5], hl=-1)
    P.add(beam((0, -0.3, 0.1), (0, -0.3, 4.6), 0.07), 'iron', '#4a4a52')
    for z in (1.05, 1.95, 2.85):
        P.add(beam((-0.85, -0.3, z), (0.85, -0.3, z), 0.05), 'iron', '#4a4a52')
    for i in range(5):
        P.add(slab([(0, 0), (0.2, 0), (0.08, 0.16)], 0.04).tf(rot=(1.5, 0, rr.uniform(0, 3)), loc=(rr.uniform(-1, 1), -0.9 + rr.uniform(-0.3, 0.3), 0.02)), 'canvas', cols[i], hl=-1)
    return P
