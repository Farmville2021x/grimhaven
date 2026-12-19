// How monsters move and attack.
// Each monster's kit in data/enemies.json, and each affix in data/affixes.json,
// names one of the building blocks below: charge, leap, kite, burrow, and so on.
// Every attack shows a mark first. Nothing here stuns, freezes, or kills in one hit.

import { angleDiff, angleTo } from "../shared/move.js";

export const EFFECT_IDS = new Set([
  "melee", "leap", "flank", "skittish", "shove", "harpoon", "juggernaut", "blink",
  "bolt", "fan", "lob", "bounce", "spiral", "ironhide", "shield", "barbed", "thick_skull",
  "bone_cage", "second_wind", "pack_leader", "mender", "banner", "warcry", "bonded", "horn",
  "ember", "tar", "gas", "hex", "bones", "caltrops", "brute", "fleet", "bloodletter",
  "venomous", "frost", "cursed", "leech", "executioner", "summon", "gravedig", "crows",
  "lantern", "censer", "mourner", "heavy", "dive", "grab", "latch", "charge", "slam",
  "burrow", "dart", "cone", "sweep", "snare", "beam", "spin", "shockwave", "lunge",
  "play_dead", "cage", "statue", "kneel", "emerge", "kite", "pierce", "slip", "aegis",
  "cages",
]);

const PASSIVES = new Set([
  "ironhide", "shield", "barbed", "thick_skull", "bone_cage", "second_wind", "pack_leader",
  "mender", "bonded", "brute", "fleet", "bloodletter", "venomous", "frost", "cursed", "leech",
  "executioner", "juggernaut", "lantern", "mourner", "skittish", "ember", "censer", "aegis", "latch",
]);

const STANCES = new Set(["play_dead", "cage", "statue", "kneel", "emerge"]);

const NO_BASIC = new Set(["kite", "pierce", "heavy", "sweep", "spin", "slam", "beam", "shockwave", "dive"]);

const SUMMONS = {
  risen: { name: "Risen", hp: 16, damage: 4, speed: 51, shape: "ghoul", tint: "#6a7058", radius: 10 },
  hound: { name: "Hound", hp: 22, damage: 6, speed: 77, shape: "beast", tint: "#7a4a28", radius: 11 },
  sleeper: {
    name: "Sleeping Dead",
    hp: 20,
    damage: 5,
    speed: 46,
    shape: "villager",
    tint: "#5a6858",
    radius: 11,
    kit: [{ effect: "play_dead", params: { wake: 80, pose: "corpse" } }, { effect: "melee" }],
  },
  bell: { name: "Drowned", hp: 18, damage: 4, speed: 40, shape: "villager", tint: "#4a6870", radius: 11 },
  fresh: { name: "Fresh Dead", hp: 36, damage: 8, speed: 37, shape: "brute", tint: "#7d8a72", radius: 12, kit: [{ effect: "melee" }] },
};

export function unknownEffects(enemies, affixes) {
  const errors = [];
  for (const enemy of enemies || []) {
    for (const step of enemy.kit || []) {
      if (!EFFECT_IDS.has(step.effect)) errors.push(`Monster "${enemy.id}" uses unknown behavior "${step.effect}".`);
    }
  }
  for (const affix of affixes || []) {
    if (affix.enabled === false) continue;
    if (!EFFECT_IDS.has(affix.effect)) errors.push(`Affix "${affix.id}" uses unknown effect "${affix.effect}".`);
  }
  return errors;
}

export function compileLoadout(def, affixObjs) {
  const abilities = [];
  const passives = {};
  let moveStyle = "";
  let stance = null;
  const kitEffects = (def.kit || []).map((step) => step.effect);

  const add = (effect, params, source) => {
    const p = params || {};
    if (!effect || effect === "melee") return;
    if (effect === "kite" || effect === "pierce") {
      moveStyle = "kite";
      abilities.push(ability(effect === "pierce" ? "bolt" : "bolt", {
        cooldown: p.cooldown || (effect === "pierce" ? 1.7 : 1.35),
        windup: p.windup ?? 0.28,
        speed: p.speed || (effect === "pierce" ? 174 : 143),
        range: p.range || 240,
        damageMult: p.damageMult || (effect === "pierce" ? 1 : 0.85),
        style: effect === "pierce" ? "bolt" : "arrow",
        pierce: effect === "pierce",
      }, source, abilities.length));
      return;
    }
    if (effect === "flank") {
      passives.flank = p;
      if (!moveStyle) moveStyle = "flank";
      return;
    }
    if (effect === "skittish") {
      passives.skittish = p;
      return;
    }
    if (effect === "juggernaut") {
      passives.juggernaut = p;
      abilities.push(ability("charge", {
        cooldown: p.cooldown || 5.2,
        windup: p.windup || 0.62,
        range: p.range || 230,
        width: p.width || 26,
        speed: 133,
      }, source, abilities.length));
      return;
    }
    if (effect === "latch") {
      passives.latch = p;
      return;
    }
    if (STANCES.has(effect)) {
      stance = { effect, ...p, pose: p.pose || defaultPose(effect) };
      return;
    }
    if (PASSIVES.has(effect)) {
      passives[effect] = p;
      return;
    }
    abilities.push(ability(effect, p, source, abilities.length));
  };

  for (const step of def.kit || []) add(step.effect, step.params, "kit");
  for (const affix of affixObjs || []) add(affix.effect, affix.params, "affix");
  if (!moveStyle && abilities.some((item) => item.effect === "dive")) moveStyle = "air";

  const basicMelee = !kitEffects.some((effect) => NO_BASIC.has(effect)) || kitEffects.includes("melee");
  return { abilities, passives, moveStyle, stance, basicMelee };
}

function ability(effect, params, source, index) {
  return { key: `${effect}:${source}:${index}`, effect, params: params || {}, source };
}

function defaultPose(effect) {
  if (effect === "play_dead") return "corpse";
  if (effect === "cage") return "cage";
  if (effect === "statue") return "statue";
  if (effect === "kneel") return "kneel";
  if (effect === "emerge") return "hole";
  return "";
}

export function initMonster(e) {
  const load = e.loadout || { abilities: [], passives: {}, stance: null };
  e.passives = load.passives || {};
  e.cd = {};
  e.phase = null;
  e.telegraph = null;
  e.marks = null;
  e.dormant = false;
  e.pose = "";
  e.latchedId = null;
  e.cageHp = 0;
  e.cageT = 0;
  e.cageUsed = false;
  e.windUsed = false;
  e.digUsed = false;
  e.retreatT = 0;
  e.hasteT = 0;
  e.slowT = 0;
  e.hornT = 0;
  e.lit = false;
  e.lamp = Math.random() * 2;
  if (load.stance) {
    e.dormant = true;
    e.pose = load.stance.pose || "";
    e.wakeRange = load.stance.wake || 72;
  }
  e.moveStyle = load.moveStyle || "";
  e.basicMelee = load.basicMelee !== false;
  e.orbitSign = (e.id || "a").charCodeAt(0) % 2 === 0 ? 1 : -1;
  for (const item of load.abilities || []) e.cd[item.key] = 0.45 + Math.random() * 0.9;
}

