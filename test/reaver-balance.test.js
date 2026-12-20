import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function isolate(world, keepId) {
  for (const enemy of world.debug.zone("graveyard").enemies()) {
    if (enemy.id === keepId) continue;
    enemy.dead = true;
    enemy.hp = 0;
    enemy.aggroed = false;
  }
}

function fightShambler(classId) {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer(classId);
  assert.equal(world.chooseClass(player.id, classId).ok, true);
  world.debug.enter(player.id, "graveyard");
  const foe = world.debug.zone("graveyard").enemies().find((enemy) => (
    enemy.kind === "shambling_dead" && enemy.rarity === "common" && !enemy.dead
  ));
  assert.ok(foe, "graveyard has a common Shambling Dead");
  isolate(world, foe.id);
  foe.dead = false;
  foe.hp = foe.maxHp;
  const stand = classId === "ranger" || classId === "mage" || classId === "necromancer" ? 90 : 20;
  world.debug.place(player.id, foe.x + stand, foe.y);
  const startHp = player.hp;
  const maxHp = player.maxHp;
  let ticks = 0;
  while (ticks < 30 * 20 && !player.dead && !foe.dead) {
    const aim = Math.atan2(foe.y - player.y, foe.x - player.x);
    world.handleInput(player.id, {
      attack: true,
      aim,
      focusId: foe.id,
      up: false,
      down: false,
      left: false,
      right: false,
    });
    world.step(1 / 30);
    ticks += 1;
  }
  return {
    classId,
    dead: player.dead,
    killed: foe.dead,
    hp: player.hp,
    maxHp,
    startHp,
    seconds: ticks / 30,
    damage: world.debug.steadyDamage(player.id),
  };
}

test("level 1 Reaver starts with a fair Graveyard kit", () => {
  const defs = loadDefs(root);
  const daggers = defs.itemsById.twin_daggers;
  const sabers = defs.itemsById.paired_sabers;
  const reaver = defs.passives.classes.find((cls) => cls.id === "reaver");
  assert.ok(daggers.damage >= 10, `twin daggers damage ${daggers.damage}`);
  assert.ok(daggers.range >= 42, `twin daggers range ${daggers.range}`);
  assert.ok(sabers.damage > daggers.damage, "paired sabers still out-damage the starters");
  assert.equal(reaver.startBonus.maxLife, 16);
  assert.equal(reaver.startBonus.lifeLeech, 0.05);
  assert.match(reaver.gift, /max life/);
  assert.match(reaver.gift, /life leech/);

  const world = createWorld(defs);
  const player = world.addPlayer("Rex");
  world.chooseClass(player.id, "reaver");
  assert.equal(player.maxHp, 116);
  assert.ok(world.debug.steadyDamage(player.id) >= 10);
});

test("level 1 classes can finish a Shambling Dead without dying", () => {
  const rows = ["knight", "reaver", "ranger", "mage", "necromancer"].map(fightShambler);
  for (const row of rows) {
    assert.equal(row.killed, true, `${row.classId} killed the shambler`);
    assert.equal(row.dead, false, `${row.classId} died in ${row.seconds.toFixed(1)}s`);
    assert.ok(row.hp > 0, `${row.classId} hp ${row.hp}`);
  }
  const reaver = rows.find((row) => row.classId === "reaver");
  const knight = rows.find((row) => row.classId === "knight");
  assert.ok(reaver.maxHp < knight.maxHp, "Reaver stays squishier than the Warrior");
  assert.ok(reaver.hp / reaver.maxHp > 0.35, `Reaver finished at ${reaver.hp}/${reaver.maxHp}`);
  assert.ok(reaver.seconds < 8, `Reaver took ${reaver.seconds.toFixed(1)}s`);
});
