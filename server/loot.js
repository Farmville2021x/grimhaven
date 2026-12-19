import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { rollCrafted } from "./itemgen.js";
import { potionItemId, potionTitle, rollPotionAffixes, tierForLevel } from "./potions.js";

let cachedGearAffixes = null;

function gearAffixPools(options) {
  if (options?.gearAffixes) return options.gearAffixes;
  if (cachedGearAffixes) return cachedGearAffixes;
  try {
    const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "gear-affixes.json");
    cachedGearAffixes = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    cachedGearAffixes = { prefixes: [], suffixes: [] };
  }
  return cachedGearAffixes;
}

// Turns a loot table into a list of item drops.
// rng is a function that returns a number from 0 up to (but not including) 1.
//
// When a monster dies, the world passes:
//   options.monsterRarity  "common", "magic", or "rare" (the monster, not the item)
//   options.affixCount     how many tricks that monster rolled
//   options.rarityBonus    the matching row from data/loot-tables.json "_rarity"
//   options.pity           true on the first Crypt Warden kill after a server start
//
// Gear uses the monster's rarity row (or the table's own "rates" for the Crypt Warden).
// Each unique has its own "oneIn" chance. Grave rats set noUniques, so they never roll those.
// A unique's lines are fixed, but each number is rolled inside its min and max and stored
// on that one drop. Two copies of the same unique can show different numbers.

export const ROLL_EFFECTS = [
  "moreDamage",
  "moreAttackSpeed",
  "lessAttackSpeed",
  "moreProjectileSpeed",
  "moreSplash",
  "moreArc",
  "moreRange",
  "moreMinionLife",
  "moreMinionDamage",
  "moreMinions",
  "fasterSummon",
];

const GEAR_TIERS = ["common", "magic", "rare"];

export function rollLoot(table, itemsById, rng, options = {}) {
  if (!table) return [];
  const affixCount = Math.max(0, Number(options.affixCount) || 0);
  const rates = resolveRates(table, options.rarityBonus, affixCount);
  const out = [];

  for (const row of table.always || []) {
    if (!row.itemId) continue;
    out.push({ itemId: row.itemId, qty: rollQty(rng, row.min, row.max) });
  }

  const monsterRarity = options.monsterRarity || "common";
  for (const row of table.currency || []) {
    const chance = currencyChance(row, monsterRarity);
    if (chance > 0 && (chance >= 1 || rng() < chance)) {
      out.push({ itemId: row.itemId, qty: rollQty(rng, row.min, row.max) });
    }
  }

  if (table.coins !== false) {
    const coinChance = table.coinChance != null ? Number(table.coinChance) : rates.ancientCoin || 0;
    if (coinChance > 0 && rng() < coinChance) out.push({ itemId: "ancient_coin", qty: 1 });
  }

  out.push(...rollGear(table, itemsById, rng, rates, options));
  out.push(...rollPotions(table, itemsById, rng, rates, options));
  out.push(...rollUniques(table, itemsById, rng, rates, options));

  if (options.pity) {
    const pool = (table.uniques || []).filter((entry) => entry.itemId && itemsById[entry.itemId]?.veryRare);
    if (pool.length) {
      const picked = pool[Math.floor(rng() * pool.length) % pool.length];
      const item = itemsById[picked.itemId];
      out.push(uniqueDrop(picked.itemId, item, rng, options));
    }
  }

  return out;
}

export function resolveRates(table, rarityBonus, affixCount = 0) {
  const base = (table && table.rates) || rarityBonus || {};
  return {
    gearChance: Number(base.gearChance) || 0,
    gearCount: Number(base.gearCount) || 0,
    tiers: base.tiers || {},
    uniqueMultiplier: base.uniqueMultiplier == null ? 1 : Number(base.uniqueMultiplier) || 0,
    affixGearBonus: Number(base.affixGearBonus) || 0,
    affixUniqueBonus: Number(base.affixUniqueBonus) || 0,
    ancientCoin: base.ancientCoin == null ? 0 : Number(base.ancientCoin) || 0,
    potionChance: Number(base.potionChance) || 0,
    potionMagic: base.potionMagic == null ? 0 : Number(base.potionMagic) || 0,
    affixCount: Math.max(0, Number(affixCount) || 0),
  };
}

export function uniqueChance(entry, rates) {
  const oneIn = Number(entry?.oneIn);
  if (!(oneIn > 0)) return 0;
  const mult = rates?.uniqueMultiplier == null ? 1 : Number(rates.uniqueMultiplier) || 0;
  const bonus = 1 + (rates?.affixCount || 0) * (Number(rates?.affixUniqueBonus) || 0);
  return Math.min(1, (1 / oneIn) * mult * bonus);
}