export function tickMonster(e, dt, api) {
  if (!e || e.dead || e.banner) return;
  if (e.summoned && e.masterId) {
    const master = api.enemies().find((other) => other.id === e.masterId);
    if (!master || master.dead) {
      e.orphan = (e.orphan || 0) + dt;
      if (e.orphan > 6) {
        e.dead = true;
        e.noRespawn = true;
        return;
      }
    }
  }
  tickCooldowns(e, dt);
  tickLantern(e, dt);
  tickCenser(e, dt, api);
  if (tickLatch(e, dt, api)) return;
  if (e.phase) {
    stepPhase(e, dt, api);
    return;
  }
  if (e.dormant) {
    tickDormant(e, api);
    return;
  }
  const target = acquire(e, api);
  if (!target) {
    e.aggroed = false;
    idle(e, dt, api);
    return;
  }
  e.aggroed = true;
  if (Math.hypot(e.x - e.homeX, e.y - e.homeY) > (e.leash || 380)) {
    e.aggroed = false;
    api.move(e, e.homeX, e.homeY, e.speed * speedMul(e), dt);
    return;
  }
  e.facing = angleTo(e.x, e.y, target.ent.x, target.ent.y);
  const next = pickAbility(e, target, api);
  if (next) {
    beginAbility(e, next, target, api);
    return;
  }
  basicMove(e, target, dt, api);
}

function tickCooldowns(e, dt) {
  for (const key of Object.keys(e.cd || {})) if (e.cd[key] > 0) e.cd[key] -= dt;
  if (e.retreatT > 0) e.retreatT -= dt;
  if (e.hasteT > 0) e.hasteT -= dt;
  if (e.slowT > 0) e.slowT -= dt;
  if (e.hornT > 0) e.hornT -= dt;
  if (e.cageT > 0) {
    e.cageT -= dt;
    if (e.cageT <= 0) e.cageHp = 0;
  }
}

function tickLantern(e, dt) {
  if (!e.passives?.lantern) {
    e.lit = false;
    return;
  }
  e.lamp = (e.lamp || 0) + dt;
  const cycle = e.passives.lantern.cycle || 2.4;
  const dim = e.passives.lantern.dim || 0.85;
  e.lit = e.lamp % cycle >= dim;
}

function tickCenser(e, dt, api) {
  if (!e.passives?.censer || e.dormant) return;
  const moved = Math.hypot(e.x - (e.prevX ?? e.x), e.y - (e.prevY ?? e.y));
  e.prevX = e.x;
  e.prevY = e.y;
  if (moved < 1) return;
  e.censerAcc = (e.censerAcc || 0) + dt;
  if (e.censerAcc < 0.32) return;
  e.censerAcc = 0;
  const p = e.passives.censer;
  api.addHazard({
    kind: "smoke",
    x: e.x,
    y: e.y,
    radius: p.radius || 16,
    dps: p.dps || 5,
    ttl: p.ttl || 1.15,
    arm: 0.12,
    color: "#8aaa55",
  });
}

function tickLatch(e, dt, api) {
  if (!e.latchedId) return false;
  const player = api.players().find((p) => p.id === e.latchedId);
  if (!player || player.dead || api.safe(player)) {
    e.latchedId = null;
    return false;
  }
  const ang = (player.facing || 0) + Math.PI;
  e.x = player.x + Math.cos(ang) * 14;
  e.y = player.y + Math.sin(ang) * 14;
  e.latchAcc = (e.latchAcc || 0) + dt;
  if (e.latchAcc >= 0.5) {
    const dps = e.passives?.latch?.dps || 5;
    api.damagePlayer(player, dps * e.latchAcc, { dot: true, kind: "latch" });
    e.latchAcc = 0;
  }
  return true;
}

function tickDormant(e, api) {
  const wake = e.wakeRange || 72;
  for (const player of api.players()) {
    if (player.dead || api.safe(player)) continue;
    if (Math.hypot(player.x - e.x, player.y - e.y) <= wake) {
      wakeMonster(e);
      return;
    }
  }
}

export function wakeMonster(e) {
  if (!e) return;
  e.dormant = false;
  e.pose = "";
}

function acquire(e, api) {
  let best = null;
  let bestD = (e.aggroRange || 150) * (e.aggroed || e.hornT > 0 ? 1.35 : 1);
  if (e.hornT > 0) bestD = Math.max(bestD, 300);
  const consider = (ent, kind) => {
    if (!ent || ent.dead) return;
    if (kind === "player" && api.safe(ent)) return;
    const d = Math.hypot(ent.x - e.x, ent.y - e.y);
    if (d > bestD) return;
    if (!e.aggroed && e.hornT <= 0 && !api.los(e.x, e.y, ent.x, ent.y)) return;
    bestD = d;
    best = { ent, kind, d };
  };
  for (const player of api.players()) consider(player, "player");
  for (const minion of api.minions()) consider(minion, "minion");
  return best;
}

function idle(e, dt, api) {
  const home = Math.hypot(e.x - e.homeX, e.y - e.homeY);
  if (home > 28) {
    api.move(e, e.homeX, e.homeY, e.speed * 0.9 * speedMul(e), dt);
    return;
  }
  e.wanderT = (e.wanderT || 0) - dt;
  if (e.wanderT <= 0) {
    e.wanderT = 1.4 + Math.random() * 2.2;
    const angle = Math.random() * Math.PI * 2;
    const dist = 16 + Math.random() * 30;
    e.wanderX = e.homeX + Math.cos(angle) * dist;
    e.wanderY = e.homeY + Math.sin(angle) * dist;
  }
  api.move(e, e.wanderX ?? e.homeX, e.wanderY ?? e.homeY, e.speed * 0.35 * speedMul(e), dt);
}

function pickAbility(e, target, api) {
  const ready = (e.loadout?.abilities || []).filter((item) => (e.cd[item.key] || 0) <= 0 && abilityReady(item, e, target, api));
  return ready.find((item) => item.source === "kit") || ready[0] || null;
}

