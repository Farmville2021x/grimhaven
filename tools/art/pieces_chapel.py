# Hanged Chapel: gothic wall bays, broken glass, pews, altar, cage, and ropes.
# The copies the game loads are written by chapel_pieces.mjs onto kit_atlas.jpg.
# Rebuild here with: blender -b -P build.py -- chapel_face chapel_cage chapel_altar
from kitlib import *

PIECES = {}

def piece(fn):
    PIECES[fn.__name__[2:]] = fn
    return fn

STONE = "#807c8c"
STONE_D = "#46424e"
SHADE = "#2a2832"
WOOD = "#6c4a30"
WOOD_D = "#483020"
IRON = "#565860"
CRIMSON = "#c43e46"
AMBER = "#d6943e"
COBALT = "#486cba"

def wall_bay(glass):
    name = "chapel_face_glass" if glass else "chapel_face"
    P = Piece(name, "chapel", 1800, ao=0.72, grad=(0.62, 1.02))
    P.add(box(1.52, 1.12, 3.58, 0.05).tf(loc=(0, -0.2, 1.79)), "crypt", STONE, tex=1.6)
    P.add(box(1.4, 0.42, 0.16, 0.02).tf(loc=(0, 0.08, 3.46)), "crypt", STONE_D, tex=1.3)
    for side in (-1, 1):
        P.add(box(0.22, 0.28, 3.05, 0.02).tf(loc=(side * 0.52, 0.1, 1.62)), "crypt", STONE_D, tex=1.2)
        P.add(box(0.3, 0.36, 0.16, 0.02).tf(loc=(side * 0.52, 0.12, 3.22)), "stone", STONE, tex=1.2)
    P.add(box(0.12, 0.16, 2.15, 0.02).tf(loc=(-0.32, 0.08, 1.45)), "crypt", STONE, tex=1.2)
    P.add(box(0.12, 0.16, 2.15, 0.02).tf(loc=(0.32, 0.08, 1.45)), "crypt", STONE, tex=1.2)
    P.add(box(0.46, 0.16, 0.12, 0.02).tf(loc=(-0.14, 0.08, 2.62), rot=(0, 0.62, 0)), "crypt", STONE, tex=1.1)
    P.add(box(0.46, 0.16, 0.12, 0.02).tf(loc=(0.14, 0.08, 2.62), rot=(0, -0.62, 0)), "crypt", STONE_D, tex=1.1)
    if glass:
        P.add(box(0.16, 0.04, 0.42, 0.0).tf(loc=(-0.12, 0.02, 1.15)), "cloth", CRIMSON, tex=1.0)
        P.add(box(0.16, 0.04, 0.42, 0.0).tf(loc=(0.1, 0.02, 1.7)), "cloth", AMBER, tex=1.0)
        P.add(box(0.16, 0.04, 0.42, 0.0).tf(loc=(-0.08, 0.02, 2.2)), "cloth", COBALT, tex=1.0)
        P.add(box(0.03, 0.03, 1.7, 0.0).tf(loc=(0, 0.04, 1.55)), "iron", SHADE, tex=1.0)
    else:
        P.add(box(0.36, 0.08, 1.15, 0.02).tf(loc=(0, 0.0, 1.35)), "rock", SHADE, tex=1.2)
    return P

@piece
def p_chapel_face():
    return wall_bay(False)

@piece
def p_chapel_face_b():
    P = wall_bay(False)
    P.name = "chapel_face_b"
    return P

@piece
def p_chapel_face_glass():
    return wall_bay(True)

@piece
def p_chapel_corner():
    P = Piece("chapel_corner", "chapel", 800, ao=0.72)
    P.add(box(1.52, 1.52, 3.58, 0.05).tf(loc=(0, 0, 1.79)), "crypt", STONE, tex=1.5)
    P.add(box(0.22, 0.16, 2.9, 0.02).tf(loc=(0.18, 0.68, 1.7)), "crypt", STONE_D, tex=1.2)
    P.add(box(0.16, 0.22, 2.6, 0.02).tf(loc=(0.68, 0.16, 1.55)), "crypt", SHADE, tex=1.2)
    return P

@piece
def p_chapel_cap():
    P = Piece("chapel_cap", "chapel", 200, ao=0.8)
    P.add(box(6.1, 6.1, 3.58, 0.04).tf(loc=(0, 0, 1.79)), "rock", "#282630", tex=1.8)
    return P

