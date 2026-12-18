# Town kit: timber-frame houses, chapel, inn, wall, gate, well, stall, torches, lanterns, banner, sign, barrel, crate, chest
from kitlib import *
import random, math
from mathutils import Vector

PIECES = {}
def piece(fn):
    PIECES[fn.__name__[2:]] = fn; return fn

TIMBER = '#6a4c38'; PLASTER = '#f0dcb4'; STONE = '#c8b8a0'; GLOW = '#ffcf78'

def sag_lean(ax, ay, h):
    def f(p):
        t = max(0.0, p.z) / h
        return p + Vector((ax * h * t ** 1.6, ay * h * t ** 1.6, 0))
    return f

def frame_box(P, cx, cy, z0, W, D, H, t=0.22, braces=True, seed=0):
    """Timber frame laid on the outside of a W x D x H wall block: posts, sill/top beams, braces."""
    rr = random.Random(seed)
    o = 0.05
    xs = (cx - W / 2 - o, cx + W / 2 + o); ys = (cy - D / 2 - o, cy + D / 2 + o)
    for x in xs:
        for y in ys:
            P.add(beam((x, y, z0 - 0.05), (x, y, z0 + H + 0.05), t), 'timber', TIMBER, tex=1.2)
    for z in (z0 + 0.08, z0 + H - 0.05):
        for y in ys: P.add(beam((xs[0] - 0.1, y, z), (xs[1] + 0.1, y, z + rr.uniform(-0.04, 0.04)), t), 'timber', TIMBER, tex=1.2)
        for x in xs: P.add(beam((x, ys[0] - 0.1, z), (x, ys[1] + 0.1, z + rr.uniform(-0.04, 0.04)), t), 'timber', TIMBER, tex=1.2)
    if braces:
        for y in ys:
            P.add(beam((cx - W * 0.2, y, z0 + 0.1), (cx - W * 0.45, y, z0 + H * 0.9), t * 0.8), 'timber', TIMBER, tex=1.2)
            P.add(beam((cx + W * 0.2, y, z0 + 0.1), (cx + W * 0.45, y, z0 + H * 0.9), t * 0.8), 'timber', TIMBER, tex=1.2)
        for x in xs:
            P.add(beam((x, cy, z0 + 0.1), (x, cy, z0 + H), t * 0.8), 'timber', TIMBER, tex=1.2)

def window(P, pos, face, w=0.9, h=1.1, shutters=True):
    """face: 'y-' / 'x+' etc. Glowing pane inside a chunky timber frame."""
    x, y, z = pos
    rot = {'y-': 0, 'x+': math.pi / 2, 'y+': math.pi, 'x-': -math.pi / 2}[face]
    fr = slab(arch_outline(w + 0.3, h + 0.35, h * 0.75, 4), 0.16, 0.03)
    pane = slab(arch_outline(w, h, h * 0.75 - 0.05, 4), 0.1, 0.0).tf(loc=(0, -0.05, 0.15))
    sill = box(w + 0.55, 0.3, 0.14, 0.03).tf(loc=(0, -0.12, -0.05))
    for g, m, c in ((fr, 'timber', '#5a4030'), (pane, 'canvas', GLOW), (sill, 'timber', TIMBER)):
        g.tf(rot=(0, 0, rot)).tf(loc=pos)
        P.add(g, m, c, tex=1.0, hl=-1 if m == 'canvas' else 1.0)
    if shutters:
        for s in (-1, 1):
            sh = box(w * 0.5, 0.08, h + 0.2, 0.02).tf(rot=(0, 0, s * 0.5)).tf(loc=(s * (w * 0.5 + 0.35), -0.18, 0.05))
            sh.tf(rot=(0, 0, rot)).tf(loc=pos)
            P.add(sh, 'planks', '#8a6a9a' if False else '#5c7a8a', tex=1.0)

def door(P, pos, face, w=1.3, h=2.5, tint='#a07850'):
    rot = {'y-': 0, 'x+': math.pi / 2, 'y+': math.pi, 'x-': -math.pi / 2}[face]
    d = slab(arch_outline(w, h, h * 0.72, 5), 0.18, 0.03)
    fr = slab(arch_outline(w + 0.4, h + 0.25, h * 0.72, 5), 0.12, 0.03).tf(loc=(0, 0.06, -0.02))
    straps = [box(w * 0.9, 0.06, 0.1, 0.0).tf(loc=(0, -0.11, z)) for z in (0.5, 1.6)]
    for g, m, c in [(d, 'planks', tint), (fr, 'timber', '#5a4030')] + [(s, 'iron', '#8a8a92') for s in straps]:
        g.tf(rot=(0, 0, rot)).tf(loc=pos)
        P.add(g, m, c, tex=1.4)