function abilityReady(item, e, target, api) {
  const p = item.params || {};
  const dist = target?.d ?? 999;
  const los = target ? api.los(e.x, e.y, target.ent.x, target.ent.y) : false;
  switch (item.effect) {
    case "leap":
    case "dart":
      return dist > 40 && dist < (p.range || 140) && los;
    case "charge":
      return dist > 68 && dist < (p.range || 220) && los;
    case "shove":
    case "heavy":
      return dist <= (e.attackRange || 34) + 12 && los;
    case "harpoon":
      return dist > 78 && dist < (p.range || 190) && los;
    case "blink":
      return p.when === "close" ? dist < 78 : dist < 210;
    case "bolt":
    case "fan":
    case "bounce":
      return dist > 36 && dist < (p.range || 230) && los;
    case "lob":
    case "hex":
    case "snare":
    case "crows":
      return dist > 30 && dist < 230 && los;
    case "spiral":
    case "beam":
    case "shockwave":
      return dist < (p.range || 220) && los;
    case "dive":
      return dist < 240;
    case "grab":
      return dist > 18 && dist < (p.range || 64) + 8;
    case "slam":
    case "spin":
      return dist < (p.radius || 70) + 8;
    case "burrow":
      return dist > 36 && dist < 210 && los;
    case "cone":
    case "sweep":
      return dist < (p.range || 70) + 16;
    case "lunge":
      return dist > 32 && dist < (p.range || 120) && los;
    case "summon":
      return livingSummons(e, api) < (p.cap || 4);
    case "cages":
      return dist > 36 && dist < (p.range || 240) && los;
    case "banner":
      return !api.enemies().some((other) => other.masterId === e.id && other.banner && !other.dead);
    case "warcry":
    case "horn":
    case "tar":
    case "gas":
    case "caltrops":
    case "bones":
      return !!target;
    case "gravedig":
      return !e.digUsed && deadPack(e, api).length > 0;
    default:
      return false;
  }
}

function beginAbility(e, item, target, api) {
  const params = item.params || {};
  const windup = params.windup ?? defaultWindup(item.effect);
  e.phase = {
    effect: item.effect,
    key: item.key,
    t: 0,
    windup,
    stage: windup > 0 ? "windup" : "go",
    params,
    data: aimOf(e, item.effect, params, target, api),
  };
  e.cd[item.key] = params.cooldown || defaultCooldown(item.effect);
  paintTelegraph(e);
  if (e.phase.stage === "go") {
    if (runGo(e, e.phase, 0, api) === "done") finishPhase(e);
  }
}

function defaultWindup(effect) {
  if (["tar", "caltrops", "summon", "banner", "bones"].includes(effect)) return 0.2;
  if (["bolt", "fan", "bounce", "dart", "lunge"].includes(effect)) return 0.32;
  if (["charge", "leap", "lob", "beam", "dive", "crows", "hex", "harpoon", "cages"].includes(effect)) return 0.7;
  return 0.4;
}

function defaultCooldown(effect) {
  if (["bolt", "heavy", "sweep"].includes(effect)) return 1.4;
  if (["tar", "gas", "caltrops"].includes(effect)) return 4.5;
  if (["summon", "banner", "horn", "gravedig"].includes(effect)) return 9;
  return 3.6;
}

function aimOf(e, effect, params, target, api) {
  const dest = target ? { x: target.ent.x, y: target.ent.y } : { x: e.x, y: e.y };
  const angle = target ? angleTo(e.x, e.y, dest.x, dest.y) : e.facing || 0;
  const data = { angle, x: dest.x, y: dest.y, traveled: 0, hit: new Set() };
  if (effect === "blink") {
    const side = angle + (e.orbitSign || 1) * (Math.PI / 2);
    data.x = dest.x + Math.cos(side) * (params.distance || 64);
    data.y = dest.y + Math.sin(side) * (params.distance || 64);
    data.telegraph = { kind: "puff", x: data.x, y: data.y, radius: 16, color: "#d0d0d0" };
  } else if (effect === "leap" || effect === "dive" || effect === "lob" || effect === "hex" || effect === "snare" || effect === "burrow") {
    const reach = params.range || 160;
    const dist = Math.hypot(dest.x - e.x, dest.y - e.y) || 1;
    const clamped = Math.min(dist, reach);
    if (effect === "leap" || effect === "burrow") {
      data.x = e.x + (Math.cos(angle) * clamped);
      data.y = e.y + (Math.sin(angle) * clamped);
    }
    data.telegraph = {
      kind: "ring",
      x: data.x,
      y: data.y,
      radius: params.radius || (effect === "dive" ? 22 : 30),
      color: effect === "hex" ? "#b060d0" : effect === "snare" ? "#c4a060" : "#e05040",
    };
  } else if (effect === "crows") {
    const shadows = [];
    const count = params.count || 2;
    for (let i = 0; i < count; i++) {
      const jitter = (i - (count - 1) / 2) * 28;
      shadows.push({
        x: dest.x + Math.cos(angle + Math.PI / 2) * jitter,
        y: dest.y + Math.sin(angle + Math.PI / 2) * jitter,
      });
    }
    data.shadows = shadows;
    data.telegraph = { kind: "shadow", x: shadows[0].x, y: shadows[0].y, radius: params.radius || 20, color: "#1a1a1a" };
  } else if (["charge", "harpoon", "beam", "shockwave", "shove", "cone", "sweep", "grab"].includes(effect)) {
    const reach = Math.hypot(dest.x - e.x, dest.y - e.y);
    const length = effect === "charge" || effect === "shockwave"
      ? Math.max(70, Math.min(params.range || 180, reach))
      : effect === "shove" || effect === "grab" || effect === "cone" || effect === "sweep"
        ? (params.range || e.attackRange || 50)
        : (params.range || 180);
    data.telegraph = {
      kind: effect === "cone" || effect === "sweep" || effect === "grab" || effect === "shove" ? "cone" : "line",
      x: e.x,
      y: e.y,
      angle,
      length,
      width: params.width || params.arc || 0.6,
      color: "#e05040",
    };
  } else if (effect === "slam" || effect === "spin" || effect === "warcry" || effect === "second_wind") {
    data.telegraph = {
      kind: "ring",
      x: e.x,
      y: e.y,
      radius: params.radius || (effect === "warcry" ? 140 : 48),
      color: effect === "warcry" ? "#e0c060" : "#e05040",
    };
  } else if (effect === "cages") {
    const count = params.count || 3;
    const spots = [];
    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) / 2) * (params.spread || 52);
      const side = angle + Math.PI / 2;
      spots.push({
        x: dest.x + Math.cos(side) * spread,
        y: dest.y + Math.sin(side) * spread,
      });
    }
    data.spots = spots;
    data.shadows = spots.map((spot) => ({ ...spot, radius: params.radius || 30, color: "#d5d8dc" }));
    data.telegraph = { kind: "ring", x: spots[0].x, y: spots[0].y, radius: params.radius || 30, color: "#d5d8dc" };
  } else if (effect === "summon") {
    data.telegraph = { kind: "ring", x: e.x, y: e.y, radius: params.radius || 48, color: "#8dcea0" };
  } else if (effect === "gravedig") {
    data.ids = deadPack(e, api).slice(0, params.count || 2).map((other) => other.id);
    data.telegraph = { kind: "ring", x: e.x, y: e.y, radius: 40, color: "#9dffb8" };
  } else if (effect === "bones") {
    data.telegraph = { kind: "line", x: e.x, y: e.y, angle, length: 70, width: 14, color: "#e4dcc8" };
  }
  return data;
}

