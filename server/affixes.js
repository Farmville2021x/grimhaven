// Rolls the extra powers on blue and yellow monsters, and scales their stats.
// All of the numbers come from data/affixes.json so they can be tuned there.

const CATEGORIES = ["movement", "ranged", "defensive", "pack", "ground", "onhit", "summon", "odd"];

export function rarityRow(affixData, rarity) {
  return (affixData.rarities && affixData.rarities[rarity]) || affixData.rarities.common;
}

export function scaleMonster(def, rarity, affixes, affixData, difficulty = {}) {
  const row = rarityRow(affixData, rarity || "common");
  const count = affixes ? affixes.length : 0;
  const extra = Math.max(0, count - (row.extraAfter ?? 99));
  let hpMult = (row.hp ?? 1) + extra * (row.extraHpPerAffix || 0);
  let damageMult = (row.damage ?? 1) + extra * (row.extraDamagePerAffix || 0);
  const diffHp = difficulty.hpMult || 1;
  const diffDamage = difficulty.damageMult || 1;
  let speed = def.speed || 80;
  let attackCooldown = def.attackCooldown || 1;

  for (const affix of affixes || []) {
    const params = affix.params || {};
    if (affix.effect === "brute") {
      damageMult *= params.damageMult || 1.28;
      attackCooldown *= params.cooldownMult || 1.22;
    }
    if (affix.effect === "fleet") {
      speed *= params.speedMult || 1.22;
      attackCooldown *= params.cooldownMult || 0.82;
    }
  }

  return {
    hp: Math.max(1, Math.round((def.hp || 1) * hpMult * diffHp)),
    damage: Math.max(1, Math.round((def.damage || 1) * damageMult * diffDamage)),
    xp: Math.max(1, Math.round((def.xp || 1) * (row.xp ?? 1))),
    speed: speed <= 0 ? 0 : Math.max(20, Math.round(speed)),
    attackCooldown: Math.max(0.25, Math.round(attackCooldown * 100) / 100),
    scale: row.scale || 1,
    nameColor: row.nameColor || "#f4f1ea",
    outline: row.outline || "",
    hpMult,
    damageMult,
  };
}

export function rollAffixes(rng, rarity, affixData, options = {}) {
  if (!affixData || rarity === "common" || !rarity) return [];
  const row = rarityRow(affixData, rarity);
  const min = row.affixMin ?? 0;
  const bonus = rarity === "rare" ? options.affixBonus || 0 : 0;
  const max = Math.min((row.affixMax ?? min) + bonus, row.affixHardMax || 10);
  if (max <= 0) return [];
  const span = Math.max(1, max - min + 1);
  const count = min + Math.floor(rng() * span);
  const enabled = (affixData.affixes || []).filter((affix) => affix.enabled !== false);
  const pool = enabled.filter((affix) => rarity === "rare" || !affix.rareOnly);

  let best = [];
  for (let attempt = 0; attempt < 30; attempt++) {
    const picked = tryRoll(rng, rarity, count, pool, affixData.rules || {}, options.bias);
    if (picked && legalRoll(picked, rarity, count, affixData.rules || {})) return picked;
    if (picked && picked.length > best.length) best = picked;
  }
  return best;
}

function tryRoll(rng, rarity, count, pool, rules, bias) {
  const picked = [];
  if (rarity === "rare") {
    const rares = pool.filter((affix) => affix.rareOnly && canAdd(affix, picked, rules));
    if (!rares.length) return null;
    picked.push(weighted(rng, rares, bias));
  }
  while (picked.length < count) {
    let choices = pool.filter((affix) => !picked.some((have) => have.id === affix.id) && canAdd(affix, picked, rules));
    if (!choices.length) return null;
    const need = neededCategories(rarity, count, rules);
    const cats = new Set(picked.map((affix) => affix.category));
    const left = count - picked.length;
    if (cats.size < need && left <= need - cats.size) {
      const fresh = choices.filter((affix) => !cats.has(affix.category));
      if (fresh.length) choices = fresh;
    }
    picked.push(weighted(rng, choices, bias));
  }
  return picked;
}

function neededCategories(rarity, count, rules) {
  if (rarity === "rare") return rules.rareCategories || 3;
  if (count >= 3) return rules.magicCategoriesWhenThree || 2;
  return 1;
}

export function legalRoll(picked, rarity, count, rules) {
  if (!picked || picked.length !== count) return false;
  if (rarity === "rare" && !picked.some((affix) => affix.rareOnly)) return false;
  const cats = new Set(picked.map((affix) => affix.category));
  if (cats.size < neededCategories(rarity, count, rules)) return false;
  for (let i = 0; i < picked.length; i++) {
    if (!canAdd(picked[i], picked.slice(0, i), rules)) return false;
  }
  return true;
}

export function canAdd(candidate, picked, rules) {
  if (!candidate || !candidate.id) return false;
  if (picked.some((affix) => affix.id === candidate.id)) return false;
  for (const pair of rules.exclusions || []) {
    if (!pair.includes(candidate.id)) continue;
    if (picked.some((affix) => pair.includes(affix.id))) return false;
  }
  const counts = tagCounts([...picked, candidate]);
  for (const [tag, cap] of Object.entries(rules.caps || {})) {
    if ((counts[tag] || 0) > cap) return false;
  }
  return true;
}

function tagCounts(list) {
  const counts = {};
  for (const affix of list) {
    for (const tag of affix.tags || []) counts[tag] = (counts[tag] || 0) + 1;
  }
  return counts;
}

function weighted(rng, list, bias) {
  const bag = [];
  const favored = new Set(bias || []);
  for (const affix of list) {
    const copies = favored.has(affix.id) ? 3 : 1;
    for (let i = 0; i < copies; i++) bag.push(affix);
  }
  return bag[Math.floor(rng() * bag.length)];
}

export function validateAffixes(file) {
  const errors = [];
  if (!file || !file.rarities || !file.affixes) {
    errors.push("data/affixes.json needs rarities and affixes.");
    return errors;
  }
  for (const id of ["common", "magic", "rare"]) {
    const row = file.rarities[id];
    if (!row) {
      errors.push(`data/affixes.json is missing the ${id} rarity row.`);
      continue;
    }
    if (!(row.hp > 0) || !(row.damage > 0) || !(row.xp > 0)) {
      errors.push(`Rarity "${id}" needs hp, damage, and xp multipliers above 0.`);
    }
  }
  const ids = new Set();
  for (const affix of file.affixes) {
    if (!affix.id) {
      errors.push("An affix is missing an id.");
      continue;
    }
    if (ids.has(affix.id)) errors.push(`Two affixes share the id "${affix.id}".`);
    ids.add(affix.id);
    if (!CATEGORIES.includes(affix.category)) {
      errors.push(`Affix "${affix.id}" has category "${affix.category}". Use one of: ${CATEGORIES.join(", ")}.`);
    }
    if (!affix.name) errors.push(`Affix "${affix.id}" needs a name.`);
    if (!affix.effect) errors.push(`Affix "${affix.id}" needs an effect.`);
  }
  for (const pair of file.rules?.exclusions || []) {
    for (const id of pair) {
      if (!ids.has(id)) errors.push(`Affix exclusion lists "${id}", which is not an affix.`);
    }
  }
  return errors;
}

export { CATEGORIES };