def chimney(P, x, y, z0, h, seed):
    g = box(0.95, 0.95, h, 0.08, cuts=1).wobble(0.05, 2, seed).lean(0.06, 0.02).tf(loc=(x, y, z0))
    P.add(g, 'stone', '#b8a892', tex=1.4)
    P.add(box(1.2, 1.2, 0.25, 0.06).tf(loc=(x + 0.06 * h, y + 0.02 * h, z0 + h)), 'stone', '#a89880', tex=1.4)
    P.add(box(0.6, 0.6, 0.1, 0.0).tf(loc=(x + 0.06 * h, y + 0.02 * h, z0 + h + 0.2)), 'earth', '#3a302a', hl=0)

def foundation(P, W, D, h=0.8, seed=0):
    g = box(W + 0.5, D + 0.5, h, 0.18, cuts=1).wobble(0.1, 1.2, seed).fn(lambda p: Vector((p.x * (1 + 0.04 * (1 - p.z / h)), p.y * (1 + 0.04 * (1 - p.z / h)), p.z))).tf(loc=(0, 0, -0.2))
    P.add(g, 'stone', STONE, tex=1.6)
    rr = random.Random(seed)
    for i in range(4):
        a = rr.uniform(0, 6.28)
        P.add(ico(rr.uniform(0.18, 0.3), 0).wobble(0.05, 3, i).tf(loc=(math.cos(a) * (W / 2 + 0.4), math.sin(a) * (D / 2 + 0.4), 0.05)), 'rock', '#a4a8ac')

def wall_block(W, D, H, taper=0.05):
    g = box(W, D, H, 0.06, cuts=1)
    return g.fn(lambda p: Vector((p.x * (1 - taper * p.z / H), p.y * (1 - taper * p.z / H), p.z)))

def house(name, seed, roof='roof', roof_tint='#d8c8a0', W=6.4, D=5.0, two=True, ridge_x=True, lean=(0.05, 0.03), shutters=True, roof_h=3.6, fine=True):
    P = Piece(name, 'town', 3500, ao=0.6, grad=(0.82, 1.04))
    rr = random.Random(seed)
    foundation(P, W, D, seed=seed)
    H1 = 2.6
    P.add(wall_block(W, D, H1).tf(loc=(0, 0, 0.5)), 'plaster', PLASTER, tex=2.4)
    frame_box(P, 0, 0, 0.5, W * 0.98, D * 0.98, H1, seed=seed)
    top = 0.5 + H1
    if two:
        W2, D2, H2 = W + 0.7, D + 0.6, 2.2
        P.add(box(W2 + 0.1, D2 + 0.1, 0.32, 0.05).tf(loc=(0, 0, top - 0.05)), 'timber', TIMBER, tex=1.4)
        for x in (-W2 / 2 + 0.4, 0, W2 / 2 - 0.4):  # jetty brackets
            P.add(beam((x, -D / 2 - 0.05, top - 0.9), (x, -D2 / 2 - 0.05, top), 0.13), 'timber', TIMBER, tex=1)
        P.add(wall_block(W2, D2, H2).tf(loc=(0, 0, top + 0.25)), 'plaster', '#ead2a6', tex=2.4)
        frame_box(P, 0, 0, top + 0.25, W2 * 0.97, D2 * 0.97, H2, braces=True, seed=seed + 1)
        window(P, (-W2 * 0.22, -D2 / 2 - 0.1, top + 0.75), 'y-', shutters=shutters)
        window(P, (W2 * 0.25, -D2 / 2 - 0.1, top + 0.75), 'y-', 0.8, 1.0, shutters=shutters)
        window(P, (W2 / 2 + 0.1, 0.3, top + 0.75), 'x+', shutters=shutters)
        top = top + 0.25 + H2; RW, RD = W2, D2
    else:
        RW, RD = W, D
    door(P, (-W * 0.18, -D / 2 - 0.14, 0.55), 'y-')
    window(P, (W * 0.25, -D / 2 - 0.1, 1.5), 'y-')
    window(P, (W / 2 + 0.1, -0.4, 1.5), 'x+', 0.8, 1.0)
    # oversized, sagging roof with deep eaves and a curved ridge
    if ridge_x:
        r = gable(RW + 0.4, RD, roof_h, over=1.15, thick=0.42, slices=6, sag=0.42, curl=0.45, seed=seed)
    else:
        r = gable(RD + 0.4, RW, roof_h, over=1.15, thick=0.42, slices=6, sag=0.42, curl=0.45, seed=seed).tf(rot=(0, 0, math.pi / 2))
    P.add(r.tf(loc=(0, 0, top - 0.1)), roof, roof_tint, tex=2.0 if fine else 3.0, hl=1.3, fine=fine)
    for s in (-1, 1):
        if ridge_x:
            tri = slab([(-RD / 2, 0), (RD / 2, 0), (0, roof_h - 0.35)], 0.14).tf(rot=(0, 0, math.pi / 2)).tf(loc=(s * (RW / 2 - 0.05), 0, top - 0.05))
        else:
            tri = slab([(-RW / 2, 0), (RW / 2, 0), (0, roof_h - 0.35)], 0.14).tf(loc=(0, s * (RD / 2 - 0.05), top - 0.05))
        P.add(tri, 'plaster', '#e2c89c', tex=2.0)
    chimney(P, RW * 0.28, RD * 0.2, top - 1.0, roof_h + 1.6, seed)
    deform(P, sag_lean(lean[0], lean[1], top + roof_h))
    return P

