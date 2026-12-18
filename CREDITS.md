# Credits

People, monsters, and places use free models and textures painted for this game. Character files from KayKit were cut down to the idle, walk, run, and attack clips, then packed with meshopt so the download stays smaller. Ground pictures were painted for Grimhaven and saved as small PNGs.

The Knight class, and a class named Warrior if that name arrives later, asks for `client/models/orc_warrior.glb`. That file is added by the orc warrior work. Until the file is here, both of those classes wear the painted plate knight instead. The orc's sword, dual-dagger, bow, staff, and wand motion was retargeted from KayKit Character Animations. The orc, the armor, and the axe set were made for Grimhaven.

| What you see | File | Author | License | Source |
| --- | --- | --- | --- | --- |
| Knight and Warrior, whichever weapon they hold | `client/models/orc_warrior.glb` | Orc, armor, and axe made for Grimhaven in Blender. Sword, dual-dagger, bow, staff, and wand motion retargeted from KayKit Character Animations by Kay Lousberg | CC0 1.0 | `assets-src/orc_warrior/CREDITS.md` and https://kaylousberg.itch.io/kaykit-character-animations |
| Basic Swing, Heavy Cleave, Whirling Reap, Ram Charge, Rending Strike, and Riposte on that same orc | `client/models/blade_skills_orc.glb` | Original motion made for Grimhaven. The first and last frame of each clip is the orc's Idle_sword or Idle_dual pose, and those idle poses were retargeted from KayKit Character Animations by Kay Lousberg | CC0 1.0 | `client/models/blade_skills.anim.json` and `assets-src/orc_warrior/CREDITS.md` |
| The slash, spark, dust, ground ring, impact crack, charge gust, bleed splatter, and parry flash on those swings | `client/textures/fx_slash_trail.png`, `fx_spark.png`, `fx_dust_puff.png`, `fx_ground_ring.png`, `fx_impact_crack.png`, `fx_charge_gust.png`, `fx_bleed_splatter.png`, `fx_parry_flash.png` | Original work made for Grimhaven | CC0 1.0 | Painted for the blade skills. No third-party or paid art. |
| Knight and Warrior, when the orc file is not here yet. The cape was recolored blue for this game. | `client/models/kaykit_knight.glb` | Kay Lousberg (KayKit), Knight from the Adventurers pack | CC0 1.0 | https://kaylousberg.itch.io/kaykit-adventurers and https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 |
| Bram, the quartermaster | `client/models/bram.glb` | Original work made for Grimhaven | CC0 1.0 | `tools/build-painted.mjs` |
| Grave rats | `client/models/grave_rat.glb` | Original work made for Grimhaven | CC0 1.0 | `tools/build-painted.mjs` |
| Hounds and wolves | `client/models/hound.glb` | Original work made for Grimhaven | CC0 1.0 | `tools/build-painted.mjs` |
| Reaver | `client/models/reaver.glb` | Kay Lousberg (KayKit), Barbarian from the Adventurers pack | CC0 1.0 | https://kaylousberg.itch.io/kaykit-adventurers and https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 |
| Ranger | `client/models/ranger.glb` | Kay Lousberg (KayKit), Rogue from the Adventurers pack | CC0 1.0 | https://kaylousberg.itch.io/kaykit-adventurers and https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 |
| Mage | `client/models/mage.glb` | Kay Lousberg (KayKit), Mage from the Adventurers pack | CC0 1.0 | https://kaylousberg.itch.io/kaykit-adventurers and https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 |
| Necromancer | `client/models/necromancer.glb` | Kay Lousberg (KayKit), Skeleton Mage | CC0 1.0 | https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0 |
| Road bandits and other living fighters | `client/models/bandit.glb` | Kay Lousberg (KayKit), Hooded Rogue | CC0 1.0 | https://kaylousberg.itch.io/kaykit-adventurers and https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 |
| Crypt Warden | `client/models/crypt_warden.glb` | Kay Lousberg (KayKit), Skeleton Warrior | CC0 1.0 | https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0 |
| Skeletons, including the ones you summon | `client/models/skeleton.glb` | Kay Lousberg (KayKit), Skeleton Minion | CC0 1.0 | https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0 |
| Town and crypt walls | `client/models/wall.glb`, `client/models/wall_broken.glb` | Kay Lousberg (KayKit), Dungeon Remastered | CC0 1.0 | https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0 |
| Torches, banners, barrels, chests, pillars, rubble, columns, crates, tables | `client/models/torch.glb` and the other dungeon prop files beside it | Kay Lousberg (KayKit), Dungeon Remastered | CC0 1.0 | https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0 |
| Gravestones, crooked fences, dead trees, the mausoleum, coffins, and candles | `client/models/grave_a.glb`, `grave_b.glb`, `gravestone.glb`, `fence.glb`, `fence_broken.glb`, `fence_pillar.glb`, `mausoleum.glb`, `tree_dead_small.glb`, `tree_dead_medium.glb`, `tree_dead_large.glb`, `coffin.glb`, `candles.glb`, `skull_candle.glb` | Kay Lousberg (KayKit), Halloween Bits | CC0 1.0 | https://kaylousberg.itch.io/halloween-bits and https://github.com/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0 |
| Cobbles, grass, dirt, crypt brick, wood, moss. Painted so a cobble is about a quarter of a person's height, and the picture repeats without a grid. | `client/textures/cobble.png`, `grass.png`, `dirt.png`, `crypt.png`, `wood.png`, `moss.png` | Original work made for Grimhaven | CC0 1.0 | `tools/paint-ground.mjs` |
| Other classes and the road bandits, in the earlier build | `client/models/knight.glb` | Patch, made with anymove (the mesh and the motion were generated with AI) | CC0 1.0 | https://patch.gg/create/toolbox/assets/anymove:knight and https://github.com/patch-gg/anymove |
| Bram, in the earlier build | `client/models/wanderer.glb` | Scenario (AI image-to-3D, Meta SAM 3D). Title by Patch | CC BY 4.0 | https://huggingface.co/datasets/scenario-labs/3d-collection/blob/55b4c002b4c1529fc48da3dff98516c3069bfa3f/assets/scenario_asset_jER3Z8V2Thktj7ZozLV81Nex/output.glb |
| Crypt Warden, in the earlier build | `client/models/ogre.glb` | Patch, made with anymove (the mesh and the motion were generated with AI) | CC0 1.0 | https://patch.gg/create/toolbox/assets/anymove:ogre and https://github.com/patch-gg/anymove |
| Grave rats, in the earlier build | `client/models/rat.glb` | Sean Buckley, Poly Haven | CC0 1.0 | https://polyhaven.com/a/street_rat |
| Crypt statue | `client/models/statue.glb` | Benny Weimer, Poly Haven | CC0 1.0 | https://polyhaven.com/a/gothic_statue |
| Torches, in the earlier build | `client/models/lantern.glb` | James Ray Cock, Poly Haven | CC0 1.0 | https://polyhaven.com/a/wooden_lantern_01 |
| Fallen logs, and the bark on standing trees | `client/models/log.glb` | Jenelle van Heerden and Rico Cilliers, Poly Haven | CC0 1.0 | https://polyhaven.com/a/dead_tree_trunk_02 |
| Grass, in the earlier build | `client/textures/forest_ground_04.jpg` | Rob Tuytel and Rico Cilliers, Poly Haven | CC0 1.0 | https://polyhaven.com/a/forest_ground_04 |
| Mud, in the earlier build | `client/textures/brown_mud_03.jpg` | Rob Tuytel, Poly Haven | CC0 1.0 | https://polyhaven.com/a/brown_mud_03 |
| Dirt paths, in the earlier build | `client/textures/stony_dirt_path.jpg` | eye-candy.xyz, Poly Haven | CC0 1.0 | https://polyhaven.com/a/stony_dirt_path |
| Town cobbles, in the earlier build | `client/textures/cobblestone_floor_03.jpg` | Rob Tuytel, Poly Haven | CC0 1.0 | https://polyhaven.com/a/cobblestone_floor_03 |
| Stone walls, in the earlier build | `client/textures/stone_wall.jpg` | Charlotte Baglioni and Dario Barresi, Poly Haven | CC0 1.0 | https://polyhaven.com/a/stone_wall |
| Crypt brick, in the earlier build | `client/textures/castle_brick_07.jpg` | Rob Tuytel, Poly Haven | CC0 1.0 | https://polyhaven.com/a/castle_brick_07 |
| Wood, in the earlier build | `client/textures/wood_planks.jpg` | Amal Kumar, Poly Haven | CC0 1.0 | https://polyhaven.com/a/wood_planks |
| Moss, in the earlier build | `client/textures/mossy_brick.jpg` | Amal Kumar, Poly Haven | CC0 1.0 | https://polyhaven.com/a/mossy_brick |

