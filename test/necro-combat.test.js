// Necromancer basic attacks fire bone bolts on the shared cast cadence, and
// Call Skeleton raises a fighter that can keep up with Act 1 packs.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadDefs } from "../server/defs.js";
import { createGemItem } from "../server/gems.js";
import { createWorld } from "../server/world.js";
import { attackPlayback, basicAttackDuration } from "../shared/attackTiming.js";
import { PLAYER_SPEED } from "../shared/balance.js";
import { minionStats } from "../shared/minions.js";
import { isSafeTile, isSolid } from "../shared/tiles.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function clearing(map) {
  const { cols, rows, tiles, tileSize } = map;
  for (let row = 3; row < rows - 3; row++) {
    for (let col = 3; col < cols - 3; col++) {
      let open = true;
      for (let dy = -3; dy <= 3 && open; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const tile = tiles[(row + dy) * cols + (col + dx)];
          if (isSolid(tile) || isSafeTile(tile)) open = false;
        }
      }
      if (open) return { x: (col + 0.5) * tileSize, y: (row + 0.5) * tileSize };
    }
  }
  throw new Error("no open ground");
}

function necroWorld(weaponId = "grave_charm") {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Nyx");
  world.chooseClass(player.id, "necromancer");
  if (weaponId !== "grave_charm") world.debug.equipItem(player.id, weaponId);
  world.debug.enter(player.id, "graveyard");
  const spot = clearing(world.debug.map);
  world.debug.place(player.id, spot.x, spot.y);
  player.mana = 200;
  player.maxMana = 200;
  for (const enemy of world.debug.enemies()) {
    enemy.dead = true;
    enemy.respawnIn = 9999;
  }
  return { defs, world, player, spot };
}

function parkRat(world, spot, dist = 80) {
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat");
  rat.dead = false;
  rat.hp = rat.maxHp;
  rat.speed = 0;
  rat.attackCd = 999;
  rat.respawnIn = 0;
  rat.x = spot.x + dist;
  rat.y = spot.y;
  return rat;
}

function socket(world, player, gemId, uid) {
  const gem = createGemItem(gemId, { uid });
  gem.x = 0;
  gem.y = 4;
  player.inventory.push(gem);
  const host = player.equipment.mainHand;
  if (!host.sockets || !host.sockets.length) host.sockets = [{ gem: null }, { gem: null }, { gem: null }, { gem: null }];
  const index = host.sockets.findIndex((sock) => sock && !sock.gem);
  assert.ok(index >= 0, "the charm needs an empty socket");
  const socketed = world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: index });
  assert.equal(socketed.ok, true, socketed.error || "socket failed");
}

test("shared skeleton stats outrun the player and scale with level", () => {
  const defs = loadDefs(root);
  const charm = minionStats("skeleton", { level: 1, weapon: defs.itemsById.grave_charm });
  const later = minionStats("skeleton", { level: 12, weapon: defs.itemsById.grave_charm });
  assert.ok(charm.speed > PLAYER_SPEED, `skeleton speed ${charm.speed} should beat the player`);
  assert.ok(charm.hp >= 90, `starter skeleton life ${charm.hp}`);
  assert.ok(charm.damage >= 14, `starter skeleton damage ${charm.damage}`);
  assert.ok(later.hp > charm.hp, "skeleton life rises with level");
  assert.ok(later.damage > charm.damage, "skeleton damage rises with level");
  assert.ok(charm.attackRange >= 32);
  assert.ok(charm.aggroRange >= 260);
});

