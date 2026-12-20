import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { isSolid } from "../shared/tiles.js";
import { blockedCircle } from "../shared/move.js";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";
import { auditReachability, buildZoneMap } from "../server/zoneMap.js";
import { GRAVEYARD_MODELS, propMeshFits } from "../server/graveyard.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWED = new Set(GRAVEYARD_MODELS);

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

test("the graveyard is an open cemetery whose walls are the painted pieces", () => {
  const defs = loadDefs(root);
  const spec = defs.zones.find((zone) => zone.id === "graveyard");
  const map = buildZoneMap(spec);
  const again = buildZoneMap(spec);
  assert.deepEqual(again.tiles, map.tiles);
  assert.equal(map.art, "graveyard");
  assert.equal(map.cols, 130);
  assert.equal(map.rows, 130);
  assert.deepEqual(auditReachability(map), []);
  assert.equal(map.packSpots.length, 15);

  const north = map.exits.find((gate) => gate.to === "grimhaven");
  const south = map.exits.find((gate) => gate.to === "north_road");
  assert.equal(north.edge, "north");
  assert.ok(north.row <= 2);
  assert.equal(south.edge, "south");
  assert.ok(south.row >= map.rows - 3);

  const entrance = map.entrances.north;
  const shrine = map.checkpoint;
  assert.ok(Math.hypot(shrine.col - entrance.col, shrine.row - entrance.row) < 14, "shrine sits by the town gate");
  assert.equal(isSolid(map.tiles[shrine.row * map.cols + shrine.col]), false);
  assert.equal(blockedCircle(map, shrine.x, shrine.y, 10), false);
  assert.equal(reaches(map, entrance, shrine), true);
  assert.equal(reaches(map, entrance, { col: south.col + Math.floor(south.w / 2), row: south.row }), true);
  for (const spot of map.packSpots) assert.equal(reaches(map, entrance, spot), true, `${spot.col},${spot.row}`);

  const pockets = [...map.packSpots].sort(
    (a, b) => Math.hypot(a.col - entrance.col, a.row - entrance.row) - Math.hypot(b.col - entrance.col, b.row - entrance.row),
  );
  const entranceRoom = openRadius(map, pockets[0].col, pockets[0].row);
  assert.ok(entranceRoom >= 4, `entrance pocket ${entranceRoom}`);
  for (const spot of pockets.slice(1)) {
    const room = openRadius(map, spot.col, spot.row);
    assert.ok(room >= 6, `pocket ${spot.col},${spot.row} only has radius ${room}`);
    assert.ok(room > entranceRoom, "the gate pack stays the small one");
  }

  const covered = new Uint8Array(map.tiles.length);
  for (const prop of map.props) {
    assert.ok(ALLOWED.has(prop.model), prop.model);
    assert.equal(propMeshFits(prop), true, prop.model);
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
    if (!isSolid(map.tiles[i])) continue;
    assert.equal(covered[i], 1, `solid tile ${i % map.cols},${(i / map.cols) | 0} has no piece`);
  }

  assert.equal(map.props.some((prop) => prop.model === "yard_grass" || prop.model === "yard_bush_a" || prop.model === "yard_bush_b"), false);

  const tombs = map.props.filter((prop) => prop.model === "mausoleum");
  assert.ok(tombs.length >= 2);
  assert.ok(tombs.some((prop) => prop.y > map.rows * map.tileSize * 0.7), "a tomb frames the far end");

  const world = createWorld(defs);
  const zone = world.debug.zone("graveyard");
  const ranked = [...zone.plan.packs].sort(
    (a, b) => Math.hypot(a.anchor.tileX - entrance.col, a.anchor.tileY - entrance.row)
      - Math.hypot(b.anchor.tileX - entrance.col, b.anchor.tileY - entrance.row),
  );
  assert.equal(ranked[0].type, "plain");
  assert.equal(ranked[0].members.length, 16);
  for (const pack of ranked.slice(0, 4)) assert.equal(pack.type, "plain");
  const rares = ranked.filter((pack) => pack.type === "rare");
  assert.ok(rares.length >= 1);
  for (const rare of rares) {
    assert.ok(ranked.indexOf(rare) >= 4);
    for (const neighbor of rare.anchor.neighbors || []) {
      const other = zone.plan.packs.find((pack) => pack.id === neighbor);
      assert.notEqual(other && other.type, "rare");
    }
  }
  for (const enemy of zone.enemies()) {
    const col = Math.floor(enemy.x / map.tileSize);
    const row = Math.floor(enemy.y / map.tileSize);
    assert.equal(isSolid(map.tiles[row * map.cols + col]), false, enemy.kind);
  }
});
