// Rolls Magic and Rare affixes for vendor stock and monster drops.
// Magic is 1 or 2 affixes. Rare is 4 to 8, with at most 4 prefixes and 4 suffixes.
// An item can use its own level band or the band below it. The higher band is more likely.

const BANDS = [10, 20, 30, 40, 55, 70, 85, 100];

export function bandIndex(itemLevel) {
  const level = Math.max(1, itemLevel | 0);
  for (let i = 0; i < BANDS.length; i++) if (level <= BANDS[i]) return i;
  return BANDS.length - 1;
}

export function rollRange(rng, min, max) {
  const a = Number(min);
  const b = Number(max);
  if (!(b >= a)) return a || 0;
  const decimal = !Number.isInteger(a) || !Number.isInteger(b);
  if (!decimal) return a + Math.floor(rng() * (b - a + 1));
  const steps = Math.round((b - a) * 10);
  return Math.round((a + Math.floor(rng() * (steps + 1)) / 10) * 10) / 10;
}

export function affixAllowed(affix, base, band) {
  const range = affix?.bands?.[band];
  if (!range || range.length < 2) return false;
  const slot = slotOf(base);
  if (!(affix.slots || []).includes(slot)) return false;
  if (affix.styles && (base.equip === "weapon" || slot === "mainHand")) {
    if (!affix.styles.includes(base.style)) return false;
  }
  if (slot === "offHand" && affix.offhands && !affix.offhands.includes(base.offhand || "")) return false;
  if (affix.needs && !affix.needs.some((key) => num(base[key]) > 0)) return false;
  return true;
}

export function planAffixCounts(rarity, rng, weights) {
  if (rarity === "magic") {
    const roll = rng();
    if (roll < 0.25) return { prefix: 1, suffix: 0 };
    if (roll < 0.5) return { prefix: 0, suffix: 1 };
    if (roll < 0.75) return { prefix: 1, suffix: 1 };
    if (roll < 0.875) return { prefix: 2, suffix: 0 };
    return { prefix: 0, suffix: 2 };
  }
  if (rarity !== "rare") return { prefix: 0, suffix: 0 };
  const table = weights?.length === 5 ? weights : [38, 30, 20, 9, 3];
  const sum = table.reduce((total, weight) => total + weight, 0) || 100;
  let roll = rng() * sum;
  let count = 4;
  for (let i = 0; i < table.length; i++) {
    roll -= table[i];
    if (roll < 0) {
      count = 4 + i;
      break;
    }
  }
  const minPrefix = Math.max(0, count - 4);
  const maxPrefix = Math.min(4, count);
  const prefix = minPrefix + Math.floor(rng() * (maxPrefix - minPrefix + 1));
  return { prefix, suffix: count - prefix };
}

export function rollAffixes(base, rarity, itemLevel, pools, rng) {
  if (rarity !== "magic" && rarity !== "rare") return [];
  const band = bandIndex(itemLevel || base.itemLevel || 1);
  let best = [];
  for (let attempt = 0; attempt < 12; attempt++) {
    const plan = planAffixCounts(rarity, rng, pools?.rareWeights);
    const prefixes = pick(pools?.prefixes, base, band, plan.prefix, rng);
    const suffixes = pick(pools?.suffixes, base, band, plan.suffix, rng);
    const rolled = [...prefixes, ...suffixes];
    if (rolled.length > best.length) best = rolled;
    if (legalAffixCount(rarity, rolled.length)) return rolled;
  }
  return best;
}

export function legalAffixCount(rarity, count) {
  if (rarity === "magic") return count >= 1 && count <= 2;
  if (rarity === "rare") return count >= 4 && count <= 8;
  return count === 0;
}

export function isCraftedGear(base) {
  if (!base || base.currency || base.stackable || base.type === "gem") return false;
  if (base.rarity === "unique" || base.veryRare) return false;
  if (base.slot === "flask" || base.flask) return false;
  return base.equip === "weapon" || Boolean(base.slot);
}

