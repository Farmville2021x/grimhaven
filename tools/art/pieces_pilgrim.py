# Pilgrim's Rest: crumbled wall, broken gate, collapsed shrine, dying fire, grave marker.
# The copies the game loads are written by pilgrim_pieces.mjs onto kit_atlas.jpg.
# Rebuild here with: blender -b -P build.py -- ruin_wall ruin_gate shrine_ruin ember_fire grave_mark
from kitlib import *
import math

PIECES = {}
def piece(fn):
    PIECES[fn.__name__[2:]] = fn
    return fn

STONE = '#80786c'
STONE_D = '#4e4a42'
MOSS = ('turf', '#567044')
WOOD = '#5c4430'

@piece
def p_ruin_wall():
    P = Piece('ruin_wall', 'pilgrim', 700, ao=0.75, grad=(0.7, 1.0))
    blocks = [
        (-1.35, 0.04, 0.28, 0.72, 0.62, 0.52),
        (-0.62, -0.02, 0.34, 0.78, 0.70, 0.64),
        (0.12, 0.06, 0.26, 0.70, 0.58, 0.48),
        (0.82, -0.04, 0.22, 0.66, 0.60, 0.40),
        (-1.20, 0.02, 0.78, 0.64, 0.52, 0.48),
        (-0.50, -0.04, 0.86, 0.70, 0.56, 0.42),
        (0.22, 0.05, 0.70, 0.58, 0.50, 0.36),
        (-0.90, 0.00, 1.22, 0.50, 0.42, 0.32),
    ]
    for i, (x, y, z, sx, sy, sz) in enumerate(blocks):
        P.add(box(sx, sy, sz, 0.04).tf(loc=(x, y, z)), 'rock', STONE if i % 2 == 0 else STONE_D, tex=1.4)
    P.add(box(0.9, 0.48, 0.1, 0.02).tf(loc=(-0.7, 0.02, 1.02)), 'turf', '#567044')
    P.add(box(0.8, 0.5, 0.1, 0.02).tf(loc=(-1.4, 0.16, 0.08)), 'earth', '#3a2c22')
    return P

@piece
def p_ruin_gate():
    P = Piece('ruin_gate', 'pilgrim', 800, ao=0.72)
    P.add(box(0.62, 0.58, 2.3, 0.05).tf(loc=(-1.85, 0, 1.15)), 'rock', STONE, tex=1.3)
    P.add(box(0.56, 0.52, 1.56, 0.05).tf(loc=(1.75, 0.04, 0.78)), 'rock', STONE_D, tex=1.3)
    P.add(box(2.1, 0.32, 0.28, 0.04).tf(rot=(0.2, 0.35, 0.15), loc=(-0.6, 0.05, 1.85)), 'rock', STONE)
    P.add(box(0.7, 0.48, 0.28, 0.04).tf(loc=(0.55, 0.35, 0.22)), 'rock', STONE_D)
    P.add(box(3.2, 0.9, 0.1, 0.02).tf(loc=(0, 0.1, 0.06)), 'earth', '#3a2c22')
    P.add(box(0.4, 0.36, 0.08, 0.02).tf(loc=(-1.85, 0.02, 2.05)), 'turf', '#567044')
    return P

@piece
def p_shrine_ruin():
    P = Piece('shrine_ruin', 'pilgrim', 600, ao=0.7)
    P.add(box(1.55, 0.92, 0.58, 0.04).tf(loc=(0, 0.05, 0.32)), 'rock', STONE, tex=1.3)
    P.add(box(0.42, 0.26, 0.48, 0.03).tf(loc=(-0.55, -0.32, 1.05)), 'rock', STONE_D)
    P.add(box(0.9, 0.22, 0.16, 0.02).tf(rot=(0.9, 0.2, 0.4), loc=(0.45, 0.2, 0.4)), 'rock', STONE)
    for x in (-0.28, 0.05, 0.32):
        P.add(cyl(0.035, 0.03, 0.22, 6).tf(loc=(x, 0.12, 0.78)), 'brass', '#c4a05a')
    P.add(box(0.7, 0.4, 0.08, 0.02).tf(loc=(0.15, 0.08, 0.66)), 'turf', '#567044')
    return P

@piece
def p_ember_fire():
    P = Piece('ember_fire', 'pilgrim', 400, ao=0.65)
    for i in range(6):
        a = (i / 6) * math.pi * 2 + 0.2
        P.add(box(0.28, 0.24, 0.2 if i % 2 else 0.16, 0.03).tf(loc=(math.cos(a) * 0.62, math.sin(a) * 0.55, 0.1)), 'rock', STONE)
    P.add(cyl(0.06, 0.05, 0.85, 6).tf(rot=(0, math.pi / 2, math.pi / 2), loc=(0, 0, 0.14)), 'timber', WOOD)
    P.add(uvsphere(0.16, 8, 5).tf(scale=(1.3, 1.0, 0.45), loc=(0, 0, 0.16)), 'brass', '#ff9630')
    return P

@piece
def p_grave_mark():
    P = Piece('grave_mark', 'pilgrim', 350, ao=0.7)
    P.add(box(0.42, 0.16, 0.92, 0.03).tf(rot=(0.08, 0, 0.12), loc=(0.02, 0, 0.52)), 'rock', STONE, tex=1.2, top=MOSS, top_thresh=0.8)
    P.add(cyl(0.03, 0.025, 1.1, 6).tf(rot=(0.15, 0, 0.2), loc=(0.48, 0.2, 0.55)), 'timber', WOOD)
    P.add(box(0.16, 0.22, 0.06, 0.01).tf(loc=(0.58, 0.2, 0.1)), 'iron', '#56544e')
    P.add(box(0.55, 0.36, 0.1, 0.02).tf(loc=(0, 0.05, 0.06)), 'earth', '#3a2c22')
    return P
