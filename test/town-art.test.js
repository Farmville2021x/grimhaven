import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { T } from "../shared/tiles.js";
import { blockedCircle } from "../shared/move.js";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";
import { readFileSync, existsSync } from "node:fs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function reaches(map, from, to) {
  const seen = new Set();
  const queue = [[Math.round(from.x), Math.round(from.y)]];
  seen.add(`${queue[0][0]},${queue[0][1]}`);
  const step = 16;
  while (queue.length) {
    const [x, y] = queue.pop();
    if (Math.hypot(x - to.x, y - to.y) < 28) return true;
    for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (seen.has(key)) continue;
      if (blockedCircle(map, nx, ny, 10)) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  return false;
}

test("the kit town keeps its people, its gate, and a solid set of buildings", () => {
  const world = createWorld(loadDefs(root));
  const town = world.debug.zone("grimhaven");
  const map = town.map;
  assert.equal(map.art, "kit");
  assert.ok(map.cols < 80 && map.rows < 80);

  const want = ["bram", "sister_maud", "reeve_hollin", "mira"];
  for (const id of want) {
    const npc = map.npcs.find((entry) => entry.id === id);
    assert.ok(npc, id);
    const col = Math.floor(npc.x / map.tileSize);
    const row = Math.floor(npc.y / map.tileSize);
    assert.equal(map.tiles[row * map.cols + col], T.STONE, id);
    assert.equal(blockedCircle(map, npc.x, npc.y, 12), false, id);
    assert.equal(reaches(map, map.spawn, npc), true, id);
  }
  assert.equal(map.npcs.find((npc) => npc.id === "mira").role, "vendor");
  const maud = map.npcs.find((npc) => npc.id === "sister_maud");
  const hollin = map.npcs.find((npc) => npc.id === "reeve_hollin");
  assert.ok(Math.hypot(maud.x - hollin.x, maud.y - hollin.y) > 40);

  for (let slot = 0; slot < 8; slot++) {
    const x = map.spawn.x + (slot % 4) * 20 - 30;
    const y = map.spawn.y + Math.floor(slot / 4) * 18;
    const col = Math.floor(x / map.tileSize);
    const row = Math.floor(y / map.tileSize);
    assert.equal(map.tiles[row * map.cols + col], T.STONE, `spawn ${slot}`);
    assert.equal(blockedCircle(map, x, y, 10), false, `spawn ${slot}`);
  }

  const exit = town.exits[0];
  assert.equal(exit.to, "graveyard");
  assert.ok(exit.w >= 2 && exit.h >= 1);
  const exitAt = {
    x: (exit.col + exit.w / 2) * map.tileSize,
    y: (exit.row + exit.h / 2) * map.tileSize,
  };
  assert.equal(reaches(map, map.spawn, exitAt), true);
  const arrival = map.entrances.south;
  assert.equal(map.tiles[arrival.row * map.cols + arrival.col], T.STONE);
  const onExit = arrival.col >= exit.col && arrival.col < exit.col + exit.w && arrival.row >= exit.row && arrival.row < exit.row + exit.h;
  assert.equal(onExit, false);

  for (const model of ["town_gate", "chapel", "inn", "house_a", "well", "market_stall", "town_wall"]) {
    assert.ok(map.props.some((prop) => prop.model === model), model);
  }
  const chapel = map.props.find((prop) => prop.model === "chapel");
  const well = map.props.find((prop) => prop.model === "well");
  const col = Math.floor(chapel.x / map.tileSize);
  const row = Math.floor(chapel.y / map.tileSize);
  assert.equal(map.tiles[row * map.cols + col], T.WALL);
  assert.ok(well);
  assert.ok(Math.hypot(maud.x - chapel.x, maud.y - chapel.y) < 180, "Sister Maud stands by the chapel");
  assert.ok(Math.hypot(hollin.x - well.x, hollin.y - well.y) < 120, "Reeve Hollin stands by the well");

  let edge = 0;
  for (let row = 0; row < map.rows; row++) {
    for (let colIndex = 0; colIndex < map.cols; colIndex++) {
      const tile = map.tiles[row * map.cols + colIndex];
      if (tile === T.WALL) continue;
      if (row < 2 || colIndex < 2 || row > map.rows - 3 || colIndex > map.cols - 3) edge += 1;
    }
  }
  assert.equal(edge, 0);
});

test("town ground uses 2K cobble, dirt, and earth photo maps", () => {
  for (const name of [
    "town_cobble_albedo.jpg",
    "town_cobble_normal.jpg",
    "town_dirt_albedo.jpg",
    "town_dirt_normal.jpg",
    "town_earth_albedo.jpg",
    "town_earth_normal.jpg",
    "town_cobble_height.png",
    "town_dirt_height.png",
    "town_earth_height.png",
  ]) {
    const file = path.join(root, "client/textures", name);
    assert.equal(existsSync(file), true, name);
    assert.ok(readFileSync(file).length > 80000, name);
  }
});
