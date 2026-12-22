// Knobs for movement and bag size. Weapon damage lives in data/items.json.
// Monster health lives in data/enemies.json. This file is only the shared pace.

export const TICK_HZ = 30;
// World units per second. A fighter is about 38 units tall, so 88 is a
// grounded ARPG run of roughly 2.3 body lengths a second.
export const PLAYER_SPEED = 88;
export const PLAYER_RADIUS = 10;
export const INVENTORY_SLOTS = 24;
export const PICKUP_RANGE = 44;
export const TALK_RANGE = 56;
export const DROP_LOCK_MS = 8000;

// Levels 1–40 use the original straight lines. After 40, life, damage, and the
// cost of a level still rise, but more slowly, so level 100 is not absurd.
const EARLY_CAP = 40;

export function xpToNext(level) {
  const lv = Math.max(1, level | 0);
  // Early bars are thirty same-level common kills: 90, 120, 150, ...
  if (lv <= EARLY_CAP) return 90 + (lv - 1) * 30;
  return 1260 + (lv - EARLY_CAP) * 12;
}

// Monsters this many levels or more below the player grant no experience.
export const XP_UNDERLEVEL_CUTOFF = 15;

// Same-level common kills needed for one early level. Magic, rare, and boss
// multipliers still sit on top of this share.
export const XP_KILLS_PER_LEVEL = 30;

// A same-level common kill is worth about one thirtieth of a bar, so Act 1
// stays in the low teens instead of jumping several levels in one pack.
export const XP_COMMON_SHARE = 1 / XP_KILLS_PER_LEVEL;

export const XP_TIER_MULT = {
  common: 1,
  magic: 3,
  rare: 8,
  miniBoss: 10,
  actBoss: 14,
};

export function monsterBaseXp(level) {
  return Math.max(1, Math.round(xpToNext(level) * XP_COMMON_SHARE));
}

export function monsterXpValue(level, opts = {}) {
  const lv = Math.max(1, level | 0);
  let mult = XP_TIER_MULT.common;
  if (opts.actBoss) mult = XP_TIER_MULT.actBoss;
  else if (opts.miniBoss || opts.boss) mult = XP_TIER_MULT.miniBoss;
  else if (opts.rarityMult > 0) mult = opts.rarityMult;
  else if (opts.rarity === "rare") mult = XP_TIER_MULT.rare;
  else if (opts.rarity === "magic") mult = XP_TIER_MULT.magic;
  return Math.max(1, Math.round(monsterBaseXp(lv) * mult));
}

export function xpFromKill(playerLevel, enemyLevel, enemyXp) {
  if ((playerLevel | 0) - (enemyLevel | 0) >= XP_UNDERLEVEL_CUTOFF) return 0;
  return Math.max(0, enemyXp | 0);
}

export function enemyIsTrivial(playerLevel, enemyLevel) {
  return (playerLevel | 0) - (enemyLevel | 0) >= XP_UNDERLEVEL_CUTOFF;
}

export function enemyNameplate(name, level) {
  return `${name || "Monster"}  Lv. ${Math.max(1, level | 0)}`;
}

export function maxHpFor(level) {
  const lv = Math.max(1, level | 0);
  if (lv <= EARLY_CAP) return 100 + (lv - 1) * 12;
  return 568 + (lv - EARLY_CAP) * 6;
}

// Skills spend mana. Basic attacks do not, on any weapon.
// Level 1 is 70. Each level through 40 adds 6. After that the bar grows slower.
export function maxManaFor(level) {
  const lv = Math.max(1, level | 0);
  if (lv <= EARLY_CAP) return 70 + (lv - 1) * 6;
  return 304 + (lv - EARLY_CAP) * 3;
}

export function levelDamageMult(level) {
  const lv = Math.max(1, level | 0);
  if (lv <= EARLY_CAP) return 1 + (lv - 1) * 0.06;
  return 1 + 39 * 0.06 + (lv - EARLY_CAP) * 0.02;
}

// How close a fighter walks before stopping to attack.
export function attackStopRange(weapon) {
  const range = weapon?.range || 40;
  if (weapon?.style === "sword" || weapon?.style === "dual") return range * 0.7;
  return Math.min(range * 0.86, 250);
}

export function inAttackRange(weapon, distance, enemyRadius = 0) {
  const range = weapon?.range || 40;
  if (weapon?.style === "sword" || weapon?.style === "dual") {
    return distance <= range + enemyRadius * 0.3;
  }
  return distance <= range;
}
