// Call Skeleton and Bone Volley tell the client who cast, and which minion
// was raised. The hit numbers stay on the old formulas.

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadDefs } from "../server/defs.js";
import { createGemItem } from "../server/gems.js";
import { createWorld } from "../server/world.js";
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

function necro() {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Nyx");
  world.chooseClass(player.id, "necromancer");
  world.debug.enter(player.id, "graveyard");
  const spot = clearing(world.debug.map);
  world.debug.place(player.id, spot.x, spot.y);
  player.mana = 200;
  player.level = 40;
  for (const enemy of world.debug.enemies()) {
    enemy.dead = true;
    enemy.respawnIn = 9999;
  }
  return { world, player };
}

function socket(world, player, gemId, uid, x) {
  const gem = createGemItem(gemId, { uid });
  gem.x = x;
  gem.y = 4;
  player.inventory.push(gem);
  const host = player.equipment.mainHand;
  if (!host.sockets || !host.sockets.length) host.sockets = [{ gem: null }, { gem: null }, { gem: null }, { gem: null }];
  const index = host.sockets.findIndex((sock) => sock && !sock.gem);
  assert.ok(index >= 0, "the charm needs an empty socket");
  const socketed = world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: index });
  assert.equal(socketed.ok, true, socketed.error || "socket failed");
  return gem;
}

test("Call Skeleton names the caster and the minion, and a corpse does not fill the graves", () => {
  const { world, player } = necro();
  socket(world, player, "call_skeleton", "call", 0);
  world.consumeEvents();
  const cast = world.castSkill(player.id, { slot: 0, x: player.x + 40, y: player.y });
  assert.equal(cast.ok, true);

  const events = world.consumeEvents();
  const told = events.find((event) => event.kind === "skillCast");
  assert.ok(told, "casters and onlookers need a cast event");
  assert.equal(told.casterId, player.id);
  assert.equal(told.gemId, "call_skeleton");

  const raised = world.debug.minions().filter((minion) => minion.ownerId === player.id && !minion.dead);
  assert.equal(raised.length, 1);
  assert.equal(raised[0].kind, "skeleton");
  const beforeHp = raised[0].hp;

  world.step(0.05);
  const shown = world.snapshotFor(player.id).minions.find((minion) => minion.id === raised[0].id);
  assert.equal(shown.kind, "skeleton");
  assert.equal(shown.dead, 0);
  assert.equal(shown.hp, Math.ceil(beforeHp));

  raised[0].dead = true;
  world.step(0.05);
  const corpse = world.snapshotFor(player.id).minions.find((minion) => minion.id === raised[0].id);
  assert.equal(corpse.dead, 1);
  assert.equal(corpse.kind, "skeleton");
  assert.equal(world.debug.minions().filter((minion) => minion.ownerId === player.id && !minion.dead).length, 0);

  world.step(1.3);
  assert.equal(world.snapshotFor(player.id).minions.some((minion) => minion.id === raised[0].id), false);
});

test("Bone Volley marks its bolts, and an archer is not a skeleton warrior", () => {
  const { world, player } = necro();
  socket(world, player, "bone_volley", "volley", 0);
  socket(world, player, "raise_archer", "archer", 1);
  world.consumeEvents();
  const cast = world.castSkill(player.id, { slot: 0, x: player.x + 80, y: player.y });
  assert.equal(cast.ok, true);
  const bolts = world.debug.projectiles().filter((shot) => shot.ownerId === player.id && !shot.dead);
  assert.equal(bolts.length, 5);
  for (const bolt of bolts) {
    assert.equal(bolt.fx, "bone");
    assert.equal(bolt.style, "necro");
    assert.ok(bolt.damage > 0);
  }
  const snap = world.snapshotFor(player.id);
  assert.equal(snap.projectiles.filter((shot) => shot.fx === "bone").length, 5);
  const told = world.consumeEvents().find((event) => event.kind === "skillCast");
  assert.equal(told.gemId, "bone_volley");
  assert.equal(told.casterId, player.id);

  player.skillReady = {};
  const raised = world.castSkill(player.id, { slot: 1, x: player.x + 30, y: player.y });
  assert.equal(raised.ok, true);
  const raiseTold = world.consumeEvents().find((event) => event.kind === "skillCast");
  assert.equal(raiseTold.gemId, "raise_archer");
  const archer = world.debug.minions().find((minion) => minion.ownerId === player.id && !minion.dead);
  assert.equal(archer.kind, "archer");
  archer.dead = true;
  world.step(0.05);
  const corpse = world.snapshotFor(player.id).minions.find((minion) => minion.id === archer.id);
  assert.equal(corpse.dead, 1);
  assert.equal(corpse.kind, "archer");
  world.step(1.3);
  assert.equal(world.snapshotFor(player.id).minions.some((minion) => minion.id === archer.id), false);
});