function stepPhase(e, dt, api) {
  const phase = e.phase;
  if (!phase) return;
  phase.t += dt;
  if (phase.effect === "burrow" && phase.stage === "windup") {
    e.pose = "burrow";
    api.move(e, phase.data.x, phase.data.y, (e.speed || 80) * 2.3 * speedMul(e), dt);
  }
  paintTelegraph(e);
  if (phase.stage === "windup") {
    if (phase.t < phase.windup) return;
    phase.stage = "go";
    phase.t = 0;
  }
  if (runGo(e, phase, dt, api) === "done") finishPhase(e);
}

function finishPhase(e) {
  e.phase = null;
  e.telegraph = null;
  e.marks = null;
  if (e.pose === "burrow") e.pose = "";
}

function paintTelegraph(e) {
  const phase = e.phase;
  if (!phase?.data?.telegraph) {
    e.telegraph = null;
    return;
  }
  const mark = { ...phase.data.telegraph };
  const progress = phase.windup > 0 && phase.stage === "windup" ? Math.min(1, phase.t / phase.windup) : 1;
  mark.progress = progress;
  if (mark.kind === "line" || mark.kind === "cone") {
    mark.x = e.x;
    mark.y = e.y;
  }
  if (phase.effect === "slam" || phase.effect === "spin" || phase.effect === "warcry") {
    mark.x = e.x;
    mark.y = e.y;
  }
  e.telegraph = mark;
  e.marks = phase.data.shadows || null;
  if (phase.data.angle != null) e.facing = phase.data.angle;
}

