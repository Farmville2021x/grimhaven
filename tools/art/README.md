# Act 1 art kit

These Python files rebuild the hand-painted town and Act 1 pieces in Blender. Nothing here is loaded by the game. The copies the game uses are `client/models/env/` (the `.glb` files and `kit_atlas.jpg` side by side) and `client/textures/`.

The scripts still write a fresh kit into `models/` and `textures/` next to their parent folder, the same way they did in the art drop. Copy the results into `client/models/env/` and `client/textures/` after a rebuild.

Scale is 1 metre = 21 game units. Models are Y-up, with the origin at the base centre. `kit_atlas.jpg` has to stay beside the `.glb` files, because each file points at that name.

The stone bridge on the North Road is the one piece built without Blender. `node tools/art/bridge_stone.mjs` writes `client/models/env/bridge_stone.glb` and paints it from the same sheet.

The crypt bone niche, iron grate, and brazier are built the same way. `node tools/art/crypt_props.mjs` writes those three files. `node tools/art/crypt_mass.mjs` writes the continuous wall faces and the stone cap. `crypt_floor.png` comes from `tools/art/paint.py`.

The Barrow Downs heather is `node tools/art/moor_ground.mjs`. It writes `client/textures/moor.png`.

The Drowned Mill walls, collapsed wheel, posts, gears, sacks, and beams are `node tools/art/mill_pieces.mjs`. The dried-bed picture is `node tools/art/mill_flood.mjs`, which writes `client/textures/mill_flood.png`. The rubble pile is the kit piece `mill_wheel_broken.glb`.

Gallows Road's leaning noose trees, perched crow, dead bramble, cracked milestone, and mossy bank are `node tools/art/gallows_pieces.mjs`. The same pieces are described for Blender in `tools/art/pieces_gallows.py`. Both paint from `kit_atlas.jpg`.

The town style test rebuilds the square's own buildings with compact PBR maps. `python3 tools/art/gritty_pbr.py` writes the maps. `blender --background --python tools/art/gritty_town.py` writes the town-only `.glb` files. Shared props keep the old kit and pick up `kit_atlas_town.jpg` only while the town is drawn.

The town style test now uses photo-scanned CC0 maps. `python3 tools/art/photo_town.py` rebuilds the 512 town textures and atlas from the source maps in `/tmp/ph`.

Town buildings and props now come from CC0 models, not the box kit. Unpack the tevy files with `node tools/art/unpack_cc0_town.mjs`, normalize them with `blender --background --python tools/art/cc0_town.py`, then pack with `node tools/art/pack_cc0_town.mjs`. Other zones still use the older kit pieces.

The Graveyard uses the same CC0 path. `python3 tools/art/photo_grave.py` writes the 512 ground maps. Unpack with `node tools/art/unpack_cc0_grave.mjs`, normalize with `blender --background --python tools/art/cc0_grave.py`, then pack with `node tools/art/pack_cc0_grave.mjs`. The browser and Godot remap the old graveyard kit names onto those `gy_*.glb` files while the zone is drawn.

The Crypt Warden keeps the KayKit armature and clips. The plate mesh is the CC0 Stuffin3D knight, scaled and weighted onto that skeleton.
