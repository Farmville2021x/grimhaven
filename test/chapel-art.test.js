import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { isSolid, T } from "../shared/tiles.js";
import { blockedCircle } from "../shared/move.js";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";
import { auditReachability, buildZoneMap } from "../server/zoneMap.js";
import { CHAPEL_MODELS, propMeshFits } from "../server/chapel.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWED = new Set(CHAPEL_MODELS);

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

test("the hanged chapel is a solid gothic nave with the knight's arena intact", () => {
  const defs = loadDefs(root);
  const spec = defs.zones.find((zone) => zone.id === "hanged_chapel");
  const map = buildZoneMap(spec);
  const again = buildZoneMap(spec);
  assert.deepEqual(again.tiles, map.tiles);
  assert.deepEqual(again.packSpots, map.packSpots);
  assert.deepEqual(again.boss, map.boss);
  assert.equal(again.checkpoint.col, map.checkpoint.col);
  assert.equal(again.checkpoint.row, map.checkpoint.row);
  assert.equal(map.art, "chapel");
  assert.equal(map.cols, 100);
  assert.equal(map.rows, 100);
  assert.deepEqual(auditReachability(map), []);
  assert.equal(map.packSpots.length, 12);
  assert.deepEqual(
    map.packSpots.map((spot) => [spot.col, spot.row]),
    [
      [50, 29],
      [32, 24],
      [68, 26],
      [36, 38],
      [64, 39],
      [50, 47],
      [26, 48],
      [74, 50],
      [36, 58],
      [64, 59],
      [50, 65],
      [29, 68],
    ],
  );

  let walk = 0;
  for (let i = 0; i < map.tiles.length; i++) if (!isSolid(map.tiles[i])) walk += 1;
  assert.ok(walk / map.tiles.length < 0.45, `the chapel filled the map (${(walk / map.tiles.length).toFixed(3)})`);
  assert.ok(walk / map.tiles.length > 0.12, "the chapel needs a nave to walk");

  const north = map.exits.find((gate) => gate.to === "gibbet_fields");
  assert.equal(north.edge, "north");
  assert.ok(north.row <= 2);
  const entrance = map.entrances.north;
  assert.deepEqual(entrance, { col: 50, row: 6 });
  const shrine = map.checkpoint;
  assert.deepEqual({ col: shrine.col, row: shrine.row }, { col: 46, row: 22 });
  assert.equal(isSolid(map.tiles[shrine.row * map.cols + shrine.col]), false);
  assert.equal(blockedCircle(map, shrine.x, shrine.y, 10), false);
  assert.equal(reaches(map, entrance, shrine), true);
  const door = { col: north.col + Math.floor(north.w / 2), row: north.row + Math.floor(north.h / 2) };
  assert.equal(reaches(map, entrance, door), true);
  assert.equal(reaches(map, entrance, map.boss), true);
  for (const spot of map.packSpots) assert.equal(reaches(map, entrance, spot), true, `${spot.col},${spot.row}`);

  for (const spot of map.packSpots) {
    const room = openRadius(map, spot.col, spot.row);
    assert.ok(room >= 3, `pocket ${spot.col},${spot.row} only has radius ${room}`);
  }
  assert.deepEqual(map.boss, { col: 50, row: 79 });
  assert.ok(openRadius(map, map.boss.col, map.boss.row) >= 6, "the knight's arena is cramped");
  assert.equal(isSolid(map.tiles[map.boss.row * map.cols + map.boss.col]), false);

  const covered = new Uint8Array(map.tiles.length);
  const used = new Set();
  for (const prop of map.props) {
    assert.ok(ALLOWED.has(prop.model), prop.model);
    assert.equal(propMeshFits(prop), true, prop.model);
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
  for (const model of ["chapel_face", "chapel_face_glass", "chapel_corner", "chapel_cap", "chapel_pew", "chapel_altar", "chapel_cage", "chapel_noose", "chapel_candelabra", "shrine", "exit_arch"]) {
    assert.equal(used.has(model), true, model);
  }
  assert.equal(map.props.some((prop) => prop.model === "chapel_wall"), false, "freestanding wall strips are gone");
  const capModels = new Set(["chapel_cap", "chapel_cap_b", "chapel_cap_c"]);
  let capTiles = 0;
  let wallTiles = 0;
  for (const prop of map.props) {
    if (!capModels.has(prop.model)) continue;
    for (const block of prop.blocks || []) capTiles += block.w * block.h;
  }
  for (let i = 0; i < map.tiles.length; i++) if (map.tiles[i] === T.WALL) wallTiles += 1;
  assert.ok(capTiles > wallTiles * 0.55, "the gothic stone is one cap, not rows of walls");
  assert.ok(map.props.filter((prop) => prop.model === "chapel_face_glass").length >= 8);
  assert.ok(map.props.filter((prop) => prop.model === "chapel_pew" || prop.model === "chapel_pew_b").length >= 6);
  assert.ok(map.props.filter((prop) => prop.model === "chapel_noose").length >= 4);
  assert.equal(map.props.filter((prop) => prop.model === "chapel_cage").length, 1);
  assert.equal(map.props.filter((prop) => prop.model === "chapel_altar").length, 1);
  const cage = map.props.find((prop) => prop.model === "chapel_cage");
  assert.equal(cage.blocks.length, 0, "the hanging cage does not take floor");
  assert.ok(Math.hypot(cage.x / map.tileSize - map.boss.col, cage.y / map.tileSize - map.boss.row) > 3.5, "the cage stays off the knight");
  assert.ok(map.props.filter((prop) => prop.light === "fire" || prop.light === "lantern").length >= 8);
  assert.ok(map.props.filter((prop) => prop.light === "glass").length >= 4);
  const bossSign = map.props.find((prop) => prop.text && prop.text.includes("Gallows Knight"));
  assert.ok(bossSign, "the arena still names the Gallows Knight");
  const shrineProp = map.props.find((prop) => prop.kind === "shrine");
  assert.ok(shrineProp);
  assert.ok(Math.hypot(shrineProp.x - shrine.x, shrineProp.y - shrine.y) < 1);

  const world = createWorld(defs);
  const zone = world.debug.zone("hanged_chapel");
  const knight = zone.enemies().find((enemy) => enemy.kind === "gallows_knight");
  assert.ok(knight, "the Gallows Knight still waits in the nave");
  const bossCol = Math.floor(knight.x / map.tileSize);
  const bossRow = Math.floor(knight.y / map.tileSize);
  assert.ok(Math.hypot(bossCol - map.boss.col, bossRow - map.boss.row) < 2);
  assert.equal(blockedCircle(map, knight.x, knight.y, 12), false);
  for (const enemy of zone.enemies()) {
    const col = Math.floor(enemy.x / map.tileSize);
    const row = Math.floor(enemy.y / map.tileSize);
    assert.equal(isSolid(map.tiles[row * map.cols + col]), false, enemy.kind);
  }
});
