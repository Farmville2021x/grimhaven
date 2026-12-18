import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { isSolid, T } from "../shared/tiles.js";
import { blockedCircle } from "../shared/move.js";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";
import { auditReachability, buildZoneMap } from "../server/zoneMap.js";
import { GALLOWS_MODELS, propMeshFits } from "../server/gallows.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWED = new Set(GALLOWS_MODELS);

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

test("gallows road is a rutted lane of noose trees, banks, and crows", () => {
  const defs = loadDefs(root);
  const spec = defs.zones.find((zone) => zone.id === "gallows_road");
  const map = buildZoneMap(spec);
  const again = buildZoneMap(spec);
  assert.deepEqual(again.tiles, map.tiles);
  assert.equal(map.art, "gallows");
  assert.equal(map.cols, 130);
  assert.equal(map.rows, 130);
  assert.deepEqual(auditReachability(map), []);
  assert.equal(map.packSpots.length, 15);

  let walk = 0;
  for (let i = 0; i < map.tiles.length; i++) {
    if (!isSolid(map.tiles[i])) walk += 1;
    assert.notEqual(map.tiles[i], T.STONE);
    assert.notEqual(map.tiles[i], T.WATER);
  }
  assert.ok(walk / map.tiles.length > 0.22, "the lane needs clearings");
  assert.ok(walk / map.tiles.length < 0.42, `the woods filled the map (${(walk / map.tiles.length).toFixed(3)})`);

  const west = map.exits.find((gate) => gate.to === "drowned_mill");
  const east = map.exits.find((gate) => gate.to === "pilgrims_rest");
  assert.equal(west.edge, "west");
  assert.ok(west.col <= 2);
  assert.equal(east.edge, "east");
  assert.ok(east.col >= map.cols - 4);

  const entrance = map.entrances.west;
  const shrine = map.checkpoint;
  assert.ok(Math.hypot(shrine.col - entrance.col, shrine.row - entrance.row) < 18, "shrine sits by the mill gate");
  assert.equal(isSolid(map.tiles[shrine.row * map.cols + shrine.col]), false);
  assert.equal(blockedCircle(map, shrine.x, shrine.y, 10), false);
  assert.equal(reaches(map, entrance, shrine), true);
  const restDoor = { col: east.col + Math.floor(east.w / 2), row: east.row + Math.floor(east.h / 2) };
  assert.equal(reaches(map, entrance, restDoor), true);
  for (const spot of map.packSpots) assert.equal(reaches(map, entrance, spot), true, `${spot.col},${spot.row}`);

  for (const spot of map.packSpots) {
    const room = openRadius(map, spot.col, spot.row);
    assert.ok(room >= 6, `pocket ${spot.col},${spot.row} only has radius ${room}`);
  }
  const sorted = [...map.packSpots].sort(
    (a, b) => Math.hypot(a.col - entrance.col, a.row - entrance.row) - Math.hypot(b.col - entrance.col, b.row - entrance.row),
  );
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const dist = Math.hypot(sorted[i].col - sorted[j].col, sorted[i].row - sorted[j].row);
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

  assert.ok(map.props.filter((prop) => prop.model === "gallows_tree" || prop.model === "gallows_tree_b").length >= 8);
  assert.ok(map.props.filter((prop) => prop.model === "crow").length >= 5);
  const banks = map.props.filter((prop) => prop.model === "earthen_bank" || prop.model === "bank_ridge" || prop.model === "bank_root").length;
  assert.ok(banks >= 12, `only ${banks} earthen banks`);
  assert.ok(map.props.filter((prop) => prop.model === "rock_c").length < 120, "the roadside is still a stamp of small rocks");
  assert.ok(map.props.filter((prop) => prop.model === "gibbet").length >= 3);
  assert.ok(map.props.filter((prop) => prop.model === "milestone").length >= 3);
  assert.ok(map.props.filter((prop) => prop.light === "lantern").length >= 6);
  for (const model of ["gallows_tree", "crow", "earthen_bank", "bramble", "shrine", "exit_arch", "lantern_post"]) {
    assert.equal(used.has(model), true, model);
  }

  const world = createWorld(defs);
  const zone = world.debug.zone("gallows_road");
  assert.equal(zone.plan.packs.length, 15);
  for (const enemy of zone.enemies()) {
    const col = Math.floor(enemy.x / map.tileSize);
    const row = Math.floor(enemy.y / map.tileSize);
    assert.equal(isSolid(map.tiles[row * map.cols + col]), false, enemy.kind);
  }
});
