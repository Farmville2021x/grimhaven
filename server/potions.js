// Flasks: charges, the sip, and the short defence that follows it.
// The browser asks to drink. This file decides whether the sip happens.

import { bandIndex, rollRange } from "./itemgen.js";

export const FLASK_SLOTS = ["flask1", "flask2", "flask3", "flask4", "flask5"];

export const FLASK_ROLLS = [
  "flaskArmour",
  "flaskEvasion",
  "flaskBulwark",
  "flaskBulwarkRecharge",
  "flaskDamageTaken",
  "flaskInstant",
  "flaskSlowImmune",
  "flaskResist",
  "flaskStunImmune",
  "flaskLifeOnHit",
  "flaskAttackSpeed",
  "flaskMeleeDamage",
  "flaskSpellDamage",
  "flaskProjectileDamage",
  "flaskMinionDamage",
  "flaskMinionLife",
  "flaskManaCost",
  "flaskHealMore",
  "flaskDuration",
];

const STAT_FIELDS = {
  flaskArmour: "armour",
  flaskEvasion: "evasion",
  flaskBulwark: "bulwark",
  flaskBulwarkRecharge: "bulwarkRechargePct",
  flaskDamageTaken: "damageTakenPct",
  flaskInstant: "instant",
  flaskAttackSpeed: "attackSpeedPct",
  flaskMeleeDamage: "meleeDamagePct",
  flaskSpellDamage: "spellDamagePct",
  flaskProjectileDamage: "projectileDamagePct",
  flaskMinionDamage: "minionDamagePct",
  flaskMinionLife: "minionLifePct",
  flaskManaCost: "manaCostPct",
  flaskHealMore: "healMore",
  flaskDuration: "extraDuration",
};

export function potionItemId(tier, family) {
  if (!tier || !family) return "";
  if (tier.id === "small" && family.id === "life") return "life_flask";
  if (tier.id === "small") return `${family.id}_flask`;
  return `${tier.id}_${family.id}_flask`;
}

export function expandPotionBases(file) {
  const share = Number(file?.hybrid) > 0 ? Number(file.hybrid) : 0.6;
  const items = [];
  for (const tier of file?.tiers || []) {
    for (const family of file?.families || []) {
      const life = family.id === "mana" ? 0 : family.id === "hybrid" ? Math.round(tier.life * share) : tier.life;
      const mana = family.id === "life" ? 0 : family.id === "hybrid" ? Math.round(tier.mana * share) : tier.mana;
      const numbers = {
        life,
        mana,
        duration: tier.duration,
        maxCharges: tier.maxCharges,
        useCost: tier.useCost,
        chargesOnKill: tier.chargesOnKill,
        cooldown: tier.cooldown,
      };
      items.push({
        id: potionItemId(tier, family),
        name: `${tier.name} ${family.name}`,
        rarity: "common",
        slot: "flask",
        flask: family.id,
        tier: tier.id,
        itemLevel: tier.itemLevel,
        vendor: true,
        w: 1,
        h: 1,
        ...numbers,
        description: fillBlurb(family.blurb, numbers),
      });
    }
  }
  return items;
}

export function tierForLevel(potions, level) {
  const tiers = potions?.tiers || [];
  if (!tiers.length) return null;
  const lv = Math.max(1, level | 0);
  let chosen = tiers[0];
  for (const tier of tiers) {
    if ((tier.itemLevel || 1) <= lv) chosen = tier;
  }
  return chosen;
}

export function resolveFlask(def, item, potions) {
  if (!def || def.slot !== "flask") return null;
  if (def.tier && def.maxCharges) {
    return {
      life: num(def.life),
      mana: num(def.mana),
      duration: num(def.duration) || 3.5,
      maxCharges: def.maxCharges | 0,
      useCost: def.useCost | 0 || 1,
      chargesOnKill: def.chargesOnKill | 0,
      cooldown: num(def.cooldown) || 2,
    };
  }
  const tier = tierForLevel(potions, item?.itemLevel || def.itemLevel || 1);
  if (!tier) return null;
  const share = Number(potions?.hybrid) > 0 ? Number(potions.hybrid) : 0.6;
  const family = def.flask || "life";
  const life = family === "mana" ? 0 : family === "hybrid" ? Math.round(tier.life * share) : tier.life;
  const mana = family === "life" ? 0 : family === "hybrid" ? Math.round(tier.mana * share) : tier.mana;
  return {
    life,
    mana,
    duration: num(tier.duration) || 3.5,
    maxCharges: tier.maxCharges | 0,
    useCost: tier.useCost | 0 || 1,
    chargesOnKill: tier.chargesOnKill | 0,
    cooldown: num(tier.cooldown) || 2,
  };
}