function runGo(e, phase, dt, api) {
  const effect = phase.effect;
  const params = phase.params || {};
  const data = phase.data || {};
  if (effect === "charge" || effect === "lunge" || effect === "dart") return dash(e, phase, dt, api);
  if (effect === "spiral") return spiral(e, phase, dt, api);
  if (data.fired) return "done";
  data.fired = true;

  if (effect === "leap" || effect === "dive" || effect === "burrow") {
    api.place(e, data.x, data.y);
    hurtAround(e, data.x, data.y, params.radius || 26, params.damageMult || 1, api, "melee");
    if (effect === "dive") e.pose = "";
  } else if (effect === "bolt" || effect === "bounce") {
    api.shoot(e, data.angle, {
      speed: params.speed || 113,
      range: params.range || 220,
      damageMult: params.damageMult || 0.8,
      style: params.style || "bolt",
      pierce: !!params.pierce,
      bounce: effect === "bounce",
    });
  } else if (effect === "fan") {
    const spread = params.spread || 0.32;
    for (const offset of [-spread, 0, spread]) {
      api.shoot(e, data.angle + offset, {
        speed: params.speed || 113,
        range: params.range || 200,
        damageMult: params.damageMult || 0.45,
        style: "bolt",
      });
    }
  } else if (effect === "cages") {
    for (const spot of data.spots || []) {
      hurtAround(e, spot.x, spot.y, params.radius || 30, params.damageMult || 0.85, api, "ranged");
      api.addHazard({
        kind: "cage",
        x: spot.x,
        y: spot.y,
        radius: Math.max(12, (params.radius || 30) * 0.45),
        blocks: true,
        ttl: params.ttl || 4.5,
        color: "#d0d4dc",
      });
    }
    api.event({ kind: "mark", x: e.x, y: e.y, radius: 20, color: "rgba(210, 214, 220, 0.9)" });
  } else if (effect === "lob") {
    hurtAround(e, data.x, data.y, params.radius || 32, params.damageMult || 0.85, api, "ranged");
    if (params.puddle === "tar") {
      api.addHazard({ kind: "tar", x: data.x, y: data.y, radius: params.radius || 30, slow: 0.35, ttl: 3.5, color: "#2a241c" });
    } else if (params.puddle === "gas") {
      api.addHazard({ kind: "gas", x: data.x, y: data.y, radius: params.radius || 34, dps: 7, ttl: 3, arm: 0.15, color: "#7a9a48" });
    }
  } else if (effect === "shove") {
    const target = acquire(e, api);
    if (target && target.d < (e.attackRange || 36) + 14 && angleDiff(angleTo(e.x, e.y, target.ent.x, target.ent.y), data.angle) < 0.7) {
      dealStrike(e, target, e.damage, { kind: "melee", knock: true, knockDist: params.distance || 42 }, api);
    }
  } else if (effect === "harpoon") {
    pullIfOnLine(e, data, params, api);
  } else if (effect === "blink") {
    api.place(e, data.x, data.y);
    api.event({ kind: "mark", x: data.x, y: data.y, radius: 18, color: "rgba(220,220,220,0.8)" });
  } else if (effect === "heavy") {
    const target = acquire(e, api);
    if (target && target.d <= (e.attackRange || 36) + 16 && angleDiff(angleTo(e.x, e.y, target.ent.x, target.ent.y), e.facing || data.angle) < (params.arc || 1.1) / 2) {
      dealStrike(e, target, e.damage * (params.damageMult || 1.05), { kind: "melee" }, api);
    } else {
      hurtCone(e, data.angle, params.range || e.attackRange || 40, params.arc || 1.1, e.damage * (params.damageMult || 1), api);
    }
  } else if (effect === "grab") {
    hurtCone(e, data.angle, params.range || 62, 0.8, e.damage * 0.55, api, (player) => {
      slowPlayer(player, params.seconds || 0.45, params.slow || 0.45);
    });
  } else if (effect === "slam" || effect === "spin") {
    hurtAround(e, e.x, e.y, params.radius || (effect === "spin" ? 52 : 68), params.damageMult || 1, api, "melee");
  } else if (effect === "cone") {
    hurtCone(e, data.angle, params.range || 78, params.arc || 0.7, e.damage * (params.damageMult || 0.85), api);
  } else if (effect === "sweep") {
    hurtCone(e, data.angle, params.range || 52, params.arc || 1.8, e.damage, api);
  } else if (effect === "snare") {
    for (const player of api.players()) {
      if (player.dead) continue;
      if (Math.hypot(player.x - data.x, player.y - data.y) <= (params.radius || 30) + (player.radius || 10)) {
        slowPlayer(player, params.seconds || 0.5, params.slow || 0.4);
      }
    }
  } else if (effect === "beam") {
    hurtLine(e, e.x, e.y, data.angle, params.range || 210, params.width || 16, e.damage, api);
  } else if (effect === "shockwave") {
    api.shoot(e, data.angle, {
      speed: params.speed || 102,
      range: params.range || 200,
      damageMult: params.damageMult || 1,
      style: "ash",
      radius: params.width || 12,
    });
  } else if (effect === "hex") {
    for (const player of api.players()) {
      if (player.dead) continue;
      if (Math.hypot(player.x - data.x, player.y - data.y) <= (params.radius || 36) + (player.radius || 10)) {
        cursePlayer(player, params.seconds || 3.5, params.amount || 0.18);
      }
    }
  } else if (effect === "tar") {
    api.addHazard({ kind: "tar", x: e.x, y: e.y, radius: params.radius || 28, slow: params.slow || 0.35, ttl: params.ttl || 4, color: "#2a241c" });
  } else if (effect === "gas") {
    api.addHazard({ kind: "gas", x: e.x, y: e.y, radius: params.radius || 32, dps: params.dps || 6, ttl: params.ttl || 3.2, arm: 0.15, color: "#7a9a48" });
  } else if (effect === "caltrops") {
    for (let i = 0; i < 3; i++) {
      const angle = data.angle + (i - 1) * 0.6;
      api.addHazard({
        kind: "spike",
        x: e.x + Math.cos(angle) * 26,
        y: e.y + Math.sin(angle) * 26,
        radius: params.radius || 14,
        dps: 0,
        poke: params.damage || 4,
        slow: params.slow || 0.3,
        ttl: params.ttl || 4,
        arm: 0.2,
        color: "#c8c0a8",
      });
    }
  } else if (effect === "bones") {
    for (let i = -1; i <= 1; i++) {
      const side = data.angle + Math.PI / 2;
      const forward = 36;
      api.addHazard({
        kind: "bone",
        x: e.x + Math.cos(data.angle) * forward + Math.cos(side) * i * 22,
        y: e.y + Math.sin(data.angle) * forward + Math.sin(side) * i * 22,
        radius: params.radius || 14,
        blocks: true,
        ttl: params.ttl || 3.5,
        color: "#e6dcc4",
      });
    }
  } else if (effect === "summon") {
    const cap = params.cap || 4;
    const room = Math.max(0, cap - livingSummons(e, api));
    const count = Math.min(params.count || 1, room);
    for (let i = 0; i < count; i++) api.spawn(summonSpec(params.kind || "risen", e, i));
  } else if (effect === "banner") {
    api.spawn(bannerSpec(e, params));
  } else if (effect === "warcry") {
    for (const other of api.enemies()) {
      if (other.dead || other.packId !== e.packId) continue;
      if (Math.hypot(other.x - e.x, other.y - e.y) > (params.radius || 150)) continue;
      other.hasteT = params.seconds || 3.2;
      other.haste = params.haste || 0.3;
    }
    api.event({ kind: "mark", x: e.x, y: e.y, radius: params.radius || 150, color: "rgba(224, 192, 96, 0.9)" });
  } else if (effect === "horn") {
    for (const other of api.enemies()) {
      if (other.dead || other.miniBoss || other.packId === e.packId) continue;
      if (Math.hypot(other.x - e.x, other.y - e.y) > (params.radius || 300)) continue;
      other.aggroed = true;
      other.hornT = params.seconds || 4;
      wakeMonster(other);
    }
    api.event({ kind: "mark", x: e.x, y: e.y, radius: 80, color: "rgba(224, 180, 80, 0.9)" });
  } else if (effect === "gravedig") {
    e.digUsed = true;
    for (const id of data.ids || []) {
      const other = api.enemies().find((monster) => monster.id === id);
      if (!other || !other.dead || other.summoned) continue;
      other.dead = false;
      other.hp = Math.max(1, Math.round(other.maxHp * (params.hp || 0.3)));
      other.respawnIn = 0;
      wakeMonster(other);
      other.phase = null;
    }
  } else if (effect === "crows") {
    for (const shadow of data.shadows || []) {
      hurtAround(e, shadow.x, shadow.y, params.radius || 20, params.damageMult || 0.7, api, "ranged");
    }
  } else if (effect === "second_wind") {
    e.hp = Math.min(e.maxHp, e.hp + e.maxHp * (params.heal || 0.24));
    api.event({ kind: "mark", x: e.x, y: e.y, radius: 34, color: "rgba(125, 255, 154, 0.9)" });
  }
  return "done";
}

function dash(e, phase, dt, api) {
  const params = phase.params || {};
  const data = phase.data;
  if (dt <= 0) return "continue";
  const speed = params.speed || (phase.effect === "dart" ? 220 : 250);
  const beforeX = e.x;
  const beforeY = e.y;
  api.move(e, e.x + Math.cos(data.angle) * 600, e.y + Math.sin(data.angle) * 600, speed, dt);
  data.traveled += Math.hypot(e.x - beforeX, e.y - beforeY);
  const width = (params.width || 24) / 2 + 8;
  for (const player of api.players()) {
    if (player.dead || data.hit.has(player.id)) continue;
    if (Math.hypot(player.x - e.x, player.y - e.y) <= width + (player.radius || 10)) {
      data.hit.add(player.id);
      dealStrike(e, { ent: player, kind: "player" }, e.damage * (params.damageMult || 1), { kind: "melee" }, api);
    }
  }
  for (const minion of api.minions()) {
    if (minion.dead || data.hit.has(minion.id)) continue;
    if (Math.hypot(minion.x - e.x, minion.y - e.y) <= width + (minion.radius || 8)) {
      data.hit.add(minion.id);
      api.damageMinion(minion, e.damage);
    }
  }
  const goal = phase.effect === "dart" || phase.effect === "lunge" ? Math.min(params.range || 100, 100) : Math.min(params.range || 150, Math.max(90, Math.hypot(data.x - e.homeX, data.y - e.homeY) > 0 ? 130 : 130));
  const moved = Math.hypot(e.x - beforeX, e.y - beforeY);
  if (data.traveled >= goal || moved < 0.35) {
    if (phase.effect === "lunge" || phase.effect === "dart") e.retreatT = params.retreat || 0.65;
    return "done";
  }
  return "continue";
}

