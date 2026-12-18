import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { isSolid, T } from "../shared/tiles.js";
import { blockedCircle } from "../shared/move.js";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";
import { auditReachability, buildZoneMap } from "../server/zoneMap.js";
import { GIBBET_MODELS, propMeshFits } from "../server/gibbet.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWED = new Set(GIBBET_MODELS);

const PACKS = [
  { col: 27, row: 82 },
  { col: 42, row: 61 },
  { col: 23, row: 25 },
  { col: 40, row: 37 },
  { col: 48, row: 86 },
  { col: 35, row: 105 },
  { col: 63, row: 57 },
  { col: 61, row: 29 },
  { col: 71, row: 84 },
  { col: 63, row: 103 },
  { col: 84, row: 63 },
  { col: 82, row: 37 },
  { col: 95, row: 88 },
  { col: 90, row: 105 },
  { col: 105, row: 54 },
  { col: 103, row: 27 },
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

test("gibbet fields are dead farmland under rows of cages", () => {
  const defs = loadDefs(root);
  const spec = defs.zones.find((zone) => zone.id === "gibbet_fields");
  const map = buildZoneMap(spec);
  const again = buildZoneMap(spec);
  assert.deepEqual(again.tiles, map.tiles);
  assert.equal(map.art, "gibbet");
  assert.equal(map.cols, 130);
  assert.equal(map.rows, 130);
  assert.deepEqual(auditReachability(map), []);
  assert.equal(map.packSpots.length, 16);
  assert.deepEqual(map.packSpots, PACKS);
  assert.equal(map.boss, null);
  assert.equal(map.checkpoint.col, 27);
  assert.equal(map.checkpoint.row, 55);
  assert.equal(map.checkpoint.x, 880);
  assert.equal(map.checkpoint.y, 1776);

  let walk = 0;
  for (let i = 0; i < map.tiles.length; i++) {
    if (!isSolid(map.tiles[i])) walk += 1;
    assert.notEqual(map.tiles[i], T.STONE);
    assert.notEqual(map.tiles[i], T.WATER);
  }
  assert.ok(walk / map.tiles.length > 0.28, "the fields need room to fight");
  assert.ok(walk / map.tiles.length < 0.45, `the border left the map open (${(walk / map.tiles.length).toFixed(3)})`);

  const west = map.exits.find((gate) => gate.to === "pilgrims_rest");
  const south = map.exits.find((gate) => gate.to === "hanged_chapel");
  assert.equal(west.edge, "west");
  assert.equal(west.col, 1);
  assert.equal(west.row, 62);
  assert.equal(south.edge, "south");
  assert.equal(south.col, 62);
  assert.equal(south.row, 127);
  assert.deepEqual(map.entrances.west, { col: 6, row: 65 });
  assert.deepEqual(map.entrances.south, { col: 65, row: 123 });

  const entrance = map.entrances.west;
  const shrine = map.checkpoint;
  assert.equal(isSolid(map.tiles[shrine.row * map.cols + shrine.col]), false);
  assert.equal(blockedCircle(map, shrine.x, shrine.y, 10), false);
  assert.equal(reaches(map, entrance, shrine), true);
  const chapelDoor = { col: south.col + Math.floor(south.w / 2), row: south.row + Math.floor(south.h / 2) };
  assert.equal(reaches(map, entrance, chapelDoor), true);
  for (const spot of map.packSpots) assert.equal(reaches(map, entrance, spot), true, `${spot.col},${spot.row}`);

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
    assert.ok(prop.model, "every field piece is a painted model");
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

  const gibbets = map.props.filter((prop) => prop.model === "field_gibbet" || prop.model === "field_gibbet_b");
  assert.ok(gibbets.length >= 10, `only ${gibbets.length} gibbets`);
  assert.ok(map.props.filter((prop) => prop.model === "barn_burnt").length >= 3);
  const hedges = map.props.filter((prop) => prop.model.startsWith("hedge_dead"));
  assert.ok(hedges.length >= 8, `only ${hedges.length} hedgerows`);
  const ditches = map.props.filter((prop) => prop.model.startsWith("ditch_bank"));
  assert.ok(ditches.length >= 6, `only ${ditches.length} ditch banks`);
  assert.ok(map.props.filter((prop) => prop.model === "field_wall").length >= 4);
  assert.ok(map.props.filter((prop) => prop.model === "fence_wood").length >= 4);
  const crows = map.props.filter((prop) => prop.model === "crow");
  assert.ok(crows.length >= 3 && crows.length <= 10, `crows should be sparse (${crows.length})`);
  assert.ok(map.props.filter((prop) => prop.light === "lantern").length >= 6);
  assert.equal(map.props.filter((prop) => prop.model === "rock_a" || prop.model === "rock_b" || prop.model === "rock_c").length, 0);
  for (const model of ["field_gibbet", "barn_burnt", "hedge_dead", "ditch_bank", "field_wall", "shrine", "exit_arch", "lantern_post", "crow"]) {
    assert.equal(used.has(model), true, model);
    assert.equal(fs.existsSync(path.join(root, "client", "models", "env", `${model}.glb`)), true, model);
  }

  const world = createWorld(defs);
  const zone = world.debug.zone("gibbet_fields");
  assert.equal(zone.plan.packs.length, 16);
  for (const enemy of zone.enemies()) {
    const col = Math.floor(enemy.x / map.tileSize);
    const row = Math.floor(enemy.y / map.tileSize);
    assert.equal(isSolid(map.tiles[row * map.cols + col]), false, enemy.kind);
  }
});