test("a Necromancer basic attack casts, fires a bone bolt, and hits on the clip cadence", () => {
  const { defs, world, player, spot } = necroWorld();
  const rat = parkRat(world, spot, 90);
  const before = rat.hp;
  world.consumeEvents();
  world.handleInput(player.id, { attack: true, aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
  world.step(1 / 30);
  const snap = world.snapshotFor(player.id);
  const play = attackPlayback({
    style: "necro",
    classId: "necromancer",
    weaponCooldown: defs.itemsById.grave_charm.cooldown,
    stylePace: defs.game.attackInterval.necro,
  });
  assert.equal(player.swings, 1);
  assert.ok(snap.you.cooldown + 1e-6 >= basicAttackDuration("necro", "necromancer") / 2);
  assert.ok(Math.abs(snap.you.cooldown - play.interval) < 1e-6);
  assert.ok(snap.projectiles.some((shot) => shot.style === "necro" && shot.fx === "bone"), "basic attack fires a bone bolt");
  const events = world.consumeEvents();
  assert.ok(events.some((event) => event.kind === "cast" && event.style === "necro"), "the cast is announced");
  for (let i = 0; i < 16; i++) world.step(0.05);
  assert.ok(rat.hp < before, `bone bolt damaged the rat (${before} -> ${rat.hp})`);
});

test("every necro weapon still fires and damages with its own charm", () => {
  for (const weaponId of ["grave_charm", "gravetenders_scepter", "lichbone", "pallbearers_tithe"]) {
    const { world, player, spot } = necroWorld(weaponId);
    const rat = parkRat(world, spot, 88);
    const before = rat.hp;
    world.handleInput(player.id, { attack: true, aim: 0 });
    let sawShot = 0;
    for (let i = 0; i < 20; i++) {
      world.step(0.05);
      sawShot = Math.max(sawShot, world.debug.projectiles().filter((shot) => shot.team === "player" && shot.style === "necro").length);
    }
    assert.ok(player.swings >= 1, `${weaponId} swung`);
    assert.ok(sawShot >= 1, `${weaponId} fired a bolt`);
    assert.ok(rat.hp < before, `${weaponId} damaged the rat`);
  }
});

test("Call Skeleton raises a fast, durable warrior that uses the equipped charm", () => {
  const { world, player } = necroWorld();
  socket(world, player, "call_skeleton", "call");
  world.consumeEvents();
  const cast = world.castSkill(player.id, { slot: 0, x: player.x + 40, y: player.y });
  assert.equal(cast.ok, true, cast.error);
  const raised = world.debug.minions().filter((minion) => minion.ownerId === player.id && !minion.dead);
  assert.equal(raised.length, 1);
  const skel = raised[0];
  assert.equal(skel.kind, "skeleton");
  assert.ok(skel.speed > PLAYER_SPEED, `Call Skeleton speed ${skel.speed}`);
  assert.ok(skel.maxHp >= 100, `Call Skeleton life ${skel.maxHp}`);
  assert.ok(skel.damage >= 15, `Call Skeleton damage ${skel.damage}`);
  assert.ok(skel.attackRange >= 32);
  const shown = world.snapshotFor(player.id).minions.find((minion) => minion.id === skel.id);
  assert.equal(shown.kind, "skeleton");
  assert.ok(shown.speed > PLAYER_SPEED);
  assert.equal(shown.spawning, 1);
});

test("a raised skeleton closes and kills a grave rat", () => {
  const { world, player, spot } = necroWorld();
  socket(world, player, "call_skeleton", "call");
  const rat = parkRat(world, spot, 70);
  const cast = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
  assert.equal(cast.ok, true, cast.error);
  for (let i = 0; i < 80; i++) world.step(0.05);
  assert.ok(rat.dead || rat.hp <= 0, `skeleton left the rat at ${rat.hp}`);
});

test("Bone Volley hits a lone enemy directly ahead at 70 and 90 range", () => {
  const skills = JSON.parse(readFileSync(path.join(root, "data/gems.json"), "utf8"));
  const volley = skills.find((gem) => gem.id === "bone_volley");
  assert.ok(volley, "Bone Volley is in the gem book");
  assert.equal(volley.shape.count % 2, 1, "Bone Volley needs a center bolt");
  for (const gem of skills) {
    if (gem.shape?.kind !== "projectile") continue;
    const count = gem.shape.count || 1;
    if (count <= 1) continue;
    assert.equal(count % 2, 1, `${gem.id} fires ${count} shots with a dead-center gap`);
  }

  for (const dist of [36, 70, 90]) {
    const { world, player, spot } = necroWorld();
    socket(world, player, "bone_volley", "volley");
    player.facing = 0;
    const rat = parkRat(world, spot, dist);
    rat.maxHp = 100000;
    rat.hp = rat.maxHp;
    const before = rat.hp;
    const cast = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y, angle: 0 });
    assert.equal(cast.ok, true, cast.error);
    const bolts = world.debug.projectiles().filter((shot) => shot.ownerId === player.id && !shot.dead);
    assert.equal(bolts.length, 5);
    const aimed = bolts.some((shot) => Math.abs(Math.atan2(shot.vy, shot.vx)) < 0.001);
    assert.equal(aimed, true, "one Bone Volley bolt travels straight along the aim line");
    for (let i = 0; i < 30; i++) world.step(0.05);
    assert.ok(rat.hp < before, `Bone Volley missed a lone rat at ${dist} range (${before} -> ${rat.hp})`);
  }
});

test("charm summons and Call Skeleton share the same skeleton body", () => {
  const { world, player } = necroWorld();
  world.handleInput(player.id, { attack: true, aim: 0 });
  world.step(0.05);
  const charm = world.debug.minions().find((minion) => minion.ownerId === player.id && !minion.dead);
  assert.ok(charm);
  socket(world, player, "call_skeleton", "call");
  player.skillReady = {};
  const cast = world.castSkill(player.id, { slot: 0, x: player.x + 30, y: player.y });
  assert.equal(cast.ok, true, cast.error);
  const gem = world.debug.minions().find((minion) => minion.ownerId === player.id && !minion.dead && minion.id !== charm.id);
  assert.ok(gem, "Call Skeleton added a second warrior");
  assert.equal(gem.kind, charm.kind);
  assert.ok(Math.abs(gem.speed - charm.speed) < 1);
  assert.ok(Math.abs(gem.maxHp - charm.maxHp) <= 2);
});
