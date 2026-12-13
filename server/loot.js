// Turns a loot table into a list of item ids.
// rng is a function that returns a number from 0 up to (but not including) 1.
//
// When a monster dies, the world passes:
//   options.monsterRarity  "common", "magic", or "rare" (the monster, not the item)
//   options.affixCount     how many affixes that monster had
//   options.rarityBonus    the matching row from data/loot-tables.json "_rarity"
// extraRolls is added to the table's rolls. rareWeightBonus multiplies the weight
// of item rarities rare, epic, and legendary (and anything marked veryRare).
// The Grimhaven Loot agent should tune "_rarity" and can branch on monsterRarity
// and affixCount in this function. Nothing else in the drop code needs to change.

import { RARITIES } from "../shared/codex.js";

export function rollLoot(table, itemsById, rng, options = {}) {
  if (!table) return [];
  const out = [];
  const monsterRarity = options.monsterRarity || "common";
  const affixCount = options.affixCount || 0;
  const bonus = options.rarityBonus || (options.rarityTables && options.rarityTables[monsterRarity]) || null;
  // affixCount is part of the hook above. Loot can weight it later; it is unused on purpose today.
  void affixCount;

  for (const row of table.always || []) {
    if (!row.itemId) continue;
    out.push({ itemId: row.itemId, qty: rollQty(rng, row.min, row.max) });
  }

  const entries = table.entries || [];
  const rolls = (table.rolls ?? 1) + (Number(bonus?.extraRolls) || 0);
  for (let i = 0; i < rolls; i++) {
    const picked = pickWeighted(entries, rng, itemsById, bonus);
    if (picked && picked.itemId) {
      out.push({ itemId: picked.itemId, qty: rollQty(rng, picked.min, picked.max) });
    }
  }

  if (options.pity) {
    const rares = entries.filter((entry) => entry.itemId && itemsById[entry.itemId]?.veryRare);
    if (rares.length) {
      const picked = rares[Math.floor(rng() * rares.length) % rares.length];
      out.push({ itemId: picked.itemId, qty: 1 });
    }
  }

  return out;
}

function rollQty(rng, min, max) {
  const lo = min ?? 1;
  const hi = max ?? lo;
  if (hi <= lo) return lo;
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function entryWeight(entry, itemsById, bonus) {
  let weight = Number(entry.weight) || 0;
  if (!bonus?.rareWeightBonus || !entry.itemId) return weight;
  const item = itemsById?.[entry.itemId];
  if (!item) return weight;
  const tier = RARITIES.indexOf(item.rarity);
  if (tier >= 2 || item.veryRare) weight *= 1 + Number(bonus.rareWeightBonus);
  return weight;
}

function pickWeighted(entries, rng, itemsById, bonus) {
  let total = 0;
  for (const entry of entries) total += entryWeight(entry, itemsById, bonus);
  if (total <= 0) return null;
  let roll = rng() * total;
  for (const entry of entries) {
    roll -= entryWeight(entry, itemsById, bonus);
    if (roll <= 0) return entry;
  }
  return entries[entries.length - 1] || null;
}
