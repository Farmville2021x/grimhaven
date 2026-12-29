// The running game. Positions, hits, loot, and chat are decided here.
// Browsers only send keys and mouse aim. They cannot decide that a hit landed.

import { attackStopRange, DROP_LOCK_MS, inAttackRange, levelDamageMult, maxHpFor, maxManaFor, monsterXpValue, PLAYER_RADIUS, PLAYER_SPEED, TALK_RANGE, xpFromKill, xpToNext, PICKUP_RANGE } from "../shared/balance.js";
import { resolveBasicAttack } from "../shared/basicAttack.js";
import { attackPlayback } from "../shared/attackTiming.js";
import { minionStats } from "../shared/minions.js";
import { angleDiff, angleTo, blockedCircle, hasLineOfSight, isSafePosition, moveToward, tryMove } from "../shared/move.js";
import { isSafeTile, isSolid } from "../shared/tiles.js";
import { mulberry32 } from "../shared/rng.js";
import { PORTAL_CAST_LOCK, PORTAL_RANGE, PORTAL_USE_LOCK, TOWN_ZONE_ID } from "../shared/townPortal.js";
import {
  fieldPortalSpot,
  nearestPortal,
  portalView,
  townArrival,
  townPlaza,
} from "./townPortal.js";
import { applyRolls, rollLoot } from "./loot.js";
import { fillMissingAffixes } from "./itemgen.js";
import {
  addItem,
  affixesFromRolls,
  applyGearToWeapon,
  emptyEquipment,
  equipmentView,
  equipFromInventory,
  hasItemId,
  inventoryView,
  mitigateWithGear,
  moveInGrid,
  dropVisualFields,
  normalizeItem,
  placeInstance,
  publicItem,
  savedItem,
  socketGem as socketGemInto,
  summarizeGear,
  unequipTo as unequipSlot,
  unsocketGem as unsocketGemFrom,
} from "./equipment.js";
import { getLinkedGems } from "./sockets.js";
import { keptCurrencies, placeTownVendor, rollStock, sellPrice, vendorForAct } from "./vendor.js";
import { buildZoneMap } from "./zoneMap.js";
import { planZone } from "./packs.js";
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
  slowPlayer,
  tickStatus,
  wakeMonster,
  wireBonds,
} from "./behaviors.js";
import {
  clearFlaskEffects,
  drinkPotion,
  flaskOnHitGain,
  flaskView,
  grantFlaskCharges,
  stampFlask,
  tickFlasks,
} from "./potions.js";
import { adoptPassives, aggregate, classById, pointsForLevel, respecCost, tryAllocate, tryRefund } from "./passives.js";
import {
  buildSkillBar,
  setSkillSlot as setSkillSlotBar,
  auraOnHit,
  buildGemBoard,
  chargedGemMana,
  checkSocket,
  clearUnwornSkills,
  ensureFirstLink,
  gemLevelOf,
  grantSocketedXp,
  guardHit,
  normalizeSkillBar,
  offerSkillKey,
  SKILL_KEYS,
  prepareCast,
  rollSupportDrop,
  takeSwingBonus,
  validateGems,
} from "./gems.js";
import { noteDotOnKill, performSkill, tickGemEffects } from "./skillcast.js";
import {
  applyChoice,
  buildTalk,
  markersFor,
  normalizeQuestLog,
  placeQuestNpcs,
  registerKill,
  trackerFor,
  useQuestCatalog,
} from "./quests.js";

const RARITY_RANK = { common: 0, magic: 1, rare: 2, unique: 3 };