@piece
def p_house_a():
    return house('house_a', 201, roof='roof', roof_tint='#b8a682')
@piece
def p_house_b():  # one-and-a-half storey, slate roof turned 90 degrees, lean-to on the side
    P = house('house_b', 211, roof='slate', roof_tint='#a4a8b4', W=5.4, D=6.0, two=False, ridge_x=False, lean=(-0.04, 0.05), roof_h=4.0)
    # lean-to woodshed: single sloping roof resting on the wall
    lt = box(2.2, 3.0, 0.2, 0.05, cuts=1).fn(lambda p: Vector((p.x, p.y, p.z - 0.05 * (1 - (p.y / 1.5) ** 2)))).tf(rot=(0, 0.42, 0)).tf(loc=(3.5, 0.4, 2.35))
    P.add(lt, 'roof', '#c8b48c', tex=2.0)
    for y in (-0.9, 1.7):
        P.add(beam((4.4, y, -0.05), (4.35, y, 2.0), 0.14), 'timber', TIMBER, tex=1.2)
    for i in range(3):
        P.add(box(0.7, 0.7, 0.6, 0.06).tf(rot=(0, 0, 0.3 * i), loc=(3.9, -0.2 + i * 0.75, 0)), 'planks', '#a88058', tex=1.0)
    return P

@piece
def p_inn():
    P = house('inn', 221, roof='slate', roof_tint='#b0a8a4', W=8.0, D=5.8, two=True, lean=(0.03, -0.03), shutters=False, roof_h=4.0, fine=False)
    # wing with its own roof
    wing = Piece('tmp', 'town')
    P.add(wall_block(3.6, 3.6, 2.8).tf(loc=(-5.3, 1.0, 0.45)), 'plaster', '#e8d0a4', tex=2.4)
    frame_box(P, -5.3, 1.0, 0.45, 3.6, 3.6, 2.8, braces=False, seed=7)
    P.add(gable(4.0, 3.6, 2.6, over=0.8, thick=0.36, slices=3, sag=0.25, curl=0.3, seed=8).tf(rot=(0, 0, math.pi / 2)).tf(loc=(-5.3, 1.0, 3.2)), 'roof', '#d0bc92', tex=2.0)
    window(P, (-5.3, -0.8 - 0.12, 1.5), 'y-', shutters=False)
    # big tavern chimney on the gable end - smoke anchor at its top (see notes)
    chimney(P, 3.9, -0.6, 0.0, 10.4, 222)
    # hanging inn sign + lanterns at the door
    P.add(beam((-1.0, -3.0, 3.1), (-1.0, -4.1, 3.15), 0.09), 'timber', TIMBER, tex=1)
    sign = slab([(-0.55, 0), (0.55, 0), (0.6, 0.7), (-0.6, 0.75)], 0.08, 0.02).tf(rot=(0, 0, math.pi / 2)).tf(loc=(-1.0, -3.75, 2.05))
    P.add(sign, 'planks', '#c89060', tex=1)
    P.add(box(0.5, 0.02, 0.4, 0).tf(rot=(0, 0, math.pi / 2), loc=(-1.05, -3.75, 2.2)), 'brass', '#ffd27a', hl=0.5)
    lantern_geo(P, (-2.2, -3.25, 2.4))   # place barrels/crates as separate props
    return P