export function needsAffixRoll(item, base) {
  const rarity = item?.rarity || base?.rarity || "common";
  if (rarity !== "magic" && rarity !== "rare") return false;
  if (!isCraftedGear(base)) return false;
  return !Array.isArray(item?.affixes) || item.affixes.length === 0;
}

export function fillMissingAffixes(item, base, pools, rng) {
  if (!item || !needsAffixRoll(item, base)) return item;
  const rarity = item.rarity || base.rarity;
  const crafted = rollCrafted(base, rarity, rng || Math.random, pools, item.itemLevel || base.itemLevel || 1);
  item.rarity = rarity;
  item.itemLevel = crafted.itemLevel;
  item.affixes = crafted.affixes;
  item.name = crafted.name;
  return item;
}

export function itemTitle(base, rarity, affixes) {
  if (!base) return "Item";
  if (rarity !== "magic" && rarity !== "rare") return base.name;
  const pre = (affixes || []).find((affix) => affix.kind === "prefix");
  const suf = (affixes || []).find((affix) => affix.kind === "suffix");
  return `${pre?.name ? `${pre.name} ` : ""}${base.name}${suf?.name ? ` ${suf.name}` : ""}`.trim();
}

export function rollCrafted(base, rarity, rng, pools, itemLevel) {
  const level = itemLevel || base.itemLevel || 1;
  const affixes = rollAffixes(base, rarity, level, pools, rng);
  return {
    rarity,
    itemLevel: level,
    name: itemTitle(base, rarity, affixes),
    affixes,
  };
}

export function poolCount(base, pools, itemLevel = base?.itemLevel || 1) {
  const band = bandIndex(itemLevel);
  const prefixes = (pools?.prefixes || []).filter(
    (affix) => affixAllowed(affix, base, band) || (band > 0 && affixAllowed(affix, base, band - 1)),
  ).length;
  const suffixes = (pools?.suffixes || []).filter(
    (affix) => affixAllowed(affix, base, band) || (band > 0 && affixAllowed(affix, base, band - 1)),
  ).length;
  return { prefixes, suffixes };
}

function pick(list, base, band, count, rng) {
  const bag = (list || [])
    .filter((affix) => affixAllowed(affix, base, band) || (band > 0 && affixAllowed(affix, base, band - 1)))
    .map((affix) => ({ affix, weight: affix.weight == null ? 1 : Number(affix.weight) || 0 }));
  const chosen = [];
  for (let n = 0; n < count && bag.length; n++) {
    const total = bag.reduce((sum, row) => sum + Math.max(0, row.weight), 0);
    if (!(total > 0)) break;
    let roll = rng() * total;
    let index = bag.length - 1;
    for (let i = 0; i < bag.length; i++) {
      roll -= Math.max(0, bag[i].weight);
      if (roll < 0) {
        index = i;
        break;
      }
    }
    chosen.push(materialize(bag[index].affix, base, band, rng));
    bag.splice(index, 1);
  }
  return chosen;
}

function materialize(affix, base, band, rng) {
  const own = affixAllowed(affix, base, band);
  const lower = band > 0 && affixAllowed(affix, base, band - 1);
  const use = own && lower ? (rng() < 0.7 ? band : band - 1) : own ? band : band - 1;
  const range = affix.bands[use];
  const value = rollRange(rng, range[0], range[1]);
  return {
    id: affix.id,
    kind: affix.kind || "prefix",
    stat: affix.stat,
    value,
    text: String(affix.label || "").replaceAll("{value}", String(value)),
    active: affix.active === true,
    name: affix.name || affix.id,
  };
}

function slotOf(base) {
  if (!base) return "";
  if (base.equip === "weapon" || base.slot === "mainHand") return "mainHand";
  if (base.slot === "ring") return "ring";
  return base.slot || "";
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}
