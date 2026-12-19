// Builds monster packs from data/packs.json.
// A later zone can pass its own pack counts. This file does not know the map.

import { rollAffixes } from "./affixes.js";

export function resolveDifficulty(packData, zone, difficultyId) {
  const id = difficultyId || zone?.difficulty || "normal";
  const base = (packData.difficulties && packData.difficulties[id]) || packData.difficulties.normal;
  const act = (packData.acts && packData.acts[String(zone?.act || 1)]) || {};
  return {
    id,
    plainShare: act.plainShare ?? base.plainShare ?? 0.55,
    blueShare: act.blueShare ?? base.blueShare ?? 0.33,
    rareShare: act.rareShare ?? base.rareShare ?? 0.12,
    blueLeaders: act.blueLeaders || base.blueLeaders || [1, 2],
    rareBlues: act.rareBlues || base.rareBlues || [2, 3],
    rareAffixBonus: act.rareAffixBonus ?? base.rareAffixBonus ?? 0,
    hpMult: base.hpMult || 1,
    damageMult: base.damageMult || 1,
  };
}

export function sizeRange(packData, profileId, packType) {
  const profiles = packData.sizeProfiles || {};
  const profile = profiles[profileId] || profiles.full || {};
  const range = profile[packType] || profile.plain || [3, 4];
  return range;
}

export function planZone(packData, enemiesById, affixData, rng, difficultyId) {
  const zone = (packData.zones || []).find((entry) => entry.id === (packData.activeZone || entry.id))
    || (packData.zones || [])[0];
  if (!zone) return { zone: null, difficulty: null, packs: [] };
  const difficulty = resolveDifficulty(packData, zone, difficultyId || zone.difficulty);
  const types = assignPackTypes(zone.anchors || [], difficulty, rng);
  const packs = (zone.anchors || []).map((anchor, index) => {
    const packType = types[index];
    const range = anchor.size || sizeRange(packData, zone.sizeProfile || "full", packType);
    const size = randInt(rng, range[0], range[1]);
    const members = composeMembers({
      anchor,
      packType,
      size,
      difficulty,
      enemiesById,
      affixData,
      rng,
    });
    return {
      id: anchor.id,
      type: packType,
      anchor,
      members,
    };
  });
  return { zone, difficulty, packs };
}

export function assignPackTypes(anchors, difficulty, rng) {
  const types = anchors.map((anchor) => anchor.packType || rollPackType(rng, difficulty));
  const indexOf = (id) => anchors.findIndex((anchor) => anchor.id === id);
  for (let guard = 0; guard < 8; guard++) {
    let changed = false;
    for (let i = 0; i < anchors.length; i++) {
      if (types[i] !== "rare") continue;
      for (const neighborId of anchors[i].neighbors || []) {
        const j = indexOf(neighborId);
        if (j < 0 || types[j] !== "rare" || j === i) continue;
        const downgrade = anchors[j].packType === "rare" ? i : j;
        if (anchors[downgrade].packType === "rare") continue;
        types[downgrade] = "blue";
        changed = true;
      }
    }
    if (!changed) break;
  }
  return types;
}

export function rollPackType(rng, difficulty) {
  const rare = difficulty.rareShare ?? 0.12;
  const blue = difficulty.blueShare ?? 0.33;
  const roll = rng();
  if (roll < rare) return "rare";
  if (roll < rare + blue) return "blue";
  return "plain";
}

function composeMembers({ anchor, packType, size, difficulty, enemiesById, affixData, rng }) {
    const typeIds = pickTypes(anchor.types || [], packType, enemiesById);
  const ids = fillSlots(typeIds, size, enemiesById, packType);
  const rarities = assignRarities(ids, packType, difficulty, enemiesById, rng);
  return ids.map((enemyId, index) => {
    const rarity = rarities[index];
    const def = enemiesById[enemyId];
    const rolled = rollAffixes(rng, rarity, affixData, {
      affixBonus: difficulty.rareAffixBonus || 0,
      bias: def?.affixBias || [],
    });
    const slot = slotOffset(index, ids.length, def?.role);
    return {
      enemyId,
      rarity,
      affixIds: rolled.map((affix) => affix.id),
      affixes: rolled,
      tileX: anchor.tileX + slot.dx,
      tileY: anchor.tileY + slot.dy,
      role: def?.role || "melee",
    };
  });
}

function pickTypes(types, packType, enemiesById) {
  const known = types.filter((id) => enemiesById[id]);
  if (known.length <= 1) return known;
  if (packType === "rare") return known.slice(0, Math.min(3, known.length));
  return known.slice(0, Math.min(known.length, 2));
}

