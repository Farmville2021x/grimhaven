// Turns a prepared skill into hits, projectiles, minions, and pending effects.
// The world fills summon bodies from shared/minions.js so Call Skeleton and
// the charm raise the same fighter.

import { minionKit } from "../shared/minions.js";

function casterId(api) {
  return api?.ownerId || api?.player?.id || null;
}

function gemIdOf(plan) {
  return plan?.def?.id || null;
}

function projectileStyle(fx, plan) {
  // Bow gems stay arrows even when the shot is fire or cold.
  if (plan?.def?.allowedWeapons?.[0] === "bow") return "bow";
  if (fx === "bone" || fx === "poison") return "necro";
  if (fx === "fire" || fx === "cold" || fx === "bolt") return "magic";
  return "bow";
}

const BATCH2 = new Set(["ram_charge", "rending_strike", "riposte"]);
const BATCH3 = new Set(["dread_shout", "pyre_brand", "judgment_leap"]);
const BATCH4 = new Set(["shadow_step", "fan_of_knives", "serrated_dance"]);
const BATCH5 = new Set(["venom_edge", "razor_gale", "throat_cut"]);
const BATCH6 = new Set(["tumble", "thousand_cuts"]);
const PAINTED_BOOM = new Set(["ram_charge", "dread_shout", "judgment_leap"]);

// A linked fire, cold, or lightning support repaints the swing.
// Damage, mana, and cooldowns stay on the numbers already in the gem.
// Pyre Brand is already on fire, so only a support element changes its color.
function effectColor(plan, fallback) {
  const id = plan?.def?.id;
  if (!BATCH2.has(id) && !BATCH3.has(id) && !BATCH4.has(id) && !BATCH5.has(id) && !BATCH6.has(id)) return fallback;
  const fire = (plan.mods?.fireMore || 0) > 0;
  const cold = (plan.mods?.coldMore || 0) > 0;
  const lightning = (plan.mods?.lightningMore || 0) > 0;
  if (BATCH2.has(id)) {
    if (fire || plan.shape?.burn) return "#ff6a28";
    if (cold) return "#9fd4ff";
    if (lightning) return "#f4e27a";
    return fallback;
  }
  if (fire) return "#ff6a28";
  if (cold) return "#9fd4ff";
  if (lightning) return "#f4e27a";
  return fallback;
}

// id and gemId tell the client which character cast which skill.
// casterId is the same player, kept for the bow and bolt effects.
function skillEvent(api, plan, fields) {
  const id = casterId(api);
  api.event({
    kind: "skill",
    id,
    casterId: id,
    gemId: gemIdOf(plan),
    attackRate: plan?.attackRate || 1,
    attackAnim: plan?.attackAnim || 0,
    ...fields,
  });
}