export function rollUniqueAffixes(item, rng) {
  if (!item?.affixes?.length) return [];
  return item.affixes.map((affix) => {
    const value = rollSpan(rng, affix.min, affix.max);
    const active = affix.active === true;
    const text = String(affix.text || "").replaceAll("{value}", String(value));
    return {
      id: affix.id,
      value,
      active,
      applies: active ? affix.applies || null : null,
      text: active ? text : `Not active yet: ${text}`,
      ...(affix.style ? { style: affix.style } : {}),
    };
  });
}

export function applyRolls(item, rolls) {
  const weapon = { ...item };
  for (const roll of rolls || []) {
    if (!roll || roll.active === false || !roll.applies) continue;
    const value = Number(roll.value) || 0;
    if (roll.applies === "moreDamage") weapon.damage = (weapon.damage || 1) * (1 + value / 100);
    else if (roll.applies === "moreAttackSpeed") weapon.cooldown = (weapon.cooldown || 0.4) / (1 + value / 100);
    else if (roll.applies === "lessAttackSpeed") weapon.cooldown = (weapon.cooldown || 0.4) * (1 + value / 100);
    else if (roll.applies === "moreProjectileSpeed") weapon.projectileSpeed = (weapon.projectileSpeed || 420) * (1 + value / 100);
    else if (roll.applies === "moreSplash") weapon.splash = (weapon.splash || 0) * (1 + value / 100);
    else if (roll.applies === "moreArc") weapon.arc = (weapon.arc || 1) * (1 + value / 100);
    else if (roll.applies === "moreRange") weapon.range = (weapon.range || 1) * (1 + value / 100);
    else if (roll.applies === "moreMinionLife") weapon.minionHp = (weapon.minionHp || 1) * (1 + value / 100);
    else if (roll.applies === "moreMinionDamage") weapon.minionDamage = (weapon.minionDamage || 1) * (1 + value / 100);
    else if (roll.applies === "moreMinions") weapon.maxMinions = (weapon.maxMinions || 0) + value;
    else if (roll.applies === "fasterSummon") weapon.summonCooldown = (weapon.summonCooldown || 6) / (1 + value / 100);
  }
  if (weapon.damage) weapon.damage = round(weapon.damage, 100);
  if (weapon.cooldown) weapon.cooldown = round(weapon.cooldown, 100);
  if (weapon.projectileSpeed) weapon.projectileSpeed = Math.round(weapon.projectileSpeed);
  if (weapon.splash) weapon.splash = round(weapon.splash, 10);
  if (weapon.arc) weapon.arc = round(weapon.arc, 100);
  if (weapon.range) weapon.range = Math.round(weapon.range);
  if (weapon.minionHp) weapon.minionHp = Math.round(weapon.minionHp);
  if (weapon.minionDamage) weapon.minionDamage = round(weapon.minionDamage, 10);
  if (weapon.maxMinions != null) weapon.maxMinions = Math.round(weapon.maxMinions);
  if (weapon.summonCooldown) weapon.summonCooldown = round(weapon.summonCooldown, 100);
  return weapon;
}

function rollPotions(table, itemsById, rng, rates, options) {
  const chance = Number(rates?.potionChance) || 0;
  if (!(chance > 0) || rng() >= chance) return [];
  const potions = options?.potions;
  const tiers = potions?.tiers || [];
  const families = potions?.families || [];
  if (!tiers.length || !families.length) return [];
  const level = Math.max(1, Math.min(100, Number(options?.monsterLevel) || 1));
  const tier = tierForLevel(potions, level);
  const family = families[Math.floor(rng() * families.length) % families.length];
  const itemId = potionItemId(tier, family);
  const base = itemsById?.[itemId];
  if (!base || base.slot !== "flask" || base.rarity === "unique") return [];
  const magic = rng() < (Number(rates?.potionMagic) || 0);
  const affixes = magic ? rollPotionAffixes(level, potions, rng) : [];
  return [{
    itemId,
    qty: 1,
    rarity: magic ? "magic" : "common",
    itemLevel: level,
    affixes,
    name: magic ? potionTitle(base, affixes) : base.name,
  }];
}

function rollGear(table, itemsById, rng, rates, options = {}) {
  const count = gearCount(rates, rng);
  if (count <= 0) return [];
  const pools = gearPools(table, itemsById);
  const out = [];
  for (let i = 0; i < count; i++) {
    const tier = pickKey(rates.tiers, rng);
    const pool = poolFor(pools, tier);
    if (!pool.length) continue;
    const itemId = pool[Math.floor(rng() * pool.length) % pool.length];
    out.push(gearDrop(itemsById[itemId], itemId, tier, rng, options));
  }
  return out;
}

