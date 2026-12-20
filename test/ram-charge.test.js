// Ram Charge stops on the first body it meets, then novas at that impact.
// An empty lane still covers the full dash.

import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { PLAYER_RADIUS } from "../shared/balance.js";
import { isSafeTile, isSolid } from "../shared/tiles.js";
import { createGemItem } from "../server/gems.js";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function findLane(map) {
  const { cols, rows, tiles, tileSize } = map;
  for (let row = 6; row < rows - 6; row++) {
    for (let col = 6; col < cols - 8; col++) {
      let open = true;
      for (let dy = -4; dy <= 4 && open; dy++) {
        for (let dx = -5; dx <= 8; dx++) {
          const tile = tiles[(row + dy) * cols + (col + dx)];
          if (isSolid(tile) || isSafeTile(tile)) open = false;
        }
      }
      if (open) return { x: (col + 0.5) * tileSize, y: (row + 0.5) * tileSize };
    }
  }
  throw new Error("no charge lane");
}

function armRam(world, player) {
  player.level = 20;
  player.mana = 200;
  const gem = createGemItem("ram_charge", { uid: "ram-lane" });
  gem.x = 0;
  gem.y = 4;
  player.inventory.push(gem);
  const host = player.equipment.mainHand;
  const socket = host.sockets.findIndex((row) => row && !row.gem);
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: socket }).ok, true);
  assert.equal(world.setSkillSlot(player.id, { slot: 0, gemItemId: gem.uid }).ok, true);
  return gem;
}

function field() {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  assert.equal(world.chooseClass(player.id, "knight").ok, true);
  world.debug.enter(player.id, "graveyard");
  const spot = findLane(world.debug.zone("graveyard").map);
  const foes = world.debug.zone("graveyard").enemies();
  for (const enemy of foes) enemy.dead = true;
  const rat = foes.find((enemy) => enemy.kind === "grave_rat") || foes[0];
  rat.dead = false;
  rat.maxHp = 100000;
  rat.hp = rat.maxHp;
  world.debug.place(player.id, spot.x, spot.y);
  const gem = armRam(world, player);
  return { world, player, rat, spot, gem };
}

function chargeAt(world, player, gem, rat, range) {
  player.mana = 200;
  if (!player.skillReady) player.skillReady = {};
  player.skillReady[gem.uid] = 0;
  player.facing = 0;
  rat.hp = rat.maxHp;
  rat.x = player.x + range;
  rat.y = player.y;
  const x0 = player.x;
  const y0 = player.y;
  world.consumeEvents();
  const cast = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
  assert.equal(cast.ok, true, `cast at ${range}`);
  const events = world.consumeEvents();
  const skill = events.find((event) => event.kind === "skill" && event.gemId === "ram_charge");
  const boom = events.find((event) => event.kind === "explosion" && event.gemId === "ram_charge");
  return { x0, y0, skill, boom, moved: Math.hypot(player.x - x0, player.y - y0) };
}

test("Ram Charge hits a lone enemy ahead at 40, 80, and 140 range", () => {
  const { world, player, rat, spot, gem } = field();
  for (const range of [40, 80, 140]) {
    world.debug.place(player.id, spot.x, spot.y);
    rat.hp = rat.maxHp;
    const before = rat.hp;
    const result = chargeAt(world, player, gem, rat, range);
    const contact = range - (PLAYER_RADIUS + (rat.radius || 0));
    assert.ok(rat.hp < before, `ram charge should hit at ${range} range`);
    assert.ok(result.skill, `ram skill event at ${range}`);
    assert.ok(result.boom, `ram nova at ${range}`);
    assert.ok(Math.hypot(result.skill.x - player.x, result.skill.y - player.y) < 0.05, `skill lands at impact ${range}`);
    assert.ok(Math.hypot(result.boom.x - player.x, result.boom.y - player.y) < 0.05, `nova lands at impact ${range}`);
    assert.ok(player.x < rat.x, `charge should not clip past the enemy at ${range}`);
    if (range <= 80) {
      assert.ok(result.moved < range - 4, `close/mid charge should stop on contact at ${range}, moved ${result.moved}`);
      assert.ok(Math.abs(result.moved - contact) < 8, `stop near contact at ${range}: moved ${result.moved}, contact ${contact}`);
    } else {
      assert.ok(result.moved <= 156.01, `far charge stays inside dash distance, moved ${result.moved}`);
    }
  }
});

test("Ram Charge still travels the full dash when no enemy is in the path", () => {
  const { world, player, rat, spot, gem } = field();
  rat.dead = true;
  world.debug.place(player.id, spot.x, spot.y);
  player.facing = 0;
  player.mana = 200;
  if (!player.skillReady) player.skillReady = {};
  player.skillReady[gem.uid] = 0;
  const x0 = player.x;
  const y0 = player.y;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: spot.x + 150, y: spot.y }).ok, true);
  const moved = Math.hypot(player.x - x0, player.y - y0);
  const events = world.consumeEvents();
  const skill = events.find((event) => event.kind === "skill" && event.gemId === "ram_charge");
  const boom = events.find((event) => event.kind === "explosion" && event.gemId === "ram_charge");
  assert.ok(moved > 140 && moved <= 156.01, `empty charge should cover the dash, moved ${moved}`);
  assert.ok(skill && boom, "empty charge still novas at the landing");
  assert.ok(Math.hypot(skill.x - player.x, skill.y - player.y) < 0.05);
  assert.ok(Math.hypot(boom.x - player.x, boom.y - player.y) < 0.05);
});

test("Tumble still rolls its full distance past a nearby enemy", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Bea");
  assert.equal(world.chooseClass(player.id, "reaver").ok, true);
  world.debug.enter(player.id, "graveyard");
  const spot = findLane(world.debug.zone("graveyard").map);
  for (const enemy of world.debug.zone("graveyard").enemies()) enemy.dead = true;
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat");
  rat.dead = false;
  rat.maxHp = 100000;
  rat.hp = rat.maxHp;
  player.level = 40;
  player.mana = 200;
  world.debug.place(player.id, spot.x, spot.y);
  rat.x = player.x - 40;
  rat.y = player.y;
  const gem = createGemItem("tumble", { uid: "tumble-lane" });
  gem.x = 0;
  gem.y = 4;
  player.inventory.push(gem);
  const host = player.equipment.mainHand;
  const socket = host.sockets.findIndex((row) => row && !row.gem);
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: socket }).ok, true);
  assert.equal(world.setSkillSlot(player.id, { slot: 0, gemItemId: gem.uid }).ok, true);
  player.facing = 0;
  const x0 = player.x;
  assert.equal(world.castSkill(player.id, { slot: 0, x: spot.x + 80, y: spot.y }).ok, true);
  const rolled = Math.abs(player.x - x0);
  assert.ok(rolled > 80, `tumble should keep rolling, moved ${rolled}`);
  assert.equal(rat.hp, rat.maxHp);
});
