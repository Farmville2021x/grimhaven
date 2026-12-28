# Grimhaven on your computer

This is the desktop version of Grimhaven. It talks to the same game the browser uses, so your account and your characters are the same ones. You do not need to learn Godot to play it.

The pictures, the music, and the zone notes stay in the original folders. A small copy step brings them into this folder when you want to run Godot yourself. Those copies are not stored a second time in git.

## Download a build and double-click it

You need a GitHub login that can see this repository.

1. Open the rolling release: [Latest Grimhaven desktop build](https://github.com/Farmville2021x/grimhaven/releases/tag/latest).
2. Download **GrimhavenLauncher.exe**.
3. Double-click **GrimhavenLauncher.exe**.

Keep that launcher wherever you like, including the Desktop. It installs the game under `%LocalAppData%\Grimhaven\game\` and writes `%LocalAppData%\Grimhaven\launcher.log` if something goes wrong. On later launches it checks GitHub and downloads only what changed: usually a few MB of **Grimhaven.pck** files, and **Grimhaven.exe** only when the Godot engine itself changes. Full downloads use parallel Range requests and the smaller `.zst` payloads. Press **PLAY** after the launcher says it is ready. If GitHub is unreachable and a local install already exists, **PLAY** still works. The login screen shows the short build hash in a corner, such as `Build b9b38ba`.

You can still download a zip from **Actions → Godot desktop build** if you want the Linux or Mac export from a specific run. Windows builds now ship **Grimhaven.exe** (the engine) next to **Grimhaven.pck** (the game). Keep those two files together if you copy a build by hand.

Linux and Mac builds are attached to the same run when those exports succeed. On Linux, mark `Grimhaven.x86_64` as executable and run it. On a Mac, unzip `Grimhaven.zip` and open the app. macOS may say the app is from an unidentified developer; that is because this playtest build is not signed.

The game opens already pointed at `https://grimhaven.noconfig.online`. Type the account name and password you use in the browser. **Enter** logs in. **Create account** makes a new one. The book lists your saved characters. Pick a class, write a name, and press Play.

To try a server running on the same computer, change the server box to:

```
http://localhost:3000
```

Start that server from the repository folder with `npm start` before you press Enter.

## What you can do in this build

- Log in and create any of the five classes. Each one is shown with their real model: the orc Warrior, the hooded Reaver, the Ranger, the Mage, and the Necromancer.
- Walk the Act 1 zones. The server moves you through a golden arch. Town, the graveyard, the road, the crypt, and the later Act 1 places all load from the live map.
- Click the ground to walk. WASD walks the way the screen faces. Click an enemy to chase and strike. You keep walking while you swing or cast. Attack speed still comes from the weapon, gems, and gear.
- The skill row is **1 2 3 4 5**. Those are the same five skills as **Q, R, T, G**, and the right mouse button. Left click walks, or attacks if you click a foe. Space holds the basic attack. **E** picks up loot. **F** talks. **F1–F5** drink flasks. **B** opens a Town Portal. **M** hides the map, **Tab** enlarges it, and **+** / **-** zoom it.
- Life, mana, and experience sit in the corners. Every living enemy shows a small life bar over its head. Damage numbers rise off a hit. Loot is a colored beam: white, blue, yellow, or orange.
- The mouse wheel zooms the camera. The default view is pulled back so a pack of monsters and the ground around them fit on screen. A tiny FPS readout sits in the top-right corner. **F8** expands it to draw calls and object counts.
- Music follows the place. The login book, the town, the wilds, and a boss fight each loop their own track. The slider at the top right is the volume.
- **I** opens the pack and the paper doll. The panel matches the browser inventory: painted dragon frame, tall weapon columns, flask row, and a 12 by 5 bag. Every item shows its painted icon, rarity border, stack count, and sockets. Empty slots keep a faint watermark. Unique items show their painted pictures. Drag gear around the bag, onto the paper doll, or off it again. Drag a gem onto a socket, or right-click a filled socket to pull it out. Click and right-click shortcuts still equip, unequip, and drink a flask. Hold Alt to enlarge the sockets.
- Unique weapons sit in the hands. Duskwhisper and Widowmakers use both hands. Unique flasks hang on the hip. Unique drops keep the orange beam and show the real model on an amber ring.
- **P** opens the passive tree. Drag to pan, wheel to zoom toward the cursor, and use Center or Fit All to frame the disk. Click a linked point to spend. Refund and reset are free through level 10.
- Talk to Mira to buy and sell. Talk to Bram for the tree. **Gems** sockets skill and support gems and binds them to the skill bar.
- Blade, bow, spell, and necro skills play their clips and a short 3D flash. You can keep moving through a swing or a normal skill.

## Run it from Godot instead

Install [Godot 4.4](https://godotengine.org/download) (4.3 also opens the project) and [Node.js](https://nodejs.org). In the repository folder, run this once:

```bash
node godot/sync-assets.mjs
```

That copies `client/models`, `client/models/uniques`, `client/icons`, `client/icons/uniques`, `client/textures`, `client/assets/music`, `client/assets/sfx`, `client/fonts`, and `data/` into `godot/assets/`. The copy step also unpacks the Meshopt models, and the unique models that store pictures as WebP, so Godot can read them. The originals in `client/` are not changed. Run `npm install` once before the first copy so that unpacker is present. Then open `godot/project.godot` in Godot and press Play.

If you add or replace a model or a music file, run that same command again before you play.

## Check that the scripts still parse

From `godot/`, after the copy step:

```bash
godot --headless --import --quit
godot --headless --path . --check-only --script res://scripts/self_check.gd
godot --headless --path . --script res://scripts/self_check.gd
godot --headless --path . res://scenes/playtest_check.tscn
godot --headless --path . --quit
godot --headless --path . res://scenes/playtest_check.tscn
```

The self-check prints `GRIMHAVEN_GODOT_OK` when the connection address, the walk directions, the facing yaw, the grounded run pace, the attack and skill packets, the HUD mouse filters, walking through a swing, the music choice, the pack, the item icons, the unique items, the passive tree, Mira's shop, the gem bench, the skill flashes, the class models, remapped skill-clip tracks, the equipped-weapon meshes, the camera distance, the enemy life bars, the health ping, the gothic theme, the Windows updater helpers, and the batched world drawing match the live game. The playtest scene prints `GRIMHAVEN_PLAYTEST_OK` when the HUD, paperdoll, bag hover tooltips, and cursor pickup stay in place. The browser game's own check is still `npm test` in the repository folder. This desktop project does not change that.