function gearDrop(base, itemId, tier, rng, options = {}) {
  const rarity = tier || base?.rarity || "common";
  const itemLevel = Math.max(1, Math.min(100, Number(options?.monsterLevel) || base?.itemLevel || 1));
  const drop = { itemId, qty: 1, rarity, itemLevel };
  if ((rarity === "magic" || rarity === "rare") && base) {
    const crafted = rollCrafted(base, rarity, rng, gearAffixPools(options), itemLevel);
    drop.affixes = crafted.affixes;
    drop.name = crafted.name;
  } else if (base?.name) {
    drop.name = base.name;
  }
  return drop;
}

function uniqueDrop(itemId, item, rng, options = {}) {
  const rolls = rollUniqueAffixes(item, rng);
  const itemLevel = Math.max(1, Math.min(100, Number(options?.monsterLevel) || item?.itemLevel || 1));
  return {
    itemId,
    qty: 1,
    rarity: "unique",
    itemLevel,
    name: item?.name || itemId,
    rolls,
    affixes: uniqueAffixes(rolls),
  };
}

function uniqueAffixes(rolls) {
  return (rolls || []).map((roll) => ({
    id: roll.id,
    kind: "unique",
    stat: roll.applies || "",
    value: roll.value,
    text: roll.text || "",
    active: roll.active !== false && !!roll.applies,
    ...(roll.style ? { style: roll.style } : {}),
  }));
}

function gearCount(rates, rng) {
  const baseCount = Math.max(0, rates.gearCount || 0);
  if (baseCount <= 0) return 0;
  let chance = (rates.gearChance || 0) + (rates.affixCount || 0) * (rates.affixGearBonus || 0);
  if (!(chance > 0)) return 0;
  let extra = 0;
  if (chance > 1) {
    const overflow = Math.min(1, chance - 1);
    chance = 1;
    if (rng() < overflow) extra = 1;
  }
  if (rng() >= chance) return 0;
  return baseCount + extra;
}

function rollUniques(table, itemsById, rng, rates, options = {}) {
  if (!table || table.noUniques) return [];
  const out = [];
  for (const entry of table.uniques || []) {
    if (!entry.itemId) continue;
    const chance = uniqueChance(entry, rates);
    if (!(chance > 0) || rng() >= chance) continue;
    const item = itemsById[entry.itemId];
    out.push(uniqueDrop(entry.itemId, item, rng, options));
  }
  return out;
}

function gearPools(table, itemsById) {
  if (table.gear) return table.gear;
  const pools = { common: [], magic: [], rare: [] };
  for (const item of Object.values(itemsById || {})) {
    if (!item || item.equip !== "weapon" || item.veryRare || item.rarity === "unique") continue;
    if (pools[item.rarity]) pools[item.rarity].push(item.id);
  }
  for (const tier of GEAR_TIERS) pools[tier].sort();
  return pools;
}

function poolFor(pools, tier) {
  if (tier && pools[tier]?.length) return pools[tier];
  for (const key of GEAR_TIERS) {
    if (pools[key]?.length) return pools[key];
  }
  return [];
}

function currencyChance(row, monsterRarity) {
  if (row.chanceByRarity) {
    const table = row.chanceByRarity;
    if (table[monsterRarity] != null) return Number(table[monsterRarity]) || 0;
    if (table.common != null) return Number(table.common) || 0;
    return 0;
  }
  return Number(row.chance) || 0;
}

function pickKey(weights, rng) {
  const entries = Object.entries(weights || {}).filter(([, weight]) => Number(weight) > 0);
  let total = 0;
  for (const [, weight] of entries) total += Number(weight);
  if (total <= 0) return null;
  let roll = rng() * total;
  for (const [key, weight] of entries) {
    roll -= Number(weight);
    if (roll <= 0) return key;
  }
  return entries[entries.length - 1][0];
}

function rollQty(rng, min, max) {
  const lo = min ?? 1;
  const hi = max ?? lo;
  if (hi <= lo) return lo;
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function rollSpan(rng, min, max) {
  const lo = Number(min);
  const hi = Number(max);
  if (!Number.isFinite(lo)) return 0;
  if (!Number.isFinite(hi) || hi <= lo) return lo;
  if (Number.isInteger(lo) && Number.isInteger(hi)) return lo + Math.floor(rng() * (hi - lo + 1));
  return round(lo + rng() * (hi - lo), 10);
}

function round(n, places) {
  return Math.round(n * places) / places;
}
