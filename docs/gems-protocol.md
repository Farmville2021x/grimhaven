# Skill gems

Mira sells skill gems and support gems. The bar, the keys, and the messages the HUD uses are in `docs/skills-protocol.md`.

A gem is an item with `type: "gem"`. The shop builds it with `makeGemItem(def, kind)` in `server/gems.js`. A quest can grant the same shape: `gemId`, `itemId` of `gem_<id>`, `quality` starting at 0, and gem level 1.

Gems in the weapon you are holding change when you swap weapons. Gems in armour, helmet, gloves, boots, and the off-hand keep working. The skill still has to allow the weapon in your hand.

The socket panel in `client/skillbar.js` is only for trying gems before the inventory screen draws sockets. It is not the skill bar.