def lantern_geo(P, pos, s=1.0):
    x, y, z = pos
    P.add(cyl(0.18 * s, 0.22 * s, 0.38 * s, 6).tf(loc=(x, y, z - 0.38 * s)), 'canvas', GLOW, hl=-1)
    P.add(cyl(0.26 * s, 0.05 * s, 0.22 * s, 6).tf(loc=(x, y, z)), 'iron', '#7a7a80', tex=1)
    P.add(cyl(0.24 * s, 0.24 * s, 0.06 * s, 6).tf(loc=(x, y, z - 0.44 * s)), 'iron', '#6a6a70', tex=1)
    for a in range(3):
        an = a * 2.094
        P.add(beam((x + math.cos(an) * 0.22 * s, y + math.sin(an) * 0.22 * s, z - 0.4 * s), (x + math.cos(an) * 0.2 * s, y + math.sin(an) * 0.2 * s, z), 0.025 * s, 3), 'iron', '#5a5a60')

def barrel_geo(P, pos, s=1.0, seed=0):
    x, y, z = pos
    g = cyl(0.42 * s, 0.42 * s, 1.05 * s, 10, 4, rot=seed)
    g.fn(lambda p: Vector((p.x * (1 + 0.16 * math.sin(math.pi * p.z / (1.05 * s))), p.y * (1 + 0.16 * math.sin(math.pi * p.z / (1.05 * s))), p.z)))
    P.add(g.lean(0.03, 0.02).tf(loc=pos), 'planks', '#b08860', tex=1.1)
    for zz in (0.15, 0.85):
        r = 0.42 * s * (1 + 0.16 * math.sin(math.pi * zz)) + 0.025
        P.add(cyl(r, r, 0.08 * s, 10).tf(loc=(x + 0.03 * zz, y + 0.02 * zz, z + zz * 1.05 * s - 0.04)), 'iron', '#7c7c84', tex=1)

@piece
def p_chapel():
    P = Piece('chapel', 'town', 3500, ao=0.75, grad=(0.6, 1.05))
    W, D, H = 6.0, 10.5, 5.2   # nave runs along Y, front (door) faces -Y
    P.add(box(W + 0.8, D + 0.8, 0.7, 0.15, cuts=1).wobble(0.1, 1, 1).tf(loc=(0, 0, -0.2)), 'stone', '#b8ac98', tex=1.8)
    P.add(box(W, D, H, 0.08, cuts=1).wobble(0.06, 0.8, 2).tf(loc=(0, 0, 0.4)), 'stone', '#d4c8b0', tex=2.2)
    for s in (-1, 1):
        for y in (-3.3, 0.0, 3.3):
            b = box(0.8, 1.0, 4.6, 0.06).fn(lambda p: Vector((p.x * (1 + 0.5 * (1 - p.z / 4.6)) + 0.25 * (1 - p.z / 4.6), p.y, p.z))).wobble(0.05, 2, int(y))
            if s < 0: b.tf(rot=(0, 0, math.pi))
            P.add(b.tf(loc=(s * (W / 2 + 0.3), y, 0.0)), 'stone', '#c0b49c', tex=1.6)
            window(P, (s * (W / 2 + 0.08), y + 1.65, 2.0), 'x+' if s > 0 else 'x-', 0.7, 1.9, shutters=False)
    r = gable(D + 0.4, W, 4.8, over=1.0, thick=0.4, slices=6, sag=0.4, curl=0.35, seed=5).tf(rot=(0, 0, math.pi / 2)).tf(loc=(0, 0, H + 0.35))
    P.add(r, 'slate', '#a0a4b0', tex=2.2, hl=1.3, fine=True)
    P.add(slab([(-W / 2, 0), (W / 2, 0), (0, 4.3)], 0.25).tf(loc=(0, D / 2, H + 0.35)), 'stone', '#ccc0a8', tex=2.2)
    # bell tower at the front, slightly leaning, spire with a curled tip
    T = 3.0; TH = 9.5
    P.add(box(T, T, TH, 0.08, cuts=1).wobble(0.06, 1, 3).tf(loc=(0, -D / 2 - 0.6, -0.1)), 'stone', '#d0c4ac', tex=2.2)
    P.add(box(T + 0.5, T + 0.5, 0.45, 0.08).tf(loc=(0, -D / 2 - 0.6, TH - 0.2)), 'stone', '#b4a890', tex=1.6)
    for a in range(4):
        rot = a * math.pi / 2
        o = Vector((math.cos(rot - math.pi / 2), math.sin(rot - math.pi / 2), 0)) * (T / 2 + 0.06)
        g = slab(arch_outline(1.0, 1.9, 1.3, 5), 0.14).tf(rot=(0, 0, rot)).tf(loc=(o.x, -D / 2 - 0.6 + o.y, TH - 2.4))
        P.add(g, 'earth', '#3a3036', hl=0)
    sp = cyl(T * 0.78, 0.0, 6.0, 8, 3, rot=math.pi / 8)
    sp.fn(lambda p: Vector((p.x * (1 + 0.12 * (1 - p.z / 6.0) ** 3), p.y * (1 + 0.12 * (1 - p.z / 6.0) ** 3), p.z)))
    sp.lean(0.06, 0.0, power=2.0).tf(loc=(0, -D / 2 - 0.6, TH + 0.2))
    P.add(sp, 'slate', '#989cac', tex=2.2, hl=1.3)
    P.add(beam((0.55, -D / 2 - 0.6, TH + 6.0), (0.55, -D / 2 - 0.6, TH + 7.2), 0.07), 'brass', '#e8c070')
    P.add(beam((0.15, -D / 2 - 0.6, TH + 6.8), (0.95, -D / 2 - 0.6, TH + 6.8), 0.07), 'brass', '#e8c070')
    door(P, (0, -D / 2 - 2.15, -0.05), 'y-', 1.7, 3.0, '#8a5a3c')
    window(P, (0, -D / 2 - 2.15, 4.6), 'y-', 1.1, 1.6, shutters=False)
    for i in range(3):
        P.add(box(2.6 - i * 0.4, 0.6, 0.18, 0.04).tf(loc=(0, -D / 2 - 2.5 + i * 0.25, -0.1 + i * 0.16)), 'stone', '#b0a490', tex=1.2)
    deform(P, sag_lean(0.03, -0.02, 18))
    return P