function spiral(e, phase, dt, api) {
  const params = phase.params || {};
  const interval = params.interval || 0.28;
  phase.data.acc = (phase.data.acc || interval) + dt;
  while (phase.data.acc >= interval) {
    phase.data.acc -= interval;
    phase.data.spin = (phase.data.spin || 0) + 0.55;
    e.facing = phase.data.spin;
    api.shoot(e, phase.data.spin, {
      speed: params.speed || 82,
      range: 180,
      damageMult: params.damageMult || 0.4,
      style: "bolt",
    });
  }
  if (phase.t >= (params.duration || 1.7)) return "done";
  return "continue";
}

function pullIfOnLine(e, data, params, api) {
  const x2 = e.x + Math.cos(data.angle) * (params.range || 190);
  const y2 = e.y + Math.sin(data.angle) * (params.range || 190);
  for (const player of api.players()) {
    if (player.dead) continue;
    if (distToSegment(player.x, player.y, e.x, e.y, x2, y2) > (params.width || 16) + (player.radius || 10)) continue;
    const ang = Math.atan2(e.y - player.y, e.x - player.x);
    api.nudge(player, ang, params.pull || 70);
    dealStrike(e, { ent: player, kind: "player" }, e.damage * 0.45, { kind: "ranged" }, api);
  }
}

function basicMove(e, target, dt, api) {
  const dist = target.d;
  if (e.moveStyle === "air") {
    orbit(e, target, dt, api, 78);
    return;
  }
  if (e.moveStyle === "kite") {
    const speed = e.speed * speedMul(e);
    if (dist < 100) api.move(e, e.x - (target.ent.x - e.x), e.y - (target.ent.y - e.y), speed, dt);
    else if (dist > 175) api.move(e, target.ent.x, target.ent.y, speed, dt);
    else {
      const side = e.facing + (e.orbitSign || 1) * Math.PI / 2;
      api.move(e, e.x + Math.cos(side) * 40, e.y + Math.sin(side) * 40, speed * 0.8, dt);
    }
    return;
  }
  if (e.retreatT > 0 || (e.passives?.skittish && e.retreatT > 0)) {
    api.move(e, e.x - (target.ent.x - e.x), e.y - (target.ent.y - e.y), e.speed * speedMul(e), dt);
    return;
  }
  if (e.moveStyle === "flank" || e.passives?.flank) {
    const side = angleTo(target.ent.x, target.ent.y, e.x, e.y) + (e.orbitSign || 1) * 1.15;
    const reach = (e.attackRange || 28) + 6;
    const x = target.ent.x + Math.cos(side) * reach;
    const y = target.ent.y + Math.sin(side) * reach;
    if (Math.hypot(x - e.x, y - e.y) > 12) {
      api.move(e, x, y, e.speed * speedMul(e), dt);
      if (dist > (e.attackRange || 28) + 4) return;
    }
  } else if (dist > (e.attackRange || 28)) {
    api.move(e, target.ent.x, target.ent.y, e.speed * speedMul(e), dt);
    return;
  }
  if (!e.basicMelee) return;
  if (e.attackCd > 0) return;
  if (!api.los(e.x, e.y, target.ent.x, target.ent.y)) return;
  if (dist > (e.attackRange || 28) + 6) return;
  if (e.passives?.latch && target.kind === "player") {
    e.latchedId = target.ent.id;
    e.latchAcc = 0;
    return;
  }
  dealStrike(e, target, e.damage, { kind: "melee" }, api);
  e.attackCd = e.attackCooldown || 1;
  if (e.passives?.skittish) e.retreatT = e.passives.skittish.retreat || 0.75;
  api.event({ kind: "slash", x: e.x, y: e.y, angle: e.facing, style: "sword", hit: true });
}

function orbit(e, target, dt, api, radius) {
  const ang = Math.atan2(e.y - target.ent.y, e.x - target.ent.x) + dt * 1.1 * (e.orbitSign || 1);
  const x = target.ent.x + Math.cos(ang) * radius;
  const y = target.ent.y + Math.sin(ang) * radius;
  api.move(e, x, y, e.speed * speedMul(e), dt);
}

function speedMul(e) {
  let mult = 1;
  if (e.hasteT > 0) mult *= 1 + (e.haste || 0.3);
  if (e.slowT > 0 && !e.passives?.juggernaut) mult *= 1 - Math.min(0.4, e.slowAmt || 0.3);
  return mult;
}

export function dealStrike(e, target, amount, info, api) {
  let damage = amount;
  if (e.led) damage *= 1 + (e.leadBonus || 0.22);
  if (e.passives?.executioner && target.kind === "player" && target.ent.hp < target.ent.maxHp * 0.5) {
    damage *= e.passives.executioner.mult || 1.4;
  }
  if (target.kind === "minion") {
    api.damageMinion(target.ent, damage);
    return;
  }
  api.damagePlayer(target.ent, damage, {
    source: e,
    kind: info?.kind || "melee",
    knock: !!info?.knock,
    knockDist: info?.knockDist || 0,
  });
}

function hurtAround(e, x, y, radius, mult, api, kind) {
  const amount = (e.damage || 1) * (mult || 1);
  for (const player of api.players()) {
    if (player.dead) continue;
    if (Math.hypot(player.x - x, player.y - y) <= radius + (player.radius || 10)) {
      dealStrike(e, { ent: player, kind: "player" }, amount, { kind }, api);
    }
  }
  for (const minion of api.minions()) {
    if (minion.dead) continue;
    if (Math.hypot(minion.x - x, minion.y - y) <= radius + (minion.radius || 8)) api.damageMinion(minion, amount);
  }
}

function hurtCone(e, angle, range, arc, amount, api, extra) {
  for (const player of api.players()) {
    if (player.dead) continue;
    const dist = Math.hypot(player.x - e.x, player.y - e.y);
    if (dist > range + (player.radius || 10)) continue;
    if (angleDiff(angleTo(e.x, e.y, player.x, player.y), angle) > arc / 2) continue;
    dealStrike(e, { ent: player, kind: "player" }, amount, { kind: "melee" }, api);
    if (extra) extra(player);
  }
}