export function stampFlask(item, def, potions) {
  if (!item || !def || def.slot !== "flask") return item;
  const stats = resolveFlask(def, item, potions);
  if (!stats) return item;
  item.flask = def.flask || item.flask || "life";
  item.maxCharges = stats.maxCharges;
  item.useCost = stats.useCost;
  item.chargesOnKill = stats.chargesOnKill;
  item.cooldown = stats.cooldown;
  item.duration = stats.duration;
  item.flaskLife = stats.life;
  item.flaskMana = stats.mana;
  if (item.charges == null || item.charges === "") item.charges = stats.maxCharges;
  else item.charges = Math.max(0, Math.min(stats.maxCharges, item.charges | 0));
  return item;
}

export function rollPotionAffixes(itemLevel, potions, rng) {
  const band = bandIndex(itemLevel || 1);
  const roll = rng();
  const plan = roll < 0.5 ? { prefix: 1, suffix: 1 } : roll < 0.75 ? { prefix: 1, suffix: 0 } : { prefix: 0, suffix: 1 };
  return [
    ...pickAffixes(potions?.prefixes, band, plan.prefix, rng),
    ...pickAffixes(potions?.suffixes, band, plan.suffix, rng),
  ];
}

export function potionTitle(base, affixes) {
  const pre = (affixes || []).find((affix) => affix.kind === "prefix");
  const suf = (affixes || []).find((affix) => affix.kind === "suffix");
  return `${pre?.name ? `${pre.name} ` : ""}${base?.name || "Flask"}${suf?.name ? ` ${suf.name}` : ""}`.trim();
}

export function rollPotionCraft(base, rng, potions) {
  const level = base?.itemLevel || 1;
  const affixes = rollPotionAffixes(level, potions, rng);
  return {
    rarity: "magic",
    itemLevel: level,
    name: potionTitle(base, affixes),
    affixes,
  };
}

export function drinkPotion(player, slot, ctx) {
  const itemsById = ctx?.itemsById || {};
  const now = num(ctx?.now);
  if (!FLASK_SLOTS.includes(slot)) return { ok: false, error: "That is not a flask slot." };
  const item = player?.equipment?.[slot];
  if (!item) return { ok: false, error: "That flask slot is empty." };
  const def = itemsById[item.baseId || item.itemId];
  if (!def || def.slot !== "flask") return { ok: false, error: "That flask does nothing." };
  const stats = resolveFlask(def, item, ctx?.potions);
  if (!stats) return { ok: false, error: "That flask does nothing." };
  stampFlask(item, def, ctx?.potions);
  if ((item.charges | 0) < stats.useCost) return { ok: false, error: "That flask has no charges." };
  if (!player.flaskReady) player.flaskReady = {};
  if ((player.flaskReady[slot] || 0) > now) return { ok: false, error: "That flask is not ready." };

  item.charges -= stats.useCost;
  player.flaskReady[slot] = now + stats.cooldown;
  const buff = linesToBuff(effectLines(item));
  let life = stats.life * (1 + Math.max(0, buff.healMore || 0) / 100);
  let mana = stats.mana;
  const instantPct = Math.min(100, Math.max(0, buff.instant || 0)) / 100;
  const instantLife = Math.round(life * instantPct);
  const instantMana = Math.round(mana * instantPct);
  life -= instantLife;
  mana -= instantMana;
  const duration = Math.max(0.5, stats.duration + Math.max(0, buff.extraDuration || 0));
  if (instantLife > 0) player.hp = Math.min(player.maxHp || player.hp || 0, (player.hp || 0) + instantLife);
  if (instantMana > 0 && player.maxMana) player.mana = Math.min(player.maxMana, (player.mana || 0) + instantMana);
  if (buff.slowImmune && player.status) {
    player.status.slow = 0;
    player.status.slowPct = 0;
  }
  player.flaskEffects = (player.flaskEffects || []).filter((effect) => effect.slot !== slot);
  player.flaskEffects.push({
    slot,
    until: now + duration,
    lifeLeft: life,
    manaLeft: mana,
    lifePerSec: life / duration,
    manaPerSec: mana / duration,
    stats: buff,
  });
  composePlayerBuff(player);
  return { ok: true, life: Math.round(stats.life * (1 + Math.max(0, buff.healMore || 0) / 100)), mana: stats.mana, slot };
}

