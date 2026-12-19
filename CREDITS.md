# Credits

People, monsters, and places use free models and textures painted for this game. Character files from KayKit were cut down to the idle, walk, run, and attack clips, then packed with meshopt so the download stays smaller. Ground pictures were painted for Grimhaven and saved as small PNGs.

The Knight class, and a class named Warrior if that name arrives later, asks for `client/models/orc_warrior.glb`. That file is added by the orc warrior work. Until the file is here, both of those classes wear the painted plate knight instead. The orc's sword, dual-dagger, bow, staff, and wand motion was retargeted from KayKit Character Animations. The orc, the armor, and the axe set were made for Grimhaven.

The Ranger asks for `client/models/ranger.glb`. The base body, face, and hair are from Quaternius's Universal Base Characters. The clips are the same KayKit Character Animations set as the orc Warrior, on that skeleton with human limb lengths. There is no helm.

The Reaver asks for `client/models/reaver_hooded.glb`, on the same skeleton as the orc warrior. Idle, walk, run, the sword set, the magic set, the necro set, Hit, and Death were retargeted from Quaternius's Universal Animation Library. The other combat and cast clips were retargeted from KayKit Character Animations. The mesh, the painted textures, the bow attacks, and the axe and dual-dagger clips were made for Grimhaven. Old Tom still wears `client/models/reaver.glb`.

The Necromancer asks for `client/models/necromancer.glb`. The human body, robes, swappable armor slots, bone shoulder armor, and grave charm wand are original Blender work made for Grimhaven; the 38 weapon-style animation clips are retargeted from KayKit Character Animations on the shared 25-bone skeleton.

The Mage asks for `client/models/mage.glb`. The figure, the robes, the weapons, and the hand-painted textures were made in Blender for Grimhaven. The clips are the same KayKit Character Animations set as the orc Warrior, on that skeleton.

Quartermaster Bram, Mira the Provisioner, Sister Maud, and Reeve Hollin are original figures modeled in Blender for Grimhaven. Nothing in those four files comes from another pack. `client/models/npc_bram.glb`, `client/models/npc_mira.glb`, `client/models/npc_maud.glb`, and `client/models/npc_hollin.glb` are released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