@piece
def p_town_wall():  # 6.1 m (4 tiles): chunky, irregular coursed stone with a flared footing; ends overlap when chained
    P = Piece('town_wall', 'town', 1800, ao=0.75, grad=(0.7, 1.05))
    rr = random.Random(301)
    core = box(6.3, 1.5, 3.3, 0.2, cuts=2).fn(lambda p: Vector((p.x, p.y * (1 - 0.12 * (p.z + 1.65) / 3.3), p.z))).wobble(0.1, 0.8, 300).tf(loc=(0, 0, -0.1))
    P.add(core, 'stone', '#9c9282', tex=2.0)
    z = -0.1; course = 0
    for hgt in (1.25, 1.1, 0.95):
        x = -3.3 + rr.uniform(0, 0.4) - course % 2 * 0.5
        while x < 3.2:
            w = rr.uniform(1.6, 2.4); xc = min(x + w / 2, 3.0)
            for side in (-1, 1):
                depth = 0.45 + 0.1 * (3 - course)
                b = box(w * 0.99, depth, hgt * 0.98, 0.12).wobble(0.06, 2.0, int(xc * 10) + course * 7 + side)
                b.tf(rot=(rr.uniform(-0.04, 0.04), rr.uniform(-0.05, 0.05), rr.uniform(-0.04, 0.04)), loc=(xc, side * (0.62 - 0.07 * course + 0.04), z))
                P.add(b, 'stone', ('#c8bca6', '#c2b6a0', '#ccc0a8', '#beb29c')[rr.randrange(4)], tex=1.6, hl=1.1)
            x += w
        z += hgt; course += 1
    for i in range(5):  # uneven merlons
        x = -2.5 + i * 1.25 + rr.uniform(-0.12, 0.12)
        P.add(box(0.9, 1.3, rr.uniform(0.6, 0.95), 0.2).wobble(0.08, 1.6, 40 + i).tf(rot=(0, 0, rr.uniform(-0.08, 0.08)), loc=(x, 0, z - 0.05)), 'stone', '#c4b8a2', tex=1.4, hl=1.3)
    for i in range(6):
        P.add(ico(rr.uniform(0.2, 0.38), 0).wobble(0.06, 3, i).tf(loc=(rr.uniform(-3, 3), rr.choice([-1, 1]) * rr.uniform(1.0, 1.3), 0.05)), 'rock', '#a8acb0')
    P.add(tube(curve((-3.0, -1.0, 0.0), (3.0, -1.0, 0.0), (0, -0.15, 0), 4, 0.1, 1), [0.2, 0.4, 0.32, 0.4, 0.2], 6).tf(scale=(1, 1, 0.55)), 'turf', '#7e9452', tex=1.2, hl=0.4)
    deform(P, bend_arc(40.0))
    return P

