// The running game. Positions, hits, loot, and chat are decided here.
// Browsers only send keys and mouse aim. They cannot decide that a hit landed.

import { attackStopRange, DROP_LOCK_MS, inAttackRange, INVENTORY_SLOTS, maxHpFor, PLAYER_RADIUS, PLAYER_SPEED, TALK_RANGE, xpToNext, PICKUP_RANGE } from "../shared/balance.js";
import { angleDiff, angleTo, blockedCircle, hasLineOfSight, isSafePosition, moveToward, tryMove } from "../shared/move.js";
import { isSafeTile, isSolid } from "../shared/tiles.js";
import { mulberry32 } from "../shared/rng.js";
import { applyRolls, rollLoot } from "./loot.js";
import { buildMap } from "./map.js";
import { scaleMonster } from "./affixes.js";
import {
  ailmentName,
  applyOnHit,
  attackTimeMul,
  compileLoadout,
  incomingPlayerDamage,
  initMonster,
  mitigateEnemyDamage,
  onEnemyDied,
  onMonsterHit,
  pushOutOfWalls,
  refreshAuras,
  statusSpeed,
  tickHazards,
  tickMonster,
  tickStatus,
  wakeMonster,
  wireBonds,
} from "./behaviors.js";
import { planZone } from "./packs.js";

const RARITY_RANK = { common: 0, magic: 1, rare: 2, unique: 3 };