export function createWorld(defs) {
  const gemErrors = validateGems();
  if (gemErrors.length) {
    throw new Error(["Grimhaven skill gems could not load:", ...gemErrors.map((line) => `  • ${line}`)].join("\n"));
  }
  const { itemsById, enemiesById, lootTables, lootRarity, spawns, dialogue, game, affixes, packs, zones: zoneSpecs, gearAffixes, vendors, potions } = defs;
  const shopPrices = vendors?.prices || {};
  const sellRate = vendors?.sellRate ?? 0.25;
  const keepItems = keptCurrencies(vendors);
  const passives = defs.passives || { pointsPerLevel: 1, levelCap: 100, respec: {}, classes: [], nodes: [] };
  const players = new Map();
  const zones = new Map();
  let map = null;
  let enemies = null;
  let minions = null;
  let projectiles = null;
  let drops = null;
  let hazards = null;
  let activeZone = null;
  const events = [];
  const pityUsed = new Set();
  let seq = 1;
  let tick = 0;
  let clock = 0;
  const uid = () => (seq++).toString(36);
  const affixById = Object.fromEntries((affixes?.affixes || []).map((affix) => [affix.id, affix]));
  const questData = defs.quests || null;
  let difficultyId = ["normal", "cruel", "merciless"].includes(game.difficulty) ? game.difficulty : "normal";
  if (questData) useQuestCatalog(questData);

  function bindZone(zone) {
    activeZone = zone;
    map = zone.map;
    enemies = zone.enemies;
    minions = zone.minions;
    projectiles = zone.projectiles;
    drops = zone.drops;
    hazards = zone.hazards;
  }

  function bootZones() {
    for (const spec of zoneSpecs || []) {
      const built = buildZoneMap(spec);
      placeTownVendor(built, spec, vendors);
      const zone = {
        id: spec.id,
        spec,
        map: built,
        enemies: [],
        minions: [],
        projectiles: [],
        drops: [],
        hazards: [],
        plan: null,
      };
      zones.set(spec.id, zone);
      bindZone(zone);
      spawnPacks(zone);
      spawnBoss(zone);
    }
    for (const group of spawns || []) {
      const zone = zones.get(group.zone);
      const def = enemiesById[group.enemy];
      if (!zone || !def) continue;
      bindZone(zone);
      const count = group.count ?? 1;
      const spread = group.spread ?? 0;
      const rng = mulberry32((zone.spec.seed || 1) + 17);
      for (let i = 0; i < count; i++) {
        let col = group.tileX;
        let row = group.tileY;
        if (spread > 0) {
          col += Math.round((rng() * 2 - 1) * spread);
          row += Math.round((rng() * 2 - 1) * spread);
        }
        const spot = nearestOpen(col, row);
        enemies.push(makeEnemy(def, spot.x, spot.y, { level: zone.spec.levelMin || 1 }));
      }
    }
    const town = zones.get("grimhaven") || zones.values().next().value;
    if (town) bindZone(town);
  }

  function spawnPacks(zone) {
    const spec = zone.spec;
    if (spec.safe || !spec.packs || !(spec.packs.count > 0)) {
      zone.plan = { zone: spec, difficulty: null, packs: [] };
      return;
    }
    const spots = zone.map.packSpots || [];
    const spacing = spec.packs.spacing || 26;
    const anchors = spots.map((spot, index) => ({
      id: `p${index}`,
      tileX: spot.col,
      tileY: spot.row,
      types: spec.packs.types || [],
      neighbors: spots
        .map((other, otherIndex) => ({ other, otherIndex }))
        .filter(({ other, otherIndex }) => otherIndex !== index && Math.hypot(other.col - spot.col, other.row - spot.row) <= spacing * 1.25)
        .map(({ otherIndex }) => `p${otherIndex}`),
    }));
    if (spec.id === "graveyard" || spec.id === "north_road" || spec.id === "crypt" || spec.id === "barrow_downs" || spec.id === "drowned_mill") tuneGraveyardAnchors(anchors);
    const rng = mulberry32(spec.seed || 1);
    const plan = planZone(
      {
        ...packs,
        activeZone: spec.id,
        zones: [
          {
            id: spec.id,
            name: spec.name,
            act: spec.act || 1,
            difficulty: game.difficulty || "normal",
            sizeProfile: spec.packs.sizeProfile || "full",
            anchors,
          },
        ],
      },
      enemiesById,
      affixes,
      rng,
      game.difficulty || "normal",
    );
    zone.plan = plan;
    const placed = [];
    plan.packs.forEach((pack, packIndex) => {
      const level = levelFor(spec, packIndex, plan.packs.length);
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
          level: member.rarity === "rare" ? Math.min((spec.levelMax || level) + 1, level + 1) : level,
        });
        enemies.push(enemy);
        made.push(enemy);
      }
      wireBonds(made);
    });
  }

  function spawnBoss(zone) {
    if (!zone.spec.boss || !zone.map.boss) return;
    const def = enemiesById[zone.spec.boss];
    if (!def) return;
    const spot = {
      x: (zone.map.boss.col + 0.5) * zone.map.tileSize,
      y: (zone.map.boss.row + 0.5) * zone.map.tileSize,
    };
    const open = nearestOpen(zone.map.boss.col, zone.map.boss.row);
    const bossLevel = (zone.spec.levelMax || 1) + (def.actBoss ? 2 : 1);
    enemies.push(makeEnemy(def, open.x || spot.x, open.y || spot.y, { level: bossLevel }));
  }

  function levelFor(spec, index, count) {
    const lo = spec.levelMin ?? 1;
    const hi = spec.levelMax ?? lo;
    if (count <= 1) return lo;
    return Math.round(lo + ((hi - lo) * index) / (count - 1));
  }

  bootZones();
  if (questData) placeQuestNpcs(zones, questData);

  function pushEvent(event) {
    if (activeZone && event.zoneId == null && !event.global) event.zoneId = activeZone.id;
    if (events.length < 240) events.push(event);
  }

  function placeNear(col, row, spots) {
    const minDist = 30;
    for (let rad = 0; rad < 9; rad++) {
      const steps = rad === 0 ? 1 : rad * 8;
      for (let n = 0; n < steps; n++) {
        const ang = (n / steps) * Math.PI * 2;
        const spot = nearestOpen(Math.round(col + Math.cos(ang) * rad), Math.round(row + Math.sin(ang) * rad * 0.85));
        if (spots.every((other) => Math.hypot(other.x - spot.x, other.y - spot.y) > minDist)) {
          spots.push(spot);
          return spot;
        }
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
    const boss = !!(def.miniBoss || def.actBoss);
    const zoneLevel = activeZone?.spec?.levelMin || 1;
    const level = Math.max(1, (spec.level || def.level || zoneLevel) | 0);
    const mult = !boss && level > 1 ? 1 + (level - 1) * 0.08 : 1;
    const rarity = spec.rarity || "common";
    const rarityXp = affixes?.rarities?.[rarity]?.xp;
    const scale = spec.banner ? 1 : def.displayScale || scaled.scale || 1;
    const enemy = {
      id: uid(),
      kind: def.id,
      name: def.name,
      x,
      y,
      homeX: x,
      homeY: y,
      radius: Math.max(8, Math.round((def.radius || 12) * scale)),
      hp: Math.max(1, Math.round(scaled.hp * mult)),
      maxHp: Math.max(1, Math.round(scaled.hp * mult)),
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
      miniBoss: boss,
      actBoss: !!def.actBoss,
      level,
      leash: def.leash || 380,
      damage: Math.max(1, Math.round(scaled.damage * mult)),
      speed: spec.banner ? 0 : scaled.speed,
      attackRange: def.attackRange || 28,
      attackCooldown: scaled.attackCooldown,
      aggroRange: def.aggroRange || 160,
      xp: enemyXpFor(def, level, spec, rarity, rarityXp),
      respawn: 0,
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
      rarity,
      affixIds,
      affixNames: affixObjs.map((affix) => affix.name),
      scale,
      nameColor: scaled.nameColor,
      outline: scaled.outline,
      shape: def.shape || "human",
      tint: def.tint || "#888888",
      packId: spec.packId || null,
      zoneId: activeZone ? activeZone.id : null,
      loadout,
      linkId: null,
    };
    if (def.slamRadius) enemy.passives = {};
    else initMonster(enemy);
    return enemy;
  }

  function enemyXpFor(def, level, spec, rarity, rarityXp) {
    if (spec.summoned && !spec.banner) return 0;
    return monsterXpValue(level, {
      rarity,
      miniBoss: !!(def.miniBoss || def.actBoss),
      actBoss: !!def.actBoss,
      rarityMult: rarityXp,
    });
  }

  function spawnFighter(spec) {
    const summoned = enemies.filter((enemy) => enemy.summoned && !enemy.dead).length;
    if (summoned >= 40) return null;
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
      difficulty: activeZone?.plan?.difficulty || {},
      level: spec.level || activeZone?.spec?.levelMin || 1,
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
    players: () => {
      const id = activeZone?.id;
      const list = [];
      for (const player of players.values()) if (player.zoneId === id) list.push(player);
      return list;
    },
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
    time: () => clock,
  };

  function blankInput() {
    return {
      up: false,
      down: false,
      left: false,
      right: false,
      dx: 0,
      dy: 0,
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

  function touch(p) {
    if (p?.accountId) p.dirty = true;
  }

  function rebuild(p, opts = {}) {
    if (!p) return;
    const style = itemsById[p.weaponId]?.style || null;
    const before = p.maxHp || 0;
    p.gear = summarizeGear(p.equipment, itemsById);
    p.mods = aggregate(passives, p.passives, p.classId, style);
    const bonusLife = (p.mods.maxLife || 0) + (p.gear?.maxLife || 0);
    const more = p.mods.maxLifeMore || 0;
    p.maxHp = !bonusLife && !more
      ? maxHpFor(p.level)
      : Math.max(1, Math.round((maxHpFor(p.level) + bonusLife) * (1 + more)));
    if (opts.fill) p.hp = p.maxHp;
    else if (p.maxHp > before) p.hp += p.maxHp - before;
    if (p.hp > p.maxHp) p.hp = p.maxHp;
    const beforeMana = p.maxMana || 0;
    p.maxMana = maxManaFor(p.level);
    if (opts.fill || p.mana == null) p.mana = p.maxMana;
    else if (p.maxMana > beforeMana) p.mana = (p.mana || 0) + (p.maxMana - beforeMana);
    if (p.mana > p.maxMana) p.mana = p.maxMana;
    if (opts.fill) clearFlaskEffects(p);
    const nextBulwark = p.gear?.bulwark || 0;
    const prevBulwark = p.bulwarkMax || 0;
    p.bulwarkMax = nextBulwark;
    if (opts.fill || p.bulwark == null) p.bulwark = nextBulwark;
    else if (nextBulwark > prevBulwark) p.bulwark = Math.min(nextBulwark, (p.bulwark || 0) + (nextBulwark - prevBulwark));
    else p.bulwark = Math.min(p.bulwark || 0, nextBulwark);
    syncMinions(p);
  }

  function tuneWeapon(p, weapon) {
    if (!weapon) return null;
    const mods = p.mods || {};
    const style = weapon.style;
    const bolt = style === "necro" ? mods.boltSplash || 0 : 0;
    if (!mods.range && !mods.arc && !mods.splash && !mods.splashMore && !mods.projectileSpeed && !bolt) {
      return weapon;
    }
    const w = { ...weapon };
    if (mods.range) w.range = (w.range || 0) + mods.range;
    if (mods.arc) w.arc = (w.arc ?? (style === "dual" ? 0.7 : 1.2)) * (1 + mods.arc);
    if (mods.projectileSpeed) w.projectileSpeed = (w.projectileSpeed || 420) * (1 + mods.projectileSpeed);
    if (mods.splash) w.splash = (w.splash || 0) + mods.splash;
    if (mods.splashMore && (w.splash || weapon.splash)) w.splash = (w.splash || weapon.splash || 0) * (1 + mods.splashMore);
    if (bolt) w.splash = Math.max(w.splash || 0, bolt);
    return w;
  }

  function lowLifeLine(mods) {
    return (mods.lowLifeDamage || 0) >= 1 ? 0.35 : 0.5;
  }

  function haste(p, weapon) {
    const mods = p.mods || {};
    const magic = weapon?.style === "magic";
    let bonus = magic ? mods.castSpeed || 0 : mods.attackSpeed || 0;
    if (magic && (mods.attackSpeed || 0) < 0) bonus += mods.attackSpeed;
    if (!magic && mods.battleRhythm && clock < (p.rhythmUntil || 0)) bonus += mods.battleRhythm * (p.rhythm || 0);
    if (mods.lowLifeAttackSpeed && p.maxHp > 0 && p.hp < p.maxHp * lowLifeLine(mods)) bonus += mods.lowLifeAttackSpeed;
    if (mods.killFrenzy && clock < (p.frenzyUntil || 0)) bonus += mods.killFrenzy * (p.frenzy || 0);
    if (!bonus) return 1;
    return Math.max(0.45, Math.min(2.5, 1 - bonus));
  }

  function moveMult(p) {
    const mods = p.mods || {};
    let speed = (mods.moveSpeed || 0) + ((p.gear?.moveSpeedPct || 0) / 100);
    let styled = mods.styledMoveSpeed || 0;
    let sprint = mods.killMoveSpeed && clock < (p.dervishUntil || 0) ? mods.killMoveSpeed : 0;
    let hunt = mods.predatorSpeed && clock < (p.predatorUntil || 0) ? mods.predatorSpeed : 0;
    if (mods.noMoveBonus) {
      speed = Math.min(0, speed);
      styled = Math.min(0, styled);
      sprint = 0;
      hunt = 0;
    }
    if (!speed && !styled && !sprint && !hunt) return 1;
    return Math.max(0.4, 1 + speed + styled + sprint + hunt);
  }

  function allyNear(p, range) {
    for (const other of players.values()) {
      if (other === p || other.dead) continue;
      if (Math.hypot(other.x - p.x, other.y - p.y) <= range) return true;
    }
    return false;
  }

  function livingMinions(ownerId) {
    let n = 0;
    for (const m of minions) if (m.ownerId === ownerId && !m.dead) n += m.countsAs || 1;
    return n;
  }

  function syncMinions(p) {
    const mods = p.mods || {};
    const life = Math.max(0.2, 1 + (mods.minionLife || 0) + (p.flaskBuff?.minionLifePct || 0) / 100);
    const dmg = Math.max(0.2, 1 + (mods.minionDamage || 0) + (p.flaskBuff?.minionDamagePct || 0) / 100);
    const spd = Math.max(0.4, 1 + (mods.minionSpeed || 0));
    for (const m of minions) {
      if (m.ownerId !== p.id || m.dead) continue;
      if (m.baseHp == null) {
        m.baseHp = m.maxHp;
        m.baseDamage = m.damage;
        m.baseSpeed = m.speed;
      }
      const nextMax = Math.max(1, Math.round(m.baseHp * life));
      const ratio = m.maxHp > 0 ? m.hp / m.maxHp : 1;
      m.maxHp = nextMax;
      m.hp = Math.max(1, Math.min(nextMax, nextMax * ratio));
      m.damage = m.baseDamage * dmg;
      m.speed = m.baseSpeed * spd;
    }
  }

  function enemyPace(e) {
    return e.slowUntil > clock ? e.speed * (e.slow || 1) : e.speed;
  }

  function countItem(p, itemId) {
    let n = 0;
    for (const slot of p.inventory) if (slot.itemId === itemId) n += slot.qty || 1;
    return n;
  }

  function takeItems(p, itemId, qty) {
    let left = qty;
    for (let i = p.inventory.length - 1; i >= 0 && left > 0; i--) {
      const slot = p.inventory[i];
      if (slot.itemId !== itemId) continue;
      const have = slot.qty || 1;
      const use = Math.min(have, left);
      slot.qty = have - use;
      left -= use;
      if (slot.qty <= 0) p.inventory.splice(i, 1);
    }
    return left <= 0;
  }

  function payCosts(p, price) {
    if (!price || price.free) return "";
    for (const cost of price.costs || []) {
      if (countItem(p, cost.itemId) < cost.qty) {
        const name = itemsById[cost.itemId]?.name || "the right token";
        return `You need ${cost.qty} ${name}.`;
      }
    }
    for (const cost of price.costs || []) takeItems(p, cost.itemId, cost.qty);
    touch(p);
    return "";
  }

  function addPlayer(name, saved) {
    if (players.size >= 20) return null;
    const town = zones.get("grimhaven") || zones.values().next().value;
    if (!town) return null;
    const record = saved && typeof saved === "object" ? saved : null;
    const savedZone = record?.zoneId && zones.has(record.zoneId) ? zones.get(record.zoneId) : null;
    const home = savedZone || town;
    bindZone(home);
    const id = uid();
    const slot = players.size;
    const resume = !!(
      savedZone
      && record.x != null
      && record.y != null
      && Number.isFinite(+record.x)
      && Number.isFinite(+record.y)
    );
    const spawnX = home.map.spawn.x + (!resume && home.id === town.id ? (slot % 4) * 20 - 30 : 0);
    const spawnY = home.map.spawn.y + (!resume && home.id === town.id ? Math.floor(slot / 4) * 18 : 0);
    const p = {
      id,
      name: cleanName(record?.name || name),
      zoneId: home.id,
      x: resume ? +record.x : spawnX,
      y: resume ? +record.y : spawnY,
      radius: PLAYER_RADIUS,
      level: 1,
      xp: 0,
      maxHp: maxHpFor(1),
      hp: maxHpFor(1),
      inventory: [],
      equipment: emptyEquipment(),
      weaponId: null,
      equippedUid: null,
      gotKit: false,
      gear: null,
      bulwark: 0,
      bulwarkMax: 0,
      leftTown: false,
      vendorStocks: {},
      townVisits: 0,
      classId: null,
      passives: [],
      bonusPoints: 0,
      quests: normalizeQuestLog(record?.quests),
      accountId: record?.accountId || null,
      characterId: record?.characterId || record?.id || null,
      dirty: false,
      mods: {},
      counterReady: false,
      rhythm: 0,
      rhythmUntil: 0,
      dervishUntil: 0,
      cheatReady: 0,
      wardReady: 0,
      lastMove: 0,
      dead: false,
      respawnIn: 0,
      checkpoint: null,
      facing: Math.PI / 2,
      attackCd: 0,
      lastAttackAt: -1e9,
      attackQueued: false,
      attackRate: 1,
      summonCd: 0,
      casting: 0,
      actionLock: 0,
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
      autoPortal: false,
      autoPortalT: 0,
      portalHeld: false,
      townPortal: null,
      portalLock: 0,
      input: blankInput(),
    };
    if (record) {
      const cap = passives.levelCap || 100;
      p.level = clamp(record.level | 0 || 1, 1, cap);
      p.xp = clamp(record.xp | 0 || 0, 0, 1000000);
      p.bonusPoints = Math.max(0, record.bonusPoints | 0);
      const build = adoptPassives(passives, record.classId, record.passives, p.level, p.bonusPoints);
      p.classId = classById(passives, record.classId) ? record.classId : null;
      p.passives = p.classId ? build.passives : [];
      p.treeRefunded = build.refunded;
      p.gotKit = !!record.gotKit;
      restoreSavedItems(p, record);
      if (record.checkpoint && typeof record.checkpoint.zoneId === "string") {
        const remembered = zones.get(record.checkpoint.zoneId);
        const shrine = remembered && remembered.map && remembered.map.checkpoint;
        if (shrine) p.checkpoint = { zoneId: remembered.id, x: shrine.x, y: shrine.y };
      }
    }
    if (blockedCircle(map, p.x, p.y, p.radius)) {
      p.x = map.spawn.x;
      p.y = map.spawn.y;
    }
    players.set(id, p);
    if (!record || record.inventory == null) {
      const purse = game.startingGold | 0;
      if (purse > 0 && itemsById[game.currency || "gold"]) giveItem(p, game.currency || "gold", purse);
      giveStarterFlasks(p);
    }
    if (p.classId) ensureStarter(p);
    clearUnwornSkills(p);
    syncHeld(p);
    refreshShop(p, home);
    rebuild(p, { fill: true });
    pushEvent({ kind: "chat", system: true, global: true, text: `${p.name} arrived in ${home.spec.name}.` });
    if (p.treeRefunded === "keystones") {
      whisper(p, "Some old keystones were removed. Any points you had spent on them were refunded.");
    } else if (p.treeRefunded) {
      whisper(p, "The passive tree was rebuilt. Your old points did not fit, so they were refunded. Spend them again.");
    }
    return p;
  }

  function removePlayer(id) {
    const p = players.get(id);
    if (!p) return;
    players.delete(id);
    for (const m of minions) if (m.ownerId === id) m.dead = true;
    pushEvent({ kind: "chat", system: true, global: true, text: `${p.name} left Grimhaven.` });
  }

  function handleInput(id, msg) {
    const p = players.get(id);
    if (!p || p.dead || !msg) return;
    const inp = p.input;
    inp.up = !!msg.up;
    inp.down = !!msg.down;
    inp.left = !!msg.left;
    inp.right = !!msg.right;
    inp.dx = Number.isFinite(+msg.dx) ? +msg.dx : 0;
    inp.dy = Number.isFinite(+msg.dy) ? +msg.dy : 0;
    const step = Math.hypot(inp.dx, inp.dy);
    if (step > 1.5) {
      inp.dx *= 1.5 / step;
      inp.dy *= 1.5 / step;
    }
    inp.attack = !!msg.attack;
    // One waiting swing. Extra presses while the weapon is still recovering do not stack.
    if (inp.attack) p.attackQueued = true;
    if (typeof msg.aim === "number" && Number.isFinite(msg.aim)) inp.aim = msg.aim;
    inp.focusId = msg.focusId ? String(msg.focusId).slice(0, 24) : null;
    const zone = zones.get(p.zoneId);
    const bounds = zone ? zone.map : map;
    if (msg.moveTo && Number.isFinite(+msg.moveTo.x) && Number.isFinite(+msg.moveTo.y)) {
      inp.moveTo = {
        x: clamp(+msg.moveTo.x, 0, bounds.cols * bounds.tileSize),
        y: clamp(+msg.moveTo.y, 0, bounds.rows * bounds.tileSize),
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
    // Portal use is edge-triggered. A held "walk into that gate" flag must not
    // fire again after Town Portal, or the new return portal sends you straight back.
    if (msg.portal && !p.portalHeld && (p.portalLock || 0) <= 0) {
      p.autoPortal = true;
      p.autoPortalT = 6;
    }
    p.portalHeld = !!msg.portal;
  }

  function equip(id, uidToEquip) {
    return equipToSlot(id, { from: uidToEquip, slot: "" });
  }

  function equipToSlot(id, msg) {
    const p = players.get(id);
    if (!p || p.dead) return { ok: false, error: "You cannot do that right now." };
    const from = typeof msg?.from === "string" ? msg.from : typeof msg?.uid === "string" ? msg.uid : "";
    if (!from || from.length > 24) return { ok: false, error: "That item is not in your pack." };
    if (from === "sword" || from === "dual" || from === "bow" || from === "magic" || from === "necro") {
      return { ok: false, error: "That item is not in your pack." };
    }
    const result = equipFromInventory(p, from, msg?.slot || "", itemsById);
    if (!result.ok) {
      whisper(p, result.error);
      return result;
    }
    if (result.slot === "mainHand") {
      p.casting = 0;
      p.actionLock = 0;
    }
    syncHeld(p);
    rebuild(p);
    // The piece that came off is no longer worn, so its gems leave the bar.
    // Skill gems on the piece just put on fill the first empty keys.
    dropLooseSkills(p);
    bindFreshSkills(p, result.item);
    touch(p);
    return result;
  }

  function unequipItem(id, msg) {
    const p = players.get(id);
    if (!p || p.dead) return { ok: false, error: "You cannot do that right now." };
    const result = unequipSlot(p, String(msg?.slot || ""), msg?.x, msg?.y);
    if (!result.ok) {
      whisper(p, result.error);
      return result;
    }
    syncHeld(p);
    rebuild(p);
    dropLooseSkills(p);
    touch(p);
    return result;
  }

  function moveItem(id, msg) {
    const p = players.get(id);
    if (!p || p.dead) return { ok: false, error: "You cannot do that right now." };
    const result = moveInGrid(p, String(msg?.from || msg?.uid || ""), msg?.x, msg?.y);
    if (!result.ok) whisper(p, result.error);
    else touch(p);
    return result;
  }

  function hostOf(p, itemUid) {
    const packed = (p?.inventory || []).find((item) => item?.uid === itemUid);
    if (packed) return packed;
    for (const item of Object.values(p?.equipment || {})) if (item?.uid === itemUid) return item;
    return null;
  }

  function styleOf(item) {
    const def = itemsById[item?.itemId || item?.baseId];
    if (def?.equip === "weapon") return def.style || null;
    return null;
  }

  function socketGem(id, msg) {
    const p = players.get(id);
    if (!p || p.dead) return { ok: false, error: "You cannot do that right now." };
    const gem = (p.inventory || []).find((item) => item?.uid === String(msg?.from || ""));
    const host = hostOf(p, String(msg?.item || ""));
    if (gem && host) {
      const check = checkSocket(p, gem, host, msg?.socketIndex, styleOf(host));
      if (!check.ok) {
        whisper(p, check.error);
        return check;
      }
    }
    const result = socketGemInto(p, String(msg?.from || ""), String(msg?.item || ""), msg?.socketIndex, itemsById);
    if (!result.ok) whisper(p, result.error);
    else {
      bindFreshSkills(p, { sockets: [{ gem: result.gem }] });
      touch(p);
    }
    return result;
  }

  function unsocketGem(id, msg) {
    const p = players.get(id);
    if (!p || p.dead) return { ok: false, error: "You cannot do that right now." };
    const result = unsocketGemFrom(p, String(msg?.item || ""), msg?.socketIndex, msg?.x, msg?.y);
    if (!result.ok) whisper(p, result.error);
    else {
      dropLooseSkills(p);
      touch(p);
    }
    return result;
  }

  function bindFreshSkills(p, item) {
    for (const sock of item?.sockets || []) {
      const offer = offerSkillKey(p, sock?.gem);
      if (offer.bound) whisper(p, `${offer.name} is on ${offer.key}. Click that skill slot to change it.`);
      else if (offer.reason === "full") whisper(p, `${offer.name} is socketed. Click a skill slot to put it on a key.`);
    }
  }

  function dropLooseSkills(p) {
    const names = clearUnwornSkills(p);
    if (names.length === 1) whisper(p, `${names[0]} left the skill bar.`);
    else if (names.length > 1) whisper(p, `${names.join(" and ")} left the skill bar.`);
  }

  function paySkillMana(p, base, name) {
    const cut = Math.min(0.75, Math.max(0, (p.flaskBuff?.manaCostPct || 0) / 100));
    const cost = Math.max(0, Math.round((base || 0) * (1 - cut)));
    if (!(cost > 0)) return { ok: true, cost: 0 };
    if ((p.mana || 0) < cost) {
      return { ok: false, error: `You need ${cost} mana for ${name}. You have ${Math.floor(p.mana || 0)}.` };
    }
    p.mana -= cost;
    return { ok: true, cost };
  }

  function clampAim(p, msg, reach) {
    let x = Number(msg?.x);
    let y = Number(msg?.y);
    const angle = Number.isFinite(Number(msg?.angle)) ? Number(msg.angle) : p.facing;
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      x = p.x + Math.cos(angle) * Math.min(reach, 140);
      y = p.y + Math.sin(angle) * Math.min(reach, 140);
    }
    const dist = Math.hypot(x - p.x, y - p.y);
    if (dist > reach) {
      const ang = Math.atan2(y - p.y, x - p.x);
      x = p.x + Math.cos(ang) * reach;
      y = p.y + Math.sin(ang) * reach;
    }
    return { x, y, angle };
  }

  function gemApi(p, aim) {
    return {
      clock,
      player: p,
      ownerId: p.id,
      aim,
      enemies: () => enemies.filter((enemy) => !enemy.dead),
      minions: () => minions.filter((m) => m.ownerId === p.id && !m.dead),
      baseDamage: () => scaledDamage(p, currentWeapon(p) || { damage: 6, style: "sword" }),
      damage: (enemy, amount, info) => damageEnemy(enemy, amount, p.id, info || {}),
      heal: (amount) => {
        if (amount > 0) p.hp = Math.min(p.maxHp, p.hp + amount);
      },
      say: (text) => whisper(p, text),
      event: (ev) => pushEvent(ev),
      los: (x1, y1, x2, y2) => hasLineOfSight(map, x1, y1, x2, y2),
      move(x, y) {
        if (blockedCircle(map, x, y, p.radius)) return false;
        p.x = x;
        p.y = y;
        return true;
      },
      projectile(spec) {
        const speed = spec.speed || 440;
        const angle = spec.angle || 0;
        projectiles.push({
          id: uid(),
          x: spec.x ?? p.x + Math.cos(angle) * 16,
          y: spec.y ?? p.y + Math.sin(angle) * 16,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: spec.splash ? 6 : 4,
          damage: spec.damage || 1,
          life: (spec.range || 280) / Math.max(40, speed),
          team: "player",
          style: spec.style || "magic",
          splash: spec.splash || 0,
          burnGround: spec.burnGround || 0,
          ownerId: p.id,
          dead: false,
          originX: p.x,
          originY: p.y,
          pierceLeft: spec.pierce || 0,
          chains: spec.chains || 0,
          fork: spec.fork || 0,
          burn: spec.burn || null,
          slow: spec.slow || null,
          poison: spec.poison || 0,
          bleed: spec.bleed || 0,
          shock: spec.shock || 0,
          shockAmount: spec.shockAmount || 0,
          color: spec.color || "",
          fx: spec.fx || "",
          hitIds: null,
          ...(spec.gemId ? { gemId: String(spec.gemId).slice(0, 40) } : {}),
        });
      },
      summon(spec) {
        spawnOwnedMinion(p, spec);
      },
      killMinion: (m) => finishMinion(m, true),
      dot(enemy, row) {
        if (!enemy || enemy.dead) return;
        if (!enemy.gemDots) enemy.gemDots = [];
        enemy.gemDots.push({
          kind: row.kind || "poison",
          dps: row.dps || 1,
          until: clock + (row.duration || 4),
          ownerId: row.ownerId || p.id,
          spread: row.spread || 0,
        });
      },
      shock(enemy, amount, duration) {
        if (!enemy) return;
        enemy.shockUntil = clock + (duration || 3);
        enemy.shockAmt = Math.max(enemy.shockAmt || 0, amount || 0.15);
      },
    };
  }

  function castSkill(id, msg) {
    const p = players.get(id);
    if (!p || p.dead) return { ok: false, error: "You cannot do that right now." };
    bindPlayer(p);
    const slot = Number(msg?.slot);
    if (!Number.isInteger(slot) || slot < 0 || slot >= SKILL_KEYS.length) {
      whisper(p, "That is not a skill slot. Use Q, R, T, G, or the right mouse button.");
      return { ok: false, error: "That is not a skill slot." };
    }
    const weapon = currentWeapon(p);
    const plan = prepareCast(p, slot, weapon, clock);
    if (!plan.ok) {
      whisper(p, plan.error);
      return plan;
    }
    if (isSafePosition(map, p.x, p.y)) {
      whisper(p, "The town watch forbids fighting on the stone streets.");
      return { ok: false, error: "The town watch forbids fighting on the stone streets." };
    }
    if (plan.shape?.kind === "detonate" && livingMinions(p.id) <= 0) {
      whisper(p, "You have no skeleton to detonate.");
      return { ok: false, error: "You have no skeleton to detonate." };
    }
    if (plan.shape?.kind === "summon") {
      const each = plan.shape.summon === "golem" ? 3 : 1;
      const need = (1 + (plan.mods.extraMinions || 0)) * each;
      if (livingMinions(p.id) + need > minionCap(p, weapon)) {
        whisper(p, "Your graves are full.");
        return { ok: false, error: "Your graves are full." };
      }
    }
    const paid = paySkillMana(p, plan.mana, plan.name);
    if (!paid.ok) {
      whisper(p, paid.error);
      return paid;
    }
    if (plan.lifeCost > 0) {
      if (p.hp <= plan.lifeCost) {
        p.mana = Math.min(p.maxMana || 0, (p.mana || 0) + paid.cost);
        whisper(p, plan.lifeError);
        return { ok: false, error: plan.lifeError };
      }
      p.hp -= plan.lifeCost;
    }
    if (!p.skillReady) p.skillReady = {};
    p.skillReady[plan.gem.uid] = clock + plan.cooldown;
    if (plan.notices?.length) whisper(p, plan.notices[0]);
    const aim = clampAim(p, msg, plan.shape.range || plan.shape.distance || 220);
    p.facing = aim.angle;
    performSkill(plan, aim.angle, gemApi(p, aim));
    p.swing = Math.max(p.swing || 0, (plan.attackAnim || 0) / Math.max(0.6, plan.attackRate || 1));
    p.attackRate = plan.attackRate || 1;
    p.actionLock = 0;
    touch(p);
    return { ok: true, mana: paid.cost };
  }

  function setSkillSlot(id, msg) {
    const p = players.get(id);
    if (!p || p.dead) return { ok: false, error: "You cannot do that right now." };
    const result = setSkillSlotBar(p, msg?.slot, msg?.gemItemId || null);
    if (!result.ok) {
      whisper(p, result.error);
      return result;
    }
    p.skillBar = result.skillBar;
    touch(p);
    return result;
  }

  function useFlask(id, slotId) {
    const p = players.get(id);
    if (!p || p.dead) return { ok: false, error: "You cannot do that right now." };
    const result = drinkPotion(p, String(slotId || ""), { itemsById, potions, now: clock });
    if (!result.ok) whisper(p, result.error);
    else touch(p);
    return result;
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
    pushEvent({ kind: "chat", system: false, global: true, name: p.name, text: clean });
  }

  function respawnNow(id) {
    const p = players.get(id);
    if (p && p.dead) respawn(p);
  }

  function respawn(p) {
    const town = zones.get("grimhaven") || zones.values().next().value;
    const current = zones.get(p.zoneId);
    if (current) {
      for (const minion of current.minions) if (minion.ownerId === p.id) minion.dead = true;
    }
    // Where you wake is chosen here. Shop restock looks only at that zone,
    // so a shrine outside town does not count as entering town.
    const home = checkpointHome(p);
    const dest = home ? home.zone : town;
    const text = home ? `You wake at the shrine in ${dest.spec.name}.` : dest.spec.enter || dest.spec.name;
    arrive(p, dest, home ? home.x : dest.map.spawn.x, home ? home.y : dest.map.spawn.y, text);
  }

  function arrive(p, zone, x, y, text) {
    p.dead = false;
    rebuild(p, { fill: true });
    p.zoneId = zone.id;
    p.x = x;
    p.y = y;
    p.respawnIn = 0;
    p.casting = 0;
    p.actionLock = 0;
    p.input.attack = false;
    p.attackQueued = false;
    p.input.focusId = null;
    p.input.moveTo = null;
    p.autoTalk = false;
    p.autoPickup = null;
    p.exitLock = 0.75;
    p.portalLock = Math.max(p.portalLock || 0, PORTAL_USE_LOCK);
    p.sendMap = true;
    touch(p);
    refreshShop(p, zone);
    pushEvent({
      kind: "zone",
      to: p.id,
      global: true,
      name: zone.spec.name,
      zoneId: zone.id,
      text,
    });
  }

  // A shrine is not a gate. tryExit still moves you between zones.
  function tryCheckpoint(p) {
    if (!activeZone || p.dead || p.exitLock > 0) return;
    const shrine = activeZone.map && activeZone.map.checkpoint;
    if (!shrine) return;
    if (Math.hypot(p.x - shrine.x, p.y - shrine.y) > 48) return;
    if (p.checkpoint && p.checkpoint.zoneId === activeZone.id) return;
    p.checkpoint = { zoneId: activeZone.id, x: shrine.x, y: shrine.y };
    touch(p);
    whisper(p, "The shrine remembers you. If you fall, you will wake here.");
  }

  function checkpointHome(p) {
    const saved = p && p.checkpoint;
    if (!saved || typeof saved.zoneId !== "string") return null;
    const zone = zones.get(saved.zoneId);
    const shrine = zone && zone.map && zone.map.checkpoint;
    if (!zone || !shrine) return null;
    return { zone, x: shrine.x, y: shrine.y };
  }

  function currentWeapon(p) {
    const held = p.equipment?.mainHand;
    const id = held?.itemId || held?.baseId || p.weaponId;
    const base = id ? itemsById[id] : null;
    let weapon = null;
    if (base && (base.equip === "weapon" || base.slot === "mainHand")) {
      const rolls = held?.rolls;
      weapon = rolls?.length ? applyRolls(base, rolls) : { ...base };
      weapon = applyGearToWeapon(weapon, gearWithFlask(p));
    } else if (held && (held.equip === "weapon" || held.style || held.damage)) {
      weapon = { ...held };
    }
    return resolveBasicAttack(weapon);
  }

  function zoneAwake(zone) {
    for (const player of players.values()) if (player.zoneId === zone.id) return true;
    return false;
  }

  function step(dt) {
    tick += 1;
    clock += dt;
    for (const zone of zones.values()) {
      if (!zoneAwake(zone)) continue;
      bindZone(zone);
      clearBoneChips(drops);
      refreshAuras(enemies, dt);
      tickHazards(hazards, dt, monsterApi);
      for (const p of players.values()) if (p.zoneId === zone.id) updatePlayer(p, dt);
      for (const e of enemies) updateEnemy(e, dt);
      for (const m of minions) updateMinion(m, dt);
      for (const pr of projectiles) updateProjectile(pr, dt);
      for (let i = minions.length - 1; i >= 0; i--) {
        const minion = minions[i];
        if (!minion.dead) continue;
        // The skeleton warrior and archer Death clips are 1.2 s and hold the bone pile.
        // A corpse does not fight, block, or count toward the summon cap.
        if (minion.corpseUntil == null) {
          const kind = minion.kind || "skeleton";
          const hold = kind === "skeleton" || kind === "archer" ? 1.25 : 0;
          minion.corpseUntil = clock + hold;
        }
        if (minion.corpseUntil <= clock) minions.splice(i, 1);
      }
      for (let i = projectiles.length - 1; i >= 0; i--) if (projectiles[i].dead) projectiles.splice(i, 1);
      for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];
        if (enemy.dead && (enemy.summoned || enemy.noRespawn)) enemies.splice(i, 1);
      }
      const alive = [];
      for (const p of players.values()) if (p.zoneId === zone.id && !p.dead) alive.push(p);
      separate(alive, map);
      separate(
        enemies.filter((e) => !e.dead && !e.dormant),
        map,
        { avoidSafe: true },
      );
      separate(
        minions.filter((m) => !m.dead),
        map,
      );
      pushOutOfWalls(alive, hazards, map, tryMove);
      pushOutOfWalls(
        enemies.filter((e) => !e.dead),
        hazards,
        map,
        tryMove,
        { avoidSafe: true },
      );
    }
  }

  function updatePlayer(p, dt) {
    if (p.dead) {
      p.moving = false;
      p.respawnIn -= dt;
      if (p.respawnIn <= 0) respawn(p);
      return;
    }

    if (p.exitLock > 0) p.exitLock -= dt;
    if (p.portalLock > 0) p.portalLock -= dt;
    if (p.autoPortalT > 0) p.autoPortalT -= dt;
    if (p.regenBlock > 0) p.regenBlock -= dt;
    tickStatus(p, dt, monsterApi);
    tickFlasks(p, dt, clock);
    tickGemEffects(p, dt, gemApi(p, null));
    const flaskMinions = (p.flaskBuff?.minionDamagePct || 0) > 0 || (p.flaskBuff?.minionLifePct || 0) > 0;
    if (flaskMinions || p.flaskMinionSync) {
      syncMinions(p);
      p.flaskMinionSync = flaskMinions;
    }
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
    if (p.actionLock > 0) p.actionLock = Math.max(0, p.actionLock - dt);

    const inp = p.input;
    const weapon = tuneWeapon(p, currentWeapon(p));
    const wasd = !!(inp.up || inp.down || inp.left || inp.right || inp.dx || inp.dy);
    const pace = PLAYER_SPEED * moveMult(p);
    // Attack speed still gates the next swing. Feet keep moving through the swing.
    const speedScale = statusSpeed(p);
    const beforeX = p.x;
    const beforeY = p.y;
    const focus = !wasd && inp.focusId ? livingEnemy(inp.focusId) : null;

    if (wasd) {
      p.autoTalk = false;
      p.autoPickup = null;
      let dx = 0;
      let dy = 0;
      if (inp.dx || inp.dy) {
        dx = inp.dx;
        dy = inp.dy;
      } else {
        if (inp.left) dx -= 1;
        if (inp.right) dx += 1;
        if (inp.up) dy -= 1;
        if (inp.down) dy += 1;
      }
      const len = Math.hypot(dx, dy) || 1;
      tryMove(p, (dx / len) * pace * speedScale * dt, (dy / len) * pace * speedScale * dt, map);
    } else if (focus) {
      const dist = Math.hypot(focus.x - p.x, focus.y - p.y);
      p.facing = angleTo(p.x, p.y, focus.x, focus.y);
      if (dist > attackStopRange(weapon)) {
        moveToward(p, focus.x, focus.y, pace, dt, map, speedScale);
      }
      if (weapon && inAttackRange(weapon, dist, focus.radius)) beginAttack(p, weapon, p.facing);
    } else if (inp.moveTo) {
      const dist = Math.hypot(inp.moveTo.x - p.x, inp.moveTo.y - p.y);
      if (dist > 6) moveToward(p, inp.moveTo.x, inp.moveTo.y, pace, dt, map, speedScale);
    }

    if (!focus && Number.isFinite(inp.aim)) p.facing = inp.aim;

    if (!focus && weapon && (inp.attack || p.attackQueued)) beginAttack(p, weapon, p.facing);

    if (weapon) {
      const interval = attackInterval(p, weapon);
      p.attackCd = Math.max(0, interval - (clock - p.lastAttackAt));
      p.attackRate = attackTiming(p, weapon).rate;
    } else {
      p.attackCd = 0;
      p.attackRate = 1;
    }

    if (p.autoTalk) {
      if (p.autoTalkT <= 0) p.autoTalk = false;
      else if (nearestNpc(p, TALK_RANGE)) {
        talkToNearest(p);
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
    const mods = p.mods || {};
    const pactPending = p.pact && p.pact.some((part) => part.until > clock);
    if (pactPending) {
      let drip = 0;
      p.pact = p.pact.filter((part) => part.until > clock);
      for (const part of p.pact) drip += part.dps;
      if (drip > 0) {
        p.hp -= drip * dt;
        if (p.hp <= 0) finishPlayer(p);
      }
    }
    const blockedRegen = mods.noHealing || mods.boneWard || pactPending;
    if (!blockedRegen && p.hp < p.maxHp && (safe || p.regenBlock <= 0)) {
      let rate = safe ? 22 : 2.2;
      if (!safe) {
        if (mods.noRegenOutside) rate = 0;
        else rate += (mods.lifeRegen || 0) + (p.gear?.lifeRegen || 0);
      }
      if (!safe && mods.regenCap && p.hp >= p.maxHp * mods.regenCap) rate = 0;
      if (mods.regenPerMinion) rate += mods.regenPerMinion * livingMinions(p.id);
      if (rate > 0) {
        p.hp = Math.min(p.maxHp, p.hp + rate * dt);
        if (!safe && mods.regenCap) p.hp = Math.min(p.hp, p.maxHp * mods.regenCap);
      }
    }
    const manaRate = safe ? potions?.townManaRegen || 12 : potions?.manaRegen || 4;
    if ((p.maxMana || 0) > 0 && (p.mana || 0) < p.maxMana && manaRate > 0) {
      p.mana = Math.min(p.maxMana, (p.mana || 0) + manaRate * dt);
    }
    const rechargeBonus = 1 + (p.flaskBuff?.bulwarkRechargePct || 0) / 100;
    if ((p.bulwarkMax || 0) > 0 && p.bulwark < p.bulwarkMax && p.regenBlock <= 0) {
      p.bulwark = Math.min(p.bulwarkMax, (p.bulwark || 0) + p.bulwarkMax * 0.2 * rechargeBonus * dt);
    }
    if ((p.flaskShieldMax || 0) > 0 && (p.flaskShield || 0) < p.flaskShieldMax && p.regenBlock <= 0) {
      p.flaskShield = Math.min(p.flaskShieldMax, (p.flaskShield || 0) + p.flaskShieldMax * 0.2 * rechargeBonus * dt);
    }
    if (mods.boneWard && clock - (p.lastHurt || 0) >= (mods.boneWardDelay || 3) && p.hp < p.maxHp) {
      p.hp = p.maxHp;
    }
    if (mods.frenzyDrain && (p.frenzy || 0) > 0 && clock < (p.frenzyUntil || 0)) {
      p.hp -= p.maxHp * mods.frenzyDrain * dt;
      if (p.hp <= 0) damagePlayer(p, 1, { self: true });
    }

    p.moving = Math.hypot(p.x - beforeX, p.y - beforeY) > 0.2;
    if (p.moving) {
      p.lastMove = clock;
      p.stillSince = null;
      touch(p);
    } else if (p.stillSince == null) {
      p.stillSince = clock;
    }
    tryCheckpoint(p);
    tryExit(p);
    tryAutoPortal(p);
  }

  function tryExit(p) {
    if (!activeZone || p.exitLock > 0 || p.dead) return;
    const ex = exitUnder(activeZone, p.x, p.y);
    if (!ex) return;
    const dest = zones.get(ex.to);
    const arrival = dest?.map?.entrances?.[ex.entrance];
    if (!dest || !arrival) return;
    for (const minion of activeZone.minions) if (minion.ownerId === p.id) minion.dead = true;
    p.zoneId = dest.id;
    p.x = (arrival.col + 0.5) * dest.map.tileSize;
    p.y = (arrival.row + 0.5) * dest.map.tileSize;
    p.input.moveTo = null;
    p.input.focusId = null;
    p.exitLock = 0.8;
    p.sendMap = true;
    touch(p);
    refreshShop(p, dest);
    const text = dest.spec.enter || dest.spec.name;
    pushEvent({ kind: "zone", to: p.id, global: true, name: dest.spec.name, zoneId: dest.id, text });
    pushEvent({ kind: "chat", system: true, to: p.id, global: true, text });
  }

  function exitUnder(zone, x, y) {
    const col = Math.floor(x / zone.map.tileSize);
    const row = Math.floor(y / zone.map.tileSize);
    return (zone.map.exits || []).find(
      (ex) => col >= ex.col && col < ex.col + ex.w && row >= ex.row && row < ex.row + ex.h,
    );
  }

  function townZone() {
    return zones.get(TOWN_ZONE_ID) || [...zones.values()].find((zone) => zone.spec.kind === "town") || null;
  }

  function dropMinions(p) {
    const current = zones.get(p.zoneId);
    if (!current) return;
    for (const minion of current.minions) if (minion.ownerId === p.id) minion.dead = true;
  }

  function portalsIn(zone, viewer) {
    const town = townZone();
    const townName = town?.spec?.name || "Grimhaven";
    const list = [];
    for (const other of players.values()) {
      if (!other.townPortal) continue;
      for (const portal of portalView(other.townPortal, zone.id, townName)) {
        list.push({
          ...portal,
          x: r(portal.x),
          y: r(portal.y),
          mine: other.id === viewer.id ? 1 : 0,
        });
      }
    }
    return list;
  }

  function castTownPortal(id) {
    const p = players.get(id);
    if (!p) return { ok: false, error: "You are not in the world." };
    if (p.dead) {
      whisper(p, "You cannot open a Town Portal while fallen.");
      return { ok: false, error: "You cannot open a Town Portal while fallen." };
    }
    const current = zones.get(p.zoneId);
    const town = townZone();
    if (!current || !town) return { ok: false, error: "The town is missing." };
    if (isTownZone(current)) {
      const line = p.townPortal
        ? `You are already in ${town.spec.name}. Click the return portal to go back to ${p.townPortal.zoneName}.`
        : `You are already in ${town.spec.name}.`;
      whisper(p, line);
      return { ok: false, error: line, inTown: true };
    }
    if ((p.portalLock || 0) > 0) return { ok: false, error: "The portal is still settling." };

    p.autoPortal = false;
    p.autoPortalT = 0;
    if (p.input) {
      p.input.moveTo = null;
      p.input.focusId = null;
    }

    const field = fieldPortalSpot(current, p.x, p.y);
    const plaza = townPlaza(town);
    p.townPortal = {
      ownerId: p.id,
      zoneId: current.id,
      zoneName: current.spec.name,
      x: p.x,
      y: p.y,
      fieldX: field.x,
      fieldY: field.y,
      townX: plaza.x,
      townY: plaza.y,
    };
    // The saved return point stays the exact spot you stood on. The field
    // portal visual sits on the nearest open ground if that tile was blocked.
    p.townPortal.x = p.x;
    p.townPortal.y = p.y;
    dropMinions(p);
    const land = townArrival(town, p.townPortal);
    arrive(p, town, land.x, land.y, `A Town Portal opens to ${town.spec.name}.`);
    p.portalLock = PORTAL_CAST_LOCK;
    whisper(p, `A Town Portal opens. Step through the return portal to go back to ${current.spec.name}.`);
    touch(p);
    return { ok: true, portal: { ...p.townPortal } };
  }

  function useTownPortal(id, msg = {}) {
    const p = players.get(id);
    if (!p) return { ok: false, error: "You are not in the world." };
    if (p.dead) return { ok: false, error: "You cannot use a portal while fallen." };
    if ((p.portalLock || 0) > 0) return { ok: false, error: "The portal is still settling." };
    const zone = zones.get(p.zoneId);
    const town = townZone();
    if (!zone || !town) return { ok: false, error: "The town is missing." };
    const wanted = typeof msg?.id === "string" ? msg.id : "";
    const visible = portalsIn(zone, p).filter((portal) => !wanted || portal.id === wanted);
    const hit = nearestPortal(visible, p.x, p.y, PORTAL_RANGE);
    if (!hit) {
      whisper(p, "Move closer to the portal.");
      return { ok: false, error: "Move closer to the portal." };
    }
    const owner = players.get(hit.ownerId);
    const saved = owner?.townPortal;
    if (!saved) {
      whisper(p, "That portal has gone dark.");
      return { ok: false, error: "That portal has gone dark." };
    }
    if (hit.kind === "town") {
      const dest = zones.get(saved.zoneId);
      if (!dest) {
        whisper(p, "The far side of the portal is gone.");
        return { ok: false, error: "The far side of the portal is gone." };
      }
      dropMinions(p);
      arrive(p, dest, saved.x, saved.y, `You return to ${dest.spec.name}.`);
      p.portalLock = PORTAL_USE_LOCK;
      touch(p);
      return { ok: true, zoneId: dest.id, x: dest === zones.get(p.zoneId) ? p.x : saved.x, y: saved.y };
    }
    dropMinions(p);
    const land = townArrival(town, saved);
    arrive(p, town, land.x, land.y, `You step through to ${town.spec.name}.`);
    p.portalLock = PORTAL_USE_LOCK;
    touch(p);
    return { ok: true, zoneId: town.id, x: land.x, y: land.y };
  }

  function tryAutoPortal(p) {
    if (!p.autoPortal) return;
    if (p.autoPortalT <= 0) {
      p.autoPortal = false;
      return;
    }
    const zone = zones.get(p.zoneId);
    if (!zone) return;
    const hit = nearestPortal(portalsIn(zone, p), p.x, p.y, PORTAL_RANGE);
    if (!hit) return;
    p.autoPortal = false;
    useTownPortal(p.id, { id: hit.id });
  }

  function minionCap(p, weapon) {
    let cap = (weapon?.maxMinions ?? 2) + (p.mods?.maxMinions || 0);
    if (p.mods?.maxMinionsCap) cap = Math.min(cap, p.mods.maxMinionsCap);
    return cap;
  }

  function spendMana(p, baseCost) {
    const cut = Math.min(0.75, Math.max(0, (p.flaskBuff?.manaCostPct || 0) / 100));
    const cost = Math.max(0, Math.round((baseCost || 0) * (1 - cut)));
    if (!(cost > 0)) return 1;
    const have = p.mana || 0;
    if (have >= cost) {
      p.mana = have - cost;
      return 1;
    }
    p.mana = 0;
    return Math.max(0.7, have / cost);
  }

  function gearWithFlask(p) {
    const gear = p?.gear || {};
    const buff = p?.flaskBuff;
    if (!buff) return gear;
    return {
      ...gear,
      meleeDamagePct: (gear.meleeDamagePct || 0) + (buff.meleeDamagePct || 0),
      spellDamagePct: (gear.spellDamagePct || 0) + (buff.spellDamagePct || 0),
      projectileDamagePct: (gear.projectileDamagePct || 0) + (buff.projectileDamagePct || 0),
      attackSpeedPct: (gear.attackSpeedPct || 0) + (buff.attackSpeedPct || 0),
    };
  }

  function healFlaskHit(playerId, style) {
    const p = players.get(playerId);
    if (!p || p.dead) return;
    const gain = flaskOnHitGain(p, style);
    if (gain > 0) p.hp = Math.min(p.maxHp, p.hp + gain);
  }

  function takeStrikeFactor(p, style) {
    if (!p || !(p.strikeMana < 1)) return 1;
    const factor = p.strikeMana;
    p.strikeMana = 1;
    if (style !== "magic" && style !== "necro") return 1;
    return factor;
  }

  // Seconds between swings. The weapon's own cooldown wins. attacksPerSecond is
  // the same fact written the other way. A weapon with neither uses its style.
  function baseAttackInterval(weapon) {
    if (!weapon) return 0.46;
    if (Number(weapon.cooldown) > 0) return Number(weapon.cooldown);
    if (Number(weapon.attacksPerSecond) > 0) return 1 / Number(weapon.attacksPerSecond);
    const fallback = Number(game.attackInterval?.[weapon.style]);
    return fallback > 0 ? fallback : 0.46;
  }

  function attackTiming(p, weapon) {
    const style = weapon?.style;
    return attackPlayback({
      style,
      classId: p?.classId,
      weaponCooldown: baseAttackInterval(weapon),
      stylePace: Number(game.attackInterval?.[style]) || undefined,
      haste: haste(p, weapon),
      attackTimeMul: attackTimeMul(p),
    });
  }

  function attackInterval(p, weapon) {
    return attackTiming(p, weapon).interval;
  }

  function attackReady(p, weapon) {
    if (!weapon || p.casting > 0) return false;
    return clock - p.lastAttackAt + 1e-4 >= attackInterval(p, weapon);
  }

  function beginAttack(p, weapon, angle) {
    if (!attackReady(p, weapon)) return false;
    // Remember this moment. The next swing waits out the current interval.
    p.lastAttackAt = clock;
    p.attackQueued = false;

    if (isSafePosition(map, p.x, p.y)) {
      const now = Date.now();
      if (now - p.townWarn > 2500) {
        p.townWarn = now;
        whisper(p, "The town watch forbids fighting on the stone streets.");
      }
      return true;
    }

    p.facing = angle;
    p.actionLock = 0;
    p.swings += 1;
    const swingPlay = attackTiming(p, weapon);
    p.swing = swingPlay.interval;
    p.attackRate = swingPlay.rate;

    // Basic attacks are free on every weapon, including staves and charms.
    // A zero in data/potions.json must stay zero (`|| 8` would bring the cost back).
    if (weapon.style === "magic" || weapon.style === "necro") {
      const summoning = weapon.style === "necro" && p.summonCd <= 0 && livingMinions(p.id) < minionCap(p, weapon);
      const costs = potions?.manaCost || {};
      const raw = weapon.style === "magic" ? costs.magic : summoning ? costs.summon : costs.necro;
      const cost = Number.isFinite(Number(raw)) && Number(raw) > 0 ? Number(raw) : 0;
      p.strikeMana = spendMana(p, cost);
    } else {
      p.strikeMana = 1;
    }

    if (weapon.style === "magic") {
      const scale = haste(p, weapon);
      p.casting = (weapon.castTime ?? 0.2) * scale;
      p.castAngle = angle;
      p.castWeaponId = weapon.id;
      pushEvent({ kind: "cast", x: p.x, y: p.y, style: "magic", id: p.id });
      return true;
    }

    if (weapon.style === "necro") {
      const alive = minions.filter((m) => m.ownerId === p.id && !m.dead).length;
      const cap = minionCap(p, weapon);
      if (p.summonCd <= 0 && alive < cap) {
        summon(p, weapon);
        p.summonCd = (weapon.summonCooldown ?? 6) * Math.max(0.25, 1 - (p.mods?.summonSpeed || 0));
      }
      pushEvent({ kind: "cast", x: p.x, y: p.y, style: "necro", id: p.id, angle });
    }

    if (weapon.style === "sword" || weapon.style === "dual") melee(p, weapon, angle);
    else shootPlayer(p, weapon, angle);
    return true;
  }

  function pierceCount(mods, weapon) {
    if (!mods.pierce || weapon.splash) return 0;
    if (mods.pierce >= 1) return 20;
    return Math.random() < mods.pierce ? 1 : 0;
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
      damageEnemy(e, damage, p.id, { ...weaponHitInfo(p, weapon), kind: "melee", fromX: p.x, fromY: p.y });
      healFlaskHit(p.id, weapon.style);
      hits += 1;
    }
    pushEvent({ kind: "slash", x: p.x, y: p.y, angle, style: weapon.style, hit: hits > 0 });
  }

  function weaponHitInfo(p, weapon) {
    const mods = p.mods || {};
    return {
      style: weapon?.style,
      burn: mods.burnDps ? { dps: mods.burnDps, duration: mods.burnDuration || 3 } : null,
      slow: mods.slow ? { amount: mods.slow, duration: mods.slowDuration || 1.5 } : null,
    };
  }

  function shootPlayer(p, weapon, angle) {
    launchProjectile(p, weapon, angle);
  }

  function launchProjectile(p, weapon, angle) {
    const speed = weapon.projectileSpeed || 420;
    const range = weapon.range || 280;
    const mods = p.mods || {};
    const info = weaponHitInfo(p, weapon);
    projectiles.push({
      id: uid(),
      x: p.x + Math.cos(angle) * 16,
      y: p.y + Math.sin(angle) * 16,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: weapon.splash ? 6 : 4,
      damage: scaledDamage(p, weapon),
      life: range / Math.max(40, speed),
      team: "player",
      style: weapon.style || "bow",
      splash: weapon.splash || 0,
      ownerId: p.id,
      dead: false,
      originX: p.x,
      originY: p.y,
      pierceLeft: pierceCount(mods, weapon),
      hitIds: null,
      farDamage: mods.farDamage || 0,
      nearDamage: mods.nearDamage || 0,
      farRange: mods.farRange || 200,
      nearRange: mods.nearRange || 100,
      burn: info.burn,
      slow: info.slow,
      ...(weapon.style === "necro" ? { fx: "bone" } : {}),
    });
  }

  function spawnOwnedMinion(p, spec = {}) {
    const kind = spec.kind === "archer" || spec.kind === "golem" ? spec.kind : "skeleton";
    const weapon = currentWeapon(p);
    const stats = minionStats(kind, { level: p.level, weapon });
    let x = spec.x;
    let y = spec.y;
    if (x == null || y == null) {
      const count = minions.filter((m) => m.ownerId === p.id).length;
      const ang = p.facing + Math.PI + count * 0.45;
      x = p.x + Math.cos(ang) * 22;
      y = p.y + Math.sin(ang) * 22;
    }
    if (blockedCircle(map, x, y, spec.radius || stats.radius)) {
      x = p.x;
      y = p.y;
    }
    const mods = p.mods || {};
    const ownerLife = Math.max(0.2, 1 + (mods.minionLife || 0) + (p.flaskBuff?.minionLifePct || 0) / 100);
    const ownerDmg = Math.max(0.2, 1 + (mods.minionDamage || 0) + (p.flaskBuff?.minionDamagePct || 0) / 100);
    const spd = Math.max(0.4, 1 + (mods.minionSpeed || 0));
    const gemLife = Math.max(0.35, spec.lifeMul || 1);
    const gemDmg = Math.max(0.35, spec.damageMul || 1);
    const strike = spec.strike == null ? 1 : spec.strike;
    const baseHp = stats.hp * gemLife;
    const baseDamage = stats.damage * gemDmg * strike;
    const baseSpeed = stats.speed;
    const maxHp = Math.max(1, Math.round(baseHp * ownerLife));
    const body = {
      id: uid(),
      ownerId: p.id,
      x,
      y,
      hp: maxHp,
      maxHp,
      baseHp,
      baseDamage,
      baseSpeed,
      radius: spec.radius || stats.radius,
      damage: baseDamage * ownerDmg,
      speed: baseSpeed * spd,
      attackCd: 0.2,
      attackRange: spec.attackRange || stats.attackRange,
      attackCooldown: stats.attackCooldown,
      aggroRange: stats.aggroRange,
      leashRange: stats.leashRange,
      spawnUntil: clock + (stats.spawnLock || 0),
      swing: 0,
      facing: p.facing,
      dead: false,
      ranged: spec.ranged != null ? !!spec.ranged : !!stats.ranged,
      countsAs: spec.countsAs || stats.countsAs || 1,
      explodeOnDeath: !!spec.explodeOnDeath,
      explodeDamage: spec.explodeDamage || 0,
      explodeRadius: spec.explodeRadius || 46,
      color: spec.color || "#c8e0c0",
      kind,
    };
    minions.push(body);
    pushEvent({ kind: "summon", x, y, ownerId: p.id, minionId: body.id, minionKind: kind });
    return body;
  }

  function summon(p, weapon) {
    spawnOwnedMinion(p, {
      kind: "skeleton",
      strike: takeStrikeFactor(p, "necro"),
    });
  }

  function updateEnemy(e, dt) {
    if (e.dead) {
      // A cleared pack stays cleared, the way a Path of Exile zone does.
      // Summoned bodies are removed by the zone step. Everyone else keeps
      // the corpse record so a quest can still see that they died, and
      // nothing puts them back on their feet.
      return;
    }
    if (e.burnUntil > clock && e.burn > 0) {
      e.hp -= e.burn * dt;
      if (e.hp <= 0) {
        if (e.burnOwner) e.lastHit = e.burnOwner;
        killEnemy(e);
        return;
      }
    }
    if (e.bleeds && e.bleeds.length) {
      let bleed = 0;
      e.bleeds = e.bleeds.filter((stack) => stack.until > clock);
      for (const stack of e.bleeds) bleed += stack.dps;
      if (bleed > 0) {
        e.hp -= bleed * dt;
        e.bleedUntil = e.bleeds[e.bleeds.length - 1].until;
        if (e.hp <= 0) {
          killEnemy(e);
          return;
        }
      }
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
      if (homeDist > 28) moveToward(e, e.homeX, e.homeY, enemyPace(e), dt, map, 1, { avoidSafe: true });
      else wander(e, dt);
      return;
    }

    e.aggroed = true;
    e.facing = angleTo(e.x, e.y, target.ent.x, target.ent.y);
    if (Math.hypot(e.x - e.homeX, e.y - e.homeY) > (e.leash || 380)) {
      e.aggroed = false;
      e.windup = 0;
      moveToward(e, e.homeX, e.homeY, enemyPace(e), dt, map, 1, { avoidSafe: true });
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
      moveToward(e, target.ent.x, target.ent.y, enemyPace(e), dt, map, 1, { avoidSafe: true });
    }
  }

  function slam(e) {
    for (const p of monsterApi.players()) {
      if (p.dead || isSafePosition(map, p.x, p.y)) continue;
      if (Math.hypot(p.x - e.x, p.y - e.y) <= e.slamRadius + p.radius) damagePlayer(p, e.slamDamage, e);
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
    moveToward(e, e.wanderX, e.wanderY, enemyPace(e) * 0.35, dt, map, 1, { avoidSafe: true });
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
    for (const p of monsterApi.players()) consider(p, "player");
    for (const m of minions) consider(m, "minion");
    return best;
  }

  function minionFoe(m, owner) {
    const range = m.aggroRange || 280;
    const focusId = owner?.input?.focusId;
    const focused = focusId ? livingEnemy(focusId) : null;
    if (focused) {
      const dist = Math.hypot(focused.x - m.x, focused.y - m.y);
      if (dist <= range && hasLineOfSight(map, m.x, m.y, focused.x, focused.y)) return focused;
    }
    return nearestEnemyTo(m, range);
  }

  function updateMinion(m, dt) {
    if (m.dead) return;
    const owner = players.get(m.ownerId);
    if (!owner || owner.dead) {
      m.dead = true;
      return;
    }
    if (m.attackCd > 0) m.attackCd -= dt;
    if (m.swing > 0) m.swing -= dt;
    if (m.spawnUntil > clock) {
      m.facing = owner.facing;
      return;
    }
    const ownerSafe = isSafePosition(map, owner.x, owner.y);
    const foe = ownerSafe ? null : minionFoe(m, owner);
    const leash = m.leashRange || 440;
    if (foe) {
      const dist = Math.hypot(foe.x - m.x, foe.y - m.y);
      m.facing = angleTo(m.x, m.y, foe.x, foe.y);
      const haste = m.commandUntil > clock ? 0.65 : 1;
      const cool = (m.attackCooldown || (m.ranged ? 0.82 : 0.48)) * haste;
      if (m.ranged) {
        if (dist > m.attackRange) moveToward(m, foe.x, foe.y, m.speed, dt, map);
        else if (dist < 64) {
          const away = Math.atan2(m.y - foe.y, m.x - foe.x);
          moveToward(m, m.x + Math.cos(away) * 36, m.y + Math.sin(away) * 36, m.speed, dt, map);
        }
        if (dist <= m.attackRange && m.attackCd <= 0 && hasLineOfSight(map, m.x, m.y, foe.x, foe.y)) {
          const speed = 440;
          projectiles.push({
            id: uid(),
            x: m.x + Math.cos(m.facing) * 12,
            y: m.y + Math.sin(m.facing) * 12,
            vx: Math.cos(m.facing) * speed,
            vy: Math.sin(m.facing) * speed,
            radius: 3,
            damage: Math.max(1, Math.round(m.damage)),
            life: m.attackRange / speed,
            team: "player",
            style: "necro",
            splash: 0,
            ownerId: owner.id,
            dead: false,
            color: m.color || "#c8e8a0",
            fx: "arrow",
          });
          m.attackCd = cool;
          m.swing = 0.45;
          pushEvent({ kind: "skill", fx: "arrow", x: m.x, y: m.y, angle: m.facing, color: m.color || "#c8e8a0" });
        }
      } else if (dist > m.attackRange) moveToward(m, foe.x, foe.y, m.speed, dt, map);
      else if (m.attackCd <= 0) {
        const hit = Math.max(1, Math.round(m.damage * (0.92 + Math.random() * 0.16)));
        damageEnemy(foe, hit, owner.id, { fromMinion: true, style: "necro", kind: "melee", fromX: m.x, fromY: m.y, minion: m });
        m.attackCd = cool;
        m.swing = 0.5;
        pushEvent({ kind: "slash", x: m.x, y: m.y, angle: m.facing, style: "necro", hit: true, minionId: m.id });
      }
    } else if (Math.hypot(owner.x - m.x, owner.y - m.y) > 36) {
      const pace = Math.hypot(owner.x - m.x, owner.y - m.y) > leash ? m.speed * 1.08 : m.speed * 0.98;
      moveToward(m, owner.x, owner.y, pace, dt, map);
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
      else projectileNotice("hit", pr);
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
        if (pr.hitIds && pr.hitIds.has(e.id)) continue;
        if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.radius + pr.radius) {
          if (pr.splash) explode(pr);
          else {
            damageEnemy(e, projectileDamage(pr, e), pr.ownerId, {
              style: pr.style,
              burn: pr.burn,
              slow: pr.slow,
              kind: pr.style === "magic" ? "spell" : "ranged",
              fromX: pr.x,
              fromY: pr.y,
            });
            healFlaskHit(pr.ownerId, pr.style);
            projectileNotice("hit", pr);
          }
          if (!pr.hitIds) pr.hitIds = new Set();
          pr.hitIds.add(e.id);
          if (pr.poison > 0 && !e.dead) {
            if (!e.gemDots) e.gemDots = [];
            e.gemDots.push({ kind: "poison", dps: Math.max(1, Math.round((pr.damage * pr.poison) / 4)), until: clock + 4, ownerId: pr.ownerId, spread: 0 });
          }
          if (pr.bleed > 0 && !e.dead) {
            if (!e.gemDots) e.gemDots = [];
            e.gemDots.push({ kind: "bleed", dps: Math.max(1, Math.round((pr.damage * pr.bleed) / 4)), until: clock + 4, ownerId: pr.ownerId, spread: 0 });
          }
          if (pr.shock > 0 && Math.random() < pr.shock) {
            e.shockUntil = clock + 3;
            e.shockAmt = Math.max(e.shockAmt || 0, pr.shockAmount || 0.15);
          }
          if (pr.chains > 0 && !pr.splash) {
            let next = null;
            let best = 150;
            for (const other of enemies) {
              if (other.dead || other === e || (pr.hitIds && pr.hitIds.has(other.id))) continue;
              const dist = Math.hypot(other.x - pr.x, other.y - pr.y);
              if (dist < best) {
                best = dist;
                next = other;
              }
            }
            if (next) {
              const ang = Math.atan2(next.y - pr.y, next.x - pr.x);
              const speed = Math.hypot(pr.vx, pr.vy) || 420;
              pr.vx = Math.cos(ang) * speed;
              pr.vy = Math.sin(ang) * speed;
              pr.chains -= 1;
              pr.damage = Math.max(1, Math.round(pr.damage * 0.85));
              pr.life = Math.max(pr.life, 0.45);
              pushEvent({
                kind: "skill",
                fx: "chain",
                x: e.x,
                y: e.y,
                x2: next.x,
                y2: next.y,
                color: pr.color || "#f4e27a",
                ...(pr.gemId ? { gemId: pr.gemId, casterId: pr.ownerId } : {}),
              });
              return;
            }
          }
          if (pr.fork > 0 && !pr.forked && !pr.splash) {
            pr.forked = true;
            const base = Math.atan2(pr.vy, pr.vx);
            const speed = Math.hypot(pr.vx, pr.vy) || 420;
            for (const turn of [-0.45, 0.45]) {
              const ang = base + turn;
              projectiles.push({
                ...pr,
                id: uid(),
                vx: Math.cos(ang) * speed,
                vy: Math.sin(ang) * speed,
                damage: Math.max(1, Math.round(pr.damage * 0.65)),
                fork: 0,
                forked: true,
                chains: 0,
                hitIds: new Set(pr.hitIds),
                life: Math.max(pr.life, 0.4),
                dead: false,
              });
            }
          }
          if (pr.pierceLeft > 0 && !pr.splash) pr.pierceLeft -= 1;
          else {
            pr.dead = true;
            return;
          }
        }
      }
    } else {
      if (!pr.hitIds) pr.hitIds = [];
      for (const p of monsterApi.players()) {
        if (p.dead || pr.hitIds.includes(p.id)) continue;
        if (Math.hypot(p.x - pr.x, p.y - pr.y) <= p.radius + pr.radius) {
          const owner = enemies.find((enemy) => enemy.id === pr.ownerId);
          damagePlayer(p, pr.damage, { source: owner || pr, kind: "ranged" });
          projectileNotice("hit", pr);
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

  function projectileDamage(pr, enemy) {
    let amount = pr.damage;
    if (!pr.farDamage && !pr.nearDamage) return amount;
    const dist = Math.hypot(enemy.x - (pr.originX ?? pr.x), enemy.y - (pr.originY ?? pr.y));
    let mult = 1;
    if (pr.farDamage && dist > (pr.farRange || 200)) mult += pr.farDamage;
    if (pr.nearDamage && dist < (pr.nearRange || 100)) mult += pr.nearDamage;
    if (mult === 1) return amount;
    return Math.max(1, Math.round(amount * mult));
  }

  function explode(pr) {
    for (const e of enemies) {
      if (e.dead) continue;
      if (Math.hypot(e.x - pr.x, e.y - pr.y) <= (pr.splash || 0) + e.radius) {
        damageEnemy(e, projectileDamage(pr, e), pr.ownerId, {
          style: pr.style,
          burn: pr.burn,
          slow: pr.slow,
          kind: "spell",
          fromX: pr.x,
          fromY: pr.y,
        });
        healFlaskHit(pr.ownerId, pr.style);
      }
    }
    const extra = { radius: pr.splash || 36 };
    if (pr.burnGround) extra.burnGround = pr.burnGround;
    projectileNotice("explosion", pr, extra);
    lightBurnGround(pr);
  }

  function lightBurnGround(pr) {
    if (!(pr.burnGround > 0) || pr.team !== "player") return;
    const owner = players.get(pr.ownerId);
    if (!owner) return;
    if (!owner.gemPending) owner.gemPending = [];
    const radius = pr.splash || 30;
    owner.gemPending.push({
      t: 0.05,
      kind: "ground",
      x: pr.x,
      y: pr.y,
      radius,
      hits: Math.max(2, Math.round(pr.burnGround / 0.8)),
      every: 0.8,
      burnGround: pr.burnGround,
      plan: {
        def: { id: pr.gemId || "pitch_arrow" },
        fx: pr.fx || "fire",
        color: pr.color || "#ff6820",
        damageMul: 1,
        attackRate: 1,
        attackAnim: 0,
        mods: {},
        shape: { damage: 0.25, burn: 0.4, burnGround: pr.burnGround },
      },
    });
    pushEvent({
      kind: "burn",
      x: pr.x,
      y: pr.y,
      radius,
      duration: pr.burnGround,
      burnGround: pr.burnGround,
      gemId: pr.gemId,
      casterId: pr.ownerId,
      id: pr.ownerId,
    });
  }

  function projectileNotice(kind, pr, extra = {}) {
    const event = { kind, x: pr.x, y: pr.y, style: pr.style, ...extra };
    if (pr.gemId) {
      event.gemId = pr.gemId;
      event.casterId = pr.ownerId;
      event.id = pr.ownerId;
      event.angle = Math.atan2(pr.vy || 0, pr.vx || 0);
    }
    pushEvent(event);
  }

  function tagEnemy(e, attacker, info) {
    const mods = attacker.mods || {};
    if (mods.bleedDps) {
      const stack = { dps: mods.bleedDps * (1 + (mods.bleedMore || 0)), until: clock + (mods.bleedDuration || 3) };
      if (mods.bleedStacks) {
        if (!e.bleeds) e.bleeds = [];
        e.bleeds.push(stack);
      } else {
        e.bleeds = [stack];
      }
      e.bleedUntil = stack.until;
    }
    if (mods.shockVuln && info.style === "magic") {
      e.shockUntil = clock + 3;
      e.shockAmt = mods.shockVuln;
    }
    if (mods.witherVuln && (info.style === "magic" || info.style === "necro") && !info.fromMinion) {
      e.witherUntil = clock + 4;
      e.witherAmt = mods.witherVuln;
    }
  }

  function damageEnemy(e, amount, attackerId, info = {}) {
    if (!e || e.dead || !(amount > 0)) return;
    if (e.dormant) wakeMonster(e);
    if (e.latchedId) e.latchedId = null;
    const attacker = attackerId ? players.get(attackerId) : null;
    let culled = false;
    if (attacker && !info.raw && !info.shared) {
      const mods = attacker.mods || {};
      let bonus = 0;
      if (mods.fullLifeDamage && e.hp >= e.maxHp - 0.01) bonus += mods.fullLifeDamage;
      if (mods.execute && e.hp > 0 && e.hp <= e.maxHp * 0.5) bonus += mods.execute;
      if (mods.highLifeDamageLess && e.hp > e.maxHp * 0.5) bonus -= mods.highLifeDamageLess;
      if (mods.bleedVuln && (e.bleedUntil > clock || (e.bleeds && e.bleeds.some((stack) => stack.until > clock)))) bonus += mods.bleedVuln;
      if (e.shockUntil > clock) bonus += e.shockAmt || 0;
      if (info.fromMinion && e.witherUntil > clock) bonus += e.witherAmt || 0;
      if (!info.fromMinion && mods.witherStack) {
        if (!(e.witherTouchUntil > clock)) e.witherStacks = 0;
        e.witherStacks = Math.min(mods.witherMax || 10, (e.witherStacks || 0) + 1);
        e.witherMax = mods.witherMax || 10;
        e.witherTouchUntil = clock + (mods.witherTime || 4);
        e.witherPer = mods.witherStack;
      }
      if (e.witherTouchUntil > clock) bonus += (e.witherStacks || 0) * (e.witherPer || 0);
      if (mods.cull && !e.miniBoss && e.hp > 0 && e.hp <= e.maxHp * mods.cull) {
        amount = e.hp;
        culled = true;
      }
      else if (bonus) amount = Math.max(1, Math.round(amount * Math.max(0.2, 1 + bonus)));
      if (!info.fromMinion && mods.markFirst) {
        if (!e.doomedBy) e.doomedBy = new Set();
        if (!e.doomedBy.has(attacker.id)) {
          e.doomedBy.add(attacker.id);
          amount = Math.max(1, Math.round(amount * mods.markFirst));
        } else if (mods.markLater) {
          amount = Math.max(1, Math.round(amount * Math.max(0.2, 1 - mods.markLater)));
        }
      }
      if (!info.fromMinion && mods.unstableMax) {
        const lo = mods.unstableMin ?? 0.5;
        const hi = mods.unstableMax;
        amount = Math.max(1, Math.round(amount * (lo + Math.random() * (hi - lo))));
      }
      if (!info.fromMinion && attacker.painStored > 0) {
        amount += attacker.painStored;
        attacker.painStored = 0;
      }
    }
    if (info.noBloom) e.noBloom = true;
    else e.noBloom = false;
    let applied = amount;
    if (!culled) {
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
      applied = hit.amount;
    }
    if (!(applied > 0)) return;
    if (e.kind === "old_tom" && enemies.some((other) => other.masterId === e.id && !other.dead)) {
      applied = Math.max(1, Math.round(applied * 0.35));
    }
    const before = e.hp;
    e.hp -= applied;
    const dealt = Math.min(before, applied);
    if (attackerId) {
      e.lastHit = attackerId;
      if (info.style) e.lastHitStyle = info.style;
      e.lastHitFrom = info.fromMinion ? "minion" : info.style ? "weapon" : e.lastHitFrom;
    }
    e.lastFromX = info.fromX ?? attacker?.x ?? e.lastFromX;
    e.lastFromY = info.fromY ?? attacker?.y ?? e.lastFromY;
    if (attacker && !attacker.dead && !info.raw) {
      const mods = attacker.mods || {};
      let leech = mods.lifeLeechAll || 0;
      if (!info.fromMinion && mods.lifeLeech) leech += mods.lifeLeech;
      if (!mods.noHealing && leech > 0) attacker.hp = Math.min(attacker.maxHp, attacker.hp + dealt * leech);
      if (!info.fromMinion) noteMomentum(attacker);
      if (!info.fromMinion && mods.battleRhythm) {
        if (clock >= (attacker.rhythmUntil || 0)) attacker.rhythm = 0;
        attacker.rhythm = Math.min(mods.battleRhythmMax || 5, (attacker.rhythm || 0) + 1);
        attacker.rhythmUntil = clock + (mods.battleRhythmDuration || 3);
      }
    }
    if (attacker && !info.raw) tagEnemy(e, attacker, info);
      if (info.burn?.dps > 0) {
      e.burn = info.burn.dps;
      e.burnUntil = clock + (info.burn.duration || 3);
      e.burnOwner = attackerId;
    }
    if (attacker && !info.raw) {
      const aura = auraOnHit(attacker, clock);
      if (aura?.burn && !(info.burn?.dps > 0)) {
        e.burn = Math.max(e.burn || 0, aura.burnDps || 3);
        e.burnUntil = clock + 3;
        e.burnOwner = attackerId;
      }
      if (aura?.poison) {
        if (!e.gemDots) e.gemDots = [];
        e.gemDots.push({ kind: "poison", dps: Math.max(1, Math.round(applied * 0.2)), until: clock + 4, ownerId: attackerId, spread: 0 });
      }
    }
    if (info.slow?.amount > 0) {
      e.slow = Math.max(0.2, 1 - info.slow.amount);
      e.slowUntil = clock + (info.slow.duration || 1.5);
    }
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
    if (killer && !killer.dead) {
      const mods = killer.mods || {};
      if (!mods.noHealing && e.lastHitFrom !== "minion" && mods.lifeOnKill) killer.hp = Math.min(killer.maxHp, killer.hp + mods.lifeOnKill);
      if (!mods.noHealing && e.lastHitFrom === "minion" && mods.minionLifeOnKill) killer.hp = Math.min(killer.maxHp, killer.hp + mods.minionLifeOnKill);
      if (!mods.noHealing && e.lastHitFrom !== "minion" && mods.lifeOnKillSpell && (e.lastHitStyle === "magic" || e.lastHitStyle === "necro")) {
        killer.hp = Math.min(killer.maxHp, killer.hp + mods.lifeOnKillSpell);
      }
      if (mods.killMoveSpeed) killer.dervishUntil = clock + (mods.killMoveDuration || 3);
      if (mods.killFrenzy) {
        if (clock >= (killer.frenzyUntil || 0)) killer.frenzy = 0;
        killer.frenzy = Math.min(mods.killFrenzyMax || 10, (killer.frenzy || 0) + 1);
        killer.frenzyUntil = clock + 6;
      }
      if (mods.soulMax) killer.souls = Math.min(mods.soulMax, (killer.souls || 0) + 1);
      if (mods.predatorTime) killer.predatorUntil = clock + mods.predatorTime;
      if (grantFlaskCharges(killer, itemsById, potions)) touch(killer);
      addXp(killer, xpFromKill(killer.level, e.level || 1, e.xp || 0));
      if (questData) {
        const noted = registerKill(questData, killer, difficultyId, {
          kind: e.kind,
          zoneId: e.zoneId,
          packId: e.packId,
          summoned: !!e.summoned,
        });
        if (noted.changed) {
          touch(killer);
          for (const questId of noted.ready) {
            const quest = questData.quests.find((entry) => entry.id === questId);
            if (quest) whisper(killer, `${quest.name} is ready to turn in.`);
          }
        }
      }
      if (!e.noBloom && mods.explodeOnKill && e.lastHitStyle === "magic" && e.lastHitFrom !== "minion") {
        const boom = Math.max(1, Math.round((e.maxHp || 0) * mods.explodeOnKill));
        for (const other of enemies) {
          if (other === e || other.dead) continue;
          if (Math.hypot(other.x - e.x, other.y - e.y) <= 56 + other.radius) {
            damageEnemy(other, boom, killer.id, { raw: true, noBloom: true, style: "magic", kind: "spell" });
          }
        }
        pushEvent({ kind: "explosion", x: e.x, y: e.y, radius: 56, style: "magic" });
      }
      if (!e.noBloom && mods.killExplode) {
        const boom = Math.max(1, Math.round((e.maxHp || 0) * mods.killExplode));
        for (const other of enemies) {
          if (other === e || other.dead) continue;
          if (Math.hypot(other.x - e.x, other.y - e.y) <= 56 + other.radius) {
            damageEnemy(other, boom, killer.id, { raw: true, noBloom: true, kind: "spell" });
          }
        }
        pushEvent({ kind: "explosion", x: e.x, y: e.y, radius: 56, style: "necro" });
      }
    }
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
        monsterLevel: e.level || 1,
        potions,
        gearAffixes,
      });
      spawnDrops(e.x, e.y, rolled, killer);
    }
    if (killer) noteDotOnKill(e, gemApi(killer, null));
    if (!e.noLoot) {
      const supportGem = rollSupportDrop(e, Math.random);
      if (supportGem) spawnGemDrop(e.x + 12, e.y + 8, supportGem, killer);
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
    e.lastHitStyle = null;
    e.lastHitFrom = null;
    e.burn = 0;
    e.burnUntil = 0;
    e.slowUntil = 0;
    e.gemDots = [];
    e.noBloom = false;
    e.bleeds = null;
    e.bleedUntil = 0;
    e.shockUntil = 0;
    e.witherUntil = 0;
    e.witherStacks = 0;
    e.witherTouchUntil = 0;
    e.doomedBy = null;
    e.phase = null;
    e.telegraph = null;
    if (e.loadout && !(e.slamRadius > 0)) initMonster(e);
  }

  function clearBoneChips(list) {
    if (!list) return;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i]?.itemId === "bone_chip") list.splice(i, 1);
    }
  }

  function spawnDrops(x, y, rolled, killer) {
    const total = rolled.length;
    rolled.forEach((drop, index) => {
      if (drop.itemId === "bone_chip") return;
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
      if (drop.rarity) created.rarity = drop.rarity;
      if (drop.name) created.name = drop.name;
      if (drop.itemLevel) created.itemLevel = drop.itemLevel;
      if (drop.affixes?.length) created.affixes = drop.affixes;
      else if (drop.rolls?.length) created.affixes = affixesFromRolls(drop.rolls);
      drops.push(created);
      if (def.veryRare) {
        const who = killer ? killer.name : "Someone";
        pushEvent({
          kind: "announce",
          global: true,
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

  function spawnGemDrop(x, y, item, killer) {
    drops.push({
      id: uid(),
      itemId: item.itemId,
      name: item.name,
      qty: 1,
      x,
      y,
      rarity: "magic",
      veryRare: false,
      ownerId: killer ? killer.id : null,
      lockUntil: killer ? Date.now() + DROP_LOCK_MS : 0,
      gemItem: item,
    });
    while (drops.length > 90) {
      const idx = drops.findIndex((d) => !d.veryRare);
      if (idx >= 0) drops.splice(idx, 1);
      else drops.shift();
    }
  }

  function damagePlayer(p, amount, source) {
    if (!p || p.dead || !(amount > 0)) return 0;
    const wrapped = source && source.maxHp != null && source.id && !source.source && !source.self && !source.reflected
      ? { source, kind: "melee" }
      : source || {};
    const info = wrapped;
    const selfHit = !!info.self;
    const foe = info.source && info.source.maxHp != null ? info.source : null;
    if (!selfHit && isSafePosition(map, p.x, p.y)) return 0;
    const mods = p.mods || {};
    if (!selfHit && mods.dodge && Math.random() < mods.dodge) return 0;
    const guarded = guardHit(p, amount, clock, foe);
    if (guarded.turned) {
      if (guarded.text) whisper(p, guarded.text);
      return 0;
    }
    let dmg = guarded.damage;
    if (mods.arcaneWard && clock >= (p.wardReady || 0)) {
      dmg *= 0.5;
      p.wardReady = clock + mods.arcaneWard;
    }
    let factor = 1 + (mods.damageTaken || 0);
    if (mods.sharedBurden && livingMinions(p.id) > 0) factor -= mods.sharedBurden;
    if (mods.dreadAura && foe && !selfHit && Math.hypot((foe.x || 0) - p.x, (foe.y || 0) - p.y) <= (mods.dreadRange || 80)) {
      factor -= mods.dreadAura;
    }
    if (mods.lowLifeDR && p.maxHp > 0 && p.hp < p.maxHp * lowLifeLine(mods)) factor -= mods.lowLifeDR;
    if (mods.loneDR && !allyNear(p, mods.loneRange || 400)) factor -= mods.loneDR;
    if (mods.soulDR && p.souls) factor -= mods.soulDR * p.souls;
    const momentum = currentMomentum(p);
    if (mods.momentumRisk && momentum > (mods.momentumRiskAt ?? 0.5)) factor += mods.momentumRisk;
    if (factor < 0.25) factor = 0.25;
    if (factor !== 1 || dmg !== amount) dmg = Math.max(1, Math.round(dmg * factor));
    if (!selfHit) dmg = incomingPlayerDamage(p, dmg, info);
    if (!selfHit) {
      const gearHit = mitigateWithGear(p, dmg, Math.random);
      if (gearHit.missed) return 0;
      dmg = gearHit.damage;
    }
    if (!selfHit && mods.soulBreak && p.maxHp > 0 && dmg > p.maxHp * mods.soulBreak) p.souls = 0;
    if (!selfHit && mods.painStore) {
      const cap = p.maxHp * (mods.painCap || 1);
      p.painStored = Math.min(cap, (p.painStored || 0) + dmg * mods.painStore);
    }
    p.lastHurt = clock;
    if (!selfHit && mods.deathlessPact) {
      if (!p.pact) p.pact = [];
      const seconds = mods.deathlessPact;
      p.pact.push({ dps: dmg / seconds, until: clock + seconds });
    } else {
      p.hp -= dmg;
    }
    p.regenBlock = mods.regenDelay == null ? 4 : mods.regenDelay;
    if (mods.counterstrike) p.counterReady = true;
    if (!selfHit && mods.thorns && foe && foe.id) {
      damageEnemy(foe, dmg * mods.thorns, p.id, { raw: true, reflected: true, kind: "reflect", fromX: p.x, fromY: p.y });
    }
    if (!selfHit && !info.reflected && info.source) applyOnHit(info.source, p, dmg, info, monsterApi);
    pushEvent({
      kind: "hurt",
      id: p.id,
      amount: Math.max(1, Math.round(dmg)),
      x: p.x,
      y: p.y - 20,
    });
    if (p.hp <= 0) finishPlayer(p);
    return dmg;
  }

  function currentMomentum(p) {
    const mods = p.mods || {};
    if (!mods.momentum) return 0;
    const gap = mods.momentumGap || 2;
    if (p.momentumHit == null || clock - p.momentumHit > gap) {
      p.momentum = 0;
      return 0;
    }
    return p.momentum || 0;
  }

  function noteMomentum(p) {
    const mods = p.mods || {};
    if (!mods.momentum) return;
    const gap = mods.momentumGap || 2;
    if (p.momentumHit == null || clock - p.momentumHit > gap) {
      p.momentumSince = clock;
      p.momentum = 0;
    }
    p.momentumHit = clock;
    const elapsed = clock - (p.momentumSince ?? clock);
    const step = mods.momentum;
    const cap = mods.momentumCap || 0.75;
    p.momentum = Math.min(cap, Math.floor(elapsed) * step);
  }

  function finishPlayer(p) {
    if (!p || p.dead) return;
    const mods = p.mods || {};
    if (p.hp > 0) return;
    if (mods.minionSacrifice && clock >= (p.sacrificeReady || 0)) {
      const skel = minions.find((m) => m.ownerId === p.id && !m.dead);
      if (skel) {
        finishMinion(skel, true);
        p.hp = 1;
        p.sacrificeReady = clock + mods.minionSacrifice;
        whisper(p, "A skeleton falls so you do not.");
        return;
      }
    }
    if (mods.cheatDeath && clock >= (p.cheatReady || 0)) {
      p.hp = 1;
      p.cheatReady = clock + mods.cheatDeath;
      whisper(p, "A deadly blow fails to finish you. You stay at 1 life.");
      return;
    }
    p.hp = 0;
    p.dead = true;
    p.respawnIn = 5;
    p.casting = 0;
    p.actionLock = 0;
    p.pact = null;
    for (const m of minions) if (m.ownerId === p.id) m.dead = true;
    pushEvent({ kind: "chat", system: true, global: true, text: `${p.name} was slain.` });
    pushEvent({ kind: "death", id: p.id, x: p.x, y: p.y, foe: "player" });
  }

  function damageMinion(m, amount) {
    if (!m || m.dead || !(amount > 0)) return;
    const owner = players.get(m.ownerId);
    const taken = owner?.mods?.minionDamageTaken || 0;
    if (taken) amount = Math.max(1, Math.round(amount * Math.max(0.25, 1 + taken)));
    m.hp -= amount;
    pushEvent({ kind: "dmg", x: m.x, y: m.y - 16, amount: Math.max(1, Math.round(amount)), target: "minion" });
    if (m.hp <= 0) {
      const chance = owner?.mods?.minionRattle || 0;
      if (chance && Math.random() < chance) {
        m.hp = m.maxHp;
        pushEvent({ kind: "summon", x: m.x, y: m.y, ownerId: m.ownerId, minionKind: m.kind });
        return;
      }
      finishMinion(m, false);
    }
  }

  function finishMinion(m, sacrificed) {
    if (!m || m.dead) return;
    m.dead = true;
    m.hp = 0;
    pushEvent({ kind: "death", x: m.x, y: m.y, foe: "skeleton" });
    if (sacrificed) m.sacrificed = true;
    if (m.explodeOnDeath && !m.exploded) {
      m.exploded = true;
      const radius = m.explodeRadius || 46;
      for (const enemy of enemies) {
        if (enemy.dead) continue;
        if (Math.hypot(enemy.x - m.x, enemy.y - m.y) <= radius + enemy.radius) {
          damageEnemy(enemy, m.explodeDamage || 8, m.ownerId, { kind: "spell", style: "necro", fromX: m.x, fromY: m.y });
        }
      }
      pushEvent({ kind: "skill", fx: "boom", x: m.x, y: m.y, radius, color: m.color || "#9dffa8" });
    }
  }

  function addXp(p, amount) {
    if (!p || amount <= 0) return;
    const bonus = p.mods?.xpBonus || 0;
    p.xp += bonus ? Math.max(1, Math.round(amount * (1 + bonus))) : amount;
    let leveled = false;
    const cap = passives.levelCap || 100;
    while (p.level < cap && p.xp >= xpToNext(p.level)) {
      p.xp -= xpToNext(p.level);
      p.level += 1;
      rebuild(p, { fill: true });
      leveled = true;
    }
    touch(p);
    const gemNotes = grantSocketedXp(p, amount);
    for (const note of gemNotes) whisper(p, note);
    if (leveled) {
      pushEvent({ kind: "level", id: p.id, name: p.name, level: p.level, x: p.x, y: p.y, global: true });
      pushEvent({ kind: "chat", system: true, global: true, text: `${p.name} reached level ${p.level}.` });
    }
  }

  function tryPickup(p, dropId) {
    const drop = resolveDrop(p, dropId);
    if (!drop) return "missing";
    if (drop.itemId === "bone_chip") {
      clearBoneChips(drops);
      return "missing";
    }
    if (Math.hypot(drop.x - p.x, drop.y - p.y) > PICKUP_RANGE) return "far";
    if (drop.ownerId && drop.ownerId !== p.id && Date.now() < drop.lockUntil) {
      whisper(p, "That drop belongs to someone else for a few more seconds.");
      return "locked";
    }
    if (drop.gemItem) {
      drop.gemItem.uid = uid();
      if (!placeInstance(p, drop.gemItem)) {
        whisper(p, "Your pack is full.");
        return "full";
      }
      const idx = drops.indexOf(drop);
      if (idx >= 0) drops.splice(idx, 1);
      pushEvent({ kind: "pickup", id: p.id, itemId: drop.itemId, x: drop.x, y: drop.y });
      whisper(p, `You pick up ${drop.gemItem.name}.`);
      touch(p);
      return "ok";
    }
    if (!giveItem(p, drop.itemId, drop.qty, drop)) {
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

  function giveItem(p, itemId, qty, extra) {
    const def = itemsById[itemId];
    if (!def || !p) return false;
    const spec = extra && !Array.isArray(extra) ? extra : { rolls: extra };
    const rarity = spec.rarity || def.rarity || "common";
    const rolls = spec.rolls;
    let affixes = spec.affixes;
    if ((!Array.isArray(affixes) || !affixes.length) && rolls?.length) affixes = affixesFromRolls(rolls);
    const drafted = {
      rarity,
      itemLevel: spec.itemLevel || def.itemLevel || 1,
      name: spec.name,
      affixes,
    };
    fillMissingAffixes(drafted, def, gearAffixes, Math.random);
    const placed = addItem(p, def, {
      qty: spec.qty || qty,
      rolls,
      affixes: drafted.affixes,
      rarity: drafted.rarity,
      name: drafted.name || spec.name,
      itemLevel: drafted.itemLevel,
      uid: uid(),
      rng: Math.random,
    });
    if (!placed) return false;
    if (def.slot === "flask") stampFlask(placed, def, potions);
    touch(p);
    return true;
  }

  function talkToBram(p) {
    const bram = dialogue.bram || { items: [], kit: [], later: [], needClass: [] };
    if (!p.classId) {
      for (const line of bram.needClass || []) whisper(p, line);
      return;
    }
    const starterId = bram.byClass?.[p.classId] || game.starterWeapons?.[p.classId];
    if (starterId && !hasItemId(p, starterId)) {
      if (!giveItem(p, starterId, 1)) {
        whisper(p, "Your pack is full, so Bram cannot hand you anything.");
        return;
      }
      if (!p.equipment.mainHand) {
        const held = p.inventory.find((item) => item.itemId === starterId);
        if (held) equip(p.id, held.uid);
      }
    }
    const lines = p.gotKit ? bram.later : bram.kit;
    p.gotKit = true;
    for (const line of lines || []) whisper(p, line);
    touch(p);
  }

  function talkToVendor(p, npc) {
    const vendor = vendorForAct(vendors, npc.act || 1) || (vendors?.vendors || []).find((row) => row.id === npc.id);
    for (const line of vendor?.lines || [`${npc.name}: Have a look.`]) whisper(p, line);
    pushEvent({ kind: "vendor", to: p.id, open: true, id: npc.id });
  }

  function whisper(p, text) {
    pushEvent({ kind: "chat", system: true, to: p.id, text });
  }

  function talkToNearest(p) {
    const npc = nearestNpc(p, TALK_RANGE);
    if (!npc) return null;
    if (npc.role === "vendor") talkToVendor(p, npc);
    if (npc.id === "bram") talkToBram(p);
    if (!questData) return null;
    const isGiver = (questData.quests || []).some((entry) => entry.giverNpc === npc.id);
    if (!isGiver) return null;
    const dialogue = buildTalk(questData, p, npc, difficultyId);
    if (dialogue) pushEvent({ kind: "dialogue", to: p.id, ...dialogue });
    return dialogue;
  }

  function packsIn(zoneId) {
    const zone = zones.get(zoneId);
    return (zone?.plan?.packs || [])
      .filter((pack) => pack?.id && pack.members?.length)
      .map((pack) => ({ id: pack.id, count: pack.members.length }));
  }

  function questTalk(id) {
    const p = players.get(id);
    if (!p || p.dead) return { ok: false, error: "You cannot do that right now." };
    const zone = zones.get(p.zoneId);
    if (zone) bindZone(zone);
    const dialogue = talkToNearest(p);
    if (!dialogue && !nearestNpc(p, TALK_RANGE)) return { ok: false, error: "Nobody is close enough to talk to." };
    return { ok: true, dialogue };
  }

  function questAction(id, msg) {
    const p = players.get(id);
    if (!p || p.dead) return { ok: false, error: "You cannot do that right now." };
    const zone = zones.get(p.zoneId);
    if (zone) bindZone(zone);
    const npc = nearestNpc(p, TALK_RANGE);
    if (!npc) {
      whisper(p, "Step closer.");
      return { ok: false, error: "Step closer." };
    }
    if (!questData) return { ok: false, error: "There are no quests." };
    const result = applyChoice(questData, p, npc, difficultyId, msg, packsIn);
    if (result.error && !result.dialogue) whisper(p, result.error);
    if (result.dialogue) pushEvent({ kind: "dialogue", to: p.id, ...result.dialogue });
    if (result.ok) touch(p);
    return result;
  }

  function publicSlot(slot) {
    const out = { uid: slot.uid, itemId: slot.itemId, qty: slot.qty };
    if (slot.rolls?.length) out.rolls = slot.rolls;
    if (slot.type === "gem") {
      out.type = "gem";
      out.gemId = slot.gemId;
      out.quality = slot.quality | 0;
      if (slot.name) out.name = slot.name;
    }
    return out;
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

  function scaledDamage(p, weapon, opts = {}) {
    const mods = p.mods || {};
    let mult = levelDamageMult(p.level);
    if (mods.damage) mult *= 1 + mods.damage;
    if (weapon.style === "magic" && mods.spellDamage) mult *= 1 + mods.spellDamage;
    if (weapon.style === "necro") {
      if (mods.spellDamage) mult *= 1 + mods.spellDamage;
      if (mods.boltDamage) mult *= 1 + mods.boltDamage;
    }
    if (mods.weaponDamageLess) mult *= Math.max(0.2, 1 - mods.weaponDamageLess);
    if (mods.lowLifeDamage && p.maxHp > 0 && p.hp < p.maxHp * lowLifeLine(mods)) mult *= 1 + mods.lowLifeDamage;
    if (mods.hitDamageLess) mult *= Math.max(0.2, 1 - mods.hitDamageLess);
    const momentum = currentMomentum(p);
    if (momentum) mult *= 1 + momentum;
    if (mods.hitAndRun && clock - (p.lastMove || 0) <= (mods.hitAndRunTime || 2)) mult *= 1 + mods.hitAndRun;
    if (mods.stillPenalty && !p.moving && clock - (p.lastMove || 0) > 0.25) mult *= Math.max(0.2, 1 - mods.stillPenalty);
    if (mods.movingDamageLess && p.moving) mult *= Math.max(0.2, 1 - mods.movingDamageLess);
    else if (mods.focusDamage && p.stillSince != null && clock - p.stillSince >= (mods.focusWait || 1)) mult *= 1 + mods.focusDamage;
    if (mods.predatorDamage) {
      if (p.predatorUntil > clock) mult *= 1 + mods.predatorDamage;
      else if (mods.predatorIdleLess) mult *= Math.max(0.2, 1 - mods.predatorIdleLess);
    }
    if (mods.loneDamage) {
      if (allyNear(p, mods.loneRange || 400)) {
        if (mods.packDamageLess) mult *= Math.max(0.2, 1 - mods.packDamageLess);
      } else mult *= 1 + mods.loneDamage;
    }
    if (mods.soulDamage && p.souls) mult *= 1 + mods.soulDamage * p.souls;
    if (p.counterReady && weapon.style === "sword" && mods.counterstrike) {
      mult *= 1 + mods.counterstrike;
      if (!opts.steady) p.counterReady = false;
    }
    const fated = !mods.noCrit && mods.critEveryN && p.swings > 0 && p.swings % mods.critEveryN === 0;
    if (fated) mult *= 1 + (mods.critMoreFated ?? 2);
    else if (!mods.noCrit && !opts.steady && mods.critChance && Math.random() < mods.critChance) mult *= 1.5 + (mods.critMore || 0);
    if (!opts.steady && mods.doubleChance && Math.random() < mods.doubleChance) mult *= 2;
    if (!opts.steady) mult *= takeStrikeFactor(p, weapon.style);
    const variance = opts.steady ? 1 : 0.92 + Math.random() * 0.16;
    if (!opts.steady) mult *= takeSwingBonus(p);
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

  function offHandVisualFields(p) {
    const off = p.equipment?.offHand;
    if (!off) return {};
    const fields = dropVisualFields(off.baseId || off.itemId, itemsById);
    return fields.visual ? { offHandVisual: fields.visual } : {};
  }

  function flaskVisualFields(p) {
    for (let i = 1; i <= 5; i++) {
      const item = p.equipment?.[`flask${i}`];
      if (!item) continue;
      const visual = dropVisualFields(item.baseId || item.itemId, itemsById).visual;
      if (visual && visual.socket === "pelvis" && visual.equipped) return { flaskVisual: visual };
    }
    return {};
  }

  function publicPlayer(p) {
    const weapon = resolveBasicAttack(itemsById[p.weaponId] || currentWeapon(p));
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
      classId: p.classId || null,
      style: weapon.style || "sword",
      ...dropVisualFields(weapon?.id, itemsById),
      ...offHandVisualFields(p),
      ...flaskVisualFields(p),
      swing: r(Math.max(0, p.swing)),
      attackRate: r(p.attackRate || 1),
      casting: p.casting > 0 ? 1 : 0,
      actionLock: r(Math.max(0, p.actionLock || 0)),
      moving: p.moving ? 1 : 0,
      ailment: ailmentName(p),
    };
  }

  function publicMap(zone) {
    return {
      id: zone.id,
      name: zone.spec.name,
      kind: zone.spec.kind || "",
      levelMin: zone.spec.levelMin,
      levelMax: zone.spec.levelMax,
      cols: zone.map.cols,
      rows: zone.map.rows,
      tileSize: zone.map.tileSize,
      tiles: zone.map.tiles,
      props: zone.map.props,
      npcs: zone.map.npcs,
      spawn: zone.map.spawn,
      ...(zone.map.art ? { art: zone.map.art } : {}),
      ...(zone.spec.theme === "graveyard" ? { ambient: 2.15 } : {}),
    };
  }

  function nearBram(p) {
    if (!p || p.dead) return false;
    if (!isSafePosition(map, p.x, p.y)) return false;
    const npc = nearestNpc(p, TALK_RANGE);
    return !!(npc && npc.id === "bram");
  }

  function chooseClass(id, classId) {
    const p = players.get(id);
    if (!p) return { ok: false, error: "You are not in the town." };
    if (p.dead) return { ok: false, error: "You cannot choose a class while you are dead." };
    if (p.classId) return { ok: false, error: "You already have a class. Bram can change it." };
    const cls = classById(passives, classId);
    if (!cls) return { ok: false, error: "That is not one of the five classes." };
    p.classId = cls.id;
    p.passives = [cls.startNode];
    ensureStarter(p);
    syncHeld(p);
    rebuild(p);
    touch(p);
    whisper(p, `You take the path of the ${cls.name}. Press P to open the passive tree.`);
    return { ok: true };
  }

  function allocate(id, nodeId) {
    const p = players.get(id);
    if (!p || p.dead) return { ok: false, error: "You cannot do that right now." };
    const result = tryAllocate(passives, p.passives, p.classId, p.level, String(nodeId || ""), p.bonusPoints || 0);
    if (!result.ok) {
      whisper(p, result.error);
      return result;
    }
    p.passives = result.next;
    rebuild(p);
    touch(p);
    return { ok: true };
  }

  function respec(id, msg) {
    const p = players.get(id);
    if (!p || p.dead) return { ok: false, error: "You cannot do that right now." };
    if (!p.classId) {
      const error = "Choose a class first.";
      whisper(p, error);
      return { ok: false, error };
    }
    if (!nearBram(p)) {
      const error = "Talk to Bram in the square to refund points, reset, or change class.";
      whisper(p, error);
      return { ok: false, error };
    }
    const mode = msg?.mode;
    if (mode === "refund") {
      const result = tryRefund(passives, p.passives, p.classId, String(msg.nodeId || ""));
      if (!result.ok) {
        whisper(p, result.error);
        return result;
      }
      const price = respecCost(passives, p.level, "refund");
      const missing = payCosts(p, price);
      if (missing) {
        whisper(p, missing);
        return { ok: false, error: missing };
      }
      p.passives = result.next;
      rebuild(p);
      touch(p);
      whisper(p, price.free ? "Bram refunds that point for free." : "Bram takes the token and refunds that point.");
      return { ok: true };
    }
    if (mode === "reset") {
      const price = respecCost(passives, p.level, "reset");
      const missing = payCosts(p, price);
      if (missing) {
        whisper(p, missing);
        return { ok: false, error: missing };
      }
      const start = classById(passives, p.classId)?.startNode;
      p.passives = start ? [start] : [];
      rebuild(p);
      touch(p);
      whisper(p, price.free ? "Bram clears your tree for free." : "Bram clears your tree.");
      return { ok: true };
    }
    if (mode === "class") {
      const next = classById(passives, msg?.classId);
      if (!next) return { ok: false, error: "That is not one of the five classes." };
      if (next.id === p.classId) return { ok: false, error: "You are already that class." };
      const price = respecCost(passives, p.level, "class");
      const missing = payCosts(p, price);
      if (missing) {
        whisper(p, missing);
        return { ok: false, error: missing };
      }
      p.classId = next.id;
      p.passives = [next.startNode];
      rebuild(p);
      touch(p);
      whisper(p, `Bram sets you on the path of the ${next.name}. Your tree starts over.`);
      return { ok: true };
    }
    return { ok: false, error: "Bram does not understand that request." };
  }

  function exportCharacter(id) {
    const p = players.get(id);
    if (!p?.accountId) return null;
    p.dirty = false;
    return {
      accountId: p.accountId,
      characterId: p.characterId || null,
      name: p.name,
      level: p.level,
      xp: p.xp,
      classId: p.classId,
      zoneId: p.zoneId,
      x: Math.round(p.x),
      y: Math.round(p.y),
      passives: [...(p.passives || [])],
      inventory: {
        grid: (p.inventory || []).map((item) => savedItem(item)),
        equipment: Object.fromEntries(
          Object.entries(p.equipment || {}).map(([slot, item]) => [slot, item ? savedItem(item) : null]),
        ),
        skillBar: normalizeSkillBar(p.skillBar),
        ...(Array.isArray(p.stash) ? { stash: p.stash.map((item) => savedItem(item)).filter(Boolean) } : {}),
      },
      weaponId: p.weaponId,
      equippedUid: p.equippedUid,
      gotKit: !!p.gotKit,
      bonusPoints: p.bonusPoints || 0,
      checkpoint: p.checkpoint
        ? { zoneId: p.checkpoint.zoneId, x: p.checkpoint.x, y: p.checkpoint.y }
        : null,
      quests: normalizeQuestLog(p.quests),
    };
  }

  function consumeDirty() {
    const out = [];
    for (const p of players.values()) {
      if (!p.accountId || !p.dirty) continue;
      const blob = exportCharacter(p.id);
      if (blob) out.push(blob);
    }
    return out;
  }

  function focusWither(p) {
    const id = p?.input?.focusId;
    if (!id) return { stacks: 0, max: 0 };
    const enemy = enemies.find((e) => e.id === id && !e.dead);
    if (!enemy || !(enemy.witherTouchUntil > clock)) return { stacks: 0, max: enemy?.witherMax || 0 };
    return { stacks: enemy.witherStacks || 0, max: enemy.witherMax || 10 };
  }

  function snapshotFor(viewerId) {
    const p = players.get(viewerId);
    if (!p) return null;
    const zone = zones.get(p.zoneId);
    if (!zone) return null;
    bindZone(zone);
    clearBoneChips(drops);
    const baseWeapon = currentWeapon(p);
    const weapon = tuneWeapon(p, baseWeapon);
    const playback = baseWeapon ? attackTiming(p, weapon) : { interval: 0.4, rate: 1, duration: 0.4 };
    const startId = classById(passives, p.classId)?.startNode;
    const spent = (p.passives || []).filter((id) => id !== startId).length;
    const focus = focusWither(p);
    const gotKit = !!p.gotKit;
    const sameZone = [];
    for (const other of players.values()) if (other.zoneId === zone.id) sameZone.push(publicPlayer(other));
    const payload = {
      tick,
      zoneId: zone.id,
      zoneName: zone.spec.name,
      you: {
        ...publicPlayer(p),
        xp: p.xp,
        xpNext: xpToNext(p.level),
        equippedUid: p.equippedUid,
        attackCd: r(Math.max(0, p.attackCd)),
        cooldown: playback.interval,
        attackRate: playback.rate,
        attackAnim: playback.duration,
        summonCd: r(Math.max(0, p.summonCd)),
        summonCooldown: (baseWeapon?.summonCooldown || 0) * Math.max(0.25, 1 - (p.mods?.summonSpeed || 0)),
        castingTime: r(Math.max(0, p.casting)),
        gotKit,
        respawnIn: r(Math.max(0, p.respawnIn)),
        inventory: stampInventoryMana(inventoryView(p.inventory), p, baseWeapon, clock),
        equipment: stampEquipmentMana(equipmentView(p.equipment), p, baseWeapon, clock),
        bulwark: Math.round((p.bulwark || 0) + (p.flaskShield || 0)),
        bulwarkMax: Math.round((p.bulwarkMax || 0) + (p.flaskShieldMax || 0)),
        mana: Math.ceil(p.mana || 0),
        maxMana: p.maxMana || 0,
        skillBar: buildSkillBar(p, baseWeapon, clock),
        gemBoard: buildGemBoard(p, baseWeapon, clock),
        flasks: flaskView(p, clock),
        vendor: stampVendorMana(vendorView(p), p, baseWeapon, clock),
        difficulty: difficultyId,
        questTracker: questData ? trackerFor(questData, p, difficultyId) : [],
        questMarkers: questData ? markersFor(questData, p, difficultyId) : {},
        classId: p.classId,
        className: classById(passives, p.classId)?.name || "",
        passives: p.passives || [],
        points: pointsForLevel(p.level, passives, p.bonusPoints || 0),
        bonusPoints: p.bonusPoints || 0,
        spent,
        nearBram: nearBram(p),
        moveSpeed: r(moveMult(p)),
        souls: p.souls || 0,
        soulsMax: p.mods?.soulMax || 0,
        momentum: r(currentMomentum(p)),
        momentumOn: p.mods?.momentum ? 1 : 0,
        painStored: Math.round(p.painStored || 0),
        painOn: p.mods?.painStore ? 1 : 0,
        frenzy: p.mods?.killFrenzy && clock < (p.frenzyUntil || 0) ? (p.frenzy || 0) : 0,
        frenzyMax: p.mods?.killFrenzyMax || 0,
        targetWither: focus.stacks,
        targetWitherMax: focus.max,
        wake: (checkpointHome(p) || {}).zone?.spec.name || "Grimhaven",
        respec: {
          refund: respecCost(passives, p.level, "refund"),
          reset: respecCost(passives, p.level, "reset"),
          classChange: respecCost(passives, p.level, "class"),
        },
      },
      players: sameZone,
      enemies: enemies
        .filter((e) => !e.dead)
        .map((e) => ({
          id: e.id,
          kind: e.kind,
          name: e.name || "",
          x: r(e.x),
          y: r(e.y),
          hp: Math.max(0, Math.ceil(e.hp)),
          maxHp: e.maxHp,
          facing: r(e.facing),
          windup: r(Math.max(0, e.windup)),
          windupMax: e.windupMax || 0,
          slamRadius: e.slamRadius || 0,
          boss: e.miniBoss ? 1 : 0,
          ...(e.miniBoss ? { aggro: e.aggroed ? 1 : 0 } : {}),
          radius: e.radius,
          wither: e.witherTouchUntil > clock ? (e.witherStacks || 0) : 0,
          witherMax: e.witherMax || 0,
          rarity: e.rarity || "common",
          level: e.level || 1,
          xp: e.xp || 0,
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
        .filter((m) => !m.dead || (m.corpseUntil || 0) > clock)
        .map((m) => ({
          id: m.id,
          ownerId: m.ownerId,
          x: r(m.x),
          y: r(m.y),
          hp: Math.max(0, Math.ceil(m.hp)),
          maxHp: m.maxHp,
          facing: r(m.facing || 0),
          radius: m.radius,
          kind: m.kind || "skeleton",
          dead: m.dead ? 1 : 0,
          speed: r(m.dead ? 0 : m.speed || 0),
          swing: r(Math.max(0, m.swing || 0)),
          spawning: m.spawnUntil > clock ? 1 : 0,
          command: m.commandUntil > clock ? 1 : 0,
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
          ...(pr.color ? { color: pr.color } : {}),
          ...(pr.fx ? { fx: pr.fx } : {}),
          ...(pr.gemId ? { gemId: pr.gemId, ownerId: pr.ownerId } : {}),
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
        ...(d.affixes?.length ? { affixes: d.affixes } : {}),
        ...(d.itemLevel ? { itemLevel: d.itemLevel } : {}),
        ...(d.name ? { name: d.name } : {}),
        ...(d.gemItem?.gemKind === "support" || d.gemItem?.gemKind === "skill"
          ? {
              type: "gem",
              gemKind: d.gemItem.gemKind,
              gemId: d.gemItem.gemId || "",
              gemLevel: gemLevelOf(d.gemItem),
              mana: chargedGemMana(d.gemItem, p, baseWeapon, clock),
              name: d.name || d.gemItem.name,
            }
          : {}),
        ...dropVisualFields(d.itemId, itemsById),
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
      checkpoint: zone.map.checkpoint
        ? {
            x: r(zone.map.checkpoint.x),
            y: r(zone.map.checkpoint.y),
            active: p.checkpoint && p.checkpoint.zoneId === zone.id ? 1 : 0,
          }
        : null,
      portals: portalsIn(zone, p),
    };
    payload.you.townPortal = p.townPortal
      ? {
          zoneId: p.townPortal.zoneId,
          zoneName: p.townPortal.zoneName,
          x: r(p.townPortal.x),
          y: r(p.townPortal.y),
        }
      : null;
    payload.you.inTown = isTownZone(zone) ? 1 : 0;
    if (p.sendMap) {
      payload.map = publicMap(zone);
      p.sendMap = false;
    }
    return payload;
  }

  function consumeEvents() {
    return events.splice(0, events.length);
  }

  function allOf(key) {
    const list = [];
    for (const zone of zones.values()) list.push(...zone[key]);
    return list;
  }

  function findEnemy(id) {
    for (const zone of zones.values()) {
      const enemy = zone.enemies.find((en) => en.id === id);
      if (enemy) return { zone, enemy };
    }
    return null;
  }

  const debug = {
    get map() {
      const player = players.values().next().value;
      const zone = player ? zones.get(player.zoneId) : zones.get("grimhaven");
      return zone ? zone.map : map;
    },
    player: (id) => players.get(id),
    enemies: () => allOf("enemies"),
    drops: () => {
      const list = allOf("drops");
      const splice = list.splice.bind(list);
      list.splice = (start, deleteCount, ...items) => {
        const removed = deleteCount === undefined && items.length === 0
          ? splice(start)
          : splice(start, deleteCount, ...items);
        for (const drop of removed) {
          for (const zone of zones.values()) {
            const index = zone.drops.indexOf(drop);
            if (index >= 0) zone.drops.splice(index, 1);
          }
        }
        return removed;
      };
      return list;
    },
    projectiles: () => allOf("projectiles"),
    minions: () => allOf("minions"),
    zone: (id) => {
      const zone = zones.get(id);
      if (!zone) return null;
      return {
        id: zone.id,
        name: zone.spec.name,
        spec: zone.spec,
        map: zone.map,
        exits: zone.map.exits,
        entrances: zone.map.entrances,
        plan: zone.plan,
        enemies: () => zone.enemies,
      };
    },
    zones: () =>
      [...zones.values()].map((zone) => ({
        id: zone.id,
        name: zone.spec.name,
        kind: zone.spec.kind,
        cols: zone.map.cols,
        rows: zone.map.rows,
        levelMin: zone.spec.levelMin,
        levelMax: zone.spec.levelMax,
        packs: zone.plan?.packs || [],
        boss: zone.spec.boss || null,
        exits: zone.map.exits || [],
        entrances: zone.map.entrances || {},
      })),
    enter: (id, zoneId, x, y) => {
      const p = players.get(id);
      const zone = zones.get(zoneId);
      if (!p || !zone) return;
      const current = zones.get(p.zoneId);
      if (current) for (const minion of current.minions) if (minion.ownerId === p.id) minion.dead = true;
      p.zoneId = zoneId;
      p.x = x ?? zone.map.spawn.x;
      p.y = y ?? zone.map.spawn.y;
      p.dead = false;
      p.exitLock = 0.4;
      refreshShop(p, zone);
    },
    wake: (id, zoneId) => {
      const p = players.get(id);
      const zone = zones.get(zoneId);
      if (!p || !zone) return;
      const current = zones.get(p.zoneId);
      if (current) for (const minion of current.minions) if (minion.ownerId === p.id) minion.dead = true;
      arrive(p, zone, zone.map.spawn.x, zone.map.spawn.y, zone.spec.enter || zone.spec.name);
    },
    place: (id, x, y) => {
      const p = players.get(id);
      if (!p) return;
      p.x = x;
      p.y = y;
    },
    equipItem: (id, itemId) => {
      const p = players.get(id);
      if (!p) return;
      const held = p.equipment?.mainHand;
      if (held && (held.itemId === itemId || held.baseId === itemId)) return;
      if (!p.inventory.some((slot) => slot.itemId === itemId || slot.baseId === itemId)) giveItem(p, itemId, 1);
      const slot = p.inventory.find((s) => s.itemId === itemId || s.baseId === itemId);
      if (slot) equip(id, slot.uid);
    },
    hurtEnemy: (eid, amount, killerId) => {
      const found = findEnemy(eid);
      if (!found) return;
      bindZone(found.zone);
      damageEnemy(found.enemy, amount, killerId);
    },
    slow: (id, seconds, pct) => {
      const p = players.get(id);
      if (p) slowPlayer(p, seconds, pct);
    },
    hurtPlayer: (id, amount) => {
      const p = players.get(id);
      if (!p) return;
      const zone = zones.get(p.zoneId);
      if (zone) bindZone(zone);
      damagePlayer(p, amount);
    },
    setDifficulty: (id) => {
      if (id === "normal" || id === "cruel" || id === "merciless") difficultyId = id;
    },
    difficulty: () => difficultyId,
    setLevel: (id, level) => {
      const p = players.get(id);
      if (!p) return;
      p.level = clamp(level | 0, 1, passives.levelCap || 100);
      p.xp = 0;
      rebuild(p, { fill: true });
    },
    give: (id, itemId, qty) => giveItem(players.get(id), itemId, qty),
    giveDrop: (id, drop) => giveItem(players.get(id), drop.itemId, drop.qty || 1, drop),
    seedDrop: (zoneId, partial) => {
      const zone = zones.get(zoneId);
      if (!zone || !partial?.itemId) return null;
      const drop = {
        id: uid(),
        itemId: partial.itemId,
        qty: partial.qty || 1,
        x: partial.x ?? zone.map.spawn.x,
        y: partial.y ?? zone.map.spawn.y,
        rarity: partial.rarity || itemsById[partial.itemId]?.rarity || "common",
        veryRare: false,
        ownerId: null,
        lockUntil: 0,
      };
      zone.drops.push(drop);
      return drop;
    },
    steadyDamage: (id) => {
      const player = players.get(id);
      if (!player) return 0;
      return scaledDamage(player, tuneWeapon(player, currentWeapon(player)), { steady: true });
    },
    resetCombat: (id) => {
      const p = players.get(id);
      if (!p) return;
      p.attackCd = 0;
      p.lastAttackAt = -1e9;
      p.attackQueued = false;
      p.casting = 0;
      p.actionLock = 0;
      p.summonCd = 0;
      p.swings = 0;
    },
    clearCombat: () => {
      for (const zone of zones.values()) {
        zone.projectiles.length = 0;
        zone.minions.length = 0;
      }
    },
  };

  function fail(p, error) {
    if (p) whisper(p, error);
    return { ok: false, error };
  }

  function syncHeld(p) {
    const main = p.equipment?.mainHand;
    p.weaponId = main ? main.itemId || main.baseId : null;
    p.equippedUid = main ? main.uid : null;
  }

  function giveStarterFlasks(p) {
    const starters = [
      ["life_flask", "flask1"],
      ["mana_flask", "flask2"],
    ];
    for (const [itemId, slot] of starters) {
      if (!itemsById[itemId] || p.equipment?.[slot]) continue;
      if (!hasItemId(p, itemId)) giveItem(p, itemId, 1);
      const held = (p.inventory || []).find((item) => item && (item.itemId === itemId || item.baseId === itemId));
      if (held) equipFromInventory(p, held.uid, slot, itemsById);
    }
  }

  function ensureStarter(p) {
    const itemId = game.starterWeapons?.[p.classId] || dialogue.bram?.byClass?.[p.classId];
    if (!itemId || !itemsById[itemId]) return;
    if (!hasItemId(p, itemId)) giveItem(p, itemId, 1);
    if (!p.equipment?.mainHand) {
      const held = (p.inventory || []).find((item) => item.itemId === itemId);
      if (held) equipFromInventory(p, held.uid, "mainHand", itemsById);
    }
    const starter = p.equipment?.mainHand;
    if (starter && (starter.itemId === itemId || starter.baseId === itemId)) ensureFirstLink(starter);
  }

  function isTownZone(zone) {
    return !!(zone && (zone.spec.kind === "town" || zone.spec.theme === "town"));
  }

  // Restock only after the player has left town and later comes back.
  // The zone argument is wherever they actually arrived, by a gate or by waking up.
  function refreshShop(p, zone) {
    if (!isTownZone(zone)) {
      p.leftTown = true;
      return;
    }
    const vendor = vendorForAct(vendors, zone.spec.act || 1);
    if (!p.vendorStocks) p.vendorStocks = {};
    if (vendor && (p.leftTown || !p.vendorStocks[vendor.id])) {
      p.townVisits = (p.townVisits || 0) + 1;
      const seed = (hashText(p.id) ^ Math.imul(p.townVisits, 997) ^ Math.imul(vendor.act || 1, 131)) >>> 0;
      p.vendorStocks[vendor.id] = rollStock(vendor, itemsById, gearAffixes, mulberry32(seed), uid, shopPrices, potions, {
        playerLevel: p.level || 1,
      });
    }
    p.leftTown = false;
  }

  function vendorNear(p) {
    if (!p || p.dead) return null;
    const npc = nearestNpc(p, TALK_RANGE);
    if (!npc || npc.role !== "vendor") return null;
    return npc;
  }

  function bindPlayer(p) {
    const zone = p ? zones.get(p.zoneId) : null;
    if (zone) bindZone(zone);
  }

  function vendorBuy(id, offerId) {
    const p = players.get(id);
    if (!p || p.dead) return { ok: false, error: "You cannot do that right now." };
    bindPlayer(p);
    const npc = vendorNear(p);
    if (!npc) return fail(p, "Step closer to the vendor.");
    const stock = p.vendorStocks?.[npc.id];
    const index = stock?.offers?.findIndex((offer) => offer.offerId === offerId) ?? -1;
    if (index < 0) return fail(p, "That is no longer for sale.");
    const offer = stock.offers[index];
    const coin = game.currency || "gold";
    if (countItem(p, coin) < offer.price) return fail(p, "You do not have enough gold.");
    if (!placeInstance(p, offer.item)) return fail(p, "Your pack is full.");
    takeItems(p, coin, offer.price);
    stock.offers.splice(index, 1);
    touch(p);
    whisper(p, `You buy ${offer.item.name} for ${offer.price} gold.`);
    return { ok: true };
  }

  function vendorSell(id, itemUid) {
    const p = players.get(id);
    if (!p || p.dead) return { ok: false, error: "You cannot do that right now." };
    bindPlayer(p);
    const npc = vendorNear(p);
    if (!npc) return fail(p, "Step closer to the vendor.");
    const index = (p.inventory || []).findIndex((item) => item && item.uid === itemUid);
    if (index < 0) return fail(p, "That is not in your pack. Unequip it first.");
    const item = p.inventory[index];
    const itemId = item.itemId || item.baseId;
    if (keepItems.has(itemId)) return fail(p, "The vendor does not buy tokens, crests, coins, or gold.");
    const price = sellPrice(item, shopPrices, sellRate);
    p.inventory.splice(index, 1);
    giveItem(p, game.currency || "gold", price);
    touch(p);
    whisper(p, `You sell ${item.name || itemId} for ${price} gold.`);
    return { ok: true, price };
  }

  function stampItemMana(item, player, weapon, clock) {
    if (!item || typeof item !== "object") return item;
    if (item.type === "gem" || item.gemId) item.mana = chargedGemMana(item, player, weapon, clock);
    for (const sock of item.sockets || []) {
      if (sock?.gem) stampItemMana(sock.gem, player, weapon, clock);
    }
    return item;
  }

  function stampInventoryMana(rows, player, weapon, clock) {
    for (const row of rows || []) stampItemMana(row?.item, player, weapon, clock);
    return rows;
  }

  function stampEquipmentMana(equipment, player, weapon, clock) {
    for (const item of Object.values(equipment || {})) stampItemMana(item, player, weapon, clock);
    return equipment;
  }

  function stampVendorMana(vendor, player, weapon, clock) {
    if (!vendor) return vendor;
    for (const offer of vendor.offers || []) stampItemMana(offer?.item, player, weapon, clock);
    for (const row of vendor.sell || []) {
      if (!row?.gemId) continue;
      const gem = (player.inventory || []).find((item) => item && item.uid === row.uid);
      row.type = "gem";
      row.gemLevel = gemLevelOf(gem || row);
      row.mana = chargedGemMana(gem || row, player, weapon, clock);
    }
    return vendor;
  }

  function vendorView(p) {
    bindPlayer(p);
    const npc = vendorNear(p);
    if (!npc) return null;
    const stock = p.vendorStocks?.[npc.id];
    if (!stock) return null;
    const coin = game.currency || "gold";
    return {
      id: npc.id,
      name: npc.name,
      title: npc.title,
      act: npc.act || 1,
      gold: countItem(p, coin),
      offers: (stock.offers || []).map((offer) => ({
        offerId: offer.offerId,
        price: offer.price,
        item: publicItem(offer.item),
      })),
      sell: (p.inventory || [])
        .filter((item) => item && !keepItems.has(item.itemId || item.baseId))
        .map((item) => ({
          uid: item.uid,
          name: item.name || itemsById[item.itemId]?.name || item.itemId,
          qty: item.qty || 1,
          rarity: item.rarity || itemsById[item.itemId]?.rarity || "common",
          price: sellPrice(item, shopPrices, sellRate),
          ...(item.type === "gem" || item.gemId
            ? { gemKind: item.gemKind === "support" ? "support" : "skill", gemId: item.gemId || "" }
            : {}),
        })),
    };
  }

  function savedItemId(slot) {
    if (!slot || typeof slot !== "object") return "";
    return slot.itemId || slot.baseId || slot.id || "";
  }

  function holdsBoneChip(slot) {
    if (savedItemId(slot) === "bone_chip") return true;
    return Array.isArray(slot?.sockets) && slot.sockets.some((sock) => holdsBoneChip(sock?.gem));
  }

  function restoreSavedItems(p, record) {
    const saved = record?.inventory;
    const list = Array.isArray(saved) ? saved : saved?.grid;
    let stripped = false;
    if (!Array.isArray(saved) && Array.isArray(saved?.stash)) {
      p.stash = [];
      for (const slot of saved.stash) {
        if (savedItemId(slot) === "bone_chip") {
          stripped = true;
          continue;
        }
        if (holdsBoneChip(slot)) stripped = true;
        const inst = adoptSavedItem(slot);
        if (inst) p.stash.push(inst);
      }
    }
    if (Array.isArray(list)) {
      for (const slot of list) {
        if (savedItemId(slot) === "bone_chip") {
          stripped = true;
          continue;
        }
        if (holdsBoneChip(slot)) stripped = true;
        const inst = adoptSavedItem(slot);
        if (!inst) continue;
        if (!placeInstance(p, inst, inst.x, inst.y)) placeInstance(p, inst);
      }
    }
    if (Array.isArray(saved?.skillBar)) p.skillBar = normalizeSkillBar(saved.skillBar);
    if (saved && !Array.isArray(saved) && saved.equipment && typeof saved.equipment === "object") {
      for (const [slot, raw] of Object.entries(saved.equipment)) {
        if (savedItemId(raw) === "bone_chip") {
          stripped = true;
          continue;
        }
        if (!raw || !p.equipment || !(slot in p.equipment)) continue;
        if (holdsBoneChip(raw)) stripped = true;
        const inst = adoptSavedItem(raw);
        if (inst) p.equipment[slot] = inst;
      }
      if (stripped) touch(p);
      return;
    }
    const wanted = record?.equippedUid;
    const held =
      (p.inventory || []).find((item) => item.uid === wanted && itemsById[item.itemId]?.equip === "weapon") ||
      (record?.weaponId
        ? (p.inventory || []).find((item) => item.itemId === record.weaponId && itemsById[item.itemId]?.equip === "weapon")
        : null);
    if (held) equipFromInventory(p, held.uid, "mainHand", itemsById);
    if (stripped) touch(p);
  }

  function adoptSavedItem(slot) {
    if (!slot || typeof slot !== "object") return null;
    const id = slot.itemId || slot.baseId;
    if (id === "bone_chip") return null;
    const def = itemsById[id];
    if (!def && slot.type !== "gem") return null;
    const item = {
      uid: String(slot.uid || uid()).slice(0, 24),
      baseId: slot.baseId || id,
      itemId: id,
      name: slot.name || def?.name || id,
      rarity: slot.rarity || def?.rarity || "common",
      itemLevel: slot.itemLevel || def?.itemLevel || 1,
      w: slot.w,
      h: slot.h,
      qty: def?.stackable ? clamp(slot.qty | 0 || 1, 1, 9999) : 1,
      hands: slot.hands || def?.hands || 1,
      affixes: Array.isArray(slot.affixes) ? slot.affixes.map((affix) => ({ ...affix })) : [],
      links: Array.isArray(slot.links) ? slot.links.map((group) => (Array.isArray(group) ? group.slice() : [])) : [],
    };
    if (slot.type || def?.type) item.type = slot.type || def.type;
    if (slot.gemId) item.gemId = slot.gemId;
    if (slot.gemKind) item.gemKind = slot.gemKind;
    if (slot.requiredLevel != null) item.requiredLevel = Number(slot.requiredLevel) || 0;
    if (slot.price != null && Number.isFinite(Number(slot.price))) item.price = Number(slot.price);
    if (slot.quality != null) item.quality = Math.max(0, Math.min(20, slot.quality | 0));
    if (slot.gemLevel != null) item.gemLevel = Math.max(1, Math.min(20, slot.gemLevel | 0));
    if (slot.gemXp != null) item.gemXp = Math.max(0, slot.gemXp | 0);
    if (slot.charges != null) item.charges = slot.charges | 0;
    if (slot.maxCharges) item.maxCharges = slot.maxCharges | 0;
    if (Array.isArray(slot.rolls) && slot.rolls.length) item.rolls = slot.rolls.map((roll) => ({ ...roll }));
    if (slot.x != null) item.x = slot.x;
    if (slot.y != null) item.y = slot.y;
    if (Array.isArray(slot.sockets)) {
      item.sockets = slot.sockets.map((sock) => ({ gem: sock?.gem ? adoptSavedItem(sock.gem) : null }));
    }
    if (def) {
      normalizeItem(item, def);
      fillMissingAffixes(item, def, gearAffixes, Math.random);
      if (def.slot === "flask") stampFlask(item, def, potions);
    }
    else {
      item.w = item.w || 1;
      item.h = item.h || 1;
      item.sockets = item.sockets || [];
    }
    return item;
  }

  return {
    step,
    addPlayer,
    removePlayer,
    handleInput,
    equip,
    equipToSlot,
    unequipItem,
    moveItem,
    socketGem,
    unsocketGem,
    castSkill,
    setSkillSlot,
    useFlask,
    vendorBuy,
    vendorSell,
    getLinkedGems,
    playerChat,
    respawnNow,
    castTownPortal,
    useTownPortal,
    chooseClass,
    allocate,
    respec,
    questTalk,
    questAction,
    exportCharacter,
    consumeDirty,
    markAccountDirty(accountId) {
      for (const p of players.values()) if (p.accountId === accountId) p.dirty = true;
    },
    snapshotFor,
    consumeEvents,
    mapPayload: (id) => {
      const player = id ? players.get(id) : null;
      const zone = player ? zones.get(player.zoneId) : zones.get("grimhaven");
      return zone ? publicMap(zone) : null;
    },
    zoneOf: (id) => players.get(id)?.zoneId || null,
    debug,
  };
}

// The graveyard gate, the north road, and the crypt used to open on a hard pack.
// The nearest pack stays a small plain group, and blue or yellow packs are pushed further in.
function tuneGraveyardAnchors(anchors) {
  if (!anchors.length) return;
  anchors[0].packType = "plain";
  anchors[0].size = [16, 16];
  for (let i = 1; i < Math.min(4, anchors.length); i++) {
    if (!anchors[i].packType) anchors[i].packType = "plain";
  }
  const rareAt = [];
  for (let i = anchors.length - 1; i >= 4 && rareAt.length < 2; i--) {
    const crowded = rareAt.some((j) => (anchors[i].neighbors || []).includes(anchors[j].id));
    if (crowded) continue;
    anchors[i].packType = "rare";
    rareAt.push(i);
  }
  let blues = 0;
  for (let i = Math.floor(anchors.length * 0.45); i < anchors.length && blues < 3; i++) {
    if (anchors[i].packType) continue;
    anchors[i].packType = "blue";
    blues += 1;
  }
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function hashText(text) {
  let hash = 2166136261;
  for (const ch of String(text)) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
