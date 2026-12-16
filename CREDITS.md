# Credits

People, monsters, and places use free models and textures painted for this game. Character files from KayKit were cut down to the idle, walk, run, and attack clips, then packed with meshopt so the download stays smaller. Ground pictures were painted for Grimhaven and saved as small PNGs.

The Knight class, and a class named Warrior if that name arrives later, asks for `client/models/orc_warrior.glb`. That file is added by the orc warrior work. Until the file is here, both of those classes wear the painted plate knight instead.

| What you see | File | Author | License | Source |
| --- | --- | --- | --- | --- |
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

KayKit's library is CC0: https://kaylousberg.itch.io/kaykit-adventurers

The standing trees, gravestones, well, stall, sign, campfire, golden arches, and the birds are shapes made in `client/render.js`, with the painted pictures above on the surfaces that need them. That original geometry is released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

## Libraries

| Library | License | Source |
| --- | --- | --- |
| [Three.js](https://github.com/mrdoob/three.js) | MIT | https://github.com/mrdoob/three.js |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) | MIT | https://github.com/zeux/meshoptimizer |
| [Express](https://github.com/expressjs/express) | MIT | https://github.com/expressjs/express |
| [ws](https://github.com/websockets/ws) | MIT | https://github.com/websockets/ws |