| What you see | File | Author | License | Source |
| --- | --- | --- | --- | --- |
| Knight and Warrior, whichever weapon they hold | `client/models/orc_warrior.glb` | Orc, armor, and axe made for Grimhaven in Blender. Sword, dual-dagger, bow, staff, and wand motion retargeted from KayKit Character Animations by Kay Lousberg | CC0 1.0 | `assets-src/orc_warrior/CREDITS.md` and https://kaylousberg.itch.io/kaykit-character-animations |
| Basic Shot, Split Shot, and Basic Bolt | `client/models/skill_clips_bowspell.meshopt.glb` | Made for Grimhaven. Key poses were sampled from the orc rig's Idle_bow, Attack_bow, Idle_magic, and Cast_magic clips, then re-posed and re-timed. Those clips were retargeted from KayKit Character Animations by Kay Lousberg | Grimhaven original work. Source motion is CC0 1.0 | https://kaylousberg.itch.io/kaykit-character-animations |
| Arrows, streak trails, the hit spark, the bolt, and the splash | `client/models/fx/fx_arrow.glb`, `client/models/fx/fx_basic_bolt.glb` | Made for Grimhaven. The glow, spark, swirl, streak, and ring pictures are painted into those files | Grimhaven original work. CC0 1.0 | this repository |
| All 23 unique items, including Wrathbrand, the Crowfeather Bow, The Warden's Lantern, the dual daggers, the bows, the staves, the charms, and the eight unique flasks. Each one has a model in the hand or on the hip, a model on the ground, and an inventory picture. | `client/models/uniques/`, `client/icons/uniques/` | Original hand-painted work made for Grimhaven in Blender | CC0 1.0 | Grimhaven original |
| Basic Swing, Heavy Cleave, Whirling Reap, Ram Charge, Rending Strike, Riposte, Dread Shout, Pyre Brand, and Judgment Leap on that same orc | `client/models/blade_skills_orc.glb` | Original motion made for Grimhaven. The first and last frame of each clip is the orc's Idle_sword or Idle_dual pose, and those idle poses were retargeted from KayKit Character Animations by Kay Lousberg | CC0 1.0 | `client/models/blade_skills.anim.json` and `assets-src/orc_warrior/CREDITS.md` |
| The slash, spark, dust, ground ring, impact crack, charge gust, bleed splatter, parry flash, shout wave, flame, and leap shockwave on those swings | `client/textures/fx_slash_trail.png`, `fx_spark.png`, `fx_dust_puff.png`, `fx_ground_ring.png`, `fx_impact_crack.png`, `fx_charge_gust.png`, `fx_bleed_splatter.png`, `fx_parry_flash.png`, `fx_shout_wave.png`, `fx_fire_flame.png`, `fx_leap_shockwave.png` | Original work made for Grimhaven | CC0 1.0 | Painted for the blade skills. No third-party or paid art. |
| Knight and Warrior, when the orc file is not here yet. The cape was recolored blue for this game. | `client/models/kaykit_knight.glb` | Kay Lousberg (KayKit), Knight from the Adventurers pack | CC0 1.0 | https://kaylousberg.itch.io/kaykit-adventurers and https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 |
| Quartermaster Bram in the town square | `client/models/npc_bram.glb` | Original 3D model made in Blender for Grimhaven | CC0 1.0 | Project original |
| Mira, Provisioner, in the town square | `client/models/npc_mira.glb` | Original 3D model made in Blender for Grimhaven | CC0 1.0 | Project original |
| Sister Maud, Chapel Sister, by the chapel | `client/models/npc_maud.glb` | Original 3D model made in Blender for Grimhaven | CC0 1.0 | Project original |
| Reeve Hollin, Magistrate, by the well | `client/models/npc_hollin.glb` | Original 3D model made in Blender for Grimhaven | CC0 1.0 | Project original |
| Bram, the quartermaster, when a townsperson does not have their own model yet | `client/models/bram.glb` | Original work made for Grimhaven | CC0 1.0 | `tools/build-painted.mjs` |
| Grave rats | `client/models/grave_rat.glb` | Original work made for Grimhaven | CC0 1.0 | `tools/build-painted.mjs` |
| Hounds and wolves | `client/models/hound.glb` | Original work made for Grimhaven | CC0 1.0 | `tools/build-painted.mjs` |
| Reaver | `client/models/reaver_hooded.glb` | Reaver mesh, hand-painted textures, bow attacks, and the Warrior-derived axe and dual-dagger clips are original Grimhaven work. Idle, walk, run, sword, magic, necro, Hit, and Death were retargeted onto Orc_Rig from the Universal Animation Library [Standard] by Quaternius. Secondary combat and cast clips were retargeted onto Orc_Rig from KayKit Character Animations by Kay Lousberg | CC0 1.0 | https://quaternius.com/packs/universalanimationlibrary.html and https://kaylousberg.itch.io/kaykit-character-animations |
| Old Tom | `client/models/reaver.glb` | Kay Lousberg (KayKit), Barbarian from the Adventurers pack | CC0 1.0 | https://kaylousberg.itch.io/kaykit-adventurers and https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 |
| Ranger | `client/models/ranger.glb` | Universal Base Characters [Standard] by Quaternius (base body, face, and hair). Animation clips from KayKit Character Animations by Kay Lousberg, the same set as the orc Warrior | CC0 1.0 | https://quaternius.com/packs/universalbasecharacters.html and https://kaylousberg.itch.io/kaykit-character-animations |
| Mage | `client/models/mage.glb` | Original model and hand-painted textures made in Blender for Grimhaven. Animation clips from KayKit Character Animations by Kay Lousberg, the same set as the orc Warrior | CC0 1.0 | Grimhaven original. Motion: https://kaylousberg.itch.io/kaykit-character-animations |
| Necromancer | `client/models/necromancer.glb` | Original Necromancer character, robes, swappable armor, and Grave Charm wand made for Grimhaven in Blender. Shared weapon-style animation clips retargeted from KayKit Character Animations by Kay Lousberg | CC0 1.0 | Grimhaven original and https://kaylousberg.itch.io/kaykit-character-animations |
| Road bandits and other living fighters | `client/models/bandit.glb` | Kay Lousberg (KayKit), Hooded Rogue | CC0 1.0 | https://kaylousberg.itch.io/kaykit-adventurers and https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 |
| Crypt Warden | `client/models/crypt_warden.glb` | Full Plate Medieval Knight mesh from Stuffin3D, published as CC0. The page says the mesh was made with AI tools and retouched in Blender. Fitted in Blender onto the KayKit Skeleton Warrior armature. Idle, Walking_A, Running_A, and 1H_Melee_Attack_Chop stay from Kay Lousberg | CC0 1.0, as published by the source. Source motion CC0 1.0 | https://www.stuffin3d.com/en/model/medieval-knight and https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0 |
| Enemy skeletons, and summoned archers or golems until they have their own model | `client/models/skeleton.glb` | Kay Lousberg (KayKit), Skeleton Minion | CC0 1.0 | https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0 |
| Summoned skeleton warriors | `client/models/skeleton_warrior.glb` | Original work made for Grimhaven | CC0 1.0 | Spawn, idle, walk, attack, and death, painted and rigged for this game |
| Call Skeleton, the ground breaking open | `client/models/fx_skeleton_spawn.glb`, `client/textures/fx_spawn_crack.png`, `client/textures/fx_spawn_burst_4x4.png`, `client/textures/fx_spawn_wisp.png` | Original work made for Grimhaven | CC0 1.0 | Crack, bone-chip sheet, and the green wisps |
| Bone Volley | `client/models/fx_bone_volley.glb`, `client/textures/fx_bone_trail.webp`, `client/textures/fx_necro_glow.webp`, `client/textures/fx_bone_impact_4x4.webp` | Original work made for Grimhaven | CC0 1.0 | Spinning bone shard, trail, glow, and the impact sheet. The png copies of those three pictures sit in the same folder |
| Calling a skeleton, and throwing Bone Volley | `client/models/necro_skill_clips.glb` | Original work made for Grimhaven | CC0 1.0 | `Skill_necro_call_skeleton` and `Skill_necro_bone_volley`, keyed on the orc's 25-bone rig. They start and end on Idle_necro |
| Town and crypt walls, outside Grimhaven | `client/models/wall.glb`, `client/models/wall_broken.glb` | Kay Lousberg (KayKit), Dungeon Remastered | CC0 1.0 | https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0 |
| Grimhaven town: houses, inn, chapel, south gate, stone wall, well, stalls, lanterns, torches, banner, sign, barrels, crates, and the trees and bushes in the square. One shared painted sheet covers every piece. | `client/models/env/*.glb` and `client/models/env/kit_atlas.jpg` | Original work made for Grimhaven | CC0 1.0 | `tools/art/` |
| Town style-test houses | `client/models/env/house_a.glb`, `house_b.glb` | Timber-Framed House by Ignacio Ruiz Salinas, tevy. Scaled, grounded, and packed for Grimhaven | CC0 1.0 | https://tevy.dev/models/timber-frame-house |
| Town style-test inn | `client/models/env/inn.glb` | Medieval Tavern by Ignacio Ruiz Salinas, tevy. Scaled, grounded, and packed for Grimhaven | CC0 1.0 | https://tevy.dev/models/medieval-tavern |
| Town style-test chapel | `client/models/env/chapel.glb` | Stone Chapel by Ignacio Ruiz Salinas, tevy. Scaled, grounded, and packed for Grimhaven | CC0 1.0 | https://tevy.dev/models/stone-chapel |
| Town style-test south gate | `client/models/env/town_gate.glb` | Castle Gatehouse by Ignacio Ruiz Salinas, tevy. Drawbridge removed, portcullis raised, scaled and packed for Grimhaven | CC0 1.0 | https://tevy.dev/models/gatehouse |
| Town style-test curtain wall | `client/models/env/town_wall.glb` | Castle Curtain Wall Straight by Ignacio Ruiz Salinas, tevy. Repeated into one town-length run and packed for Grimhaven | CC0 1.0 | https://tevy.dev/models/castle-curtain-wall-straight |
| Town style-test well, with a photo-scanned bucket beside it | `client/models/env/well.glb` | Village Well by Ignacio Ruiz Salinas, tevy. Wooden Bucket 01 by James Ray Cock, Poly Haven | CC0 1.0 | https://tevy.dev/models/village-well and https://polyhaven.com/a/wooden_bucket_01 |
| Town style-test market stalls | `client/models/env/market_stall.glb`, `market_stall_b.glb` | Cloth Merchant's Stall and Baker's Awning Stall by Ignacio Ruiz Salinas, tevy | CC0 1.0 | https://tevy.dev/models/cloth-merchants-stall and https://tevy.dev/models/bakers-awning-stall |
| Town style-test braziers | `client/models/env/town_brazier.glb`, `town_torch.glb` | Bronze Tripod Brazier by Ignacio Ruiz Salinas, tevy. Bowl and ember split off so the fire light does not shadow itself | CC0 1.0 | https://tevy.dev/models/bronze-tripod-brazier |
| Town style-test barrels | `client/models/env/town_barrel.glb` | Wine Barrel 01 by James Ray Cock, Poly Haven | CC0 1.0 | https://polyhaven.com/a/wine_barrel_01 |
| Town style-test crates | `client/models/env/town_crate.glb` | Wooden Crate 01 by James Ray Cock, Poly Haven | CC0 1.0 | https://polyhaven.com/a/wooden_crate_01 |
| Town style-test rocks | `client/models/env/town_rock_a.glb`, `town_rock_c.glb` | Rock 07 by Jenelle van Heerden, Poly Haven. Town only; other zones keep the older kit rocks | CC0 1.0 | https://polyhaven.com/a/rock_07 |
| Town style-test banner | `client/models/env/town_banner.glb` | Crimson Hanging Banner by Ignacio Ruiz Salinas, tevy, hung on a plain timber pole made for Grimhaven | CC0 1.0 | https://tevy.dev/models/crimson-hanging-banner |
| Town style-test notice board | `client/models/env/town_notice.glb` | Frontier Notice Board by Ignacio Ruiz Salinas, tevy | CC0 1.0 | https://tevy.dev/models/frontier-notice-board |
| Town style-test ground, stone, wood, cloth, and iron. Photo-scanned maps downscaled to 512. | `client/textures/town_cobble_*`, `town_mud_*`, `town_stone_*`, `town_oak_*`, `town_iron_*`, `town_linen_*`, `client/models/env/kit_atlas_town.jpg` | Poly Haven: rock_tile_floor, muddy_tracks, medieval_blocks_05, weathered_plank_siding, rusty_metal_02. ambientCG: Fabric030 | CC0 1.0 | https://polyhaven.com and https://ambientcg.com. Packed by `tools/art/photo_town.py` |
| Stone bridge on the North Road. Same painted sheet as the other kit pieces. | `client/models/env/bridge_stone.glb` | Original work made for Grimhaven | CC0 1.0 | `tools/art/bridge_stone.mjs` |
| Crypt bone niche, iron floor grate, and iron brazier. Same painted sheet as the other kit pieces. | `client/models/env/bone_niche.glb`, `iron_grate.glb`, `crypt_brazier.glb` | Original work made for Grimhaven | CC0 1.0 | `tools/art/crypt_props.mjs` |
| Crypt wall faces, corners, and the solid stone cap behind them. | `client/models/env/crypt_face.glb`, `crypt_face_b.glb`, `crypt_face_moss.glb`, `crypt_corner.glb`, `crypt_cap.glb`, `crypt_cap_b.glb`, `crypt_cap_c.glb` | Original work made for Grimhaven | CC0 1.0 | `tools/art/crypt_mass.mjs` |
| Torches, banners, barrels, chests, pillars, rubble, columns, crates, tables | `client/models/torch.glb` and the other dungeon prop files beside it | Kay Lousberg (KayKit), Dungeon Remastered | CC0 1.0 | https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0 |
| Gravestones, crooked fences, dead trees, the mausoleum, coffins, and candles | `client/models/grave_a.glb`, `grave_b.glb`, `gravestone.glb`, `fence.glb`, `fence_broken.glb`, `fence_pillar.glb`, `mausoleum.glb`, `tree_dead_small.glb`, `tree_dead_medium.glb`, `tree_dead_large.glb`, `coffin.glb`, `candles.glb`, `skull_candle.glb` | Kay Lousberg (KayKit), Halloween Bits | CC0 1.0 | https://kaylousberg.itch.io/halloween-bits and https://github.com/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0 |
| Cobbles, grass, dirt, mud, crypt brick, wood, moss, plus graveyard earth, cliff rock, and the crypt flagstone floor. Painted so the picture repeats without a grid. | `client/textures/cobble.png`, `grass.png`, `dirt.png`, `mud.png`, `crypt.png`, `wood.png`, `moss.png`, `graveyard_earth.png`, `cliff.png`, `crypt_floor.png` | Original work made for Grimhaven | CC0 1.0 | `tools/art/paint.py` |
| Heather on the Barrow Downs. Painted so the picture repeats without a grid or pebble dots. | `client/textures/moor.png` | Original work made for Grimhaven | CC0 1.0 | `tools/art/moor_ground.mjs` |
| Drowned Mill wall faces, corners, the solid cap behind them, rotting posts, broken gears, sacks, beams, and the collapsed wheel. | `client/models/env/mill_face.glb`, `mill_face_b.glb`, `mill_face_moss.glb`, `mill_corner.glb`, `mill_cap.glb`, `mill_cap_b.glb`, `mill_cap_c.glb`, `mill_post.glb`, `mill_gear.glb`, `mill_sack.glb`, `mill_beam.glb`, `mill_wheel_broken.glb` | Original work made for Grimhaven | CC0 1.0 | `tools/art/mill_pieces.mjs` |
| Dried riverbed and mill floor. Painted so the picture repeats without a grid or dot pattern. | `client/textures/mill_flood.png` | Original work made for Grimhaven | CC0 1.0 | `tools/art/mill_flood.mjs` |
| Gallows Road noose trees, crow, bramble, milestone, and earthen bank. Same painted sheet as the other kit pieces. | `client/models/env/gallows_tree.glb`, `gallows_tree_b.glb`, `crow.glb`, `bramble.glb`, `milestone.glb`, `earthen_bank.glb` | Original work made for Grimhaven | CC0 1.0 | `tools/art/gallows_pieces.mjs` |
| Moonlit gothic gate behind the account screen | `client/textures/login-backdrop.jpg` | Original Grimhaven UI art | CC0 1.0 | Painted for the sign-in screen |
| Sculpted antique-brass dragon frame around the account card | `client/textures/login-frame.png` | Original Grimhaven UI art | CC0 1.0 | Painted for the sign-in screen |
| Dragon frame around the life and mana orbs | `client/textures/dragon-orb-frame.png` | Original Grimhaven UI art | CC0 1.0 | Painted for this game |
| Flask tray and skill tray frame | `client/textures/hud-tray-frame.png` | Original Grimhaven UI art | CC0 1.0 | Painted for this game |
| Inventory window frame | `client/textures/inventory-frame.png` | Original Grimhaven UI art | CC0 1.0 | Painted for this game |
| Hammered iron behind the trays and the inventory | `client/textures/ui-dark-iron.png` | Original Grimhaven UI art | CC0 1.0 | Painted for this game |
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

