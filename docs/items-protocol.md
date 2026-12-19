# Item messages

This is the contract between the server and the browser. The Graphics agent draws the paper doll from it. The Gems agent owns what a gem does. This file only says how items are shaped and which messages move them.

Gold is the shop money. Bandit tokens, warden crests, and ancient coins are not shop money. Bram still takes those for the passive tree.

## Item instance

Every item the server sends looks like this:

| Field | Meaning |
| --- | --- |
| `uid` | This one copy. Use it in messages. |
| `baseId` | The id from the data files, such as `rusty_sword` or `rusted_cuirass`. |
| `name` | The name to show. Magic and rare names include the affix names. |
| `rarity` | `common`, `magic`, `rare`, or `unique`. |
| `itemLevel` | 1 to 100. Affix ranges and socket caps use it. |
| `w`, `h` | How many pack cells it covers. The pack is 12 wide and 5 tall. |
| `qty` | How many are stacked. Gear is always 1. |
| `hands` | `2` means the weapon needs both hands. Anything else is one hand. |
| `type` | `gem` when the Gems agent marks it as a gem. Absent on normal gear. |
| `affixes` | Rolled lines. Each one is `{ id, kind, stat, value, text, active }`. `kind` is `prefix`, `suffix`, or `unique`. Magic items have 1 or 2 lines. Rare items have 4 to 8. Uniques copy their rolled unique lines here as well as in `rolls`. `active: false` means the line is saved and shown, but the game does not use it yet. |
| `rolls` | Present on uniques. The older unique-roll list. The same numbers are also in `affixes`. |
| `sockets` | `{ gem: null }` or `{ gem: <item instance> }` for each hole. Empty when the base cannot have sockets. |
| `links` | Groups of socket indexes that are linked, such as `[[0,1,2],[3,4]]`. A socket that is alone is left out. |
| `charges`, `maxCharges` | On a flask only. How many sips are left, and how many it holds when full. A sip spends some charges. Kills put charges back. |
| `visual` | Optional. Present only when that item has its own picture or 3D model. Absent on every other item. |

## Unique pictures

`visual` is optional. When it is missing, the pack keeps the old silhouette, a drop keeps the spinning gem, and a character keeps the weapon mesh built into the model.

| Field | Meaning |
| --- | --- |
| `icon` | Picture in the pack, on the paper doll, and on the weapon button. A path under the icons folder, such as `uniques/wrathbrand.png`. |
| `equipped` | Model worn in the hand, or on the hip for a flask. A path under the models folder. A weapon hides the built-in weapon mesh. A flask does not. |
| `equippedLeft` | Second model for a pair of daggers. Duskwhisper and Widowmakers set this. It goes in the left hand. |
| `drop` | Model on the ground, in place of the spinning gem. The coloured beam and the name stay. |
| `hand` | `right` or `left`. Which hand holds `equipped`. A flask leaves this out. |
| `socket` | `pelvis` for a flask. The client parents the flask to `pelvis`, or to `hips` on a KayKit body. The hip offset is already in the model. |
| `glow` | Name of the material that pulses. |
| `draw` | Name of a shape key. The client copies it from the character while that weapon's clips are playing. The Crowfeather Bow, Nightpiercer, and Plaguewood Longbow set this. |

The same object is copied onto the item in `equipment` and `inventory`, and onto a ground drop. Each other player also gets it as `visual` for the weapon they are holding. `offHandVisual` is sent when the off-hand item has one. `flaskVisual` is the first unique flask on the belt, `flask1` through `flask5`. Only that one flask is drawn on the hip, so several unique flasks do not stack in the same place. The Warden's Lantern carries an equipped model so the off-hand can show it later. It still cannot be equipped, because it has no off-hand slot.

Paths in `data/items.json` are relative (`uniques/wrathbrand.png`). The client turns them into `/icons/...` and `/models/...`.