test("Raise Archer shots are arrows, and Charnel Detonation names the corpse burst", () => {
  const { world, player } = necro();
  socket(world, player, "raise_archer", "archer", 0);
  socket(world, player, "charnel_detonation", "charnel", 1);
  world.consumeEvents();
  const raised = world.castSkill(player.id, { slot: 0, x: player.x + 30, y: player.y });
  assert.equal(raised.ok, true, raised.error);
  const archer = world.debug.minions().find((minion) => minion.ownerId === player.id && !minion.dead);
  assert.equal(archer.kind, "archer");

  const rat = world.debug.enemies().find((enemy) => enemy.kind === "grave_rat") || world.debug.enemies()[0];
  assert.ok(rat, "the graveyard needs a target for the archer");
  rat.dead = false;
  rat.hp = rat.maxHp = 100000;
  rat.speed = 0;
  rat.attackCd = 999;
  rat.respawnIn = 0;
  rat.x = archer.x + 48;
  rat.y = archer.y;
  for (let i = 0; i < 50 && !world.debug.projectiles().some((shot) => shot.fx === "arrow"); i++) world.step(0.05);
  const arrows = world.debug.projectiles().filter((shot) => shot.ownerId === player.id && shot.fx === "arrow" && !shot.dead);
  assert.ok(arrows.length >= 1, "the skeleton archer should loose an arrow");
  const snap = world.snapshotFor(player.id);
  assert.ok(snap.projectiles.some((shot) => shot.fx === "arrow"));
  assert.equal(snap.projectiles.some((shot) => shot.fx === "bone"), false);

  player.skillReady = {};
  world.consumeEvents();
  const boom = world.castSkill(player.id, { slot: 1, x: archer.x, y: archer.y });
  assert.equal(boom.ok, true, boom.error);
  const events = world.consumeEvents();
  const told = events.find((event) => event.kind === "skillCast");
  assert.equal(told.gemId, "charnel_detonation");
  const burst = events.find((event) => event.kind === "skill" && event.gemId === "charnel_detonation");
  assert.ok(burst, "the corpse burst needs a skill event");
  assert.equal(burst.fx, "charnel");
  assert.equal(burst.radius, 56);
  assert.ok(Math.hypot(burst.x - archer.x, burst.y - archer.y) < 1);
});

test("Bone Cage names the guard window, and Soul Drain names the channel", () => {
  const { world, player } = necro();
  socket(world, player, "bone_cage", "cage", 0);
  socket(world, player, "soul_drain", "drain", 1);
  world.consumeEvents();
  const cage = world.castSkill(player.id, { slot: 0, x: player.x, y: player.y });
  assert.equal(cage.ok, true, cage.error);
  const cageEvents = world.consumeEvents();
  const cageTold = cageEvents.find((event) => event.kind === "skillCast");
  assert.equal(cageTold.gemId, "bone_cage");
  const guard = cageEvents.find((event) => event.kind === "skill" && event.gemId === "bone_cage");
  assert.ok(guard, "the cage needs a skill event");
  assert.equal(guard.fx, "guard");
  assert.equal(guard.radius, 28);
  assert.equal(guard.duration, 5);

  player.skillReady = {};
  const drain = world.castSkill(player.id, { slot: 1, x: player.x + 80, y: player.y });
  assert.equal(drain.ok, true, drain.error);
  const drainEvents = world.consumeEvents();
  const drainTold = drainEvents.find((event) => event.kind === "skillCast");
  assert.equal(drainTold.gemId, "soul_drain");
  const opening = drainEvents.find((event) => event.kind === "skill" && event.gemId === "soul_drain");
  assert.ok(opening, "the drain needs an opening beam");
  assert.equal(opening.fx, "beam");
  assert.ok(Number.isFinite(opening.x2) && Number.isFinite(opening.y2));
  assert.ok(Math.abs(opening.duration - 1.2) < 1e-6);

  world.step(0.06);
  const tick = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "soul_drain" && event.fx === "beam");
  assert.ok(tick, "each drain tick still sends a beam");
  assert.ok(Number.isFinite(tick.x2) && Number.isFinite(tick.y2));
});