@piece
def p_town_gate():  # south gate: two squat round towers + rough arch + open doors. Opening 4.2 m.
    P = Piece('town_gate', 'town', 3500, ao=0.8, grad=(0.6, 1.05))
    for s in (-1, 1):
        t = cyl(2.0, 1.7, 6.8, 10, 3, rot=0.3).wobble(0.12, 0.8, 310 + s).tf(loc=(s * 3.4, 0, -0.15))
        P.add(t, 'stone', '#c4b8a0', tex=2.2)
        P.add(cyl(2.2, 2.2, 0.4, 10).tf(loc=(s * 3.4, 0, 6.6)), 'stone', '#ae a28c'.replace(' ', ''), tex=1.4)
        cone = cyl(2.25, 0.0, 4.2, 10, 2).fn(lambda p: Vector((p.x * (1 + 0.1 * (1 - p.z / 4.2) ** 2), p.y * (1 + 0.1 * (1 - p.z / 4.2) ** 2), p.z))).lean(0.08 * s, 0.03, power=2).tf(loc=(s * 3.4, 0, 6.95))
        P.add(cone, 'slate', '#9ca0ae', tex=2.2, hl=1.3)
        window(P, (s * 3.4, -2.0, 3.8), 'y-', 0.5, 0.9, shutters=False)
    wall = slab([(-2.4, 0), (2.4, 0), (2.4, 5.6), (-2.4, 5.6)], 1.6, 0.1).tf(loc=(0, 0, 4.0 - 4.0 + 3.6)).fn(lambda p: p)
    # arch: voussoir stones along a slightly pointed arc + infill above
    n = 9
    for i in range(n + 1):
        a = math.pi * i / n
        p = Vector((math.cos(a) * 2.25, 0, 3.4 + math.sin(a) * 1.9))
        blk = box(0.75, 1.5, 0.55, 0.08).tf(loc=(0, 0, -0.27)).tf(rot=(0, -(a - math.pi / 2), 0)).wobble(0.04, 2, i).tf(loc=p)
        P.add(blk, 'stone', '#d0c4ae', tex=1.2)
    P.add(box(5.0, 1.4, 1.6, 0.1).wobble(0.08, 1, 9).tf(loc=(0, 0, 5.2)), 'stone', '#c0b49e', tex=2.0)
    for i in range(4):
        P.add(box(0.8, 1.3, 0.7, 0.1).tf(loc=(-1.8 + i * 1.2, 0, 6.75)), 'stone', '#c8bca6', tex=1.2)
    for s in (-1, 1):
        P.add(box(0.7, 1.5, 3.5, 0.08).wobble(0.05, 1, s).tf(loc=(s * 2.25, 0, -0.1)), 'stone', '#c8bca4', tex=1.6)
        d = slab([(0, 0), (2.0, 0), (2.0, 3.2), (0, 3.6)], 0.16, 0.03).tf(rot=(0, 0, s * 1.2 + (math.pi if s > 0 else 0)))
        P.add(d.tf(loc=(s * 1.95, -0.85, 0.0)), 'planks', '#9a6e4c', tex=1.6)
    # banners on the towers
    for s in (-1, 1):
        cl = box(0.9, 0.06, 2.0, 0.0, cuts=2).wobble(0.06, 2, s).tf(loc=(s * 1.85, -2.05 if False else -1.95, 3.2))
        P.add(cl.tf(loc=(s * 1.55, 0, 0)), 'cloth', '#b8403a', tex=1.4)
    return P

@piece
def p_well():
    P = Piece('well', 'town', 900, ao=0.85)
    ring = cyl(1.25, 1.15, 1.0, 12, 2).wobble(0.05, 2, 1).tf(loc=(0, 0, -0.1))
    P.add(ring, 'stone', '#c8bca4', tex=1.2)
    P.add(cyl(1.32, 1.32, 0.18, 12).wobble(0.03, 2, 2).tf(loc=(0, 0, 0.88)), 'stone', '#b4a890', tex=1.0)
    P.add(cyl(0.98, 0.98, 0.05, 12).tf(loc=(0, 0, 0.75)), 'iron', '#3c5a6a', hl=0.2)  # dark water
    for s in (-1, 1):
        P.add(beam((s * 1.05, 0, 0.6), (s * 0.95, 0.02, 2.9), 0.13), 'timber', TIMBER, tex=1.2)
    P.add(beam((-1.25, 0, 2.3), (1.25, 0, 2.32), 0.08, 6), 'timber', '#8a6a50')
    P.add(gable(2.9, 1.9, 0.9, over=0.25, thick=0.15, slices=2, sag=0.06, curl=0.12, seed=4).tf(loc=(0, 0, 2.75)), 'roof', '#ccb88e', tex=1.6)
    P.add(beam((0.2, 0, 2.28), (0.2, 0, 1.4), 0.02, 3), 'canvas', '#b0a080')
    b = cyl(0.22, 0.26, 0.35, 8).tf(loc=(0.2, 0, 1.08)); P.add(b, 'planks', '#a07c58', tex=1)
    P.add(beam((1.25, 0, 2.3), (1.45, 0, 1.95), 0.04, 4), 'iron', '#6a6a70')
    P.add(barrel_bucket(), 'planks', '#a88460', tex=1)
    return P