export function tickFlasks(player, dt, now) {
  if (!player) return null;
  const step = Math.max(0, num(dt));
  const alive = [];
  for (const effect of player.flaskEffects || []) {
    if (!effect || effect.until <= now) continue;
    const life = Math.min(effect.lifeLeft || 0, (effect.lifePerSec || 0) * step);
    const mana = Math.min(effect.manaLeft || 0, (effect.manaPerSec || 0) * step);
    effect.lifeLeft = (effect.lifeLeft || 0) - life;
    effect.manaLeft = (effect.manaLeft || 0) - mana;
    if (life > 0) player.hp = Math.min(player.maxHp || 0, (player.hp || 0) + life);
    if (mana > 0 && player.maxMana) player.mana = Math.min(player.maxMana, (player.mana || 0) + mana);
    alive.push(effect);
  }
  player.flaskEffects = alive;
  return composePlayerBuff(player);
}

export function grantFlaskCharges(player, itemsById, potions) {
  if (!player?.equipment) return false;
  let changed = false;
  for (const slot of FLASK_SLOTS) {
    const item = player.equipment[slot];
    if (!item) continue;
    const def = itemsById?.[item.baseId || item.itemId];
    if (!def) continue;
    stampFlask(item, def, potions);
    const gain = item.chargesOnKill | 0;
    if (gain <= 0) continue;
    const next = Math.min(item.maxCharges | 0, (item.charges | 0) + gain);
    if (next !== item.charges) {
      item.charges = next;
      changed = true;
    }
  }
  return changed;
}

export function flaskOnHitGain(player, style) {
  const rows = player?.flaskBuff?.lifeOnHit || [];
  let gain = 0;
  for (const row of rows) {
    if (!row || !(row.value > 0)) continue;
    if (row.style && row.style !== style) continue;
    gain += row.value;
  }
  return gain;
}

export function flaskView(player, now) {
  return FLASK_SLOTS.map((slot) => {
    const item = player?.equipment?.[slot];
    const effect = (player?.flaskEffects || []).find((row) => row.slot === slot && row.until > now);
    return {
      slot,
      name: item?.name || "",
      charges: item ? item.charges | 0 : 0,
      maxCharges: item?.maxCharges || 0,
      readyIn: Math.max(0, num((player?.flaskReady || {})[slot]) - num(now)),
      active: effect ? Math.max(0, effect.until - num(now)) : 0,
    };
  });
}

export function clearFlaskEffects(player) {
  if (!player) return;
  player.flaskEffects = [];
  player.flaskBuff = blankBuff();
  player.flaskShield = 0;
  player.flaskShieldMax = 0;
  player.flaskReady = {};
}

export function validatePotions(file) {
  const errors = [];
  if (!file || !Array.isArray(file.tiers) || file.tiers.length < 2) {
    errors.push("data/potions.json needs a tiers list with at least two flask sizes.");
    return errors;
  }
  if (!Array.isArray(file.families) || file.families.length < 2) {
    errors.push("data/potions.json needs a families list (life and mana at least).");
  }
  const seenTier = new Set();
  let lastLevel = 0;
  for (const tier of file.tiers) {
    if (!tier?.id || seenTier.has(tier.id)) errors.push("Each potion tier needs its own id.");
    seenTier.add(tier?.id);
    if (!(tier.itemLevel >= 1) || tier.itemLevel > 100) errors.push(`Potion tier "${tier?.id}" needs an item level from 1 to 100.`);
    if (tier.itemLevel < lastLevel) errors.push(`Potion tier "${tier?.id}" is out of level order.`);
    lastLevel = tier.itemLevel || lastLevel;
    for (const key of ["life", "mana", "duration", "maxCharges", "useCost", "chargesOnKill", "cooldown"]) {
      if (!(Number(tier[key]) > 0)) errors.push(`Potion tier "${tier?.id}" needs ${key} above 0.`);
    }
    if (tier.useCost > tier.maxCharges) errors.push(`Potion tier "${tier?.id}" spends more charges than it holds.`);
  }
  const seen = new Set();
  for (const affix of [...(file.prefixes || []), ...(file.suffixes || [])]) {
    if (!affix?.id) {
      errors.push("A potion affix is missing an id.");
      continue;
    }
    if (seen.has(affix.id)) errors.push(`Two potion affixes share the id "${affix.id}".`);
    seen.add(affix.id);
    if (affix.kind !== "prefix" && affix.kind !== "suffix") {
      errors.push(`Potion affix "${affix.id}" must be a prefix or a suffix.`);
    }
    if (!affix.stat || !FLASK_ROLLS.includes(affix.stat)) {
      errors.push(`Potion affix "${affix.id}" has stat "${affix.stat || ""}", which flasks do not use.`);
    }
    if (!Array.isArray(affix.bands) || affix.bands.length !== 8) {
      errors.push(`Potion affix "${affix.id}" needs 8 level bands.`);
    }
    if (affix.active !== true && affix.active !== false) {
      errors.push(`Potion affix "${affix.id}" needs "active": true or false.`);
    }
  }
  const prefixes = (file.prefixes || []).filter((affix) => affix.kind === "prefix").length;
  const suffixes = (file.suffixes || []).filter((affix) => affix.kind === "suffix").length;
  if (prefixes < 1 || suffixes < 1) errors.push("Potion affixes need at least one prefix and one suffix.");
  return errors;
}

