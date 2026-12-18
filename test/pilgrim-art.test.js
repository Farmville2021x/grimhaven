import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { isSolid, T } from "../shared/tiles.js";
import { blockedCircle } from "../shared/move.js";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";
import { auditReachability, buildZoneMap } from "../server/zoneMap.js";
import { PILGRIM_MODELS, propMeshFits } from "../server/pilgrim.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWED = new Set(PILGRIM_MODELS);

const PACKS = [
  { col: 35, row: 57 },
  { col: 31, row: 86 },
  { col: 33, row: 33 },
  { col: 50, row: 63 },
  { col: 46, row: 95 },
  { col: 50, row: 40 },
  { col: 65, row: 29 },
  { col: 67, row: 103 },
  { col: 80, row: 57 },
  { col: 86, row: 78 },
  { col: 93, row: 35 },
  { col: 101, row: 54 },
  { col: 103, row: 86 },
  { col: 107, row: 33 },
];

function openRadius(map, col, row) {
  let radius = 0;
  for (let rad = 1; rad < 16; rad++) {
    let open = true;
    for (let y = row - rad; y <= row + rad && open; y++) {
      for (let x = col - rad; x <= col + rad; x++) {
        if (Math.hypot(x - col, y - row) > rad) continue;
        if (x < 0 || y < 0 || x >= map.cols || y >= map.rows || isSolid(map.tiles[y * map.cols + x])) open = false;
      }
    }
    if (!open) break;
    radius = rad;
  }
  return radius;
}

function reaches(map, from, to) {
  const seen = new Uint8Array(map.tiles.length);
  const start = from.row * map.cols + from.col;
  if (isSolid(map.tiles[start])) return false;
  const queue = [start];
  seen[start] = 1;
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head];
    const col = index % map.cols;
    const row = (index / map.cols) | 0;
    if (Math.hypot(col - to.col, row - to.row) < 1.1) return true;
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nc = col + dc;
      const nr = row + dr;
      if (nc < 0 || nr < 0 || nc >= map.cols || nr >= map.rows) continue;
      const next = nr * map.cols + nc;
      if (seen[next] || isSolid(map.tiles[next])) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return false;
}

