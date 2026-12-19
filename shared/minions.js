// Summoned skeleton, archer, and golem numbers. Charm basic attacks and
// Call Skeleton both read this table so a raised warrior is the same fighter
// either way. Level scaling follows monster life and player damage.

import { levelDamageMult } from "./balance.js";

export const MINION_KITS = {
  skeleton: {
    hp: 96,
    damage: 14,
    speed: 156,
    radius: 8,
    attackRange: 34,
    attackCooldown: 0.48,
    aggroRange: 280,
    leashRange: 440,
    spawnLock: 1.05,
    ranged: false,
    countsAs: 1,
  },
  archer: {
    hp: 72,
    damage: 12,
    speed: 142,
    radius: 8,
    attackRange: 210,
    attackCooldown: 0.82,
    aggroRange: 300,
    leashRange: 440,
    spawnLock: 0.7,
    ranged: true,
    countsAs: 1,
  },
  golem: {
    hp: 220,
    damage: 22,
    speed: 102,
    radius: 14,
    attackRange: 32,
    attackCooldown: 0.7,
    aggroRange: 260,
    leashRange: 440,
    spawnLock: 0.85,
    ranged: false,
    countsAs: 3,
  },
};

export function minionKit(kind) {
  return MINION_KITS[kind] || MINION_KITS.skeleton;
}

export function minionLevelScale(level) {
  const lv = Math.max(1, level | 0);
  return {
    life: 1 + (lv - 1) * 0.09,
    damage: levelDamageMult(lv),
  };
}

// Weapon minionHp / minionDamage / minionSpeed are the level-1 bases.
// Missing weapon fields fall back to the kit so Call Skeleton still has a body.
export function minionStats(kind, { level = 1, weapon = null } = {}) {
  const kit = minionKit(kind);
  const scale = minionLevelScale(level);
  const baseHp = Number(weapon?.minionHp) > 0 ? Number(weapon.minionHp) : kit.hp;
  const baseDamage = Number(weapon?.minionDamage) > 0 ? Number(weapon.minionDamage) : kit.damage;
  const baseSpeed = Number(weapon?.minionSpeed) > 0 ? Number(weapon.minionSpeed) : kit.speed;
  return {
    ...kit,
    kind: MINION_KITS[kind] ? kind : "skeleton",
    baseHp,
    baseDamage,
    baseSpeed,
    hp: Math.max(1, Math.round(baseHp * scale.life)),
    damage: Math.max(1, baseDamage * scale.damage),
    speed: baseSpeed,
    level: Math.max(1, level | 0),
  };
}