@piece
def p_chapel_pew():
    P = Piece("chapel_pew", "chapel", 500, ao=0.7)
    P.add(box(1.15, 0.36, 0.1, 0.02).tf(loc=(0, 0, 0.42), rot=(0.22, 0, 0)), "timber", WOOD, tex=1.3)
    P.add(box(1.05, 0.06, 0.34, 0.02).tf(loc=(0.05, -0.02, 0.62), rot=(0.22, 0, 0)), "timber", WOOD_D, tex=1.2)
    return P

@piece
def p_chapel_altar():
    P = Piece("chapel_altar", "chapel", 600, ao=0.7)
    P.add(box(1.15, 0.62, 0.42, 0.03).tf(loc=(0, 0, 0.28)), "crypt", STONE, tex=1.4)
    P.add(box(1.28, 0.72, 0.12, 0.02).tf(loc=(0, 0.02, 0.54)), "crypt", STONE_D, tex=1.3)
    P.add(box(0.46, 0.38, 0.1, 0.02).tf(loc=(0.34, 0.08, 0.62), rot=(0.35, 0.15, 0)), "rock", SHADE, tex=1.2)
    return P

@piece
def p_chapel_candelabra():
    P = Piece("chapel_candelabra", "chapel", 500, ao=0.65)
    P.add(box(0.36, 0.36, 0.08, 0.01).tf(loc=(0, 0, 0.06)), "iron", "#2a2c34", tex=1.1)
    P.add(box(0.06, 0.06, 1.28, 0.01).tf(loc=(0, 0, 0.72)), "iron", IRON, tex=1.1)
    for side in (-1, 0, 1):
        P.add(box(0.05, 0.05, 0.08, 0.0).tf(loc=(side * 0.16, 0, 1.52)), "cloth", AMBER, tex=1.0)
    return P

@piece
def p_chapel_cage():
    P = Piece("chapel_cage", "chapel", 1600, ao=0.68)
    P.add(box(2.6, 0.18, 0.16, 0.02).tf(loc=(0, 0, 6.15)), "timber", WOOD_D, tex=1.3)
    for x in (-0.42, 0.42):
        P.add(box(0.05, 0.05, 2.45, 0.0).tf(loc=(x, 0, 4.85)), "iron", "#2a2c34", tex=1.0)
    P.add(box(1.35, 1.15, 0.08, 0.01).tf(loc=(0, 0, 3.25)), "iron", IRON, tex=1.1)
    P.add(box(1.35, 1.15, 0.08, 0.01).tf(loc=(0, 0, 4.85)), "iron", IRON, tex=1.1)
    for x in (-0.58, -0.2, 0.2, 0.58):
        P.add(box(0.05, 0.05, 1.6, 0.0).tf(loc=(x, 0.52, 4.05)), "iron", IRON, tex=1.0)
        P.add(box(0.05, 0.05, 1.6, 0.0).tf(loc=(x, -0.52, 4.05)), "iron", "#2a2c34", tex=1.0)
    return P

@piece
def p_chapel_noose():
    P = Piece("chapel_noose", "chapel", 400, ao=0.7)
    P.add(box(0.12, 0.7, 0.1, 0.01).tf(loc=(0, -0.15, 4.55)), "timber", WOOD_D, tex=1.2)
    P.add(box(0.035, 0.035, 1.9, 0.0).tf(loc=(0, 0.12, 3.55)), "cloth", WOOD, tex=1.0)
    P.add(box(0.2, 0.16, 0.035, 0.0).tf(loc=(0, 0.12, 2.55)), "cloth", WOOD_D, tex=1.0)
    return P

@piece
def p_chapel_urn():
    P = Piece("chapel_urn", "chapel", 300, ao=0.72)
    P.add(box(0.42, 0.42, 0.28, 0.02).tf(loc=(0, 0, 0.16)), "crypt", STONE, tex=1.3)
    P.add(box(0.28, 0.28, 0.42, 0.02).tf(loc=(0, 0, 0.62)), "crypt", SHADE, tex=1.2)
    P.add(box(0.34, 0.34, 0.12, 0.02).tf(loc=(0, 0, 0.88)), "crypt", STONE, tex=1.2)
    return P

@piece
def p_chapel_debris():
    P = Piece("chapel_debris", "chapel", 250, ao=0.75)
    P.add(box(0.42, 0.28, 0.14, 0.02).tf(loc=(-0.1, 0, 0.1), rot=(0.2, 0.1, 0.2)), "crypt", STONE, tex=1.3)
    P.add(box(0.26, 0.18, 0.1, 0.02).tf(loc=(0.22, 0.12, 0.08), rot=(0.3, 0.2, -0.3)), "rock", SHADE, tex=1.2)
    return P
