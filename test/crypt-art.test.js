import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { isSolid, T } from "../shared/tiles.js";
import { blockedCircle } from "../shared/move.js";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";
import { auditReachability, buildZoneMap } from "../server/zoneMap.js";
import { CRYPT_MODELS, propMeshFits } from "../server/crypt.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWED = new Set(CRYPT_MODELS);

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

test("the crypt is a carved catacomb with an open round hall", () => {
  const defs = loadDefs(root);
  const spec = defs.zones.find((zone) => zone.id === "crypt");
  const map = buildZoneMap(spec);
  const again = buildZoneMap(spec);
  assert.deepEqual(again.tiles, map.tiles);
  assert.equal(map.art, "crypt");
  assert.equal(map.cols, 100);
  assert.equal(map.rows, 100);
  assert.deepEqual(auditReachability(map), []);
  assert.equal(map.packSpots.length, 12);

  let walk = 0;
  for (let i = 0; i < map.tiles.length; i++) if (!isSolid(map.tiles[i])) walk += 1;
  assert.ok(walk / map.tiles.length < 0.45, `the crypt filled the map (${(walk / map.tiles.length).toFixed(3)})`);
  assert.ok(walk / map.tiles.length > 0.18, "the crypt needs rooms to walk");

  const west = map.exits.find((gate) => gate.to === "north_road");
  const east = map.exits.find((gate) => gate.to === "barrow_downs");
  assert.equal(west.edge, "west");
  assert.ok(west.col <= 2);
  assert.equal(east.edge, "east");
  assert.ok(east.col >= map.cols - 4);

  const entrance = map.entrances.west;
  const shrine = map.checkpoint;
  assert.ok(Math.hypot(shrine.col - entrance.col, shrine.row - entrance.row) < 18, "shrine sits in the entrance chamber");
  assert.equal(isSolid(map.tiles[shrine.row * map.cols + shrine.col]), false);
  assert.equal(blockedCircle(map, shrine.x, shrine.y, 10), false);
  assert.equal(reaches(map, entrance, shrine), true);
  const barrowDoor = { col: east.col + Math.floor(east.w / 2), row: east.row + Math.floor(east.h / 2) };
  assert.equal(reaches(map, entrance, barrowDoor), true);
  assert.equal(reaches(map, entrance, map.boss), true);
  for (const spot of map.packSpots) assert.equal(reaches(map, entrance, spot), true, `${spot.col},${spot.row}`);

  for (const spot of map.packSpots) {
    const room = openRadius(map, spot.col, spot.row);
    assert.ok(room >= 6, `pocket ${spot.col},${spot.row} only has radius ${room}`);
  }
  assert.ok(openRadius(map, map.boss.col, map.boss.row) >= 8, "the burial hall center is blocked");
  const sorted = [...map.packSpots].sort(
    (a, b) => Math.hypot(a.col - entrance.col, a.row - entrance.row) - Math.hypot(b.col - entrance.col, b.row - entrance.row),
  );
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const dist = Math.hypot(sorted[i].col - sorted[j].col, sorted[i].row - sorted[j].row);
      assert.ok(dist >= 14, `pockets overlap (${dist.toFixed(1)})`);
    }
  }

  let ring = 0;
  for (let i = 0; i < map.tiles.length; i++) if (map.tiles[i] === T.PATH) ring += 1;
  assert.ok(ring > 40, "the burial hall has a stone ring");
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
  for (const model of ["crypt_face", "crypt_corner", "crypt_cap", "crypt_pillar", "sarcophagus", "bone_niche", "crypt_brazier", "rubble_edge", "shrine", "exit_arch"]) {
    assert.equal(used.has(model), true, model);
  }
  assert.equal(map.props.some((prop) => prop.model === "crypt_wall"), false, "freestanding wall strips are gone");
  assert.ok(map.props.filter((prop) => prop.model === "crypt_sconce").length >= 6, "wall sconces light the corridors");
  const capModels = new Set(["crypt_cap", "crypt_cap_b", "crypt_cap_c"]);
  let capTiles = 0;
  let wallTiles = 0;
  for (const prop of map.props) {
    if (!capModels.has(prop.model)) continue;
    for (const block of prop.blocks || []) capTiles += block.w * block.h;
  }
  for (let i = 0; i < map.tiles.length; i++) if (map.tiles[i] === T.WALL) wallTiles += 1;
  assert.ok(capTiles > wallTiles * 0.55, "the solid rock is one cap, not rows of walls");
  assert.ok(map.props.filter((prop) => prop.model === "sarcophagus").length >= 6);
  assert.ok(map.props.filter((prop) => prop.model === "bone_niche").length >= 6);
  assert.ok(map.props.filter((prop) => prop.model === "crypt_brazier").length >= 8);
  assert.ok(map.props.filter((prop) => prop.light === "fire").length >= 8);
  const bossSign = map.props.find((prop) => prop.text && prop.text.includes("red circle"));
  assert.ok(bossSign, "the hall still tells you to dodge the red circle");

  const world = createWorld(defs);
  const zone = world.debug.zone("crypt");
  const warden = zone.enemies().find((enemy) => enemy.kind === "crypt_warden");
  assert.ok(warden, "the Crypt Warden still waits in the hall");
  const bossCol = Math.floor(warden.x / map.tileSize);
  const bossRow = Math.floor(warden.y / map.tileSize);
  assert.ok(Math.hypot(bossCol - map.boss.col, bossRow - map.boss.row) < 2);
  assert.equal(blockedCircle(map, warden.x, warden.y, 12), false);

  const ranked = [...zone.plan.packs].sort(
    (a, b) =>
      Math.hypot(a.anchor.tileX - entrance.col, a.anchor.tileY - entrance.row) -
      Math.hypot(b.anchor.tileX - entrance.col, b.anchor.tileY - entrance.row),
  );
  assert.equal(ranked[0].type, "plain");
  for (const pack of ranked.slice(0, 4)) assert.equal(pack.type, "plain");
  for (const rare of ranked.filter((pack) => pack.type === "rare")) {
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

test("crypt ground and walls use 2K photo flagstone and masonry maps", () => {
  for (const name of [
    "crypt_flag_albedo.jpg",
    "crypt_flag_normal.jpg",
    "crypt_mortar_albedo.jpg",
    "crypt_mortar_normal.jpg",
    "crypt_wall_albedo.jpg",
    "crypt_wall_normal.jpg",
    "crypt_moss_albedo.jpg",
    "crypt_moss_normal.jpg",
    "crypt_flag_height.png",
    "crypt_wall_height.png",
  ]) {
    const file = path.join(root, "client/textures", name);
    assert.equal(existsSync(file), true, name);
    assert.ok(readFileSync(file).length > 80000, name);
  }
});