function hurtLine(e, x, y, angle, length, width, amount, api) {
  const x2 = x + Math.cos(angle) * length;
  const y2 = y + Math.sin(angle) * length;
  for (const player of api.players()) {
    if (player.dead) continue;
    if (distToSegment(player.x, player.y, x, y, x2, y2) <= width / 2 + (player.radius || 10)) {
      dealStrike(e, { ent: player, kind: "player" }, amount, { kind: "ranged" }, api);
    }
  }
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

function livingSummons(e, api) {
  return api.enemies().filter((other) => other.masterId === e.id && !other.dead).length;
}

function deadPack(e, api) {
  return api.enemies().filter((other) => other.packId === e.packId && other.dead && !other.summoned && !other.banner && other.id !== e.id);
}

function summonSpec(kind, owner, index) {
  const base = SUMMONS[kind] || SUMMONS.risen;
  const angle = (owner.facing || 0) + (index - 0.5) * 0.7;
  return {
    ...base,
    kind: `summon_${kind}`,
    x: owner.x + Math.cos(angle) * 20,
    y: owner.y + Math.sin(angle) * 20,
    packId: owner.packId,
    masterId: owner.id,
    xp: 0,
    summoned: true,
    level: owner.level || 1,
  };
}

function bannerSpec(owner, params) {
  return {
    name: "War Banner",
    kind: "war_banner",
    hp: params.hp || 42,
    damage: 0,
    speed: 0,
    shape: "banner",
    tint: "#c6a15a",
    radius: 10,
    x: owner.x + Math.cos(owner.facing || 0) * 22,
    y: owner.y + Math.sin(owner.facing || 0) * 22,
    packId: owner.packId,
    masterId: owner.id,
    banner: true,
    bannerRadius: params.radius || 130,
    bannerDrAmount: params.dr || 0.25,
    xp: 2,
    summoned: true,
    kit: [],
    level: owner.level || 1,
  };
}

export function refreshAuras(enemies, dt) {
  const groups = new Map();
  for (const enemy of enemies) {
    enemy.led = false;
    enemy.leadBonus = 0;
    enemy.bannerDr = 0;
    enemy.aegisDr = 0;
    if (!enemy.packId) continue;
    if (!groups.has(enemy.packId)) groups.set(enemy.packId, []);
    groups.get(enemy.packId).push(enemy);
  }
  for (const group of groups.values()) {
    const living = group.filter((enemy) => !enemy.dead);
    const leader = living.find((enemy) => enemy.passives?.pack_leader);
    const mender = living.find((enemy) => enemy.passives?.mender);
    const banner = living.find((enemy) => enemy.banner);
    const aegis = living.find((enemy) => enemy.passives?.aegis);
    for (const enemy of living) {
      if (leader && enemy !== leader && dist(enemy, leader) < (leader.passives.pack_leader.radius || 140)) {
        enemy.led = true;
        enemy.leadBonus = leader.passives.pack_leader.damage || 0.22;
      }
      if (banner && enemy !== banner && dist(enemy, banner) < (banner.bannerRadius || 130)) {
        enemy.bannerDr = banner.bannerDrAmount || 0.25;
      }
      if (aegis && enemy !== aegis && dist(enemy, aegis) < (aegis.passives.aegis.radius || 140)) {
        enemy.aegisDr = aegis.passives.aegis.dr || 0.22;
      }
      if (mender && enemy !== mender && !enemy.banner && dist(enemy, mender) < (mender.passives.mender.radius || 120)) {
        enemy.hp = Math.min(enemy.maxHp, enemy.hp + (mender.passives.mender.heal || 3) * dt);
      }
    }
  }
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function mitigateEnemyDamage(e, amount, info = {}) {
  if (!(amount > 0) || !e || e.dead) return { amount: 0 };
  let amt = amount;
  const passives = e.passives || {};
  if (passives.ironhide) amt *= 1 - (passives.ironhide.dr ?? 0.28);
  if (passives.thick_skull && (info.kind === "ranged" || info.kind === "spell")) amt *= 1 - (passives.thick_skull.dr ?? 0.4);
  if (passives.shield && info.fromX != null) {
    const ang = Math.atan2(info.fromY - e.y, info.fromX - e.x);
    if (angleDiff(ang, e.facing || 0) < 0.95) amt *= passives.shield.front ?? 0.32;
  }
  if (e.bannerDr) amt *= 1 - e.bannerDr;
  if (e.aegisDr) amt *= 1 - e.aegisDr;
  if (passives.lantern && e.lit && !info.dot && !info.shared && Math.random() < (passives.lantern.glance ?? 0.45)) {
    return { amount: 0, glanced: true };
  }
  if (e.cageHp > 0 && !info.shared) {
    e.cageHp -= amt;
    const broke = e.cageHp <= 0;
    if (broke) e.cageHp = 0;
    return { amount: 0, caged: true, broke };
  }
  return { amount: Math.max(0, amt) };
}

export function onMonsterHit(e, api) {
  const passives = e.passives || {};
  if (passives.slip && (e.cd.slip || 0) <= 0) {
    e.cd.slip = passives.slip.cooldown || 2;
    const ang = Math.atan2(e.y - (e.lastFromY ?? e.y), e.x - (e.lastFromX ?? e.x));
    api.nudge(e, ang, passives.slip.distance || 56);
  }
  if (passives.bone_cage && !e.cageUsed && e.hp > 0 && e.hp / e.maxHp <= 0.4) {
    e.cageUsed = true;
    e.cageHp = Math.max(8, Math.round(e.maxHp * (passives.bone_cage.shell || 0.22)));
    e.cageT = passives.bone_cage.seconds || 4;
  }
  if (passives.second_wind && !e.windUsed && !e.phase && e.hp > 0 && e.hp / e.maxHp <= 0.32) {
    e.windUsed = true;
    e.phase = {
      effect: "second_wind",
      t: 0,
      windup: passives.second_wind.windup || 0.55,
      stage: "windup",
      params: passives.second_wind,
      data: { telegraph: { kind: "ring", x: e.x, y: e.y, radius: 34, color: "#7dff9a" } },
    };
  }
}

export function onEnemyDied(dead, api) {
  if (!dead?.packId) return;
  for (const enemy of api.enemies()) {
    if (enemy.dead || enemy === dead || enemy.packId !== dead.packId || !enemy.passives?.mourner) continue;
    const radius = enemy.passives.mourner.radius || 160;
    api.event({ kind: "mark", x: enemy.x, y: enemy.y, radius, color: "rgba(190, 180, 230, 0.9)" });
    for (const player of api.players()) {
      if (player.dead) continue;
      if (Math.hypot(player.x - enemy.x, player.y - enemy.y) <= radius) {
        const status = ensureStatus(player);
        status.atkSlow = Math.max(status.atkSlow, enemy.passives.mourner.seconds || 0.8);
      }
    }
  }
}

export function applyOnHit(source, player, dealt, info, api) {
  if (!source?.passives || !player || info?.dot || info?.reflected) return;
  const passives = source.passives;
  if (passives.bloodletter) addDot(player, "bleed", passives.bloodletter.dps || 4, passives.bloodletter.seconds || 3);
  if (passives.venomous) addDot(player, "poison", passives.venomous.dps || 5, passives.venomous.seconds || 3);
  if (passives.frost) slowPlayer(player, passives.frost.seconds || 1.15, passives.frost.pct || 0.35);
  if (passives.cursed) cursePlayer(player, passives.cursed.seconds || 4, passives.cursed.amount || 0.18);
  if (passives.leech && dealt > 0) source.hp = Math.min(source.maxHp, source.hp + dealt * (passives.leech.heal || 0.25));
  if (passives.ember) {
    source.emberHits = (source.emberHits || 0) + 1;
    if (source.emberHits % (passives.ember.every || 3) === 0) {
      api.addHazard({
        kind: "fire",
        x: player.x,
        y: player.y,
        radius: passives.ember.radius || 22,
        dps: passives.ember.dps || 8,
        ttl: passives.ember.ttl || 2.2,
        arm: passives.ember.arm || 0.4,
        color: "#e07030",
      });
    }
  }
  if (info?.knock && !passives.juggernaut) {
    const ang = Math.atan2(player.y - source.y, player.x - source.x);
    api.nudge(player, ang, info.knockDist || 40);
  }
}

export function wireBonds(group) {
  for (const enemy of group) {
    if (!enemy.passives?.bonded || enemy.linkId) continue;
    let best = null;
    let bestD = Infinity;
    for (const other of group) {
      if (other === enemy) continue;
      const gap = dist(enemy, other);
      if (gap < bestD) {
        best = other;
        bestD = gap;
      }
    }
    if (!best) continue;
    enemy.linkId = best.id;
    if (!best.linkId) best.linkId = enemy.id;
  }
}

export function tickHazards(hazards, dt, api) {
  for (let i = hazards.length - 1; i >= 0; i--) {
    const hazard = hazards[i];
    hazard.ttl -= dt;
    if (hazard.arm > 0) {
      hazard.arm -= dt;
      if (hazard.ttl <= 0) hazards.splice(i, 1);
      continue;
    }
    if (hazard.ttl <= 0) {
      hazards.splice(i, 1);
      continue;
    }
    hazard.acc = (hazard.acc || 0) + dt;
    if (hazard.acc < 0.45 && !hazard.poke) continue;
    const window = hazard.acc;
    hazard.acc = 0;
    for (const player of api.players()) {
      if (player.dead || api.safe(player)) continue;
      if (Math.hypot(player.x - hazard.x, player.y - hazard.y) > (hazard.radius || 16) + (player.radius || 10)) continue;
      if (hazard.poke && !hazard.poked?.[player.id]) {
        hazard.poked = hazard.poked || {};
        hazard.poked[player.id] = true;
        api.damagePlayer(player, hazard.poke, { dot: true, kind: "ground" });
      }
      if (hazard.dps) api.damagePlayer(player, hazard.dps * window, { dot: true, kind: "ground" });
      if (hazard.slow) slowPlayer(player, 0.35, hazard.slow);
    }
    for (const enemy of api.enemies()) {
      if (enemy.dead || enemy.passives?.juggernaut) continue;
      if (Math.hypot(enemy.x - hazard.x, enemy.y - hazard.y) > (hazard.radius || 16) + (enemy.radius || 10)) continue;
      if (hazard.slow) {
        enemy.slowT = 0.3;
        enemy.slowAmt = hazard.slow;
      }
    }
  }
}

export function pushOutOfWalls(list, hazards, map, tryMove, opts) {
  const walls = hazards.filter((hazard) => hazard.blocks && hazard.ttl > 0 && !(hazard.arm > 0));
  if (!walls.length) return;
  for (const ent of list) {
    if (!ent || ent.dead) continue;
    for (const wall of walls) {
      const dx = ent.x - wall.x;
      const dy = ent.y - wall.y;
      const gap = Math.hypot(dx, dy) || 0.001;
      const min = (wall.radius || 14) + (ent.radius || 10);
      if (gap >= min) continue;
      const push = min - gap + 1;
      tryMove(ent, (dx / gap) * push, (dy / gap) * push, map, opts || {});
    }
  }
}

function ensureStatus(player) {
  if (!player.status) {
    player.status = { slow: 0, slowPct: 0, poison: 0, poisonDps: 0, bleed: 0, bleedDps: 0, curse: 0, curseAmt: 0, atkSlow: 0, acc: 0 };
  }
  return player.status;
}

function addDot(player, kind, dps, seconds) {
  const status = ensureStatus(player);
  if (kind === "poison") {
    status.poison = Math.max(status.poison, seconds);
    status.poisonDps = Math.max(status.poisonDps, dps);
  } else {
    status.bleed = Math.max(status.bleed, seconds);
    status.bleedDps = Math.max(status.bleedDps, dps);
  }
}

export function slowPlayer(player, seconds, pct) {
  if (player?.flaskBuff?.slowImmune) return;
  const status = ensureStatus(player);
  status.slow = Math.max(status.slow, seconds);
  status.slowPct = Math.min(0.45, Math.max(status.slowPct, pct));
}

function cursePlayer(player, seconds, amount) {
  const status = ensureStatus(player);
  status.curse = Math.max(status.curse, seconds);
  status.curseAmt = Math.max(status.curseAmt, amount);
}

export function tickStatus(player, dt, api) {
  const status = player.status;
  if (!status) return;
  if (player.flaskBuff?.slowImmune && status.slow > 0) {
    status.slow = 0;
    status.slowPct = 0;
  }
  if (status.slow > 0) status.slow -= dt;
  if (status.slow <= 0) {
    status.slow = 0;
    status.slowPct = 0;
  }
  if (status.poison > 0) status.poison -= dt;
  if (status.bleed > 0) status.bleed -= dt;
  if (status.curse > 0) status.curse -= dt;
  if (status.atkSlow > 0) status.atkSlow -= dt;
  status.acc = (status.acc || 0) + dt;
  if (status.acc < 0.5) return;
  const window = status.acc;
  status.acc = 0;
  let dot = 0;
  if (status.poison > 0) dot += (status.poisonDps || 0) * window;
  if (status.bleed > 0) dot += (status.bleedDps || 0) * window;
  if (dot > 0) api.damagePlayer(player, dot, { dot: true, kind: "dot" });
}

export function statusSpeed(player) {
  if (player?.flaskBuff?.slowImmune) return 1;
  if (!player.status || player.status.slow <= 0) return 1;
  return 1 - Math.min(0.45, player.status.slowPct || 0);
}

export function attackTimeMul(player) {
  if (!player.status || player.status.atkSlow <= 0) return 1;
  return 1.3;
}

export function ailmentName(player) {
  const status = player?.status;
  if (!status) return "";
  if (status.poison > 0) return "poison";
  if (status.bleed > 0) return "bleed";
  if (status.curse > 0) return "curse";
  if (status.slow > 0) return "slow";
  return "";
}

export function incomingPlayerDamage(player, amount, info) {
  let dealt = amount;
  if (player.status?.curse > 0 && !info?.dot) dealt *= 1 + (player.status.curseAmt || 0.18);
  return dealt;
}
