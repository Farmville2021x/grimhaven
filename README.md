# Grimhaven

A small multiplayer game you play in a browser. One town, a graveyard, a road with bandits, and a crypt. You walk out of the gate, fight, and pick up what drops. A friend can open the same address and stand next to you.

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
| F | Talk to Bram, the quartermaster |
| E | Pick up the nearest loot (you will walk to it) |
| I | Open or close your pack. Click a weapon to hold it. You use one weapon at a time |
| Enter | Talk in chat. Enter again to send |
| M | Show or hide the map |
| P | Open the passive tree |
| H | How to play |

Talk to Bram before you leave. He can hand you other weapons. Open your pack and click one to hold it. Only that weapon is in your hand.

**Stone streets are safe.** Nobody can hurt you there, and you cannot start a fight there. One step south of the gate, the ground is not safe.

The five kinds of weapon:

- **Sword** — wide swings. Two rats standing together can both get hit.
- **Dual blades** — you have to stand close, and you swing much faster.
- **Bow** — an arrow. Stay back.
- **Magic** — a slow spell that bursts and hits anyone next to the target.
- **Necromancy** — calls a skeleton that fights for you. While it is on cooldown you throw bone bolts. Use the charm again to call another, up to the charm's limit.

If you die, you wake up in town. Your pack stays with you. An account keeps your level, class, tree, and pack. Without a database, that memory lasts only until the server stops.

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

Monsters now come in packs, and each one can be plain (white), magic (blue), or rare (yellow). The multipliers and the list of extra powers are in `data/affixes.json`. Pack size and the mix of white, blue, and yellow packs are in `data/packs.json`. Today's map is still one small wilderness, so the packs there are smaller than the 9-to-25 packs planned for later zones. A later zone sets `sizeProfile` to `full` and lists its own anchors.

The Crypt Warden is still a single boss. His spot is the only line in `data/spawns.json`.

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

### Change the town

Open `server/map.js`. It paints rectangles of tiles. **Any stone floor is safe.** Do not paint the wilderness with stone, or that wilderness becomes a safe zone. Walls, water, trees, and the well block walking. The south gate is the way out.

## What the folders are

| Folder or file | What it is |
| --- | --- |
| `data/` | Items, monsters, loot, spawns, Bram's lines, and the passive tree. Start here. |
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

On the title screen, create an account with a name and a password. The server stores the password as a scrambled hash. It never keeps the password itself.

To keep characters after a restart, the server needs a `DATABASE_URL`. Grimhaven uses a free [Neon](https://neon.tech) Postgres database for that. Do not use Render's free Postgres: it expires after 30 days and would delete every character.

1. Create a free Neon project and copy its connection string. It starts with `postgresql://`.
2. In the Render dashboard, open the Grimhaven service, then Environment.
3. Add a variable named `DATABASE_URL` and paste the Neon string.
4. Save. Render restarts the server. The game creates the tables by itself.

Until that variable is set, the game still runs. Accounts work, but a restart forgets them. The server log says so when it starts.

## What is not in this version

- There is no shop yet. Bone chips are still only proof something died. Tokens, crests, and ancient coins pay for respecs at Bram.
- There is one map.
- The art is drawn with colored squares in `client/render.js`, not with image files. There is nothing to license. The server uses three free libraries, [Express](https://github.com/expressjs/express), [ws](https://github.com/websockets/ws), and [pg](https://node-postgres.com/), all under the MIT license.

Sensible next steps, when you want them: a shop that spends bone chips, another map past the crypt, and real drawings dropped in beside the squares.