KayKit's library is CC0: https://kaylousberg.itch.io/kaykit-adventurers

Poly Haven's library is CC0: https://polyhaven.com/license

The standing trees, gravestones, well, stall, banner, sign, campfire, golden arches, the birds, swords, and summoned skeletons are shapes made in `client/render.js`, with the painted pictures above on the surfaces that need them. That original geometry is released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

The inventory frame and the statue reliefs behind the paper doll are original drawings in `client/inventory.css` and `client/inventory.js`, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

The life globe, the mana globe, the stone figures, and the bottom bar are original hand-painted drawings in `client/hud.js` and `client/hud.css`, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Flask and weapon pictures on that bar are the same game-icons.net silhouettes as the inventory.

The item pictures in the inventory (sword, armour, helm, gloves, boots, ring, amulet, shield, flask, coins, gems, and the rest) are silhouettes from [game-icons.net](https://game-icons.net), by Lorc and Delapouite, under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). They are stored in `client/inventory-icons.js`. The belt is an original drawing in that same file, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), because the licensed belt shrank into an unreadable mark.

Skill gems, support gems, and their flashes are drawn in the page (`client/skillbar.js` and `client/gemfx.js`). Those shapes are original and released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Basic Swing, Heavy Cleave, Whirling Reap, Ram Charge, Rending Strike, and Riposte use the painted pictures listed above instead of those sparks.

The quest reward chest, its brass frame, the empty-slot mark, and the gem crystals are drawn with CSS and SVG in `client/quests.js`. That drawing is original and released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

The character book, the class cards, the class seals, and the torch glow behind them are original drawings in `client/charselect.css`, `client/charicons.js`, and `client/charstage.js`, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The graves, trees, and figures in that scene are the models already listed above.

## Type

| What you see | File | Author | License | Source |
| --- | --- | --- | --- | --- |
| Reward window titles, and the titles on the character book | `client/fonts/Cinzel-wght.ttf` | Natanael Gama and the Cinzel Project Authors | SIL Open Font License 1.1 | https://github.com/NDISCOVER/Cinzel |
| Character book and create screen body text | `client/fonts/SourceSerif4-Regular.woff2`, `client/fonts/SourceSerif4-Semibold.woff2` | Frank Grießhammer, Source Serif 4 | SIL Open Font License 1.1. Reserved Font Name: Source. | https://github.com/adobe-fonts/source-serif |

The Cinzel license text is in `client/fonts/OFL.txt`. The Source Serif 4 license text is in `client/fonts/SourceSerif4-OFL.txt`.

## Libraries

| Library | License | Source |
| --- | --- | --- |
| [Three.js](https://github.com/mrdoob/three.js) | MIT | https://github.com/mrdoob/three.js |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) | MIT | https://github.com/zeux/meshoptimizer |
| [Express](https://github.com/expressjs/express) | MIT | https://github.com/expressjs/express |
| [ws](https://github.com/websockets/ws) | MIT | https://github.com/websockets/ws |