def barrel_bucket():
    return cyl(0.22, 0.25, 0.32, 8).tf(loc=(1.5, -0.6, 0))

@piece
def p_market_stall():
    P = Piece('market_stall', 'town', 1400, ao=0.8)
    W, D = 3.4, 2.2
    for x in (-W / 2, W / 2):
        P.add(beam((x, -D / 2, -0.05), (x + 0.05, -D / 2, 2.35), 0.1), 'timber', TIMBER, tex=1.1)
        P.add(beam((x, D / 2, -0.05), (x - 0.03, D / 2, 2.75), 0.1), 'timber', TIMBER, tex=1.1)
    P.add(box(W + 0.2, 1.0, 0.18, 0.03).tf(loc=(0, -D / 2 + 0.45, 0.95)), 'planks', '#b48c64', tex=1.4)
    P.add(box(W, 0.12, 0.95, 0.02).tf(loc=(0, -D / 2 - 0.02, 0.0)), 'planks', '#9a7450', tex=1.4)
    # striped awning, sagging
    for i in range(6):
        x0 = -W / 2 - 0.2 + i * (W + 0.4) / 6
        g = box((W + 0.4) / 6, D + 1.0, 0.05, 0.0, cuts=2).fn(lambda p: Vector((p.x, p.y, p.z - 0.15 * (1 - (2 * p.y / (D + 1)) ** 2))))
        g.tf(rot=(-0.2, 0, 0), loc=(x0 + (W + 0.4) / 12, -0.2, 2.55))
        P.add(g, 'cloth' if i % 2 == 0 else 'canvas', '#c04840' if i % 2 == 0 else '#f0e0c0', tex=1.4, hl=0.6)
    rr = random.Random(5)
    cols = ['#d8a040', '#b84a30', '#8aa040', '#e0c070']
    for i in range(7):
        P.add(ico(0.13, 0).tf(loc=(-1.3 + i * 0.42, -D / 2 + 0.4 + rr.uniform(-0.15, 0.15), 1.16)), 'canvas', cols[i % 4], hl=1.3)
    for i in range(2):
        P.add(box(0.6, 0.5, 0.45, 0.05).tf(rot=(0, 0, 0.3 * i), loc=(1.1 - 2.3 * i, 0.4, 0)), 'planks', '#a88058', tex=1)
    barrel_geo(P, (2.2, -0.2, 0), 0.8, 3)
    return P

@piece
def p_torch_post():
    P = Piece('torch_post', 'town', 300, ao=0.6)
    P.add(beam((0, 0, -0.1), (0.05, 0.02, 2.4), 0.13, 5), 'timber', '#7a5a44', tex=1)
    P.add(cyl(0.28, 0.12, 0.45, 6).tf(loc=(0.05, 0.02, 2.35)), 'iron', '#6e6e74', tex=1)
    P.add(cyl(0.22, 0.0, 0.75, 6).wobble(0.05, 4, 1).tf(loc=(0.05, 0.02, 2.75)), 'canvas', '#ffa040', hl=-1)
    P.add(cyl(0.13, 0.0, 0.45, 5).tf(loc=(0.07, 0.03, 2.85)), 'canvas', '#ffe4a8', hl=-1)
    P.add(ico(0.32, 0).tf(scale=(1, 1, 0.4)).tf(loc=(0, 0, 0.0)), 'rock', '#9ea2a6')
    return P

@piece
def p_lantern_post():  # crooked post with a hanging lantern (warm streets)
    P = Piece('lantern_post', 'town', 500, ao=0.6)
    P.add(tube(curve((0, 0, -0.1), (0.1, 0, 2.9), (0.15, 0.05, 0), 3, 0.03, 1), [0.13, 0.12, 0.11, 0.1], 5), 'timber', '#7a5a44', tex=1)
    P.add(tube(curve((0.1, 0, 2.75), (0.95, 0, 2.85), (0, 0, 0.15), 2, 0, 2), [0.07, 0.06, 0.05], 4), 'timber', '#7a5a44', tex=1)
    P.add(beam((0.85, 0, 2.85), (0.85, 0, 2.55), 0.02, 3), 'iron', '#5a5a60')
    lantern_geo(P, (0.85, 0, 2.55))
    P.add(ico(0.3, 0).tf(scale=(1, 1, 0.4)), 'rock', '#9ea2a6')
    return P

