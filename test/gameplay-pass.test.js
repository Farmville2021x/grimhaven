// Movement during attacks, dead monsters, and the denser packs.

import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createPredictMemory, stepPrediction } from "../client/predict.js";
import { isMovementSkill } from "../shared/actionlock.js";
import { inAttackRange } from "../shared/balance.js";
import { isSafeTile, isSolid, T, TILE_SIZE } from "../shared/tiles.js";
import { createGemItem } from "../server/gems.js";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function field() {
  const cols = 40;
  const rows = 20;
  const tiles = new Array(cols * rows).fill(T.GRASS);
  return { tiles, cols, rows, tileSize: TILE_SIZE };
}

function findClearing(map) {
  const { cols, rows, tiles, tileSize } = map;
  for (let row = 4; row < rows - 4; row++) {
    for (let col = 4; col < cols - 4; col++) {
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
  throw new Error("no clearing");
}

test("a swing keeps the feet moving, and a leap still moves", () => {
  assert.equal(isMovementSkill("leap"), true);
  assert.equal(isMovementSkill("dash"), true);
  assert.equal(isMovementSkill("blink"), true);
  assert.equal(isMovementSkill("melee"), false);
  assert.equal(isMovementSkill(["Movement", "Attack"]), true);

  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  assert.equal(world.chooseClass(player.id, "knight").ok, true);
  world.debug.enter(player.id, "graveyard");
  const spot = findClearing(world.debug.zone("graveyard").map);
  for (const enemy of world.debug.enemies()) enemy.dead = true;
  world.debug.place(player.id, spot.x, spot.y);

  world.handleInput(player.id, { right: true, attack: false, aim: 0 });
  world.step(0.2);
  assert.ok(player.x > spot.x + 8, "walking still works before a swing");

  world.debug.place(player.id, spot.x, spot.y);
  world.handleInput(player.id, { right: true, attack: true, aim: 0.4 });
  world.step(1 / 30);
  assert.equal(player.actionLock, 0, `lock ${player.actionLock}`);
  const swung = player.x;
  const snap = world.snapshotFor(player.id);
  assert.equal(snap.you.actionLock, 0);
  world.step(0.12);
  assert.ok(player.x > swung + 4, `stopped at ${player.x} from ${swung}`);
  world.handleInput(player.id, { right: true, attack: true, aim: 1.1 });
  world.step(1 / 30);
  assert.ok(Math.abs(player.facing - 1.1) < 0.02, "the swing still turns toward the cursor");
  assert.ok(player.x > swung + 4, "holding attack does not freeze the walk");

  player.level = 40;
  player.mana = 80;
  player.actionLock = 0;
  const gem = createGemItem("judgment_leap", { uid: "leap" });
  gem.x = 0;
  gem.y = 4;
  player.inventory.push(gem);
  const host = player.equipment.mainHand;
  const socket = host.sockets.findIndex((row) => row && !row.gem);
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: socket }).ok, true);
  assert.equal(world.setSkillSlot(player.id, { slot: 0, gemItemId: gem.uid }).ok, true);
  world.debug.place(player.id, spot.x, spot.y);
  const cast = world.castSkill(player.id, { slot: 0, x: spot.x + 90, y: spot.y });
  assert.equal(cast.ok, true);
  assert.ok(Math.hypot(player.x - spot.x, player.y - spot.y) > 40, "Judgment Leap should move");
  assert.equal(player.actionLock, 0);
  world.handleInput(player.id, { right: true, attack: false, aim: 0 });
  const after = player.x;
  world.step(0.2);
  assert.ok(player.x > after + 8, "a movement skill does not leave the walker stuck");
});

test("a normal skill does not plant the feet", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  assert.equal(world.chooseClass(player.id, "knight").ok, true);
  world.debug.enter(player.id, "graveyard");
  const spot = findClearing(world.debug.zone("graveyard").map);
  for (const enemy of world.debug.enemies()) enemy.dead = true;
  world.debug.place(player.id, spot.x, spot.y);
  player.level = 40;
  player.mana = 80;
  const gem = createGemItem("heavy_cleave", { uid: "cleave" });
  gem.x = 0;
  gem.y = 4;
  player.inventory.push(gem);
  const host = player.equipment.mainHand;
  const socket = host.sockets.findIndex((row) => row && !row.gem);
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: socket }).ok, true);
  assert.equal(world.setSkillSlot(player.id, { slot: 0, gemItemId: gem.uid }).ok, true);
  const cast = world.castSkill(player.id, { slot: 0, x: spot.x + 40, y: spot.y });
  assert.equal(cast.ok, true);
  assert.equal(player.actionLock, 0);
  world.handleInput(player.id, { right: true, attack: false, aim: 0 });
  const before = player.x;
  world.step(0.16);
  assert.ok(player.x > before + 6, `skill froze the walk at ${player.x}`);
});

test("the predicted body keeps walking through a leftover plant flag", () => {
  const map = field();
  const memory = createPredictMemory();
  const ghost = { x: 200, y: 200, speed: 40 };
  const server = { x: 200, y: 200 };
  for (let i = 0; i < 12; i++) {
    stepPrediction(ghost, server, 1 / 60, {
      map,
      radius: 10,
      pace: 88,
      speedScale: 1,
      planted: true,
      intent: { kind: "wasd", dx: 1, dy: 0 },
      memory,
    });
  }
  assert.ok(ghost.x > 210, `planted prediction stayed at ${ghost.x}`);

  const free = { x: 200, y: 200, speed: 0 };
  stepPrediction(free, { x: 200, y: 200 }, 0.2, {
    map,
    radius: 10,
    pace: 88,
    planted: false,
    intent: { kind: "wasd", dx: 1, dy: 0 },
    memory: createPredictMemory(),
  });
  assert.ok(free.x > 210);
  assert.equal(inAttackRange({ style: "sword", range: 46 }, 40, 12), true);
});

test("killed monsters stay dead, and combat packs are denser", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  assert.ok(rat);
  const id = rat.id;
  world.debug.hurtEnemy(id, 999999, player.id);
  assert.equal(rat.dead, true);
  for (let i = 0; i < 40; i++) world.step(0.5);
  const still = world.debug.enemies().find((enemy) => enemy.id === id);
  assert.ok(still, "the corpse record stays so the kill is not undone");
  assert.equal(still.dead, true);
  assert.equal(still.hp, 0);

  let counted = 0;
  let total = 0;
  for (const summary of world.debug.zones()) {
    if (summary.kind === "town") {
      assert.equal(summary.packs.length, 0);
      continue;
    }
    const sizes = summary.packs.map((pack) => pack.members.length);
    const avg = sizes.reduce((sum, size) => sum + size, 0) / sizes.length;
    assert.ok(avg >= 16, `${summary.id} average pack ${avg}`);
    counted += 1;
    total += avg;
  }
  assert.ok(counted >= 8);
  assert.ok(total / counted >= 17, `overall density ${total / counted}`);
});