test("Curse of Rot names the cursed foe, and Grave Command names the buff window", () => {
  const { world, player } = necro();
  socket(world, player, "curse_of_rot", "curse", 0);
  socket(world, player, "grave_command", "command", 1);
  const foes = world.debug.zone("graveyard").enemies();
  const rat = foes.find((enemy) => enemy.kind === "grave_rat") || foes[0];
  rat.dead = false;
  rat.hp = rat.maxHp;
  rat.speed = 0;
  rat.attackCd = 999;
  rat.respawnIn = 0;
  rat.x = player.x;
  rat.y = player.y + 40;
  world.consumeEvents();

  const cursed = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y, angle: Math.PI / 2 });
  assert.equal(cursed.ok, true, cursed.error);
  const curseEvents = world.consumeEvents();
  const curseTold = curseEvents.find((event) => event.kind === "skillCast");
  assert.equal(curseTold.gemId, "curse_of_rot");
  const hex = curseEvents.find((event) => event.kind === "skill" && event.gemId === "curse_of_rot");
  assert.ok(hex, "the curse needs a skill event");
  assert.equal(hex.fx, "curse");
  assert.equal(hex.targetId, rat.id);
  assert.equal(hex.duration, 6);

  world.handleInput(player.id, { attack: true, aim: 0, up: false, down: false, left: false, right: false });
  world.step(0.05);
  const raised = world.debug.minions().filter((minion) => minion.ownerId === player.id && !minion.dead);
  assert.ok(raised.length >= 1);
  player.skillReady = {};
  const rallied = world.castSkill(player.id, { slot: 1, x: player.x, y: player.y });
  assert.equal(rallied.ok, true, rallied.error);
  const commandEvents = world.consumeEvents();
  const commandTold = commandEvents.find((event) => event.kind === "skillCast");
  assert.equal(commandTold.gemId, "grave_command");
  const pulse = commandEvents.find((event) => event.kind === "skill" && event.gemId === "grave_command");
  assert.ok(pulse, "the rally needs a skill event");
  assert.equal(pulse.fx, "buff");
  assert.equal(pulse.duration, 8);
  const shown = world.snapshotFor(player.id).minions.find((minion) => minion.id === raised[0].id);
  assert.equal(shown.command, 1);
});

test("a charm's own summon is a skeleton, and a golem is marked as a golem", () => {
  const { world, player } = necro();
  world.handleInput(player.id, { attack: true, aim: 0, up: false, down: false, left: false, right: false });
  world.step(0.05);
  const basic = world.debug.minions().filter((minion) => minion.ownerId === player.id && !minion.dead);
  assert.ok(basic.length >= 1);
  assert.equal(basic[0].kind, "skeleton");

  for (const minion of basic) minion.dead = true;
  world.step(1.3);
  player.mods = { ...(player.mods || {}), maxMinions: 6 };
  socket(world, player, "bone_golem", "golem", 0);
  const cast = world.castSkill(player.id, { slot: 0, x: player.x + 20, y: player.y });
  assert.equal(cast.ok, true, cast.error);
  const golem = world.debug.minions().find((minion) => minion.ownerId === player.id && !minion.dead);
  assert.equal(golem.kind, "golem");
  assert.equal(golem.countsAs, 3);
});
