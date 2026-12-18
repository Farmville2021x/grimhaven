# Gallows Road: leaning noose tree, perched crow, dead bramble, cracked milestone, mossy bank.
# The copies the game loads are written by gallows_pieces.mjs onto kit_atlas.jpg.
# Rebuild here with: blender -b -P build.py -- gallows_tree gallows_tree_b crow bramble milestone earthen_bank
from kitlib import *
import math
from mathutils import Vector

PIECES = {}
def piece(fn):
    PIECES[fn.__name__[2:]] = fn
    return fn

BARK = '#6a5644'
ROPE = '#b08a5c'
MOSS = ('turf', '#5c7848')

def noose_tree(flip):
    s = -1 if flip else 1
    P = Piece('gallows_tree_b' if flip else 'gallows_tree', 'gallows', 1400, ao=0.7, grad=(0.55, 1.0))
    trunk = curve((0, 0, 0.05), (s * 0.95, -0.04, 5.15), (s * 0.35, 0.08, 0), 4, 0.08, 3)
    P.add(tube(trunk, [0.46, 0.34, 0.24, 0.16], 6), 'timber', BARK, tex=1.5)
    branch = curve((s * 0.55, 0.02, 3.5), (s * 2.55, 0.02, 4.3), (s * 0.2, 0.05, 0.35), 3, 0.04, 4)
    P.add(tube(branch, [0.22, 0.16, 0.1], 6, cap0=False), 'timber', '#5c4a3c', tex=1.4)
    twig = curve((s * 0.35, 0.05, 2.5), (s * -1.3, 0.2, 3.7), (0, 0.1, 0.2), 3, 0.04, 5)
    P.add(tube(twig, [0.14, 0.08, 0.04], 5, cap0=False), 'timber', BARK, tex=1.3)
    rope = curve((s * 2.35, 0.04, 4.2), (s * 2.15, 0.02, 1.25), (s * 0.05, 0.04, 0), 3, 0.02, 6)
    P.add(tube(rope, [0.055, 0.045, 0.04], 5), 'canvas', ROPE, tex=0.8)
    loop = [Vector((s * 2.15 + math.cos(a) * 0.32, 0.02, 1.05 + math.sin(a) * 0.28)) for a in [2 * math.pi * i / 10 for i in range(11)]]
    P.add(tube(loop, [0.045] * 11, 4), 'canvas', '#9a7448', tex=0.8)
    P.add(box(0.7, 0.5, 0.16, 0.04).tf(loc=(s * 0.1, 0.05, 0.08)), 'earth', '#4e6840', tex=1.2)
    return P

@piece
def p_gallows_tree():
    return noose_tree(False)

@piece
def p_gallows_tree_b():
    return noose_tree(True)

@piece
def p_crow():
    """Sleek perched crow, about half a metre. Smooth tubes, no slabs."""
    P = Piece('crow', 'gallows', 500, ao=0.55, grad=(0.62, 1.0))
    spine = curve((-0.26, 0, 0.07), (0.25, 0, 0.17), (0.0, 0, 0.06), 6, 0.0, 1)
    P.add(tube(spine, [0.02, 0.05, 0.08, 0.07, 0.04, 0.045, 0.03], 8), 'iron', '#242834')
    beak = curve((0.24, 0, 0.16), (0.36, 0, 0.14), (0.0, 0, -0.01), 2, 0.0, 2)
    P.add(tube(beak, [0.016, 0.01, 0.004], 6), 'canvas', '#705436')
    for side in (1, -1):
        wing = curve((0.06, side * 0.04, 0.15), (-0.14, side * 0.05, 0.08), (0, side * 0.06, 0.02), 3, 0.0, 3)
        P.add(tube(wing, [0.03, 0.02, 0.01, 0.006], 6), 'iron', '#1e2430')
    for z in (-0.012, 0, 0.012):
        tail = curve((-0.16, z * 0.4, 0.09), (-0.3, z, 0.055), (0, 0, 0.01), 2, 0.0, 4)
        P.add(tube(tail, [0.012, 0.008, 0.003], 5), 'iron', '#1a1c24')
    return P

@piece
def p_bramble():
    P = Piece('bramble', 'gallows', 500, ao=0.85, grad=(0.5, 1.0))
    for i, (a, b) in enumerate([
        ((-1.0, -0.2, 0.15), (0.9, 0.25, 0.55)),
        ((-0.8, 0.4, 0.4), (1.0, -0.3, 0.2)),
        ((-0.2, 0.7, 0.1), (0.4, -0.5, 0.8)),
    ]):
        P.add(tube(curve(a, b, (0, 0, 0.2), 2, 0.04, i), [0.07, 0.05, 0.03], 4), 'timber', '#4a3c30', tex=1.2)
    P.add(box(0.7, 0.55, 0.4, 0.06).tf(loc=(-0.4, 0.1, 0.32)), 'pine', '#3a4c32')
    P.add(box(0.6, 0.5, 0.34, 0.05).tf(loc=(0.4, -0.15, 0.28)), 'pine', '#334428')
    return P

@piece
def p_milestone():
    P = Piece('milestone', 'gallows', 300, ao=0.7)
    P.add(box(0.46, 0.32, 0.92, 0.04).tf(loc=(0.02, 0, 0.5)).lean(0.06, 0), 'rock', '#76746c', tex=1.4)
    P.add(box(0.08, 0.06, 0.55, 0.01).tf(loc=(0.1, 0.12, 0.55)), 'rock', '#302e2c')
    P.add(box(0.28, 0.2, 0.08, 0.02).tf(loc=(0, 0, 0.9)), 'turf', '#5c7848')
    return P

@piece
def p_earthen_bank():
    P = Piece('earthen_bank', 'gallows', 600, ao=0.8, grad=(0.6, 1.02))
    P.add(box(3.4, 1.3, 0.42, 0.08).tf(loc=(0, 0, 0.2)), 'earth', '#6a523c', tex=1.6, top=MOSS, top_thresh=0.55, drape=0.4)
    P.add(box(2.2, 1.0, 0.32, 0.06).tf(loc=(-0.3, 0.05, 0.42)), 'earth', '#5a4634', tex=1.5, top=MOSS, top_thresh=0.5)
    P.add(box(0.7, 0.5, 0.22, 0.04).tf(loc=(1.3, -0.15, 0.16)), 'rock', '#6e6c66')
    return P