function angleDiff(a, b) {
  let d = Math.abs(a - b) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

function damageOf(plan, enemy, api, extra = 1) {
  let amount = Math.max(1, api.baseDamage() * (plan.shape.damage || 1) * plan.damageMul * extra);
  const below = plan.shape.executeBelow || plan.mods.executeBelow;
  const more = (plan.shape.executeMore || 0) + (plan.mods.executeMore || 0);
  if (below && more && enemy?.maxHp && enemy.hp <= enemy.maxHp * below) amount *= 1 + more;
  const ailment = 1 + (plan.mods.poisonPct || 0) * 0 + qualityAilment(plan);
  return Math.max(1, Math.round(amount * (ailment > 0 ? 1 : 1)));
}

function qualityAilment(plan) {
  return 0;
}

function statuses(plan, amount) {
  const info = {};
  const ailment = 1;
  if ((plan.shape.burn || plan.mods.burnChance) && (plan.shape.burn || Math.random() < plan.mods.burnChance)) {
    info.burn = { dps: Math.max(1, Math.round(amount * (plan.shape.burn || 0.28) * ailment)), duration: 3 };
  }
  const slow = plan.shape.slow || (plan.mods.slowChance && Math.random() < plan.mods.slowChance ? plan.mods.slowAmount : 0);
  if (slow) info.slow = { amount: slow, duration: 2 };
  return info;
}

function dot(plan, enemy, amount, api, kind, pct) {
  if (!(pct > 0) || !enemy) return;
  const dps = Math.max(1, Math.round((amount * pct) / 4));
  api.dot(enemy, { kind, dps, duration: 4, ownerId: api.ownerId });
}

function strike(plan, enemy, api, amount, kind) {
  if (!enemy || enemy.dead) return;
  const info = {
    kind,
    style: plan.def?.allowedWeapons?.[0] || "magic",
    fromX: api.player.x,
    fromY: api.player.y,
    ...statuses(plan, amount),
  };
  api.damage(enemy, amount, info);
  dot(plan, enemy, amount, api, "bleed", (plan.shape.bleed || 0) + (plan.mods.bleedPct || 0));
  dot(plan, enemy, amount, api, "poison", (plan.shape.poison || 0) + (plan.mods.poisonPct || 0));
  if (plan.mods.shockChance && Math.random() < plan.mods.shockChance) {
    api.shock(enemy, plan.mods.shockAmount || 0.15, 3);
  }
  if (plan.mods.chains > 0 && kind !== "chain") jumpFrom(plan, enemy, api, amount * 0.75, plan.mods.chains);
}

function jumpFrom(plan, from, api, amount, jumps) {
  let current = from;
  let left = jumps;
  const seen = new Set([from.id]);
  while (left > 0) {
    let next = null;
    let best = 160;
    for (const enemy of api.enemies()) {
      if (enemy.dead || seen.has(enemy.id)) continue;
      const dist = Math.hypot(enemy.x - current.x, enemy.y - current.y);
      if (dist < best) {
        best = dist;
        next = enemy;
      }
    }
    if (!next) break;
    seen.add(next.id);
    skillEvent(api, plan, { fx: "chain", x: current.x, y: current.y, x2: next.x, y2: next.y, color: plan.color });
    strike(plan, next, api, Math.max(1, Math.round(amount)), "chain");
    current = next;
    left -= 1;
    amount *= 0.85;
  }
}

function enemiesIn(api, x, y, radius) {
  return api.enemies().filter((enemy) => !enemy.dead && Math.hypot(enemy.x - x, enemy.y - y) <= radius + (enemy.radius || 0));
}

function melee(plan, api, angle) {
  const shape = plan.shape;
  const arc = shape.arc ?? 1.2;
  const range = shape.range || 48;
  let hits = 0;
  for (const enemy of api.enemies()) {
    if (enemy.dead) continue;
    const dist = Math.hypot(enemy.x - api.player.x, enemy.y - api.player.y);
    if (dist > range + (enemy.radius || 0)) continue;
    if (arc < 6) {
      const aim = Math.atan2(enemy.y - api.player.y, enemy.x - api.player.x);
      if (angleDiff(aim, angle) > arc / 2) continue;
    }
    strike(plan, enemy, api, damageOf(plan, enemy, api), "melee");
    hits += 1;
  }
  const fiery = (plan.mods.fireMore || 0) > 0 || plan.shape.burn;
  skillEvent(api, plan, {
    fx: fiery ? "fire" : plan.fx,
    x: api.player.x,
    y: api.player.y,
    angle,
    radius: range,
    arc,
    color: fiery ? "#ff6a28" : effectColor(plan, plan.color),
  });
  api.event({
    kind: "slash",
    id: casterId(api),
    gemId: gemIdOf(plan),
    x: api.player.x,
    y: api.player.y,
    angle,
    style: "sword",
    hit: hits > 0,
  });
}

function shoot(plan, api, angle, origin) {
  const shape = plan.shape;
  const count = Math.max(1, shape.count || 1);
  const spread = shape.spread || 0;
  const start = angle - spread * (count - 1) / 2;
  for (let i = 0; i < count; i++) {
    const aim = count === 1 ? angle : start + spread * i;
    api.projectile({
      x: origin?.x,
      y: origin?.y,
      angle: aim,
      damage: damageOf(plan, null, api),
      speed: shape.speed || 460,
      range: shape.range || 280,
      splash: shape.splash || 0,
      pierce: shape.pierce || 0,
      chains: shape.chains || 0,
      fork: shape.fork || 0,
      color: effectColor(plan, plan.color),
      style: projectileStyle(plan.fx, plan),
      gemId: plan.def?.id || undefined,
      burn: statuses(plan, damageOf(plan, null, api)).burn || null,
      burnGround: shape.burnGround || 0,
      slow: shape.slow ? { amount: shape.slow, duration: 2 } : null,
      poison: (shape.poison || 0) + (plan.mods.poisonPct || 0),
      bleed: (shape.bleed || 0) + (plan.mods.bleedPct || 0),
      shock: plan.mods.shockChance || 0,
      shockAmount: plan.mods.shockAmount || 0,
      fx: plan.fx || "",
    });
  }
  const shot = { fx: plan.fx, x: api.player.x, y: api.player.y, angle, color: effectColor(plan, plan.color), count };
  if (shape.splash) shot.splash = shape.splash;
  if (shape.burnGround) shot.burnGround = shape.burnGround;
  skillEvent(api, plan, shot);
}

function nova(plan, api, x, y, radius, extra) {
  for (const enemy of enemiesIn(api, x, y, radius)) {
    strike(plan, enemy, api, damageOf(plan, enemy, api), "spell");
  }
  skillEvent(api, plan, { fx: plan.fx, x, y, radius, color: plan.color, ...(extra || {}) });
  const boom = { kind: "explosion", x, y, radius, style: "magic" };
  if (PAINTED_BOOM.has(plan?.def?.id) || plan?.def?.id === "rime_ring") {
    boom.id = casterId(api);
    boom.casterId = casterId(api);
    boom.gemId = gemIdOf(plan);
  }
  api.event(boom);
}

function chargeHits(plan) {
  return (plan.shape.radius || 0) > 0 && (plan.shape.damage || 0) > 0 && !plan.shape.back;
}

function chargeReach(api, enemy) {
  return (api.player.radius || 10) + (enemy.radius || 0);
}

function overlappingEnemy(api, ux, uy) {
  for (const enemy of api.enemies()) {
    if (!enemy || enemy.dead) continue;
    const along = (enemy.x - api.player.x) * ux + (enemy.y - api.player.y) * uy;
    if (along < -1e-3) continue;
    if (Math.hypot(enemy.x - api.player.x, enemy.y - api.player.y) <= chargeReach(api, enemy) + 1e-6) {
      return enemy;
    }
  }
  return null;
}

// First body contact along a charge step. The warrior stops at the near
// edge of that circle so the dash does not sail through the foe.
function firstChargeContact(api, x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (!(len > 0)) return null;
  const ux = dx / len;
  const uy = dy / len;
  let best = null;
  for (const enemy of api.enemies()) {
    if (!enemy || enemy.dead) continue;
    const reach = chargeReach(api, enemy);
    const ex = enemy.x - x0;
    const ey = enemy.y - y0;
    const along = ex * ux + ey * uy;
    const perp = -ex * uy + ey * ux;
    if (along < -1e-3) continue;
    if (Math.abs(perp) >= reach) continue;
    const half = Math.sqrt(Math.max(0, reach * reach - perp * perp));
    let t = along - half;
    if (Math.hypot(ex, ey) <= reach + 1e-6) t = 0;
    if (t < -1e-6 || t > len + 1e-6) continue;
    if (!best || t < best.t) best = { enemy, t, x: x0 + ux * t, y: y0 + uy * t };
  }
  return best;
}

function settleCharge(api, x, y, ux, uy) {
  if (api.move(x, y)) return true;
  for (let back = 0.5; back <= 16; back += 0.5) {
    if (api.move(x - ux * back, y - uy * back)) return true;
  }
  return false;
}

function dash(plan, api, angle) {
  const back = plan.shape.back ? angle + Math.PI : angle;
  const step = 12;
  const distance = plan.shape.distance || 120;
  const fromX = api.player.x;
  const fromY = api.player.y;
  const ux = Math.cos(back);
  const uy = Math.sin(back);
  const stopOnHit = chargeHits(plan);
  let moved = 0;
  if (!(stopOnHit && overlappingEnemy(api, ux, uy))) {
    while (moved < distance) {
      const nx = api.player.x + ux * step;
      const ny = api.player.y + uy * step;
      if (stopOnHit) {
        const hit = firstChargeContact(api, api.player.x, api.player.y, nx, ny);
        if (hit) {
          settleCharge(api, hit.x, hit.y, ux, uy);
          break;
        }
      }
      if (!api.move(nx, ny)) break;
      moved += step;
    }
  }
  if (plan.shape.invuln) api.player.tumbleUntil = api.clock + plan.shape.invuln;
  if ((plan.shape.radius || 0) > 0 && (plan.shape.damage || 0) > 0) {
    nova(plan, api, api.player.x, api.player.y, plan.shape.radius, {
      angle: back,
      color: effectColor(plan, plan.color),
    });
  } else {
    const roll = { fx: plan.fx, x: api.player.x, y: api.player.y, angle: back, color: effectColor(plan, plan.color) };
    // Tumble needs the departure so the dust trail can stay on the roll.
    if (plan.def?.id === "tumble") {
      roll.x2 = fromX;
      roll.y2 = fromY;
    }
    skillEvent(api, plan, roll);
  }
}

function blink(plan, api, angle) {
  const fromX = api.player.x;
  const fromY = api.player.y;
  let target = null;
  let best = plan.shape.range || 160;
  for (const enemy of api.enemies()) {
    if (enemy.dead) continue;
    const dist = Math.hypot(enemy.x - api.player.x, enemy.y - api.player.y);
    if (dist < best && api.los(api.player.x, api.player.y, enemy.x, enemy.y)) {
      best = dist;
      target = enemy;
    }
  }
  if (target) {
    const away = Math.atan2(target.y - api.player.y, target.x - api.player.x);
    const nx = target.x + Math.cos(away) * 22;
    const ny = target.y + Math.sin(away) * 22;
    if (!api.move(nx, ny)) api.move(target.x, target.y);
    if ((plan.shape.damage || 0) > 0) strike(plan, target, api, damageOf(plan, target, api), "melee");
  } else {
    api.move(api.player.x + Math.cos(angle) * Math.min(80, plan.shape.range || 80), api.player.y + Math.sin(angle) * Math.min(80, plan.shape.range || 80));
  }
  if (plan.shape.smoke) {
    nova({ ...plan, shape: { ...plan.shape, damage: 0.2 } }, api, api.player.x, api.player.y, plan.shape.smoke, {
      x2: fromX,
      y2: fromY,
      angle,
    });
  } else skillEvent(api, plan, {
    fx: plan.fx,
    x: api.player.x,
    y: api.player.y,
    x2: fromX,
    y2: fromY,
    angle,
    color: effectColor(plan, plan.color),
  });
}

function leap(plan, api) {
  const aim = api.aim || { x: api.player.x, y: api.player.y };
  api.move(aim.x, aim.y);
  nova(plan, api, api.player.x, api.player.y, plan.shape.radius || 48, {
    angle: api.player.facing,
    color: effectColor(plan, plan.color),
  });
}

function chainSkill(plan, api, angle) {
  let first = null;
  let best = plan.shape.range || 220;
  const ax = api.player.x + Math.cos(angle) * 40;
  const ay = api.player.y + Math.sin(angle) * 40;
  for (const enemy of api.enemies()) {
    if (enemy.dead) continue;
    const dist = Math.hypot(enemy.x - ax, enemy.y - ay);
    if (dist < best) {
      best = dist;
      first = enemy;
    }
  }
  if (!first) {
    skillEvent(api, plan, { fx: "chain", x: api.player.x, y: api.player.y, x2: ax, y2: ay, color: plan.color });
    return;
  }
  skillEvent(api, plan, { fx: "chain", x: api.player.x, y: api.player.y, x2: first.x, y2: first.y, color: plan.color });
  const hits = plan.shape.jumps || 4;
  strike(plan, first, api, damageOf(plan, first, api), "chain");
  jumpFrom(plan, first, api, damageOf(plan, first, api) * 0.85, Math.max(0, hits - 1));
}

function queue(api, effect) {
  if (!api.player.gemPending) api.player.gemPending = [];
  api.player.gemPending.push(effect);
}

export function performSkill(plan, angle, api) {
  const kind = plan.shape.kind;
  api.player.facing = angle;
  // Observers and the caster share one event, so both play Skill_necro_<gemId>.
  api.event({
    kind: "skillCast",
    casterId: api.player.id,
    gemId: plan.def?.id || "",
    x: api.player.x,
    y: api.player.y,
    angle,
    fx: plan.fx || "",
    color: plan.color || "",
  });
  if (kind === "melee") melee(plan, api, angle);
  else if (kind === "projectile") shoot(plan, api, angle);
  else if (kind === "nova") nova(plan, api, api.player.x, api.player.y, plan.shape.radius || 60);
  else if (kind === "dash") dash(plan, api, angle);
  else if (kind === "blink") blink(plan, api, angle);
  else if (kind === "leap") leap(plan, api);
  else if (kind === "chain") chainSkill(plan, api, angle);
  else if (kind === "ground") {
    const aim = api.aim || {
      x: api.player.x + Math.cos(angle) * Math.min(160, plan.shape.range || 160),
      y: api.player.y + Math.sin(angle) * Math.min(160, plan.shape.range || 160),
    };
    const radius = plan.shape.radius || 40;
    const delay = plan.shape.delay || 0.4;
    const id = casterId(api);
    const gemId = gemIdOf(plan);
    // Arrow Rain and Falling Star need the telegraph as soon as the cast starts.
    if (gemId === "arrow_rain" || gemId === "falling_star") {
      skillEvent(api, plan, {
        fx: plan.fx,
        x: api.player.x,
        y: api.player.y,
        angle,
        color: plan.color,
        x2: aim.x,
        y2: aim.y,
        delay,
      });
    }
    api.event({
      kind: "mark",
      x: aim.x,
      y: aim.y,
      radius,
      color: plan.color,
      delay,
      id,
      casterId: id,
      gemId,
    });
    queue(api, {
      t: delay,
      kind: "ground",
      x: aim.x,
      y: aim.y,
      radius: plan.shape.radius || 48,
      hits: plan.shape.linger ? Math.max(2, Math.round(plan.shape.linger / 0.8)) : 1,
      every: plan.shape.linger ? 0.8 : 0,
      plan,
    });
  } else if (kind === "summon") summon(plan, api);
  else if (kind === "detonate") detonate(plan, api);
  else if (kind === "guard") guard(plan, api);
  else if (kind === "buff") buff(plan, api);
  else if (kind === "shout") shout(plan, api);
  else if (kind === "barrage") {
    queue(api, {
      t: 0.05,
      kind: "barrage",
      left: plan.shape.ticks || 4,
      every: plan.shape.interval || 0.25,
      angle,
      plan,
    });
    const opening = { fx: plan.fx, x: api.player.x, y: api.player.y, angle, color: effectColor(plan, plan.color) };
    if (plan.def?.id === "soul_drain") {
      const reach = plan.shape.line || 200;
      opening.x2 = api.player.x + Math.cos(angle) * reach;
      opening.y2 = api.player.y + Math.sin(angle) * reach;
      opening.duration = (plan.shape.ticks || 5) * (plan.shape.interval || 0.24);
    }
    skillEvent(api, plan, opening);
  } else if (kind === "curse") curse(plan, api, angle);
  // Pitch Arrow lights the ground where the arrow lands, not where it was aimed.
  if (plan.shape.burnGround && plan.shape.kind !== "projectile") {
    queue(api, {
      t: 0.2,
      kind: "ground",
      x: api.aim?.x || api.player.x + Math.cos(angle) * 80,
      y: api.aim?.y || api.player.y + Math.sin(angle) * 80,
      radius: 36,
      hits: Math.max(2, Math.round(plan.shape.burnGround / 0.8)),
      every: 0.8,
      plan: { ...plan, shape: { ...plan.shape, damage: 0.25, burn: 0.4 } },
    });
  }
}

function summon(plan, api) {
  const kind = plan.shape.summon || "skeleton";
  const kit = minionKit(kind);
  const less = Math.max(0.35, 1 - (plan.mods.minionLess || 0));
  const lifeMul = plan.mods.minionLifeMore * less * (1 + (plan.def?.qualityInfo?.stat === "minion" ? plan.gem.quality * 0.01 : 0));
  const dmgMul = plan.mods.minionDamageMore * less;
  const count = 1 + (plan.mods.extraMinions || 0);
  for (let i = 0; i < count; i++) {
    const ang = api.player.facing + Math.PI + i * 0.4;
    api.summon({
      x: api.player.x + Math.cos(ang) * 24,
      y: api.player.y + Math.sin(ang) * 24,
      lifeMul,
      damageMul: dmgMul,
      radius: kit.radius,
      attackRange: kit.attackRange,
      ranged: !!kit.ranged,
      countsAs: kit.countsAs || 1,
      explodeOnDeath: plan.mods.minionExplode > 0,
      explodeDamage: Math.max(4, Math.round(kit.hp * (plan.mods.minionExplode || 0))),
      explodeRadius: 48 * (plan.mods.areaMore || 1),
      color: plan.color,
      kind,
    });
  }
  api.event({ kind: "summon", x: api.player.x, y: api.player.y, ownerId: api.ownerId, minionKind: kind });
  skillEvent(api, plan, { fx: "summon", x: api.player.x, y: api.player.y, color: plan.color });
}

function detonate(plan, api) {
  const list = api.minions();
  if (!list.length) {
    skillEvent(api, plan, { fx: "boom", x: api.player.x, y: api.player.y, radius: 20, color: plan.color });
    api.say("You have no skeleton to detonate.");
    return;
  }
  let best = list[0];
  let bestD = Infinity;
  const aim = api.aim || api.player;
  for (const minion of list) {
    const dist = Math.hypot(minion.x - aim.x, minion.y - aim.y);
    if (dist < bestD) {
      best = minion;
      bestD = dist;
    }
  }
  const x = best.x;
  const y = best.y;
  api.killMinion(best);
  // fx "charnel" plus gemId tell the client to play the corpse burst.
  // Other novas keep their own fx, including a failed detonate's small boom.
  nova({ ...plan, fx: "charnel" }, api, x, y, plan.shape.radius || 52);
}

function guard(plan, api) {
  const duration = (plan.shape.duration || 4) * (plan.durationScale || 1);
  const reduction = (plan.shape.reduction || 0) * (1 + (plan.mods.buffMore || 0));
  api.player.gemAura = {
    until: api.clock + duration,
    reduction,
    riposte: plan.shape.riposte ? 1 : 0,
  };
  const guardEvent = {
    fx: "guard",
    x: api.player.x,
    y: api.player.y,
    radius: 28,
    color: effectColor(plan, plan.color),
  };
  if (plan.def?.id === "riposte") guardEvent.angle = api.player.facing;
  // Bone Cage stays up for the same window as the damage reduction.
  if (plan.def?.id === "bone_cage") guardEvent.duration = duration;
  skillEvent(api, plan, guardEvent);
}

function buff(plan, api) {
  const duration = (plan.shape.duration || 8) * (plan.durationScale || 1);
  api.player.gemAura = {
    until: api.clock + duration,
    burn: !!plan.shape.burn,
    poison: !!plan.shape.poison,
    burnDps: 3,
  };
  if (plan.shape.minions) {
    for (const minion of api.minions()) minion.commandUntil = api.clock + duration;
  }
  const painted = plan.def?.id === "pyre_brand" || plan.def?.id === "venom_edge";
  const buffEvent = {
    fx: plan.fx || "buff",
    x: api.player.x,
    y: api.player.y,
    radius: 32,
    color: painted ? effectColor(plan, plan.color) : plan.color,
    ...(painted ? { angle: api.player.facing } : {}),
  };
  // Grave Command stays up for the same window as the minion frenzy.
  if (plan.def?.id === "grave_command") buffEvent.duration = duration;
  skillEvent(api, plan, buffEvent);
}

function shout(plan, api) {
  const duration = (plan.shape.duration || 5) * (plan.durationScale || 1);
  api.player.dreadUntil = api.clock + duration;
  api.player.dreadLess = (plan.shape.less || 0.2) * (1 + (plan.mods.buffMore || 0));
  api.player.dreadRadius = plan.shape.radius || 100;
  nova({ ...plan, shape: { ...plan.shape, damage: 0 } }, api, api.player.x, api.player.y, plan.shape.radius || 100, {
    angle: api.player.facing,
    color: effectColor(plan, plan.color),
  });
}

function curse(plan, api, angle) {
  let best = null;
  let bestD = plan.shape.range || 220;
  for (const enemy of api.enemies()) {
    if (enemy.dead) continue;
    const dist = Math.hypot(enemy.x - api.player.x, enemy.y - api.player.y);
    const aim = Math.atan2(enemy.y - api.player.y, enemy.x - api.player.x);
    if (dist < bestD && angleDiff(aim, angle) < 0.6) {
      best = enemy;
      bestD = dist;
    }
  }
  if (!best) {
    api.say(`${plan.name} finds no one to curse.`);
    return;
  }
  const dps = Math.max(1, Math.round(api.baseDamage() * (plan.shape.damage || 0.4) * plan.damageMul / 3));
  const duration = (plan.shape.duration || 6) * (plan.durationScale || 1);
  api.dot(best, { kind: "rot", dps, duration, ownerId: api.ownerId, spread: plan.mods.curseSpread ? (plan.shape.radius || 70) : 0 });
  const curseEvent = { fx: "curse", x: best.x, y: best.y, radius: 26, color: plan.color };
  // Curse of Rot follows the cursed foe for the same window as the DoT.
  if (plan.def?.id === "curse_of_rot") {
    curseEvent.targetId = best.id;
    curseEvent.duration = duration;
  }
  skillEvent(api, plan, curseEvent);
}

export function tickGemEffects(player, dt, api) {
  const list = player.gemPending || [];
  const keep = [];
  for (const effect of list) {
    effect.t -= dt;
    if (effect.t > 0) {
      keep.push(effect);
      continue;
    }
    if (effect.kind === "ground") {
      for (const enemy of enemiesIn(api, effect.x, effect.y, effect.radius || 40)) {
        strike(effect.plan, enemy, api, damageOf(effect.plan, enemy, api), "spell");
      }
      const ground = {
        fx: effect.plan.fx || "rain",
        x: effect.x,
        y: effect.y,
        radius: effect.radius,
        color: effect.plan.color,
        delay: 0,
      };
      if (effect.burnGround) ground.burnGround = effect.burnGround;
      skillEvent(api, effect.plan, ground);
      effect.hits -= 1;
      if (effect.hits > 0) {
        effect.t = effect.every || 0.8;
        keep.push(effect);
      }
    } else if (effect.kind === "barrage") {
      if (effect.plan.shape.line) {
        const reach = effect.plan.shape.line;
        for (const enemy of api.enemies()) {
          if (enemy.dead) continue;
          const dx = enemy.x - player.x;
          const dy = enemy.y - player.y;
          const along = dx * Math.cos(effect.angle) + dy * Math.sin(effect.angle);
          const side = Math.abs(-dx * Math.sin(effect.angle) + dy * Math.cos(effect.angle));
          if (along > 0 && along < reach && side < 18 + (enemy.radius || 0)) {
            const amount = damageOf(effect.plan, enemy, api);
            strike(effect.plan, enemy, api, amount, "spell");
            if (effect.plan.shape.heal) api.heal(Math.max(1, Math.round(amount * effect.plan.shape.heal)));
          }
        }
        const x2 = player.x + Math.cos(effect.angle) * reach;
        const y2 = player.y + Math.sin(effect.angle) * reach;
        const beam = { fx: "beam", x: player.x, y: player.y, x2, y2, color: effect.plan.color };
        if (effect.plan.def?.id === "soul_drain") {
          beam.duration = (effect.plan.shape.ticks || 5) * (effect.plan.shape.interval || 0.24);
        }
        skillEvent(api, effect.plan, beam);
      } else {
        melee(effect.plan, api, effect.angle);
      }
      effect.left -= 1;
      if (effect.left > 0) {
        effect.t = effect.every || 0.25;
        keep.push(effect);
      }
    }
  }
  player.gemPending = keep;
  for (const enemy of api.enemies()) {
    if (!enemy.gemDots?.length) continue;
    const alive = [];
    for (const row of enemy.gemDots) {
      if (row.until <= api.clock) continue;
      api.damage(enemy, row.dps * dt, { raw: true, kind: "spell", style: row.kind === "rot" ? "necro" : "magic", fromX: enemy.x, fromY: enemy.y });
      alive.push(row);
    }
    enemy.gemDots = alive;
  }
}

export function noteDotOnKill(enemy, api) {
  const rot = (enemy.gemDots || []).find((row) => row.kind === "rot" && row.spread);
  if (!rot) return;
  for (const other of enemiesIn(api, enemy.x, enemy.y, rot.spread)) {
    if (other.id === enemy.id) continue;
    api.dot(other, { kind: "rot", dps: rot.dps, duration: 4, ownerId: rot.ownerId, spread: 0 });
  }
  api.event({ kind: "skill", id: rot.ownerId || null, gemId: null, fx: "curse", x: enemy.x, y: enemy.y, radius: rot.spread, color: "#6a9848" });
}
