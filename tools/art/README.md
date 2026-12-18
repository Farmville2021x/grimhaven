# Act 1 art kit

These Python files rebuild the hand-painted town and Act 1 pieces in Blender. Nothing here is loaded by the game. The copies the game uses are `client/models/env/` (the `.glb` files and `kit_atlas.jpg` side by side) and `client/textures/`.

The scripts still write a fresh kit into `models/` and `textures/` next to their parent folder, the same way they did in the art drop. Copy the results into `client/models/env/` and `client/textures/` after a rebuild.

Scale is 1 metre = 21 game units. Models are Y-up, with the origin at the base centre. `kit_atlas.jpg` has to stay beside the `.glb` files, because each file points at that name.

The stone bridge on the North Road is the one piece built without Blender. `node tools/art/bridge_stone.mjs` writes `client/models/env/bridge_stone.glb` and paints it from the same sheet.

The crypt bone niche, iron grate, and brazier are built the same way. `node tools/art/crypt_props.mjs` writes those three files. `node tools/art/crypt_mass.mjs` writes the continuous wall faces and the stone cap. `crypt_floor.png` comes from `tools/art/paint.py`.

The Barrow Downs heather is `node tools/art/moor_ground.mjs`. It writes `client/textures/moor.png`.

The Drowned Mill walls, collapsed wheel, posts, gears, sacks, and beams are `node tools/art/mill_pieces.mjs`. The dried-bed picture is `node tools/art/mill_flood.mjs`, which writes `client/textures/mill_flood.png`. The rubble pile is the kit piece `mill_wheel_broken.glb`.

Gallows Road's leaning noose trees, perched crow, dead bramble, cracked milestone, and the long mossy banks are `node tools/art/gallows_pieces.mjs`. The same pieces are described for Blender in `tools/art/pieces_gallows.py`. Both paint from `kit_atlas.jpg`.

Pilgrim's Rest's crumbled wall, broken gate, collapsed shrine, dying fire, and grave marker are `node tools/art/pilgrim_pieces.mjs`. The same pieces are described for Blender in `tools/art/pieces_pilgrim.py`. Both paint from `kit_atlas.jpg`.

Gibbet Fields' hanging cages, burnt barn, dead hedgerow thickets, tumbled field wall, and earthen ditch banks are `node tools/art/gibbet_pieces.mjs`. The same pieces are described for Blender in `tools/art/pieces_gibbet.py`. Both paint from `kit_atlas.jpg`.

The Hanged Chapel's gothic wall bays, broken stained glass, solid cap, pews, altar, candelabra, hanging cage, rafter nooses, urns, and debris are `node tools/art/chapel_pieces.mjs`. The same pieces are described for Blender in `tools/art/pieces_chapel.py`. Both paint from `kit_atlas.jpg`. Faces and caps share one height, the same way the crypt and the mill do.

The Crypt Warden, Old Tom, and the Gallows Knight are original rigged figures. `blender --background --python tools/art/bosses/build.py -- all` sculpts them, bakes the painted sheet, and writes meshopt glbs to `client/models/`. The game plays `Idle`, `Walking_A`, `Running_A`, and the attack clip already named on that boss's rig.
