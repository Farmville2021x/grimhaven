# Gibbet Fields: hanging cage, burnt barn, dead hedge, tumbled wall, ditch bank.
# The copies the game loads are written by gibbet_pieces.mjs onto kit_atlas.jpg.
# Rebuild here with: blender -b -P build.py -- field_gibbet field_gibbet_b barn_burnt hedge_dead field_wall ditch_bank
from kitlib import *
import math
import random

PIECES = {}
def piece(fn):
    PIECES[fn.__name__[2:]] = fn
    return fn

WOOD = '#7a6048'
CHAR = '#3a3028'
RUST = '#845030'
STONE = '#8a8478'
EARTH = '#6a5438'
THORN = '#5c4a38'

def gibbet(flip):
    s = -1 if flip else 1
    name = 'field_gibbet_b' if flip else 'field_gibbet'
    P = Piece(name, 'fields', 1400, ao=0.7, grad=(0.6, 1.0))
    P.add(box(1.7, 1.35, 0.4, 0.08).tf(loc=(0, 0.02, 0.22)), 'earth', EARTH, tex=1.6)
    P.add(box(0.46, 0.42, 5.15, 0.06).tf(loc=(0, 0, 2.7)), 'timber', WOOD, tex=1.4)
    P.add(beam((0.05 * s, 0, 5.15), (1.42 * s, 0.02, 5.02), 0.24), 'timber', WOOD, tex=1.3)
    P.add(beam((0.16 * s, 0, 4.15), (0.95 * s, 0.02, 4.95), 0.14), 'timber', '#5c4634', tex=1.2)
    for i in range(5):
        y = 4.55 - i * 0.32
        P.add(box(0.08, 0.08, 0.22, 0.02).tf(loc=(1.38 * s, 0.02, y)), 'iron', RUST)
    cage_bars(P, 1.38 * s, 2.9)
    return P

def cage_bars(P, x, y):
    w, h, d = 0.92, 1.55, 0.92
    for sx in (-1, 1):
        for sz in (-1, 1):
            P.add(box(0.14, 0.14, h, 0.02).tf(loc=(x + sx * w / 2, sz * d / 2, y)), 'iron', RUST)
    P.add(box(w, d, 0.16, 0.02).tf(loc=(x, 0, y + h / 2)), 'iron', '#8a8880')
    P.add(box(w * 0.86, d * 0.86, 0.1, 0.02).tf(loc=(x, 0, y - h / 2)), 'iron', '#5a3828')
    for band in (-0.36, 0, 0.36):
        P.add(box(w, 0.12, 0.12, 0.02).tf(loc=(x, -d / 2, y + h * band)), 'iron', RUST)
        P.add(box(w, 0.12, 0.12, 0.02).tf(loc=(x, d / 2, y + h * band)), 'iron', RUST)

@piece
def p_field_gibbet():
    return gibbet(False)

@piece
def p_field_gibbet_b():
    return gibbet(True)

@piece
def p_barn_burnt():
    P = Piece('barn_burnt', 'fields', 1600, ao=0.75)
    P.add(box(5.5, 3.9, 0.44, 0.08).tf(loc=(0, 0, 0.22)), 'stone', STONE, tex=1.6)
    for x, y, h in ((-2.35, -1.55, 4.15), (-2.35, 1.55, 3.55), (2.25, -1.5, 1.7), (2.2, 1.45, 2.45)):
        P.add(box(0.32, 0.3, h, 0.04).tf(loc=(x, y, 0.44 + h / 2)), 'timber', CHAR, tex=1.2)
    # Standing bay. A thick closed roof, not a sheet you can see through.
    P.add(box(2.55, 3.35, 0.48, 0.06).tf(loc=(-1.25, 0.02, 4.05)), 'timber', CHAR, tex=1.4)
    P.add(box(2.7, 3.5, 0.16, 0.04).tf(loc=(-1.25, 0.02, 4.32)), 'timber', '#2e2622', tex=1.2)
    P.add(beam((-2.2, -1.4, 2.4), (1.6, 0.4, 0.45), 0.2), 'timber', CHAR, tex=1.1)
    P.add(beam((1.8, 1.2, 1.55), (-0.4, -0.8, 0.4), 0.16), 'timber', '#4a3c34', tex=1.1)
    P.add(box(1.5, 1.15, 0.22, 0.04).tf(loc=(-0.2, 0.7, 0.4)), 'earth', '#4a443c', tex=1.2)
    return P

@piece
def p_hedge_dead():
    P = Piece('hedge_dead', 'fields', 1200, ao=0.85, grad=(0.5, 1.0))
    for i, x in enumerate((-1.85, -0.85, 0.15, 1.15, 1.95)):
        h = 0.7 + (1 - abs(x) / 2.2) * 0.8
        P.add(box(1.05, 1.05, h, 0.12).wobble(0.08, 1, i).tf(loc=(x, 0, h / 2)), 'timber', THORN, tex=1.5)
    P.add(box(4.5, 1.35, 0.28, 0.06).tf(loc=(0, 0.05, 0.14)), 'earth', EARTH, tex=1.4)
    return P

@piece
def p_field_wall():
    P = Piece('field_wall', 'fields', 900, ao=0.8)
    rr = random.Random(88)
    for i in range(6):
        x = -1.6 + i * 0.65
        h = rr.uniform(0.35, 0.95)
        P.add(box(rr.uniform(0.6, 0.85), 0.55, h, 0.08).tf(loc=(x, rr.uniform(-0.1, 0.15), h / 2)), 'rock', STONE, tex=1.4)
    P.add(box(0.6, 0.4, 0.22, 0.04).tf(loc=(-1.1, 0.55, 0.12)), 'rock', '#6e6a62', tex=1.2)
    P.add(box(4.1, 1.15, 0.12, 0.04).tf(loc=(0, 0, 0.06)), 'earth', EARTH, tex=1.3)
    return P

@piece
def p_ditch_bank():
    P = Piece('ditch_bank', 'fields', 800, ao=0.8)
    P.add(box(4.3, 1.15, 0.62, 0.1).tf(loc=(-0.15, -0.15, 0.32)), 'earth', EARTH, tex=1.6)
    P.add(box(4.5, 0.85, 0.18, 0.04).tf(loc=(0.05, 0.72, 0.1)), 'earth', '#3a3228', tex=1.4)
    return P
