# Grimhaven

A small multiplayer game you play in a browser. You start in Grimhaven. The south gate leads to the Graveyard, and from there the road continues through Act 1: bridges, a crypt, barrows, a drowned mill, and on to the Hanged Chapel. Each place is its own map. Walk onto a golden arch to go through. A friend can open the same address and stand next to you, if they are in the same place.

The picture is drawn by the browser, looking down at an angle, the way Diablo does. The **server** (a small program on your computer) decides where everyone is, who got hit, and what fell on the ground. That way one player cannot cheat by editing their browser. W walks up the screen. The mouse still aims in the world, and a left click still walks to the spot you clicked.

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
| WASD | Walk on the screen. W is away from you, S is toward you |
| Left click the ground | Walk there |
| Left click an enemy | Chase it and attack |
| Hold Space | Swing your weapon toward the mouse |
| Right click | Cast the skill bound to the mouse slot. If that slot is empty, swing instead |
| Q, R, T, G | Cast the skill bound to that key |
| F | Talk to Bram, or to Mira the vendor if you are next to her |
| E | Pick up the nearest loot (you will walk to it) |
| I | Open or close your pack. Click a weapon to hold it. You use one weapon at a time |
| Enter | Talk in chat. Enter again to send |
| M | Show or hide the map |
| Tab | Open a larger map overlay |
| + / - | Zoom the map |
| B | Open a Town Portal, or read that you are already in town |
| P | Open the passive tree |
| H | How to play |

You start with one weapon for the class you picked. Bram does not hand out the others. Mira, in the square, sells common and magic gear for gold, and she buys what you do not need. Open your pack and click a weapon to hold it. Only that weapon is in your hand.

**Stone streets are safe.** Nobody can hurt you there, and you cannot start a fight there. One step south of the gate, the ground is not safe.

From any outside place, **Town Portal** (the HUD button, or **B**) opens a portal where you stand and sends you to Grimhaven. A matching portal stays in town and at that spot. Click it to return to the same zone and coordinates. Casting again from another spot replaces the old portal. The map in the top-right follows the diagonal camera, so walking up the screen walks up the map.

The five kinds of weapon:

- **Sword** — wide swings. Two rats standing together can both get hit.
- **Dual blades** — you have to stand close, and you swing much faster.
- **Bow** — an arrow. Stay back.
- **Magic** — a slow spell that bursts and hits anyone next to the target.
- **Necromancy** — calls a skeleton that fights for you. While it is on cooldown you throw bone bolts. Use the charm again to call another, up to the charm's limit.

If you die, you wake at the last shrine you touched. If you have not found one, you wake in town. Your pack stays with you. An account can hold six characters. Each one keeps its own level, class, tree, pack, shrine, and the place it was standing. Without a database, that memory lasts only until the server stops.

After you log in, the book lists your characters. Create one, pick a class, and press Play. **Characters**, at the top of the screen, brings you back to that book without reloading the page. A class is where you start on the passive tree, and which weapon is in your hand when you arrive: Warrior, Reaver, Ranger, Mage, or Necromancer. The sentences for each class are in `data/classes.json`. Any weapon still works. The Warrior is stored as `knight`, so older characters still load.

![The character book, after two lives have been written](docs/screenshots/character-select.png)

![Choosing a class. The sentences and the starting weapon come from the data files](docs/screenshots/character-create.png)

![Ada and Ben in the town square with Bram](docs/screenshots/town.png)

![A bow in the graveyard. The rat is bleeding, and the road bandits are out in the dark](docs/screenshots/graveyard.png)

![The Crypt Warden in the crypt. Dodge the red circle](docs/screenshots/crypt-warden.png)

![Death keeps your pack and sends you back to town. The green bar is experience](docs/screenshots/you-fell.png)

Loot on the ground glows. Rarer finds throw a taller beam of light:

| Color | Rarity |
| --- | --- |
| White | Common |
| Blue | Magic |
| Yellow | Rare |
| Orange | Unique |

A **unique** drop throws a tall orange beam into the sky and writes a line in everyone's chat. The first time the Crypt Warden dies after you start the server, that kill also drops one unique item, so you can see the beam. Later kills use the chances in the loot file. A drop belongs to the killer for 8 seconds, then anyone can take it.

![A Crypt Warden kill. Orange beams are unique. Blue is magic, yellow is rare, white is common](docs/screenshots/loot.png)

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

To add a weapon, copy a whole `{ ... }` block, give it a new `id`, and put it in the list. `style` must be one of `sword`, `dual`, `bow`, `magic`, `necro`. Set `"veryRare": true` and `"rarity": "unique"` if a drop of this item should light the orange beam and announce itself. `rarity` is the color: `common`, `magic`, `rare`, or `unique`.

### Make a monster tougher, or add one

Open `data/enemies.json`. `hp` is health. `damage` is how hard it hits. Each spawned monster takes a `level` from its zone, and its `xp` is computed from that level and its tier (plain, magic, rare, or boss). A monster 15 or more levels below you gives no experience. `respawn` is how many seconds it stays dead. `kit` is how it fights: `charge`, `leap`, `kite`, `burrow`, and the other building blocks in `server/behaviors.js`.

Monsters now come in packs, and each one can be plain (white), magic (blue), or rare (yellow). The multipliers and the list of extra powers are in `data/affixes.json`. Pack size and the mix of white, blue, and yellow packs are in `data/packs.json`. Act 1 zones use the full pack size, 9 to 25 monsters. The zone list itself — names, levels, gates, and which monsters live there — is in `data/zones/`.

The Crypt Warden, Old Tom, and the Gallows Knight are bosses. Their spots are set on the zone, not in `data/spawns.json`.

