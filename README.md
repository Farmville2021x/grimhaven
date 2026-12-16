# Grimhaven

A small multiplayer game you play in a browser. You start in Grimhaven. The south gate leads to the Graveyard, and from there the road continues through Act 1: bridges, a crypt, barrows, a drowned mill, and on to the Hanged Chapel. Each place is its own map. Walk onto a golden arch to go through. A friend can open the same address and stand next to you, if they are in the same place.

The picture is drawn by the browser. The **server** (a small program on your computer) decides where everyone is, who got hit, and what fell on the ground. That way one player cannot cheat by editing their browser.

![The Grimhaven title screen](docs/screenshots/login.png)

## Play

You need [Node.js](https://nodejs.org) — the LTS button on that page is the right one. After it installs, open a terminal in this folder.

The first time only:

```bash
npm install
```

Every time you want to play:

```bash
npm start
```

The terminal prints an address, usually `http://localhost:3000`. Open it. Type a name. To play with yourself, open that same address in a second browser tab.

To stop the game, click the terminal and press Ctrl+C.

If it says the port is already in use:

```bash
PORT=3001 npm start
```

Then open `http://localhost:3001`.

### A friend on the same Wi-Fi

You run `npm start`. They do not install anything. They open `http://YOUR-ADDRESS:3000` in their browser.

- Mac: System Settings → Network, and look for the IP address (it looks like `192.168.1.20`).
- Windows: open Command Prompt and run `ipconfig`. Use the IPv4 address.
- Linux: run `ip addr` and use the address that is not `127.0.0.1`.

Both of you have to be on the same network. This copy of the project does not publish a public link on the internet by itself. To leave it running for other people, use a computer that stays on, run `npm start` there, and open port 3000.

## How to play

| What you do | What happens |
| --- | --- |
| WASD | Walk |
| Left click the ground | Walk there |
| Left click an enemy | Chase it and attack |
| Hold right click, or hold Space | Attack toward the mouse |
| 1 2 3 4 5 | Sword, two blades, bow, magic, necromancy |
| F | Talk to Bram, the quartermaster |
| E | Pick up the nearest loot (you will walk to it) |
| I | Open or close your pack. Click a weapon to equip it |
| Enter | Talk in chat. Enter again to send |
| M | Show or hide the map |
| H | How to play |

Talk to Bram before you leave. He hands you the other four ways to fight.

**Stone streets are safe.** Nobody can hurt you there, and you cannot start a fight there. One step south of the gate, the ground is not safe.

The five styles:

- **Sword** — wide swings. Two rats standing together can both get hit.
- **Dual blades** — you have to stand close, and you swing much faster.
- **Bow** — an arrow. Stay back.
- **Magic** — a slow spell that bursts and hits anyone next to the target.
- **Necromancy** — calls a skeleton that fights for you. While it is on cooldown you throw bone bolts. Press the key again to call another, up to the charm's limit.

If you die, you wake up in town. Your pack stays with you. Nothing is written to disk: when you stop the server, levels and items are gone.

![Ada and Ben in town, with the training weapons in the pack](docs/screenshots/town-and-pack.png)

![A bow in the graveyard. Rats are on the left, bandits on the road](docs/screenshots/graveyard.png)

![The Crypt Warden's health bar. Dodge the red circle](docs/screenshots/crypt-warden.png)

![Death keeps your pack and sends you back to town. The green bar is experience](docs/screenshots/you-fell.png)

Loot on the ground is colored:

| Color | Rarity |
| --- | --- |
| Gray | Common |
| Green | Uncommon |
| Blue | Rare |
| Purple | Epic |
| Gold | Legendary, the very rare tier |

A **very rare** drop throws a gold beam into the sky and writes a line in everyone's chat. The first time the Crypt Warden dies after you start the server, that kill also drops one very rare item, so you can see the beam. Later kills use the chances in the loot file. A drop belongs to the killer for 8 seconds, then anyone can take it.

![Ben sees Ada's chat message](docs/screenshots/chat.png)

## Change the game

You edit text files. You do not need to learn the rest of the code. After you change a file in `data/` or `server/`, stop the server (Ctrl+C) and run `npm start` again. After you change a file in `client/`, just refresh the browser.

If the server refuses to start, read the note it prints. It names the file and the id that is wrong.

### Make a weapon stronger

Open `data/items.json`. Find `"id": "rusty_sword"`. `damage` is how hard it hits. `cooldown` is the pause between swings, in seconds. A smaller cooldown is faster. `range` is how far it reaches, in pixels (a floor tile is 32 pixels).

```json
"damage": 13,
"cooldown": 0.46,
"range": 50
```

Save the file and restart the server. New fighters get this sword automatically. That id is set in `data/game.json` as `starterWeapon`.

To add a weapon, copy a whole `{ ... }` block, give it a new `id`, and put it in the list. `style` must be one of `sword`, `dual`, `bow`, `magic`, `necro`. Set `"veryRare": true` if a drop of this item should light the gold beam and announce itself. `rarity` is only the color: `common`, `uncommon`, `rare`, `epic`, or `legendary`.

### Make a monster tougher, or add one

Open `data/enemies.json`. `hp` is health. `damage` is how hard it hits. `xp` is the experience for the killing blow. `respawn` is how many seconds it stays dead. `kit` is how it fights: `charge`, `leap`, `kite`, `burrow`, and the other building blocks in `server/behaviors.js`.

Monsters now come in packs, and each one can be plain (white), magic (blue), or rare (yellow). The multipliers and the list of extra powers are in `data/affixes.json`. Pack size and the mix of white, blue, and yellow packs are in `data/packs.json`. Act 1 zones use the full pack size, 9 to 25 monsters. The zone list itself — names, levels, gates, and which monsters live there — is in `data/zones/`.

The Crypt Warden, Old Tom, and the Gallows Knight are bosses. Their spots are set on the zone, not in `data/spawns.json`.

Set `"enabled": false` on an affix to keep it in the file but stop it from being rolled.

`data/game.json` has `"difficulty": "normal"`. Cruel and Merciless are described in `data/packs.json` and are not turned on.

### Change what drops

Open `data/loot-tables.json`. Each monster family has a table.

- `always` drops on every kill.
- `rolls` is how many extra tries.
- `weight` is the chance next to the other lines. Higher means more often. `"itemId": null` means that try drops nothing.
- `"firstKillPity": true` on the warden means the first kill after a server start also drops one item marked `veryRare`. Set it to `false` if you do not want that.
- `_rarity` is the bonus for white, blue, and yellow monsters. `extraRolls` adds tries. `rareWeightBonus` makes rare, epic, and legendary items (the blue, purple, and gold item colors) more likely. These are placeholder numbers for the Loot agent.

Very rare is chosen on the **item**, in `data/items.json`, not in the loot table. When a monster dies, the roll is also told that monster's rarity and how many affixes it had.

### Change what Bram says

Open `data/dialogue.json`. `items` is the list of weapon ids he hands over once. `kit` is what he says that first time. `later` is every time after.

### Change the town or add a place

Open `server/map.js` for Grimhaven itself. It paints rectangles of tiles. **Any stone floor is safe.** Do not paint a wilderness with stone, or that wilderness becomes a safe zone. Walls, water, trees, and the well block walking. The south gate is a golden arch. Walk onto it and you arrive in the Graveyard.

The other places are described in `data/zones/act1.json` and drawn by `server/zoneMap.js`. A gate names the next zone and which entrance you arrive at. Outdoor places are 130 by 130 tiles. Dungeons are 100 by 100.

## What the folders are

| Folder or file | What it is |
| --- | --- |
| `data/` | Items, monsters, loot, zones, and Bram's lines. Start here. |
| `server/` | The rules: movement, hits, drops, chat. |
| `client/` | The page: picture, buttons, keys. |
| `shared/` | Numbers both sides agree on, such as walk speed and rarity colors. |
| `npm start` | Serves the page and runs the world together. One command. |

Walk speed and bag size live in `shared/balance.js`. Experience needed for the next level is there too.

## See that it still works

```bash
npm test
```

That starts a tiny world, fights a rat, checks all five styles, and connects two pretend browsers.

## What is not in this version

- Characters are not saved. Restarting the server resets everyone.
- There is no shop yet. Bone chips, tokens, and crests are for a later version.
- Act 1 is ten places, each its own map, joined by golden arches. Later acts are not built yet. Waystones (a teleport between towns you have visited) are not in yet.
- The art is drawn with colored squares in `client/render.js`, not with image files. There is nothing to license. The server uses two free libraries, [Express](https://github.com/expressjs/express) and [ws](https://github.com/websockets/ws), both under the MIT license.

Sensible next steps, when you want them: save characters between sessions, a shop that spends the materials, another map past the crypt, and real drawings dropped in beside the squares.