test("pilgrim's rest is a ruined waystation and an open burial yard", () => {
  const defs = loadDefs(root);
  const spec = defs.zones.find((zone) => zone.id === "pilgrims_rest");
  const map = buildZoneMap(spec);
  const again = buildZoneMap(spec);
  assert.deepEqual(again.tiles, map.tiles);
  assert.equal(map.art, "pilgrim");
  assert.equal(map.cols, 130);
  assert.equal(map.rows, 130);
  assert.deepEqual(auditReachability(map), []);
  assert.equal(map.packSpots.length, 14);
  assert.deepEqual(map.packSpots, PACKS);
  assert.deepEqual(map.boss, { col: 65, row: 80 });
  assert.equal(map.checkpoint.col, 24);
  assert.equal(map.checkpoint.row, 68);
  assert.equal(map.checkpoint.x, 784);
  assert.equal(map.checkpoint.y, 2192);

  let walk = 0;
  for (let i = 0; i < map.tiles.length; i++) {
    if (!isSolid(map.tiles[i])) walk += 1;
    assert.notEqual(map.tiles[i], T.STONE);
    assert.notEqual(map.tiles[i], T.WATER);
  }
  assert.ok(walk / map.tiles.length > 0.22, "the clearing needs room to fight");
  assert.ok(walk / map.tiles.length < 0.46, `the woods left the map open (${(walk / map.tiles.length).toFixed(3)})`);

  const west = map.exits.find((gate) => gate.to === "gallows_road");
  const east = map.exits.find((gate) => gate.to === "gibbet_fields");
  assert.equal(west.edge, "west");
  assert.equal(west.col, 1);
  assert.equal(west.row, 62);
  assert.equal(east.edge, "east");
  assert.equal(east.col, 127);
  assert.equal(east.row, 62);
  assert.deepEqual(map.entrances.west, { col: 6, row: 65 });
  assert.deepEqual(map.entrances.east, { col: 123, row: 65 });

  const entrance = map.entrances.west;
  const shrine = map.checkpoint;
  assert.equal(isSolid(map.tiles[shrine.row * map.cols + shrine.col]), false);
  assert.equal(blockedCircle(map, shrine.x, shrine.y, 10), false);
  assert.equal(reaches(map, entrance, shrine), true);
  const gibbetDoor = { col: east.col + Math.floor(east.w / 2), row: east.row + Math.floor(east.h / 2) };
  assert.equal(reaches(map, entrance, gibbetDoor), true);
  assert.equal(reaches(map, entrance, map.boss), true);
  for (const spot of map.packSpots) assert.equal(reaches(map, entrance, spot), true, `${spot.col},${spot.row}`);

  assert.ok(openRadius(map, map.boss.col, map.boss.row) >= 8, "Old Tom needs a wide yard");
  for (const spot of map.packSpots) {
    const room = openRadius(map, spot.col, spot.row);
    assert.ok(room >= 6, `pocket ${spot.col},${spot.row} only has radius ${room}`);
  }
  for (let i = 0; i < map.packSpots.length; i++) {
    for (let j = i + 1; j < map.packSpots.length; j++) {
      const dist = Math.hypot(map.packSpots[i].col - map.packSpots[j].col, map.packSpots[i].row - map.packSpots[j].row);
      assert.ok(dist >= 14, `pockets overlap (${dist.toFixed(1)})`);
    }
  }

  const covered = new Uint8Array(map.tiles.length);
  const used = new Set();
  for (const prop of map.props) {
    if (!prop.model) {
      assert.equal(prop.kind, "mist");
      continue;
    }
    assert.ok(ALLOWED.has(prop.model), prop.model);
    assert.equal(propMeshFits(prop), true, `${prop.model} @ ${prop.x},${prop.y}`);
    used.add(prop.model);
    for (const block of prop.blocks || []) {
      for (let y = 0; y < block.h; y++) {
        for (let x = 0; x < block.w; x++) {
          const col = block.col + x;
          const row = block.row + y;
          const tile = map.tiles[row * map.cols + col];
          assert.equal(isSolid(tile), true, `${prop.model} covers open ground at ${col},${row}`);
          covered[row * map.cols + col] = 1;
        }
      }
    }
  }
  for (let i = 0; i < map.tiles.length; i++) {
    if (map.tiles[i] !== T.WALL) continue;
    assert.equal(covered[i], 1, `solid tile ${i % map.cols},${(i / map.cols) | 0} has no piece`);
  }

  assert.ok(map.props.filter((prop) => prop.model === "ruin_wall").length >= 8);
  assert.ok(map.props.filter((prop) => prop.model === "ruin_gate").length >= 1);
  assert.ok(map.props.filter((prop) => prop.model === "shrine_ruin").length >= 1);
  assert.ok(map.props.filter((prop) => prop.model === "ember_fire").length >= 6);
  const stones = map.props.filter((prop) => prop.model.startsWith("headstone_")).length;
  assert.ok(stones >= 8, `only ${stones} headstones`);
  assert.ok(map.props.filter((prop) => prop.model === "iron_fence").length >= 4);
  assert.ok(map.props.filter((prop) => prop.light === "lantern").length >= 6);
  assert.ok(map.props.filter((prop) => prop.model === "rock_a" || prop.model === "rock_b").length < 80, "the border is still a stamp of small rocks");
  for (const model of ["ruin_wall", "shrine_ruin", "ember_fire", "earthen_bank", "bramble", "tree_dead", "exit_arch", "lantern_post"]) {
    assert.equal(used.has(model), true, model);
  }

  const world = createWorld(defs);
  const zone = world.debug.zone("pilgrims_rest");
  const aldric = zone.map.npcs.find((npc) => npc.id === "brother_aldric");
  assert.ok(aldric);
  assert.equal(aldric.x, 336);
  assert.equal(aldric.y, 2096);
  assert.equal(zone.plan.packs.length, 14);
  const tom = zone.enemies().find((enemy) => enemy.kind === "old_tom");
  assert.ok(tom);
  assert.ok(Math.hypot(tom.x / map.tileSize - 65.5, tom.y / map.tileSize - 80.5) < 1.2);
  for (const enemy of zone.enemies()) {
    const col = Math.floor(enemy.x / map.tileSize);
    const row = Math.floor(enemy.y / map.tileSize);
    assert.equal(isSolid(map.tiles[row * map.cols + col]), false, enemy.kind);
  }
});