Belts, amulets, rings, and flasks have no sockets. Two-handed weapons and body armour can have up to 6. One-handed weapons, off-hands, helmets, gloves, and boots can have up to 4. The item level lowers that cap. The count is at least 2 when the item can have sockets at all. Act 1 vendor stock never has a link longer than 4 sockets.

## What the server sends

On the player (`you` in the state message):

- `equipment` — one entry for each slot. The value is an item instance, or `null`.
- `inventory` — a list of `{ item, x, y }`. `x` and `y` are the top-left cell. The pack is 12 by 5. Older fields `uid`, `itemId`, `qty`, and `rolls` are copied onto each entry so the current pack still draws.
- `vendor` — `null` unless you are standing next to a vendor. Then it is `{ id, name, title, act, gold, offers, sell }`. Each offer is `{ offerId, price, item }`. Each sell row is `{ uid, name, qty, rarity, price }`.
- `bulwark` and `bulwarkMax` — the shield layer over life. A flask that grants Bulwark adds to these while the sip lasts.
- `mana` and `maxMana` — the mana pool. Staves and charms spend it. Swords, blades, and bows do not. Mana did not exist before flasks.
- `flasks` — five rows, `flask1` through `flask5`. Each row is `{ slot, name, charges, maxCharges, readyIn, active }`. `readyIn` is the cooldown still left, in seconds. `active` is how long the current sip still lasts. Empty slots have `maxCharges` 0.

Slot ids, in order: `mainHand`, `offHand`, `helmet`, `body`, `gloves`, `boots`, `belt`, `amulet`, `ring1`, `ring2`, `flask1`, `flask2`, `flask3`, `flask4`, `flask5`.

A weapon with `hands: 2` cannot be equipped while the off-hand is full, and an off-hand cannot be equipped while that weapon is held. Off-hand style bonuses (quiver speed, phylactery minion life) count only while the matching weapon is held. The defence on the off-hand always counts.

Armour trims a hit: `Armour / (Armour + 10 × hit)`, never more than 75%. Evasion can avoid a hit: `Evasion / (Evasion + 600)`, never more than 50%. Bulwark is hit before life. It refills 20% of its size each second after you have not been hit for 4 seconds. A flask can add Armour, Evasion, Bulwark, faster Bulwark recharge, or less damage taken, but only while its sip is still going.

Flasks are reusable. Each tier, from Small to Divine, has its own heal, charge pool, sip cost, and cooldown. A kill adds that flask's `chargesOnKill` back, up to `maxCharges`. Magic flasks roll at most one prefix and one suffix. A line with `active: false` is shown with the words "Not active yet" and does not change the fight. Unique flasks roll each number inside its min and max, the same way unique weapons do. Their heal follows the tier for the flask's item level, so a stronger monster's copy restores more. Nothing on a flask is bound.

Keys 1, 2, 3, 4, and 5 drink `flask1` through `flask5`. Walking is WASD, the basic attack is Space, skill gems are Q, R, T, G, and the right mouse button, loot is E, talk is F, the bag is I, and the passive tree is P.

## Messages the browser sends

`from` and `item` are item `uid`s.