export function createWorld(defs) {
  const { itemsById, enemiesById, lootTables, lootRarity, spawns, dialogue, game, affixes, packs } = defs;
  const map = buildMap();
  const players = new Map();
  const enemies = [];
  const minions = [];
  const projectiles = [];
  const drops = [];
  const hazards = [];
  const events = [];
  const pityUsed = new Set();
  let seq = 1;
  let tick = 0;
  let worldTime = 0;
  const uid = () => (seq++).toString(36);
  const affixById = Object.fromEntries((affixes?.affixes || []).map((affix) => [affix.id, affix]));

  const spawnRng = mulberry32(99);
  const plan = planZone(packs, enemiesById, affixes, spawnRng, game.difficulty);
  const placed = [];
  for (const pack of plan.packs) {
    const made = [];
    for (const member of pack.members) {
      const def = enemiesById[member.enemyId];
      if (!def) continue;
      const spot = placeNear(member.tileX, member.tileY, placed);
      const enemy = makeEnemy(def, spot.x, spot.y, {
        rarity: member.rarity,
        affixIds: member.affixIds,
        packId: pack.id,
        difficulty: plan.difficulty,
      });
      enemies.push(enemy);
      made.push(enemy);
    }
    wireBonds(made);
  }
  for (const group of spawns) {
    const def = enemiesById[group.enemy];
    const count = group.count ?? 1;
    const spread = group.spread ?? 0;
    for (let i = 0; i < count; i++) {
      let col = group.tileX;
      let row = group.tileY;
      if (spread > 0) {
        col += Math.round((spawnRng() * 2 - 1) * spread);
        row += Math.round((spawnRng() * 2 - 1) * spread);
      }
      const spot = nearestOpen(col, row);
      enemies.push(makeEnemy(def, spot.x, spot.y));
    }
  }

  function pushEvent(event) {
    if (events.length < 140) events.push(event);
  }

  function placeNear(col, row, spots) {
    for (let n = 0; n < 16; n++) {
      const spot = nearestOpen(col + (n % 5) - 2, row + Math.floor(n / 5) - 1);
      if (spots.every((other) => Math.hypot(other.x - spot.x, other.y - spot.y) > 20)) {
        spots.push(spot);
        return spot;
      }
    }
    const spot = nearestOpen(col, row);
    spots.push(spot);
    return spot;
  }

  function nearestOpen(col, row) {
    for (let rad = 0; rad < 10; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (rad !== 0 && Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          const c = col + dx;
          const r = row + dy;
          if (c < 1 || r < 1 || c >= map.cols - 1 || r >= map.rows - 1) continue;
          const tile = map.tiles[r * map.cols + c];
          if (isSolid(tile) || isSafeTile(tile)) continue;
          const x = (c + 0.5) * map.tileSize;
          const y = (r + 0.5) * map.tileSize;
          if (blockedCircle(map, x, y, 12, { avoidSafe: true })) continue;
          return { x, y };
        }
      }
    }
    return { x: (col + 0.5) * map.tileSize, y: (row + 0.5) * map.tileSize };
  }

  function makeEnemy(def, x, y, spec = {}) {
    const affixIds = spec.affixIds || [];
    const affixObjs = affixIds.map((id) => affixById[id]).filter(Boolean);
    const scaled = scaleMonster(def, spec.rarity || "common", affixObjs, affixes, spec.difficulty || {});
    const loadout = compileLoadout(def, affixObjs);
    const scale = spec.banner ? 1 : scaled.scale || 1;
    const enemy = {
      id: uid(),
      kind: def.id,
      name: def.name,
      x,
      y,
      homeX: x,
      homeY: y,
      radius: Math.max(8, Math.round((def.radius || 12) * scale)),
      hp: scaled.hp,
      maxHp: scaled.hp,
      facing: 0,
      attackCd: Math.random() * 0.4,
      windup: 0,
      windupMax: def.windup || 0.6,
      aggroed: false,
      dead: false,
      respawnIn: 0,
      wanderT: 0,
      wanderX: x,
      wanderY: y,
      lastHit: null,
      miniBoss: !!def.miniBoss,
      damage: scaled.damage,
      speed: spec.banner ? 0 : scaled.speed,
      attackRange: def.attackRange || 28,
      attackCooldown: scaled.attackCooldown,
      aggroRange: def.aggroRange || 160,
      xp: spec.noLoot ? spec.xp || 0 : scaled.xp,
      respawn: spec.noRespawn ? 0 : def.respawn || 12,
      lootTable: spec.noLoot ? null : def.lootTable,
      noLoot: !!spec.noLoot,
      noRespawn: !!spec.noRespawn,
      summoned: !!spec.summoned,
      banner: !!spec.banner,
      bannerRadius: spec.bannerRadius,
      bannerDrAmount: spec.bannerDrAmount,
      masterId: spec.masterId || null,
      slamDamage: def.slamDamage || 0,
      slamRadius: def.slamRadius || 0,
      boltDamage: def.boltDamage || 0,
      boltSpeed: def.boltSpeed || 240,
      boltRange: def.boltRange || 280,
      boltCooldown: def.boltCooldown || def.attackCooldown || 1.4,
      rarity: spec.rarity || "common",
      affixIds,
      affixNames: affixObjs.map((affix) => affix.name),
      scale,
      nameColor: scaled.nameColor,
      outline: scaled.outline,
      shape: def.shape || "human",
      tint: def.tint || "#888888",
      packId: spec.packId || null,
      loadout,
      linkId: null,
    };
    if (!enemy.miniBoss) initMonster(enemy);
    else enemy.passives = {};
    return enemy;
  }

  function spawnFighter(spec) {
    if (enemies.length > 72) return null;
    const def = {
      id: spec.kind || "summon",
      name: spec.name || "Risen",
      hp: spec.hp || 16,
      damage: spec.damage || 4,
      speed: spec.speed ?? 90,
      attackRange: spec.attackRange || 24,
      attackCooldown: 0.9,
      aggroRange: 170,
      xp: spec.xp || 0,
      respawn: 0,
      radius: spec.radius || 10,
      tint: spec.tint || "#777777",
      shape: spec.shape || "ghoul",
      kit: spec.kit || [{ effect: "melee" }],
      lootTable: null,
    };
    const enemy = makeEnemy(def, spec.x, spec.y, {
      rarity: "common",
      affixIds: [],
      packId: spec.packId || null,
      summoned: true,
      noLoot: true,
      noRespawn: true,
      banner: !!spec.banner,
      masterId: spec.masterId || null,
      bannerRadius: spec.bannerRadius,
      bannerDrAmount: spec.bannerDrAmount,
      xp: spec.xp || 0,
      difficulty: plan.difficulty,
    });
    if (spec.banner) {
      enemy.banner = true;
      enemy.speed = 0;
      enemy.damage = 0;
      enemy.hp = spec.hp || enemy.hp;
      enemy.maxHp = enemy.hp;
      enemy.dormant = false;
      enemy.pose = "";
      enemy.basicMelee = false;
      enemy.nameColor = "#c6a15a";
      enemy.outline = "";
    }
    enemies.push(enemy);
    return enemy;
  }

  function placeEntity(ent, x, y) {
    if (!ent || blockedCircle(map, x, y, ent.radius || 10, { avoidSafe: true })) return;
    ent.x = x;
    ent.y = y;
  }

  function nudge(ent, angle, dist) {
    if (!ent || ent.dead || ent.passives?.juggernaut) return;
    const opts = ent.kind ? { avoidSafe: true } : {};
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      tryMove(ent, (Math.cos(angle) * dist) / steps, (Math.sin(angle) * dist) / steps, map, opts);
    }
  }

  function shootFrom(e, angle, opts = {}) {
    const speed = opts.speed || 220;
    const range = opts.range || 220;
    e.facing = angle;
    projectiles.push({
      id: uid(),
      x: e.x + Math.cos(angle) * ((e.radius || 10) + 2),
      y: e.y + Math.sin(angle) * ((e.radius || 10) + 2),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: opts.radius || 5,
      damage: Math.max(1, Math.round((e.damage || 1) * (opts.damageMult || 0.8))),
      life: range / speed,
      team: "enemy",
      style: opts.style || "bolt",
      splash: 0,
      ownerId: e.id,
      dead: false,
      pierce: !!opts.pierce,
      bounce: !!opts.bounce,
      hitIds: [],
    });
    pushEvent({ kind: "cast", x: e.x, y: e.y, style: opts.style || "bolt" });
  }

  function addHazard(hazard) {
    hazards.push({ arm: 0, ttl: 2, ...hazard });
    if (hazards.length > 40) hazards.shift();
  }

  const monsterApi = {
    move: (ent, x, y, speed, dt) => moveToward(ent, x, y, speed, dt, map, 1, { avoidSafe: true }),
    place: placeEntity,
    nudge,
    players: () => [...players.values()],
    enemies: () => enemies,
    minions: () => minions,
    los: (x0, y0, x1, y1) => hasLineOfSight(map, x0, y0, x1, y1),
    safe: (ent) => isSafePosition(map, ent.x, ent.y),
    damagePlayer: (p, amount, info) => damagePlayer(p, amount, info),
    damageMinion: (m, amount) => damageMinion(m, amount),
    shoot: shootFrom,
    addHazard,
    spawn: spawnFighter,
    event: (ev) => pushEvent(ev),
    time: () => worldTime,
  };

  function blankInput() {
    return {
      up: false,
      down: false,
      left: false,
      right: false,
      aim: Math.PI / 2,
      attack: false,
      focusId: null,
      moveTo: null,
    };
  }

  function cleanName(name) {
    const cleaned = String(name || "")
      .replace(/[^\p{L}\p{N} '\-]/gu, "")
      .trim()
      .slice(0, 16);
    return cleaned || "Wanderer";
  }

  function addPlayer(name) {
    if (players.size >= 20) return null;
    const id = uid();
    const slot = players.size;
    const p = {
      id,
      name: cleanName(name),
      x: map.spawn.x + (slot % 4) * 20 - 30,
      y: map.spawn.y + Math.floor(slot / 4) * 18,
      radius: PLAYER_RADIUS,
      level: 1,
      xp: 0,
      maxHp: maxHpFor(1),
      hp: maxHpFor(1),
      inventory: [],
      weaponId: null,
      equippedUid: null,
      gotKit: false,
      dead: false,
      respawnIn: 0,
      facing: Math.PI / 2,
      attackCd: 0,
      summonCd: 0,
      casting: 0,
      castAngle: 0,
      castWeaponId: null,
      swing: 0,
      swings: 0,
      moving: false,
      regenBlock: 0,
      townWarn: 0,
      lastChat: 0,
      autoPickup: null,
      autoPickupT: 0,
      autoTalk: false,
      autoTalkT: 0,
      input: blankInput(),
    };
    if (blockedCircle(map, p.x, p.y, p.radius)) {
      p.x = map.spawn.x;
      p.y = map.spawn.y;
    }
    giveItem(p, game.starterWeapon, 1);
    const starter = p.inventory.find((s) => s.itemId === game.starterWeapon);
    p.weaponId = game.starterWeapon;
    p.equippedUid = starter ? starter.uid : null;
    players.set(id, p);
    pushEvent({ kind: "chat", system: true, text: `${p.name} arrived in Grimhaven.` });
    return p;
  }

  function removePlayer(id) {
    const p = players.get(id);
    if (!p) return;
    players.delete(id);
    for (const m of minions) if (m.ownerId === id) m.dead = true;
    pushEvent({ kind: "chat", system: true, text: `${p.name} left Grimhaven.` });
  }

  function handleInput(id, msg) {
    const p = players.get(id);
    if (!p || p.dead || !msg) return;
    const inp = p.input;
    inp.up = !!msg.up;
    inp.down = !!msg.down;
    inp.left = !!msg.left;
    inp.right = !!msg.right;
    inp.attack = !!msg.attack;
    if (typeof msg.aim === "number" && Number.isFinite(msg.aim)) inp.aim = msg.aim;
    inp.focusId = msg.focusId ? String(msg.focusId).slice(0, 24) : null;
    if (msg.moveTo && Number.isFinite(+msg.moveTo.x) && Number.isFinite(+msg.moveTo.y)) {
      inp.moveTo = {
        x: clamp(+msg.moveTo.x, 0, map.cols * map.tileSize),
        y: clamp(+msg.moveTo.y, 0, map.rows * map.tileSize),
      };
    } else {
      inp.moveTo = null;
    }
    if (msg.interact) {
      p.autoTalk = true;
      p.autoTalkT = 6;
    }
    if (msg.pickupId) {
      p.autoPickup = String(msg.pickupId).slice(0, 24);
      p.autoPickupT = 6;
    }
  }

  function equip(id, uidToEquip) {
    const p = players.get(id);
    if (!p || p.dead) return;
    const slot = p.inventory.find((s) => s.uid === String(uidToEquip));
    if (!slot) return;
    const def = itemsById[slot.itemId];
    if (!def || def.equip !== "weapon") return;
    p.weaponId = slot.itemId;
    p.equippedUid = slot.uid;
    p.casting = 0;
  }

  function playerChat(id, text) {
    const p = players.get(id);
    if (!p) return;
    const clean = String(text || "")
      .replace(/[\u0000-\u001f]/g, "")
      .trim()
      .slice(0, 180);
    if (!clean) return;
    const now = Date.now();
    if (now - p.lastChat < 350) return;
    p.lastChat = now;
    pushEvent({ kind: "chat", system: false, name: p.name, text: clean });
  }

  function respawnNow(id) {
    const p = players.get(id);
    if (p && p.dead) respawn(p);
  }

  function respawn(p) {
    p.dead = false;
    p.hp = p.maxHp;
    p.x = map.spawn.x;
    p.y = map.spawn.y;
    p.respawnIn = 0;
    p.casting = 0;
    p.input.attack = false;
    p.input.focusId = null;
    p.input.moveTo = null;
    p.autoTalk = false;
    p.autoPickup = null;
    for (const m of minions) if (m.ownerId === p.id) m.dead = true;
  }

  function currentWeapon(p) {
    const base = itemsById[p.weaponId];
    if (!base) return null;
    const slot = p.inventory.find((entry) => entry.uid === p.equippedUid);
    if (!slot || slot.itemId !== p.weaponId || !slot.rolls?.length) return base;
    return applyRolls(base, slot.rolls);
  }

  function step(dt) {
    tick += 1;
    worldTime += dt;
    refreshAuras(enemies, dt);
    tickHazards(hazards, dt, monsterApi);
    for (const p of players.values()) updatePlayer(p, dt);
    for (const e of enemies) updateEnemy(e, dt);
    for (const m of minions) updateMinion(m, dt);
    for (const pr of projectiles) updateProjectile(pr, dt);
    for (let i = minions.length - 1; i >= 0; i--) if (minions[i].dead) minions.splice(i, 1);
    for (let i = projectiles.length - 1; i >= 0; i--) if (projectiles[i].dead) projectiles.splice(i, 1);
    for (let i = enemies.length - 1; i >= 0; i--) {
      const enemy = enemies[i];
      if (enemy.dead && (enemy.summoned || enemy.noRespawn)) enemies.splice(i, 1);
    }
    separate(
      [...players.values()].filter((p) => !p.dead),
      map,
    );
    separate(
      enemies.filter((e) => !e.dead && !e.dormant),
      map,
      { avoidSafe: true },
    );
    separate(
      minions.filter((m) => !m.dead),
      map,
    );
    pushOutOfWalls(
      [...players.values()].filter((p) => !p.dead),
      hazards,
      map,
      tryMove,
    );
    pushOutOfWalls(
      enemies.filter((e) => !e.dead),
      hazards,
      map,
      tryMove,
      { avoidSafe: true },
    );
  }

  function updatePlayer(p, dt) {
    if (p.dead) {
      p.moving = false;
      p.respawnIn -= dt;
      if (p.respawnIn <= 0) respawn(p);
      return;
    }

    if (p.regenBlock > 0) p.regenBlock -= dt;
    tickStatus(p, dt, monsterApi);
    if (p.attackCd > 0) p.attackCd -= dt;
    if (p.summonCd > 0) p.summonCd -= dt;
    if (p.swing > 0) p.swing -= dt;
    if (p.autoTalkT > 0) p.autoTalkT -= dt;
    if (p.autoPickupT > 0) p.autoPickupT -= dt;

    if (p.casting > 0) {
      p.casting -= dt;
      if (p.casting <= 0) {
        p.casting = 0;
        const weapon = p.castWeaponId && p.castWeaponId !== p.weaponId ? itemsById[p.castWeaponId] : currentWeapon(p);
        if (weapon) shootPlayer(p, weapon, p.castAngle);
      }
    }

    const inp = p.input;
    const weapon = currentWeapon(p);
    const wasd = !!(inp.up || inp.down || inp.left || inp.right);
    const speedScale = (p.casting > 0 ? 0.55 : 1) * statusSpeed(p);
    const beforeX = p.x;
    const beforeY = p.y;
    const focus = !wasd && inp.focusId ? livingEnemy(inp.focusId) : null;

    if (wasd) {
      p.autoTalk = false;
      p.autoPickup = null;
      let dx = 0;
      let dy = 0;
      if (inp.left) dx -= 1;
      if (inp.right) dx += 1;
      if (inp.up) dy -= 1;
      if (inp.down) dy += 1;
      const len = Math.hypot(dx, dy) || 1;
      tryMove(p, (dx / len) * PLAYER_SPEED * speedScale * dt, (dy / len) * PLAYER_SPEED * speedScale * dt, map);
    } else if (focus) {
      const dist = Math.hypot(focus.x - p.x, focus.y - p.y);
      p.facing = angleTo(p.x, p.y, focus.x, focus.y);
      if (dist > attackStopRange(weapon)) {
        moveToward(p, focus.x, focus.y, PLAYER_SPEED, dt, map, speedScale);
      }
      if (weapon && inAttackRange(weapon, dist, focus.radius) && p.attackCd <= 0 && p.casting <= 0) {
        beginAttack(p, weapon, p.facing);
      }
    } else if (inp.moveTo) {
      const dist = Math.hypot(inp.moveTo.x - p.x, inp.moveTo.y - p.y);
      if (dist > 6) moveToward(p, inp.moveTo.x, inp.moveTo.y, PLAYER_SPEED, dt, map, speedScale);
    }

    if (!focus && Number.isFinite(inp.aim)) p.facing = inp.aim;

    if (!focus && inp.attack && weapon && p.attackCd <= 0 && p.casting <= 0) {
      beginAttack(p, weapon, p.facing);
    }

    if (p.autoTalk) {
      if (p.autoTalkT <= 0) p.autoTalk = false;
      else if (nearestNpc(p, TALK_RANGE)) {
        talkToBram(p);
        p.autoTalk = false;
      }
    }

    if (p.autoPickup) {
      if (p.autoPickupT <= 0) p.autoPickup = null;
      else {
        const result = tryPickup(p, p.autoPickup);
        if (result !== "far") p.autoPickup = null;
      }
    }

    const safe = isSafePosition(map, p.x, p.y);
    if (p.hp < p.maxHp && (safe || p.regenBlock <= 0)) {
      const rate = safe ? 22 : 2.2;
      p.hp = Math.min(p.maxHp, p.hp + rate * dt);
    }

    p.moving = Math.hypot(p.x - beforeX, p.y - beforeY) > 0.2;
  }

  function beginAttack(p, weapon, angle) {
    if (!weapon) return;
    if (isSafePosition(map, p.x, p.y)) {
      const now = Date.now();
      if (now - p.townWarn > 2500) {
        p.townWarn = now;
        whisper(p, "The town watch forbids fighting on the stone streets.");
      }
      p.attackCd = 0.35;
      return;
    }

    p.facing = angle;
    p.swings += 1;
    p.swing = 0.12;

    if (weapon.style === "magic") {
      p.casting = weapon.castTime ?? 0.2;
      p.castAngle = angle;
      p.castWeaponId = weapon.id;
      p.attackCd = (weapon.cooldown ?? 1) * attackTimeMul(p);
      pushEvent({ kind: "cast", x: p.x, y: p.y, style: "magic", id: p.id });
      return;
    }

    if (weapon.style === "necro") {
      const alive = minions.filter((m) => m.ownerId === p.id && !m.dead).length;
      const cap = weapon.maxMinions ?? 2;
      if (p.summonCd <= 0 && alive < cap) {
        summon(p, weapon);
        p.summonCd = weapon.summonCooldown ?? 6;
        p.attackCd = 0.35;
        return;
      }
    }

    p.attackCd = (weapon.cooldown ?? 0.4) * attackTimeMul(p);
    if (weapon.style === "sword" || weapon.style === "dual") melee(p, weapon, angle);
    else shootPlayer(p, weapon, angle);
  }

  function melee(p, weapon, angle) {
    const damage = scaledDamage(p, weapon);
    const range = weapon.range || 46;
    const arc = weapon.arc ?? (weapon.style === "dual" ? 0.7 : 1.2);
    let hits = 0;
    for (const e of enemies) {
      if (e.dead) continue;
      const dist = Math.hypot(e.x - p.x, e.y - p.y);
      if (dist > range + e.radius) continue;
      const aim = Math.atan2(e.y - p.y, e.x - p.x);
      if (angleDiff(aim, angle) > arc / 2) continue;
      damageEnemy(e, damage, p.id, { kind: "melee", fromX: p.x, fromY: p.y });
      hits += 1;
    }
    pushEvent({ kind: "slash", x: p.x, y: p.y, angle, style: weapon.style, hit: hits > 0 });
  }

  function shootPlayer(p, weapon, angle) {
    const speed = weapon.projectileSpeed || 420;
    const range = weapon.range || 280;
    projectiles.push({
      id: uid(),
      x: p.x + Math.cos(angle) * 16,
      y: p.y + Math.sin(angle) * 16,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: weapon.splash ? 6 : 4,
      damage: scaledDamage(p, weapon),
      life: range / speed,
      team: "player",
      style: weapon.style || "bow",
      splash: weapon.splash || 0,
      ownerId: p.id,
      dead: false,
    });
  }

  function summon(p, weapon) {
    const count = minions.filter((m) => m.ownerId === p.id).length;
    const ang = p.facing + Math.PI + count * 0.45;
    let x = p.x + Math.cos(ang) * 22;
    let y = p.y + Math.sin(ang) * 22;
    if (blockedCircle(map, x, y, 8)) {
      x = p.x;
      y = p.y;
    }
    minions.push({
      id: uid(),
      ownerId: p.id,
      x,
      y,
      hp: weapon.minionHp || 40,
      maxHp: weapon.minionHp || 40,
      radius: 8,
      damage: weapon.minionDamage || 6,
      speed: weapon.minionSpeed || 145,
      attackCd: 0.25,
      attackRange: 26,
      facing: p.facing,
      dead: false,
    });
    pushEvent({ kind: "summon", x, y, ownerId: p.id });
  }

  function updateEnemy(e, dt) {
    if (e.dead) {
      if (e.summoned || e.noRespawn) return;
      e.respawnIn -= dt;
      if (e.respawnIn <= 0) reviveEnemy(e);
      return;
    }
    if (e.attackCd > 0) e.attackCd -= dt;

    if (!(e.miniBoss && e.slamRadius)) {
      tickMonster(e, dt, monsterApi);
      return;
    }

    const target = acquireTarget(e);
    if (!target) {
      e.aggroed = false;
      e.windup = 0;
      const homeDist = Math.hypot(e.x - e.homeX, e.y - e.homeY);
      if (homeDist > 28) moveToward(e, e.homeX, e.homeY, e.speed, dt, map, 1, { avoidSafe: true });
      else wander(e, dt);
      return;
    }

    e.aggroed = true;
    e.facing = angleTo(e.x, e.y, target.ent.x, target.ent.y);
    if (Math.hypot(e.x - e.homeX, e.y - e.homeY) > 380) {
      e.aggroed = false;
      e.windup = 0;
      moveToward(e, e.homeX, e.homeY, e.speed, dt, map, 1, { avoidSafe: true });
      return;
    }
    updateBoss(e, target, dt);
  }

  function updateBoss(e, target, dt) {
    if (e.windup > 0) {
      e.windup -= dt;
      if (e.windup <= 0) {
        e.windup = 0;
        slam(e);
      }
      return;
    }

    const see = hasLineOfSight(map, e.x, e.y, target.ent.x, target.ent.y);
    const inSlam = target.d <= e.slamRadius;
    if (inSlam && e.attackCd <= 0 && see) {
      e.windup = e.windupMax;
      e.attackCd = e.attackCooldown;
      return;
    }
    if (!inSlam && e.attackCd <= 0 && see && e.boltDamage) {
      shootBolt(e, target.ent);
      e.attackCd = e.boltCooldown;
    }
    if (target.d > 58) {
      moveToward(e, target.ent.x, target.ent.y, e.speed, dt, map, 1, { avoidSafe: true });
    }
  }

  function slam(e) {
    for (const p of players.values()) {
      if (p.dead || isSafePosition(map, p.x, p.y)) continue;
      if (Math.hypot(p.x - e.x, p.y - e.y) <= e.slamRadius + p.radius) damagePlayer(p, e.slamDamage);
    }
    for (const m of minions) {
      if (m.dead) continue;
      if (Math.hypot(m.x - e.x, m.y - e.y) <= e.slamRadius + m.radius) damageMinion(m, e.slamDamage);
    }
    pushEvent({ kind: "slam", x: e.x, y: e.y, radius: e.slamRadius });
  }

  function shootBolt(e, target) {
    const angle = angleTo(e.x, e.y, target.x, target.y);
    const speed = e.boltSpeed || 240;
    e.facing = angle;
    projectiles.push({
      id: uid(),
      x: e.x + Math.cos(angle) * (e.radius + 2),
      y: e.y + Math.sin(angle) * (e.radius + 2),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 6,
      damage: e.boltDamage || 12,
      life: (e.boltRange || 280) / speed,
      team: "enemy",
      style: "bolt",
      splash: 0,
      ownerId: e.id,
      dead: false,
    });
    pushEvent({ kind: "cast", x: e.x, y: e.y, style: "bolt" });
  }

  function wander(e, dt) {
    e.wanderT -= dt;
    if (e.wanderT <= 0) {
      e.wanderT = 1.4 + Math.random() * 2.4;
      const a = Math.random() * Math.PI * 2;
      const d = 18 + Math.random() * 34;
      e.wanderX = e.homeX + Math.cos(a) * d;
      e.wanderY = e.homeY + Math.sin(a) * d;
    }
    moveToward(e, e.wanderX, e.wanderY, e.speed * 0.35, dt, map, 1, { avoidSafe: true });
  }

  function acquireTarget(e) {
    let best = null;
    let bestD = e.aggroRange * (e.aggroed ? 1.35 : 1);
    const consider = (ent, kind) => {
      if (!ent || ent.dead) return;
      if (kind === "player" && isSafePosition(map, ent.x, ent.y)) return;
      const d = Math.hypot(ent.x - e.x, ent.y - e.y);
      if (d > bestD) return;
      if (!e.aggroed && !hasLineOfSight(map, e.x, e.y, ent.x, ent.y)) return;
      bestD = d;
      best = { ent, kind, d };
    };
    for (const p of players.values()) consider(p, "player");
    for (const m of minions) consider(m, "minion");
    return best;
  }

  function updateMinion(m, dt) {
    const owner = players.get(m.ownerId);
    if (!owner || owner.dead) {
      m.dead = true;
      return;
    }
    if (m.attackCd > 0) m.attackCd -= dt;
    const ownerSafe = isSafePosition(map, owner.x, owner.y);
    const foe = ownerSafe ? null : nearestEnemyTo(m, 230);
    if (foe) {
      const dist = Math.hypot(foe.x - m.x, foe.y - m.y);
      m.facing = angleTo(m.x, m.y, foe.x, foe.y);
      if (dist > m.attackRange) moveToward(m, foe.x, foe.y, m.speed, dt, map);
      else if (m.attackCd <= 0) {
        const hit = Math.max(1, Math.round(m.damage * (0.9 + Math.random() * 0.2)));
        damageEnemy(foe, hit, owner.id, { kind: "melee", fromX: m.x, fromY: m.y, minion: m });
        m.attackCd = 0.55;
        pushEvent({ kind: "slash", x: m.x, y: m.y, angle: m.facing, style: "necro", hit: true });
      }
    } else if (Math.hypot(owner.x - m.x, owner.y - m.y) > 36) {
      moveToward(m, owner.x, owner.y, m.speed * 0.95, dt, map);
      m.facing = angleTo(m.x, m.y, owner.x, owner.y);
    }
  }

  function updateProjectile(pr, dt) {
    if (pr.dead) return;
    pr.life -= dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    if (pr.destX != null && (pr.life <= 0 || Math.hypot(pr.x - pr.destX, pr.y - pr.destY) < 12)) {
      if (pr.splash && pr.team === "player") explode(pr);
      pr.dead = true;
      return;
    }
    const tile = tileOf(pr.x, pr.y);
    if (pr.life <= 0 || tile == null || isSolid(tile)) {
      if (pr.bounce && !pr.bounced && tile != null && isSolid(tile)) {
        pr.bounced = true;
        pr.vx = -pr.vx;
        pr.vy = -pr.vy;
        pr.life += 0.45;
        pr.x += pr.vx * 0.04;
        pr.y += pr.vy * 0.04;
        return;
      }
      if (pr.splash && pr.team === "player") explode(pr);
      else pushEvent({ kind: "hit", x: pr.x, y: pr.y, style: pr.style });
      pr.dead = true;
      return;
    }
    if (pr.team === "enemy" && isSafeTile(tile)) {
      pr.dead = true;
      return;
    }

    if (pr.team === "player") {
      for (const e of enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.radius + pr.radius) {
          if (pr.splash) explode(pr);
          else {
            damageEnemy(e, pr.damage, pr.ownerId, {
              kind: pr.style === "magic" ? "spell" : "ranged",
              fromX: pr.x,
              fromY: pr.y,
            });
            pushEvent({ kind: "hit", x: pr.x, y: pr.y, style: pr.style });
          }
          pr.dead = true;
          return;
        }
      }
    } else {
      if (!pr.hitIds) pr.hitIds = [];
      for (const p of players.values()) {
        if (p.dead || pr.hitIds.includes(p.id)) continue;
        if (Math.hypot(p.x - pr.x, p.y - pr.y) <= p.radius + pr.radius) {
          const owner = enemies.find((enemy) => enemy.id === pr.ownerId);
          damagePlayer(p, pr.damage, { source: owner || null, kind: "ranged" });
          pushEvent({ kind: "hit", x: pr.x, y: pr.y, style: pr.style });
          if (pr.pierce) pr.hitIds.push(p.id);
          else {
            pr.dead = true;
            return;
          }
        }
      }
      for (const m of minions) {
        if (m.dead || pr.hitIds.includes(m.id)) continue;
        if (Math.hypot(m.x - pr.x, m.y - pr.y) <= m.radius + pr.radius) {
          damageMinion(m, pr.damage);
          if (pr.pierce) pr.hitIds.push(m.id);
          else {
            pr.dead = true;
            return;
          }
        }
      }
    }
  }

  function explode(pr) {
    for (const e of enemies) {
      if (e.dead) continue;
      if (Math.hypot(e.x - pr.x, e.y - pr.y) <= (pr.splash || 0) + e.radius) {
        damageEnemy(e, pr.damage, pr.ownerId, { kind: "spell", fromX: pr.x, fromY: pr.y });
      }
    }
    pushEvent({ kind: "explosion", x: pr.x, y: pr.y, radius: pr.splash || 36, style: pr.style });
  }

  function damageEnemy(e, amount, attackerId, info = {}) {
    if (!e || e.dead || !(amount > 0)) return;
    if (e.dormant) wakeMonster(e);
    if (e.latchedId) e.latchedId = null;
    const attacker = attackerId ? players.get(attackerId) : null;
    const hit = mitigateEnemyDamage(e, amount, {
      ...info,
      fromX: info.fromX ?? attacker?.x,
      fromY: info.fromY ?? attacker?.y,
    });
    if (hit.glanced) return;
    if (hit.caged) {
      pushEvent({
        kind: "dmg",
        x: e.x,
        y: e.y - e.radius - 8,
        amount: Math.max(1, Math.round(amount)),
        target: "enemy",
      });
      if (hit.broke) pushEvent({ kind: "mark", x: e.x, y: e.y, radius: 26, color: "rgba(230,220,190,0.9)" });
      return;
    }
    const applied = hit.amount;
    if (!(applied > 0)) return;
    e.hp -= applied;
    if (attackerId) e.lastHit = attackerId;
    e.lastFromX = info.fromX ?? attacker?.x ?? e.lastFromX;
    e.lastFromY = info.fromY ?? attacker?.y ?? e.lastFromY;
    pushEvent({
      kind: "dmg",
      x: e.x,
      y: e.y - e.radius - 8,
      amount: Math.max(1, Math.round(applied)),
      target: "enemy",
    });
    if (e.passives?.barbed && info.kind === "melee" && !info.shared && !info.reflected) {
      const barbed = e.passives.barbed;
      const back = Math.min(barbed.cap ?? 6, (barbed.flat ?? 2) + applied * (barbed.pct ?? 0.08));
      if (attacker) damagePlayer(attacker, back, { reflected: true, kind: "reflect" });
      else if (info.minion) damageMinion(info.minion, back);
    }
    if (e.passives?.bonded && e.linkId && !info.shared) {
      const other = enemies.find((monster) => monster.id === e.linkId && !monster.dead);
      if (other) {
        damageEnemy(other, applied * (e.passives.bonded.share || 0.35), attackerId, {
          shared: true,
          kind: info.kind || "melee",
          fromX: e.lastFromX,
          fromY: e.lastFromY,
        });
      }
    }
    if (e.hp <= 0) killEnemy(e);
    else onMonsterHit(e, monsterApi);
  }

  function killEnemy(e) {
    e.dead = true;
    e.hp = 0;
    e.respawnIn = e.respawn;
    e.windup = 0;
    e.phase = null;
    e.telegraph = null;
    e.latchedId = null;
    const killer = e.lastHit ? players.get(e.lastHit) : null;
    if (killer && !killer.dead) addXp(killer, e.xp);
    onEnemyDied(e, monsterApi);
    if (!e.noLoot && e.lootTable) {
      const table = lootTables[e.lootTable];
      const pity = !!(table && table.firstKillPity && !pityUsed.has(e.kind));
      if (pity) pityUsed.add(e.kind);
      const rarity = e.rarity || "common";
      const rolled = rollLoot(table, itemsById, Math.random, {
        pity,
        monsterRarity: rarity,
        affixCount: (e.affixIds || []).length,
        rarityBonus: (lootRarity && lootRarity[rarity]) || (lootRarity && lootRarity.common) || null,
      });
      spawnDrops(e.x, e.y, rolled, killer);
    }
    pushEvent({ kind: "death", x: e.x, y: e.y, foe: e.kind });
  }

  function reviveEnemy(e) {
    e.dead = false;
    e.hp = e.maxHp;
    e.x = e.homeX;
    e.y = e.homeY;
    e.aggroed = false;
    e.windup = 0;
    e.attackCd = 0.5;
    e.lastHit = null;
    e.phase = null;
    e.telegraph = null;
    if (!e.miniBoss && e.loadout) initMonster(e);
  }

  function spawnDrops(x, y, rolled, killer) {
    const total = rolled.length;
    rolled.forEach((drop, index) => {
      const def = itemsById[drop.itemId];
      if (!def) return;
      const ang = (index / Math.max(1, total)) * Math.PI * 2;
      const spread = total > 1 ? 28 : 0;
      const created = {
        id: uid(),
        itemId: drop.itemId,
        qty: drop.qty || 1,
        x: x + Math.cos(ang) * spread,
        y: y + Math.sin(ang) * spread * 0.65,
        rarity: def.rarity,
        veryRare: !!def.veryRare,
        ownerId: killer ? killer.id : null,
        lockUntil: killer ? Date.now() + DROP_LOCK_MS : 0,
      };
      if (drop.rolls?.length) created.rolls = drop.rolls;
      drops.push(created);
      if (def.veryRare) {
        const who = killer ? killer.name : "Someone";
        pushEvent({
          kind: "announce",
          text: `${who} found a unique item: ${def.name}!`,
          itemId: def.id,
          itemName: def.name,
          x: created.x,
          y: created.y,
        });
      }
    });
    while (drops.length > 90) {
      const idx = drops.findIndex((d) => !d.veryRare);
      if (idx >= 0) drops.splice(idx, 1);
      else drops.shift();
    }
  }

  function damagePlayer(p, amount, info) {
    if (!p || p.dead || !(amount > 0)) return 0;
    if (isSafePosition(map, p.x, p.y)) return 0;
    const dealt = incomingPlayerDamage(p, amount, info);
    if (!(dealt > 0)) return 0;
    p.hp -= dealt;
    p.regenBlock = 4;
    pushEvent({
      kind: "hurt",
      id: p.id,
      amount: Math.max(1, Math.round(dealt)),
      x: p.x,
      y: p.y - 20,
    });
    if (info?.source) applyOnHit(info.source, p, dealt, info, monsterApi);
    if (p.hp <= 0) {
      p.hp = 0;
      p.dead = true;
      p.respawnIn = 5;
      p.casting = 0;
      for (const m of minions) if (m.ownerId === p.id) m.dead = true;
      pushEvent({ kind: "chat", system: true, text: `${p.name} was slain.` });
      pushEvent({ kind: "death", id: p.id, x: p.x, y: p.y, foe: "player" });
    }
  }

  function damageMinion(m, amount) {
    if (!m || m.dead || !(amount > 0)) return;
    m.hp -= amount;
    pushEvent({ kind: "dmg", x: m.x, y: m.y - 16, amount: Math.max(1, Math.round(amount)), target: "minion" });
    if (m.hp <= 0) {
      m.dead = true;
      pushEvent({ kind: "death", x: m.x, y: m.y, foe: "skeleton" });
    }
  }

  function addXp(p, amount) {
    if (!p || amount <= 0) return;
    p.xp += amount;
    let leveled = false;
    while (p.level < 40 && p.xp >= xpToNext(p.level)) {
      p.xp -= xpToNext(p.level);
      p.level += 1;
      p.maxHp = maxHpFor(p.level);
      p.hp = p.maxHp;
      leveled = true;
    }
    if (leveled) {
      pushEvent({ kind: "level", id: p.id, name: p.name, level: p.level, x: p.x, y: p.y });
      pushEvent({ kind: "chat", system: true, text: `${p.name} reached level ${p.level}.` });
    }
  }

  function tryPickup(p, dropId) {
    const drop = resolveDrop(p, dropId);
    if (!drop) return "missing";
    if (Math.hypot(drop.x - p.x, drop.y - p.y) > PICKUP_RANGE) return "far";
    if (drop.ownerId && drop.ownerId !== p.id && Date.now() < drop.lockUntil) {
      whisper(p, "That drop belongs to someone else for a few more seconds.");
      return "locked";
    }
    if (!giveItem(p, drop.itemId, drop.qty, drop.rolls)) {
      whisper(p, "Your pack is full.");
      return "full";
    }
    const idx = drops.indexOf(drop);
    if (idx >= 0) drops.splice(idx, 1);
    pushEvent({ kind: "pickup", id: p.id, itemId: drop.itemId, x: drop.x, y: drop.y });
    return "ok";
  }

  function resolveDrop(p, dropId) {
    if (dropId === "nearest") {
      let best = null;
      let bestScore = -Infinity;
      for (const drop of drops) {
        const dist = Math.hypot(drop.x - p.x, drop.y - p.y);
        if (dist > PICKUP_RANGE) continue;
        const score = (RARITY_RANK[drop.rarity] || 0) * 1000 - dist;
        if (score > bestScore) {
          best = drop;
          bestScore = score;
        }
      }
      return best;
    }
    return drops.find((d) => d.id === dropId) || null;
  }

  function giveItem(p, itemId, qty, rolls) {
    const def = itemsById[itemId];
    if (!def || !p) return false;
    const amount = Math.max(1, qty || 1);
    if (def.stackable && !rolls?.length) {
      const stack = p.inventory.find((slot) => slot.itemId === itemId);
      if (stack) {
        stack.qty = Math.min(99, stack.qty + amount);
        return true;
      }
    }
    if (p.inventory.length >= INVENTORY_SLOTS) return false;
    const slot = { uid: uid(), itemId, qty: def.stackable ? amount : 1 };
    if (!def.stackable && rolls?.length) slot.rolls = rolls;
    p.inventory.push(slot);
    return true;
  }

  function talkToBram(p) {
    const bram = dialogue.bram || { items: [], kit: [], later: [] };
    for (const itemId of bram.items || []) {
      if (p.inventory.some((slot) => slot.itemId === itemId)) continue;
      if (!giveItem(p, itemId, 1)) {
        whisper(p, "Your pack is full, so Bram cannot hand you anything.");
        return;
      }
    }
    const ownsAll = (bram.items || []).every((itemId) => p.inventory.some((slot) => slot.itemId === itemId));
    const firstTime = !p.gotKit && ownsAll;
    p.gotKit = ownsAll || p.gotKit;
    const lines = firstTime ? bram.kit : bram.later;
    for (const line of lines || []) whisper(p, line);
    if (firstTime) whisper(p, "Press 1, 2, 3, 4, and 5 to switch how you fight.");
  }

  function whisper(p, text) {
    pushEvent({ kind: "chat", system: true, to: p.id, text });
  }

  function nearestNpc(p, range) {
    let best = null;
    let bestD = range;
    for (const npc of map.npcs) {
      const d = Math.hypot(npc.x - p.x, npc.y - p.y);
      if (d <= bestD) {
        best = npc;
        bestD = d;
      }
    }
    return best;
  }

  function nearestEnemyTo(ent, range) {
    let best = null;
    let bestD = range;
    for (const e of enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - ent.x, e.y - ent.y);
      if (d < bestD && hasLineOfSight(map, ent.x, ent.y, e.x, e.y)) {
        best = e;
        bestD = d;
      }
    }
    return best;
  }

  function livingEnemy(id) {
    return enemies.find((e) => e.id === id && !e.dead) || null;
  }

  function tileOf(x, y) {
    const col = Math.floor(x / map.tileSize);
    const row = Math.floor(y / map.tileSize);
    if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return null;
    return map.tiles[row * map.cols + col];
  }

  function scaledDamage(p, weapon) {
    const mult = 1 + (p.level - 1) * 0.06;
    const variance = 0.92 + Math.random() * 0.16;
    return Math.max(1, Math.round((weapon.damage || 1) * mult * variance));
  }

  function separate(list, mapRef, opts) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const min = a.radius + b.radius;
        if (dist >= min) continue;
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        tryMove(a, -nx * push, -ny * push, mapRef, opts);
        tryMove(b, nx * push, ny * push, mapRef, opts);
      }
    }
  }

  function r(n) {
    return Math.round(n * 100) / 100;
  }

  function publicPlayer(p) {
    const weapon = itemsById[p.weaponId];
    return {
      id: p.id,
      name: p.name,
      x: r(p.x),
      y: r(p.y),
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      level: p.level,
      facing: r(p.facing),
      dead: !!p.dead,
      weaponId: p.weaponId,
      style: weapon?.style || "sword",
      swing: r(Math.max(0, p.swing)),
      casting: p.casting > 0 ? 1 : 0,
      moving: p.moving ? 1 : 0,
      ailment: ailmentName(p),
    };
  }

  function snapshotFor(viewerId) {
    const p = players.get(viewerId);
    if (!p) return null;
    const weapon = currentWeapon(p);
    const bramItems = dialogue.bram?.items || [];
    const gotKit = !!p.gotKit || bramItems.every((itemId) => p.inventory.some((slot) => slot.itemId === itemId));
    return {
      tick,
      you: {
        ...publicPlayer(p),
        xp: p.xp,
        xpNext: xpToNext(p.level),
        equippedUid: p.equippedUid,
        attackCd: r(Math.max(0, p.attackCd)),
        cooldown: weapon?.cooldown || 0.4,
        summonCd: r(Math.max(0, p.summonCd)),
        summonCooldown: weapon?.summonCooldown || 0,
        castingTime: r(Math.max(0, p.casting)),
        gotKit,
        respawnIn: r(Math.max(0, p.respawnIn)),
        inventory: p.inventory.map((slot) => ({
          uid: slot.uid,
          itemId: slot.itemId,
          qty: slot.qty,
          ...(slot.rolls?.length ? { rolls: slot.rolls } : {}),
        })),
      },
      players: [...players.values()].map(publicPlayer),
      enemies: enemies
        .filter((e) => !e.dead)
        .map((e) => ({
          id: e.id,
          kind: e.kind,
          x: r(e.x),
          y: r(e.y),
          hp: Math.max(0, Math.ceil(e.hp)),
          maxHp: e.maxHp,
          facing: r(e.facing),
          windup: r(Math.max(0, e.windup)),
          windupMax: e.windupMax || 0,
          slamRadius: e.slamRadius || 0,
          boss: e.miniBoss ? 1 : 0,
          radius: e.radius,
          rarity: e.rarity || "common",
          affixes: e.affixNames || [],
          scale: e.scale || 1,
          nameColor: e.nameColor || "",
          outline: e.outline || "",
          shape: e.shape || "",
          tint: e.tint || "",
          pose: e.pose || "",
          telegraph: e.telegraph
            ? {
                kind: e.telegraph.kind,
                x: r(e.telegraph.x || e.x),
                y: r(e.telegraph.y || e.y),
                radius: e.telegraph.radius || 0,
                angle: r(e.telegraph.angle || 0),
                length: e.telegraph.length || 0,
                width: e.telegraph.width || 0,
                progress: r(e.telegraph.progress || 0),
                color: e.telegraph.color || "#e05040",
              }
            : null,
          marks: (e.marks || []).map((mark) => ({ x: r(mark.x), y: r(mark.y) })),
          link: e.linkId || "",
          cage: e.cageHp > 0 ? 1 : 0,
          lit: e.lit ? 1 : 0,
        })),
      minions: minions
        .filter((m) => !m.dead)
        .map((m) => ({
          id: m.id,
          ownerId: m.ownerId,
          x: r(m.x),
          y: r(m.y),
          hp: Math.max(0, Math.ceil(m.hp)),
          maxHp: m.maxHp,
          facing: r(m.facing || 0),
          radius: m.radius,
        })),
      projectiles: projectiles
        .filter((pr) => !pr.dead)
        .map((pr) => ({
          id: pr.id,
          x: r(pr.x),
          y: r(pr.y),
          vx: r(pr.vx),
          vy: r(pr.vy),
          style: pr.style,
          team: pr.team,
        })),
      drops: drops.map((d) => ({
        id: d.id,
        itemId: d.itemId,
        qty: d.qty,
        x: r(d.x),
        y: r(d.y),
        rarity: d.rarity,
        veryRare: d.veryRare ? 1 : 0,
        ownerId: d.ownerId,
        locked: d.ownerId && d.ownerId !== viewerId && Date.now() < d.lockUntil ? 1 : 0,
        ...(d.rolls?.length ? { rolls: d.rolls } : {}),
      })),
      hazards: hazards
        .filter((hazard) => hazard.ttl > 0)
        .map((hazard) => ({
          kind: hazard.kind,
          x: r(hazard.x),
          y: r(hazard.y),
          radius: hazard.radius || 16,
          color: hazard.color || "#888",
          arm: hazard.arm > 0 ? 1 : 0,
          blocks: hazard.blocks ? 1 : 0,
        })),
    };
  }

  function consumeEvents() {
    return events.splice(0, events.length);
  }

  const debug = {
    map,
    player: (id) => players.get(id),
    enemies: () => enemies,
    drops: () => drops,
    projectiles: () => projectiles,
    minions: () => minions,
    place: (id, x, y) => {
      const p = players.get(id);
      if (!p) return;
      p.x = x;
      p.y = y;
    },
    equipItem: (id, itemId) => {
      const p = players.get(id);
      if (!p) return;
      if (!p.inventory.some((slot) => slot.itemId === itemId)) giveItem(p, itemId, 1);
      const slot = p.inventory.find((s) => s.itemId === itemId);
      if (slot) equip(id, slot.uid);
    },
    hurtEnemy: (eid, amount, killerId) => {
      const e = enemies.find((en) => en.id === eid);
      damageEnemy(e, amount, killerId);
    },
    hurtPlayer: (id, amount) => damagePlayer(players.get(id), amount),
    resetCombat: (id) => {
      const p = players.get(id);
      if (!p) return;
      p.attackCd = 0;
      p.casting = 0;
      p.summonCd = 0;
      p.swings = 0;
    },
    clearCombat: () => {
      projectiles.length = 0;
      minions.length = 0;
    },
    plan,
  };

  return {
    step,
    addPlayer,
    removePlayer,
    handleInput,
    equip,
    playerChat,
    respawnNow,
    snapshotFor,
    consumeEvents,
    mapPayload: () => map,
    debug,
  };
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}