@piece
def p_lantern():  # small lantern prop for walls, stalls, graves
    P = Piece('lantern', 'town', 200, ao=0.5)
    lantern_geo(P, (0, 0, 0.66), 1.5)
    P.add(tube([(0, 0.0, 0.66), (0, 0.0, 0.85), (0, 0, 0.95)], [0.06, 0.06, 0.06], 4), 'iron', '#6a6a70')
    return P

@piece
def p_banner():
    P = Piece('banner', 'town', 400, ao=0.5)
    P.add(beam((0, 0, -0.1), (0.04, 0, 4.0), 0.09, 6), 'timber', '#6a4c3a', tex=1)
    P.add(beam((-0.1, 0, 3.7), (1.3, 0, 3.72), 0.06, 4), 'timber', '#6a4c3a', tex=1)
    cl = slab([(0, 0), (1.15, 0), (1.15, 2.1), (0.58, 1.75), (0, 2.1)], 0.05).tf(rot=(0, 0, 0)).tf(loc=(0, 0, -2.1))
    g = Geo(cl.bm); g.subdiv(2)
    g.fn(lambda p: Vector((p.x, p.y + 0.12 * math.sin(p.x * 3 + p.z * 2), p.z))).tf(loc=(0.1, 0, 3.65))
    P.add(g, 'cloth', '#c04038', tex=1.6, hl=0.6)
    P.add(ico(0.22, 0).tf(scale=(1, 0.3, 1), loc=(0.68, -0.08, 2.6)), 'brass', '#ffd070', hl=0.6)
    P.add(ico(0.4, 0).tf(scale=(1, 1, 0.35)), 'rock', '#9ea2a6')
    return P

@piece
def p_signpost():
    P = Piece('signpost', 'town', 400, ao=0.6)
    P.add(beam((0, 0, -0.1), (0.06, 0.03, 2.6), 0.11, 5), 'timber', '#7a5a44', tex=1)
    for i, (a, z) in enumerate([(0.3, 2.2), (2.6, 1.75)]):
        b = slab([(0, -0.2), (1.1, -0.2), (1.35, 0.0), (1.1, 0.2), (0, 0.2)], 0.08, 0.02).tf(rot=(0, 0.05 * (i * 2 - 1), a)).tf(loc=(0.05, 0.02, z))
        P.add(b, 'planks', '#c4986a', tex=1)
    P.add(ico(0.35, 0).tf(scale=(1, 1, 0.35)), 'rock', '#9ea2a6')
    return P

@piece
def p_barrel():
    P = Piece('barrel', 'town', 300, ao=0.6)
    barrel_geo(P, (0, 0, 0))
    return P
@piece
def p_crate():
    P = Piece('crate', 'town', 250, ao=0.6)
    P.add(box(0.95, 0.95, 0.9, 0.06).wobble(0.02, 3, 1).lean(0.02, 0), 'planks', '#b48c62', tex=1.0)
    for s in (-1, 1):
        P.add(beam((-0.45, s * 0.5, 0.05), (0.45, s * 0.5, 0.85), 0.05, 4), 'timber', '#7a5a40')
        P.add(beam((s * 0.5, -0.45, 0.85), (s * 0.5, 0.45, 0.05), 0.05, 4), 'timber', '#7a5a40')
    return P
@piece
def p_chest():
    P = Piece('chest', 'town', 400, ao=0.6)
    P.add(box(1.1, 0.7, 0.55, 0.05), 'planks', '#9a6a46', tex=1.0)
    lid = cyl(0.35, 0.35, 1.12, 8, 1).tf(rot=(0, math.pi / 2, 0)).fn(lambda p: p if p.z > -0.01 else Vector((p.x, p.y, -0.0))).tf(loc=(-0.56, 0, 0.55))
    P.add(lid, 'planks', '#a8744c', tex=1.0)
    for x in (-0.4, 0.4):
        P.add(cyl(0.37, 0.37, 0.1, 8, 1).tf(rot=(0, math.pi / 2, 0)).fn(lambda p: p if p.z > -0.01 else Vector((p.x, p.y, 0))).tf(loc=(x - 0.05, 0, 0.55)), 'brass', '#e0b060', tex=1)
        P.add(box(0.1, 0.74, 0.56, 0.0).tf(loc=(x, 0, 0)), 'brass', '#d0a050', tex=1)
    P.add(box(0.2, 0.06, 0.26, 0.02).tf(loc=(0, -0.37, 0.42)), 'iron', '#8a8a90')
    return P
