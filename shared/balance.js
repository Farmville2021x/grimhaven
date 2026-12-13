// Knobs for movement and bag size. Weapon damage lives in data/items.json.
// Monster health lives in data/enemies.json. This file is only the shared pace.

export const TICK_HZ = 30;
export const PLAYER_SPEED = 172;
export const PLAYER_RADIUS = 10;
export const INVENTORY_SLOTS = 24;
export const PICKUP_RANGE = 44;
export const TALK_RANGE = 56;
export const DROP_LOCK_MS = 8000;

export function xpToNext(level) {
  return 28 + (level - 1) * 22;
}

export function maxHpFor(level) {
  return 100 + (level - 1) * 12;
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