| Message | What it does |
| --- | --- |
| `{ "type": "equip", "from": "<uid>", "slot": "body" }` | Move a pack item into that slot. If the slot was full, the old item goes back to the pack. |
| `{ "type": "unequip", "slot": "body", "x": 0, "y": 0 }` | Move that slot back to the pack at `x`, `y`. If the cells are taken, nothing changes. |
| `{ "type": "moveItem", "from": "<uid>", "x": 2, "y": 1 }` | Move a pack item. Empty cells must fit. If the destination overlaps exactly one other pack item and both items fit in each other's places, they swap. |
| `{ "type": "vendorBuy", "offerId": "<id>" }` | Buy that offer if you are next to the vendor and have the gold. |
| `{ "type": "vendorSell", "uid": "<uid>" }` | Sell a pack item for a quarter of its shop price. Tokens, crests, ancient coins, and gold cannot be sold. |
| `{ "type": "socketGem", "from": "<gem uid>", "item": "<host uid>", "socketIndex": 0 }` | Move a pack item with `type: "gem"` into an empty socket. The host can be in the pack or equipped. |
| `{ "type": "unsocketGem", "item": "<host uid>", "socketIndex": 0, "x": 1, "y": 1 }` | Move that gem back to the pack at `x`, `y`. |
| `{ "type": "useFlask", "slot": "flask1" }` | Drink that flask. Keys 1 to 5 send `flask1` to `flask5`. A sip spends charges, then the flask restores life, mana, or both over a few seconds. Magic lines (Armour, Evasion, Bulwark, and the rest) last only while that sip is still working. The flask cannot be drunk again until its short cooldown ends, and it cannot be drunk with too few charges. |

The old pack still sends `{ "type": "equip", "uid": "<uid>" }` with no slot. The server treats that as equipping the item into its normal slot.

Talking to a vendor (the F key, next to them) sends a chat line and an event `{ "kind": "vendor", "open": true }`. Stock is per player. It is rolled again when the player leaves town and comes back. Standing still in town does not reroll it. Act 1 sells common and magic only. Act 2 also sells low-level rares (item level 20 or less).

## Gems

Socketed gems cast from the skill bar. The bar shape and the `castSkill` and `setSkillSlot` messages are in `docs/skills-protocol.md`. `getLinkedGems(item, socketIndex)` in `server/sockets.js` returns the gem instances that share a link with that socket, including the gem in the socket. A socket with no link is a group of one. This server only checks `type: "gem"` when it moves a gem in or out.

Mira's shop can also sell gems. The stock entry lives in `data/vendors.json`, on the vendor, in `stock`:

```json
{ "type": "gem", "count": 4 }
```

`count` is how many gem offers to add. Act 1 Mira has 4. The offers are rolled again with the rest of her stock, when the player leaves town and comes back. Dying in town does not roll them again.

The shop reads two files. If a file is missing, empty, or not valid JSON, that file is skipped and the game still starts.

| File | `gemKind` | What it is |
| --- | --- | --- |
| `data/gems.json` | `skill` | Active skill gems |
| `data/supports.json` | `support` | Support gems |

Each file is either a top-level array, or an object whose keys are the gem ids. Both shapes are fine:

```json
[{ "id": "fireball", "name": "Fireball", "requiredLevel": 1, "price": 12 }]
```

```json
{ "fireball": { "name": "Fireball", "requiredLevel": 1, "price": 12 } }
```

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | Yes | The gem id. On an object file, the key is the id when the object itself has none. |
| `name` | Yes | The name in the shop. |
| `requiredLevel` | Yes, a number | Hidden when this is above the buyer's level. |
| `price` | Yes, a number | Gold to buy. A missing price skips that gem. Selling pays a quarter of this, at least 1 gold. |
| `w`, `h` | No | Pack size. Both default to 1. |

A gem for sale, and the copy in the pack after you buy it, has these fields:

| Field | Meaning |
| --- | --- |
| `type` | Always `"gem"`, so `{ "type": "socketGem" }` can put it in a socket. |
| `gemId` | The id from the data file. |
| `gemKind` | `"skill"` or `"support"`. |
| `name` | The name to show. |
| `w`, `h` | Pack size. |
| `requiredLevel` | The level the gem asked for. |
| `price` | The gold Mira charged. Sell-back is a quarter of this. |

If `server/gems.js` exists and exports `makeGemItem(def, kind)`, the shop calls that instead of building the item itself. `def` is `{ id, name, requiredLevel, price, w, h }`. `kind` is `"skill"` or `"support"`. The function should return the item. The shop still fills in a `uid` and `type: "gem"` when those are missing, and the offer price stays `def.price`.
