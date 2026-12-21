# Skill bar

The HUD reads `you.skillBar`. Keys **1** to **5** drink flasks. The skill slots are **Q**, **R**, **T**, **G**, and the **right mouse button** (slot 4, key `RMB`). **Space** stays the weapon's basic attack. If the right-mouse slot is empty, right-click still swings the weapon. Once a skill gem is bound there, holding or clicking the right mouse button casts that gem at the cursor.

The temporary bar’s root element is `#gem-skillbar`. The globe HUD hides that node and draws the slots itself, including a mouse slot labeled RMB. Click a slot to choose a socketed skill gem. That click sends `setSkillSlot`. Socketing a skill gem into gear you are wearing fills the first empty slot, including the mouse slot when the keys are full. Taking that gem out of worn gear clears the slot. `client/skillbar.js` exports `renderSkillBar` for the hidden bar.

## Player snapshot

`you.skillBar` is always five entries, slots 0 to 4. A save from before the mouse slot has four entries. Loading it keeps those four and leaves slot 4 empty.

```json
{
  "slot": 0,
  "key": "Q",
  "gemId": "heavy_cleave",
  "name": "Heavy Cleave",
  "icon": "gems/heavy_cleave",
  "tags": ["Attack", "Melee", "Strike", "Area", "Physical"],
  "manaCost": 8,
  "cooldownMs": 1150,
  "cooldownRemainingMs": 0,
  "gemLevel": 1,
  "supports": [{ "gemId": "ember_touch", "name": "Ember Touch" }],
  "usable": true,
  "reason": null
}
```

| Field | Meaning |
| --- | --- |
| `slot` | 0, 1, 2, 3, or 4. |
| `key` | `Q`, `R`, `T`, `G`, or `RMB`, in that order. |
| `gemId` | The skill gem id, such as `heavy_cleave`. `null` when the slot is empty. |
| `name` | The name to show, or `null`. |
| `icon` | `gems/<gemId>` when a skill is socketed, for example `gems/heavy_cleave`. The HUD loads `client/icons/gems/<gemId>.svg` and has its own fallback, so this branch does not ship the pictures. `null` when the slot is empty. |
| `tags` | The skill's tags. Empty when the slot is empty. |
| `manaCost` | Mana for one cast after the linked supports multiply it. |
| `cooldownMs` | Full cooldown, in milliseconds. |
| `cooldownRemainingMs` | Time left before it can be cast again. |
| `gemLevel` | The gem's level. `0` when the slot is empty. |
| `supports` | Linked supports that actually apply. Each is `{ gemId, name }`. A support that does not match the skill's tags is left out. |
| `usable` | True when the server would accept a cast right now, ignoring the town rule. |
| `reason` | `null` when the slot is empty or usable. Otherwise `weapon`, `mana`, or `cooldown`. |

An empty slot is `{ slot, key, gemId: null, name: null, icon: null, tags: [], manaCost: 0, cooldownMs: 0, cooldownRemainingMs: 0, gemLevel: 0, supports: [], usable: false, reason: null }`.

The four chosen gem item ids are saved with the character. The snapshot above is rebuilt every update.

## Messages the browser sends

| Message | Meaning |
| --- | --- |
| `{ "type": "castSkill", "slot": 0, "x": 120, "y": 80, "angle": 0.3 }` | Cast that slot toward the world point `x`, `y`, facing `angle` in radians (0 looks east). The server checks the weapon, the mana, and the cooldown. If `angle` is missing, the server keeps the player's current facing. |
| `{ "type": "setSkillSlot", "slot": 0, "gemItemId": "<uid>" }` | Put that socketed skill gem on the slot. `gemItemId` is the gem item's `uid`. `null` clears the slot. |

`socketGem` and `unsocketGem` are unchanged. They are in `docs/items-protocol.md`.

## What other players see

A cast sends a `skill` event. It carries `id` and `casterId` (both the player who cast) and `gemId` (the skill, such as `basic_shot` or `heavy_cleave`). Shots from that cast include `gemId` and `ownerId` on the projectile snapshot. A hit or explosion from one of those shots repeats `gemId`, and also carries `casterId`, `id`, and the shot `angle`. Older clients ignore the new fields. A plain weapon shot still has no `gemId`.

Arrow Rain is a ground skill. The cast sends a `skill` event at the archer, with `x2`, `y2`, `radius`, and `delay` for the target patch, and a `mark` event at that patch with the same `gemId`, `casterId`, `radius`, and `delay`. After the delay the landing sends another `skill` event at the patch, with `radius` and `delay` 0.

Pitch Arrow splashes where it lands. The explosion carries `gemId`, `casterId`, `radius` (splash 30), and `burnGround` (4). A `burn` event at that same point repeats the position, radius, duration, and `gemId` so the pitch pool can stay lit for the burn window. Later burn ticks send `skill` events with `radius` and `burnGround`; those ticks do not replay the draw.

Rime Ring is a nova around the caster. The `skill` event carries the caster position, `radius` 74, `id`, `casterId`, and `gemId`. The matching `explosion` repeats those fields.

Wyrmgall Arrow is a poison shot. The hit carries `gemId`, `casterId`, and the shot `angle` so the venom splash can land where the arrow struck.

Ricochet Shot flies as one arrow. Each bounce sends a `skill` event with `fx` `chain`, the hit point in `x`/`y`, and the next foe in `x2`/`y2`. Those bounce events do not replay the draw.

Storm Chain is a wand skill. The opening `skill` event carries `fx` `chain` from the caster to the first foe. Later jumps repeat that event from one foe to the next. The jumps do not replay the cast.

Falling Star is a ground skill. The cast sends a `skill` event at the caster, with `x2`, `y2`, `delay` 1, and `fx` `meteor`, and a `mark` event at the target patch with `radius` 52. After the delay the landing sends another `skill` event at the patch, with `radius` and `delay` 0. The landing does not replay the cast.

Veil Step is a blink. The `skill` event carries the arrival in `x`/`y`, the departure in `x2`/`y2`, `radius` 36 for the smoke, and `fx` `step`.

Scorching Beam is a wand barrage. The opening `skill` event carries `fx` `beam`. Later ticks repeat that event with the beam end in `x2`/`y2`. Those ticks do not replay the cast.