Grimhaven's square, the graveyard, the north road, the Crypt of the Warden, the Barrow Downs, and the Drowned Mill use the original pieces above. The later zones still use KayKit walls and props. The gravestones, crooked fences, campfire, golden arches, the birds, and swords are shapes made in `client/render.js`, with the painted pictures above on the surfaces that need them. A summoned skeleton uses those shapes only when `skeleton_warrior.glb` has not loaded yet. That original geometry is released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

The inventory frame and the statue reliefs behind the paper doll are original drawings in `client/inventory.css` and `client/inventory.js`, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

The life globe, the mana globe, and the bottom trays are original drawings in `client/hud.js` and `client/hud.css`, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The sculpted dragon that frames both globes is `client/textures/dragon-orb-frame.png`. The flask and skill trays use `client/textures/hud-tray-frame.png`, the inventory window uses `client/textures/inventory-frame.png`, and the hammered iron behind them is `client/textures/ui-dark-iron.png`. All four are original Grimhaven UI art, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Flask and weapon pictures on those trays are the same game-icons.net silhouettes as the inventory.

The item pictures in the inventory (sword, armour, helm, gloves, boots, ring, amulet, shield, flask, coins, gems, and the rest) are silhouettes from [game-icons.net](https://game-icons.net), by Lorc and Delapouite, under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). They are stored in `client/inventory-icons.js`. The belt is an original drawing in that same file, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), because the licensed belt shrank into an unreadable mark.

Skill gems, support gems, and their flashes are drawn in the page (`client/skillbar.js` and `client/gemfx.js`). Those shapes are original and released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Basic Swing, Heavy Cleave, Whirling Reap, Ram Charge, Rending Strike, Riposte, Dread Shout, Pyre Brand, and Judgment Leap use the painted pictures listed above instead of those sparks.

The quest reward chest, its brass frame, the empty-slot mark, and the gem crystals are drawn with CSS and SVG in `client/quests.js`. That drawing is original and released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

The character book, the class cards, the class seals, and the torch glow behind them are original drawings in `client/charselect.css`, `client/charicons.js`, and `client/charstage.js`, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The graves, trees, and figures in that scene are the models already listed above.

The moonlit gate behind the account screen and the sculpted dragon frame around the sign-in card are original Grimhaven UI art in `client/textures/login-backdrop.jpg` and `client/textures/login-frame.png`, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

## Music

Grimhaven's score is original music written for this game and released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). `login` plays on the account screen and the character book. `town` plays in Grimhaven. `graveyard` plays through the Act 1 wilderness and dungeons until a place has its own piece. `boss` plays while you are fighting Crypt Warden, Old Tom the Gravedigger, or The Gallows Knight. Each piece is a seamless loop. The `.ogg` file is the one browsers play when they can, and the `.mp3` is there for Safari.

The instruments were rendered with the MuseScore_General SoundFont by S. Christian Collins (2018–2021), which is MIT License and CC0. That soundfont adapts FluidR3_GM by Frank Wen (MIT License), and its ensemble strings come from VSCO 2 Community Edition by Versilian Studios (CC0).

| What you hear | File | Author | License | Source |
| --- | --- | --- | --- | --- |
| Login and character select | `client/assets/music/login.ogg`, `client/assets/music/login.mp3` | Original composition created for Grimhaven | CC0 1.0 | Grimhaven original soundtrack |
| Grimhaven town | `client/assets/music/town.ogg`, `client/assets/music/town.mp3` | Original composition created for Grimhaven | CC0 1.0 | Grimhaven original soundtrack |
| Act 1 exploration. The Graveyard, and the other Act 1 outdoor and dungeon zones until they have their own music | `client/assets/music/graveyard.ogg`, `client/assets/music/graveyard.mp3` | Original composition created for Grimhaven | CC0 1.0 | Grimhaven original soundtrack |
| Boss fights. Crypt Warden, Old Tom the Gravedigger, and The Gallows Knight | `client/assets/music/boss.ogg`, `client/assets/music/boss.mp3` | Original composition created for Grimhaven | CC0 1.0 | Grimhaven original soundtrack |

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