function fillSlots(typeIds, size, enemiesById, packType) {
  const defs = typeIds.map((id) => enemiesById[id]).filter(Boolean);
  const support = defs.filter((def) => def.role === "support");
  const others = defs.filter((def) => def.role !== "support");
  const members = [];
  if (support.length && (packType !== "plain" || others.length === 0)) {
    members.push(support[0].id);
  }
  const pool = (others.length ? others : defs).map((def) => def.id);
  if (!pool.length) return members;
  let n = 0;
  while (members.length < size) {
    members.push(pool[n % pool.length]);
    n += 1;
  }
  return members;
}

function assignRarities(ids, packType, difficulty, enemiesById, rng) {
  const rarities = ids.map(() => "common");
  if (packType === "plain" || !ids.length) return rarities;
  if (packType === "blue") {
    const n = Math.min(ids.length, randInt(rng, difficulty.blueLeaders[0], difficulty.blueLeaders[1]));
    for (const index of pickIndexes(rng, ids.length, n)) rarities[index] = "magic";
    return rarities;
  }
  let rareAt = 0;
  let best = -1;
  ids.forEach((id, index) => {
    const hp = enemiesById[id]?.hp || 0;
    if (hp > best) {
      best = hp;
      rareAt = index;
    }
  });
  rarities[rareAt] = "rare";
  const blueCount = Math.min(ids.length - 1, randInt(rng, difficulty.rareBlues[0], difficulty.rareBlues[1]));
  const open = ids.map((_, index) => index).filter((index) => index !== rareAt);
  for (const index of pickIndexes(rng, open.length, blueCount).map((slot) => open[slot])) {
    rarities[index] = "magic";
  }
  return rarities;
}

function pickIndexes(rng, length, count) {
  const bag = [];
  for (let i = 0; i < length; i++) bag.push(i);
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const swap = bag[i];
    bag[i] = bag[j];
    bag[j] = swap;
  }
  return bag.slice(0, Math.max(0, count));
}

function slotOffset(index, count, role) {
  if (count <= 1) return { dx: 0, dy: 0 };
  const back = role === "ranged" || role === "caster" || role === "support";
  // Larger packs stand on a wider ring so bodies do not share a tile.
  const ring = (back ? 1.7 : 1.15) + Math.max(0, count - 8) * 0.07;
  const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
  return {
    dx: Math.round(Math.cos(angle) * ring),
    dy: Math.round(Math.sin(angle) * ring * 0.85),
  };
}

function randInt(rng, lo, hi) {
  const a = Math.min(lo, hi);
  const b = Math.max(lo, hi);
  return a + Math.floor(rng() * (b - a + 1));
}

export function validatePacks(file, enemiesById) {
  const errors = [];
  if (!file || !file.difficulties || !file.zones) {
    errors.push("data/packs.json needs difficulties and zones.");
    return errors;
  }
  if (!file.difficulties.normal || !file.difficulties.cruel || !file.difficulties.merciless) {
    errors.push("data/packs.json needs normal, cruel, and merciless difficulty rows.");
  }
  const zoneIds = new Set();
  for (const zone of file.zones) {
    if (!zone.id) {
      errors.push("A pack zone is missing an id.");
      continue;
    }
    if (zoneIds.has(zone.id)) errors.push(`Two pack zones share the id "${zone.id}".`);
    zoneIds.add(zone.id);
    const anchors = new Set();
    for (const anchor of zone.anchors || []) {
      if (!anchor.id) errors.push(`Zone "${zone.id}" has an anchor without an id.`);
      else if (anchors.has(anchor.id)) errors.push(`Zone "${zone.id}" has two anchors named "${anchor.id}".`);
      anchors.add(anchor.id);
      for (const enemyId of anchor.types || []) {
        if (!enemiesById[enemyId]) {
          errors.push(`Pack anchor "${anchor.id}" lists "${enemyId}", which is not in data/enemies.json.`);
        }
      }
      if (anchor.packType && !["plain", "blue", "rare"].includes(anchor.packType)) {
        errors.push(`Pack anchor "${anchor.id}" has packType "${anchor.packType}". Use plain, blue, or rare.`);
      }
    }
    for (const anchor of zone.anchors || []) {
      for (const neighbor of anchor.neighbors || []) {
        if (!anchors.has(neighbor)) {
          errors.push(`Pack anchor "${anchor.id}" lists neighbor "${neighbor}", which is not in the zone.`);
        }
      }
    }
  }
  if (file.activeZone && !zoneIds.has(file.activeZone)) {
    errors.push(`data/packs.json activeZone "${file.activeZone}" does not match a zone id.`);
  }
  return errors;
}