function effectLines(item) {
  if (item?.rolls?.length) {
    return item.rolls
      .filter((roll) => roll && roll.active !== false && roll.applies)
      .map((roll) => ({ stat: roll.applies, value: num(roll.value), style: roll.style || "" }));
  }
  return (item?.affixes || [])
    .filter((affix) => affix && affix.active !== false && affix.stat)
    .map((affix) => ({ stat: affix.stat, value: num(affix.value), style: affix.style || "" }));
}

function linesToBuff(lines) {
  const buff = blankBuff();
  for (const line of lines || []) {
    if (line.stat === "flaskSlowImmune") {
      buff.slowImmune = true;
      continue;
    }
    if (line.stat === "flaskLifeOnHit") {
      buff.lifeOnHit.push({ style: line.style || "", value: line.value });
      continue;
    }
    const field = STAT_FIELDS[line.stat];
    if (!field) continue;
    buff[field] = (buff[field] || 0) + line.value;
  }
  return buff;
}

function composePlayerBuff(player) {
  const buff = blankBuff();
  for (const effect of player.flaskEffects || []) {
    const stats = effect?.stats || {};
    for (const key of Object.keys(buff)) {
      if (key === "lifeOnHit") continue;
      if (key === "slowImmune") buff.slowImmune = buff.slowImmune || !!stats.slowImmune;
      else buff[key] += num(stats[key]);
    }
    for (const row of stats.lifeOnHit || []) buff.lifeOnHit.push(row);
  }
  player.flaskBuff = buff;
  const want = Math.max(0, Math.round(buff.bulwark || 0));
  const prev = player.flaskShieldMax || 0;
  if (want !== prev) {
    player.flaskShieldMax = want;
    if (want > prev) player.flaskShield = (player.flaskShield || 0) + (want - prev);
    else player.flaskShield = Math.min(player.flaskShield || 0, want);
  }
  return buff;
}

function pickAffixes(list, band, count, rng) {
  const bag = (list || [])
    .filter((affix) => bandAllowed(affix, band) || (band > 0 && bandAllowed(affix, band - 1)))
    .map((affix) => ({ affix, weight: affix.weight == null ? 1 : Number(affix.weight) || 0 }));
  const chosen = [];
  for (let n = 0; n < count && bag.length; n++) {
    const total = bag.reduce((sum, row) => sum + Math.max(0, row.weight), 0);
    if (!(total > 0)) break;
    let cursor = rng() * total;
    let index = bag.length - 1;
    for (let i = 0; i < bag.length; i++) {
      cursor -= Math.max(0, bag[i].weight);
      if (cursor < 0) {
        index = i;
        break;
      }
    }
    chosen.push(materialize(bag[index].affix, band, rng));
    bag.splice(index, 1);
  }
  return chosen;
}

function materialize(affix, band, rng) {
  const own = bandAllowed(affix, band);
  const lower = band > 0 && bandAllowed(affix, band - 1);
  const use = own && lower ? (rng() < 0.7 ? band : band - 1) : own ? band : band - 1;
  const range = affix.bands[use];
  const value = rollRange(rng, range[0], range[1]);
  const filled = String(affix.label || "").replaceAll("{value}", String(value));
  return {
    id: affix.id,
    kind: affix.kind,
    stat: affix.stat,
    value,
    text: affix.active === false ? `Not active yet: ${filled}` : filled,
    active: affix.active === true,
    name: affix.name || affix.id,
  };
}

function bandAllowed(affix, band) {
  const range = affix?.bands?.[band];
  return Array.isArray(range) && range.length >= 2 && range[1] != null && range[0] != null;
}

function fillBlurb(text, numbers) {
  let out = String(text || "");
  for (const [key, value] of Object.entries(numbers)) out = out.replaceAll(`{${key}}`, String(value));
  return out;
}

function blankBuff() {
  return {
    armour: 0,
    evasion: 0,
    bulwark: 0,
    bulwarkRechargePct: 0,
    damageTakenPct: 0,
    instant: 0,
    attackSpeedPct: 0,
    meleeDamagePct: 0,
    spellDamagePct: 0,
    projectileDamagePct: 0,
    minionDamagePct: 0,
    minionLifePct: 0,
    manaCostPct: 0,
    healMore: 0,
    extraDuration: 0,
    slowImmune: false,
    lifeOnHit: [],
  };
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}