Set `"enabled": false` on an affix to keep it in the file but stop it from being rolled.

`data/game.json` has `"difficulty": "normal"`. Cruel and Merciless are described in `data/packs.json` and are not turned on.

### Change what drops

Open `data/loot-tables.json`. Each monster family has a table.

- `always` drops on every kill. The warden's crest lives here. Bone chips do not drop.
- `currency` is an extra chance. `0.05` means 5 times in 100. `1` means every kill. A bandit token uses `chanceByRarity`, so a white bandit, a blue bandit, and a yellow bandit do not share one number.
- `_rarity` is the gear. `gearChance` is how often a kill drops gear. `gearCount` is how many pieces. `tiers` splits those pieces into white, blue, and yellow. They should add up to 100.
- A yellow monster is better than a blue one, and a blue one is better than a white one. The Crypt Warden has its own `rates` block and is the best.
- Each unique has its own `oneIn` number. `50000` means 1 drop in 50,000 kills of a white monster. Blue monsters multiply that chance by 5. Yellow monsters multiply it by 20. The warden does not use that multiplier. Its numbers are already per kill.
- Grave rats set `"noUniques": true`. They never drop a unique, even if you add one to their table by mistake.
- `"firstKillPity": true` on the warden means the first kill after a server start also drops one unique, so you can see the orange beam. Set it to `false` if you do not want that.

Nothing that drops is bound. After 8 seconds, anyone can pick it up.

A unique's special lines are on the item, in `data/items.json`, under `affixes`. `min` and `max` are the range. Each drop rolls a number inside that range, so two copies are not the same. `"active": true` means the game uses that number today (more damage, a faster swing, a wider burst, more skeletons). `"active": false` means the line is saved and shown, but it needs an ability or a slot the game does not have yet. The pack and the label on the ground say "Not active yet" for those lines.

### Change what Bram says

Open `data/dialogue.json`. `items` is the list of weapon ids he hands over once. `kit` is what he says that first time. `later` is every time after.

### Change the town or add a place

Open `server/map.js` for Grimhaven itself. It paints rectangles of tiles. **Any stone floor is safe.** Do not paint a wilderness with stone, or that wilderness becomes a safe zone. Walls, water, trees, and the well block walking. The south gate is a golden arch. Walk onto it and you arrive in the Graveyard.

The other places are described in `data/zones/act1.json` and drawn by `server/zoneMap.js`. A gate names the next zone and which entrance you arrive at. Outdoor places are 130 by 130 tiles. Dungeons are 100 by 100.

## What the folders are

| Folder or file | What it is |
| --- | --- |
| `data/` | Items, monsters, loot, zones, Bram's lines, and the passive tree. Start here. |
| `server/` | The rules: movement, hits, drops, chat. |
| `client/` | The page: picture, buttons, keys. |
| `shared/` | Numbers both sides agree on, such as walk speed and rarity colors. |
| `npm start` | Serves the page and runs the world together. One command. |

Walk speed and bag size live in `shared/balance.js`. The level cap is 100. Through level 40, life, damage, and experience use the original numbers. After that they rise more slowly. One passive point comes with each level from 2 to 100.

## See that it still works

```bash
npm test
```

That starts a tiny world, fights a rat, checks all five styles, and connects two pretend browsers.

## Saving a character

On the title screen, create an account with a name and a password. The server stores the password as a scrambled hash. It never keeps the password itself. Logging in opens the character book. An older account that had one character keeps that character as the first name in the book.

To keep characters after a restart, the server needs a `DATABASE_URL`. Grimhaven uses a free [Neon](https://neon.tech) Postgres database for that. Do not use Render's free Postgres: it expires after 30 days and would delete every character.

1. Create a free Neon project and copy its connection string. It starts with `postgresql://`.
2. In the Render dashboard, open the Grimhaven service, then Environment.
3. Add a variable named `DATABASE_URL` and paste the Neon string.
4. Save. Render restarts the server. The game creates the tables by itself.

Until that variable is set, the game still runs. Accounts work, but a restart forgets them. The server log says so when it starts.

The process listens on `PORT` (3000 if that variable is missing) and answers `GET /healthz`. A host that sleeps sends SIGTERM; Grimhaven saves whoever is still connected, then exits. The world in memory does not survive that sleep. Characters do, when `DATABASE_URL` is set.

If the link drops, both the browser and the desktop client say the server is waking up and try again for more than 30 seconds. Press **Retry** if it still cannot enter. After a successful sign-in, the same character walks back in. The password for that retry stays in memory for this visit only.

`docs/` (screenshots, about 43 MB) and `assets-src/` (about 8.5 MB) are not part of the running game. The server never sends them. They stay in the repository so this README can show pictures. If a host lets you omit folders from the upload, leave those two out. Players still get `client/`, `shared/`, `server/`, `data/`, and `node_modules`.

## What is not in this version

- Accounts are saved when `DATABASE_URL` points at a Postgres database. Without that, a restart forgets them. The server log says so when it starts.
- Mira's shop uses gold. Bandit tokens, warden crests, and ancient coins still pay Bram for respecs. Gold does not.
- Act 1 is ten places, each its own map, joined by golden arches. Later acts are not built yet. Waystones (a teleport between towns you have visited) are not in yet.
- People, monsters, graves, trees, and torches are free 3D models with painted colors and soft light. No black outlines. Names, licenses, and links are in `CREDITS.md`. The server uses [Express](https://github.com/expressjs/express), [ws](https://github.com/websockets/ws), and [pg](https://node-postgres.com/), and the picture uses [Three.js](https://github.com/mrdoob/three.js). All of those are under the MIT license.

Sensible next steps, when you want them: another map past the crypt, and real drawings dropped in beside the squares.
