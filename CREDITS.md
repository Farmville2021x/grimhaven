# Credits

The people, monsters, and places use free 3D models and photographs. Textures were saved at 1024 pixels or smaller. Models were packed with meshopt compression so the download stays small. That resizing and packing is the change made to these files for this game.

| What you see | File | Author | License | Source |
| --- | --- | --- | --- | --- |
| Your fighter, and the road bandits | `client/models/knight.glb` | Patch, made with anymove (the mesh and the motion were generated with AI) | CC0 1.0 | https://patch.gg/create/toolbox/assets/anymove:knight and https://github.com/patch-gg/anymove |
| Bram, the quartermaster | `client/models/wanderer.glb` | Scenario (AI image-to-3D, Meta SAM 3D). Title by Patch | CC BY 4.0 | https://huggingface.co/datasets/scenario-labs/3d-collection/blob/55b4c002b4c1529fc48da3dff98516c3069bfa3f/assets/scenario_asset_jER3Z8V2Thktj7ZozLV81Nex/output.glb |
| Crypt Warden | `client/models/ogre.glb` | Patch, made with anymove (the mesh and the motion were generated with AI) | CC0 1.0 | https://patch.gg/create/toolbox/assets/anymove:ogre and https://github.com/patch-gg/anymove |
| Grave rats | `client/models/rat.glb` | Sean Buckley, Poly Haven | CC0 1.0 | https://polyhaven.com/a/street_rat |
| Crypt statue | `client/models/statue.glb` | Benny Weimer, Poly Haven | CC0 1.0 | https://polyhaven.com/a/gothic_statue |
| Torches | `client/models/lantern.glb` | James Ray Cock, Poly Haven | CC0 1.0 | https://polyhaven.com/a/wooden_lantern_01 |
| Fallen logs, and the bark on standing trees | `client/models/log.glb` | Jenelle van Heerden and Rico Cilliers, Poly Haven | CC0 1.0 | https://polyhaven.com/a/dead_tree_trunk_02 |
| Grass | `client/textures/forest_ground_04.jpg` | Rob Tuytel and Rico Cilliers, Poly Haven | CC0 1.0 | https://polyhaven.com/a/forest_ground_04 |
| Mud | `client/textures/brown_mud_03.jpg` | Rob Tuytel, Poly Haven | CC0 1.0 | https://polyhaven.com/a/brown_mud_03 |
| Dirt paths | `client/textures/stony_dirt_path.jpg` | eye-candy.xyz, Poly Haven | CC0 1.0 | https://polyhaven.com/a/stony_dirt_path |
| Town cobbles | `client/textures/cobblestone_floor_03.jpg` | Rob Tuytel, Poly Haven | CC0 1.0 | https://polyhaven.com/a/cobblestone_floor_03 |
| Stone walls | `client/textures/stone_wall.jpg` | Charlotte Baglioni and Dario Barresi, Poly Haven | CC0 1.0 | https://polyhaven.com/a/stone_wall |
| Crypt brick | `client/textures/castle_brick_07.jpg` | Rob Tuytel, Poly Haven | CC0 1.0 | https://polyhaven.com/a/castle_brick_07 |
| Wood | `client/textures/wood_planks.jpg` | Amal Kumar, Poly Haven | CC0 1.0 | https://polyhaven.com/a/wood_planks |
| Moss | `client/textures/mossy_brick.jpg` | Amal Kumar, Poly Haven | CC0 1.0 | https://polyhaven.com/a/mossy_brick |

The standing trees, gravestones, well, stall, banner, sign, campfire, swords, and summoned skeletons are shapes made in `client/render.js`, with the photographs above on the surfaces that need them. That original geometry is released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

The inventory frame and the statue reliefs behind the paper doll are original drawings in `client/inventory.css` and `client/inventory.js`, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

The life globe, the mana globe, the stone figures, and the bottom bar are original hand-painted drawings in `client/hud.js` and `client/hud.css`, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Flask and weapon pictures on that bar are the same game-icons.net silhouettes as the inventory.

The item pictures in the inventory (sword, armour, helm, gloves, boots, ring, amulet, shield, flask, coins, gems, and the rest) are silhouettes from [game-icons.net](https://game-icons.net), by Lorc and Delapouite, under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). They are stored in `client/inventory-icons.js`. The belt is an original drawing in that same file, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), because the licensed belt shrank into an unreadable mark.

Skill gems, support gems, and their flashes are drawn in the page (`client/skillbar.js` and `client/gemfx.js`). Those shapes are original and released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

Poly Haven's library is CC0: https://polyhaven.com/license

The quest reward chest, its brass frame, the empty-slot mark, and the gem crystals are drawn with CSS and SVG in `client/quests.js`. That drawing is original and released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

## Type

| What you see | File | Author | License | Source |
| --- | --- | --- | --- | --- |
| Reward window titles | `client/fonts/Cinzel-wght.ttf` | Natanael Gama and the Cinzel Project Authors | SIL Open Font License 1.1 | https://github.com/NDISCOVER/Cinzel |

The license text is in `client/fonts/OFL.txt`.

## Libraries

| Library | License | Source |
| --- | --- | --- |
| [Three.js](https://github.com/mrdoob/three.js) | MIT | https://github.com/mrdoob/three.js |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) | MIT | https://github.com/zeux/meshoptimizer |
| [Express](https://github.com/expressjs/express) | MIT | https://github.com/expressjs/express |
| [ws](https://github.com/websockets/ws) | MIT | https://github.com/websockets/ws |
