// Builds one zone map from a data/zones entry.
// Outdoor zones are grass, a road, and packs off the road.
// Dungeons are rooms (or, for the Hanged Chapel, one long hall).
// Gates are bridge tiles. Walking onto one is handled by the server.

import { T, TILE_SIZE } from "../shared/tiles.js";
import { isSolid } from "../shared/tiles.js";
import { mulberry32 } from "../shared/rng.js";
import { buildTown } from "./map.js";

export function buildZoneMap(spec) {
  if (!spec) throw new Error("Missing zone.");
  if (spec.theme === "town" || spec.kind === "town") return buildTown(spec);
  const cols = spec.cols;
  const rows = spec.rows;
  if (!(cols >= 8) || !(rows >= 8)) {
    throw new Error(`Zone "${spec.id}" needs cols and rows.`);
  }
  const rng = mulberry32(spec.seed || 1);
  const built = spec.kind === "dungeon" ? buildDungeon(spec, rng, cols, rows) : buildOutdoor(spec, rng, cols, rows);
  const floor = spec.kind === "dungeon" ? (spec.theme === "mill" ? T.PATH : T.CRYPT) : T.GRASS;
  const origin = firstArrival(built) || { col: Math.floor(cols / 2), row: Math.floor(rows / 2) };
  const goals = [...built.packSpots];
  if (built.boss) goals.push(built.boss);
  for (const spot of Object.values(built.entrances)) goals.push(spot);
  ensurePaths(built.tiles, cols, rows, origin, goals, floor);
  reopenGates(built, floor);
  return built;
}

function buildOutdoor(spec, rng, cols, rows) {
  const tiles = new Array(cols * rows).fill(T.GRASS);
  const set = painter(tiles, cols, rows);
  border(set, cols, rows);

  const gates = (spec.gates || []).map((gate) => placeGate(gate, cols, rows));
  const floor = T.PATH;
  const arrivals = gates.map((gate) => gate.arrival);

  let boss = null;
  if (spec.boss) {
    const forward = gates.find((gate) => gate.forward) || gates[gates.length - 1];
    boss = forward ? stepIn(forward.edge, forward.arrival, 12, cols, rows) : { col: Math.floor(cols / 2), row: Math.floor(rows * 0.7) };
  }

  const stops = [...arrivals];
  if (boss) stops.push(boss);
  for (let i = 0; i < stops.length - 1; i++) carveOrtho(tiles, cols, rows, stops[i], stops[i + 1], floor, 4);
  for (const gate of gates) {
    carveOrtho(tiles, cols, rows, gate.arrival, gate.center, floor, 4);
    fillRect(set, gate.col, gate.row, gate.w, gate.h, T.BRIDGE);
  }

  if (spec.theme === "road") paintRiver(tiles, cols, rows, gates);
  if (spec.theme === "barrow") paintMounds(set, tiles, cols, rows, rng);
  if (spec.theme === "pilgrim") paintRuins(set, tiles, cols, rows, rng);

  if (boss) clearDisk(set, tiles, cols, rows, boss.col, boss.row, 8, T.GRASS);

  const spacing = spec.packs?.spacing || 26;
  const count = spec.packs?.count || 0;
  const blocked = (col, row) => {
    if (col < 6 || row < 6 || col >= cols - 6 || row >= rows - 6) return true;
    const tile = tiles[row * cols + col];
    if (isSolid(tile) || tile === T.PATH || tile === T.BRIDGE) return true;
    if (boss && Math.hypot(col - boss.col, row - boss.row) < 14) return true;
    for (const gate of gates) {
      if (Math.hypot(col - gate.center.col, row - gate.center.row) < 10) return true;
    }
    return false;
  };
  const packSpots = pickSpots(cols, rows, count, spacing, blocked, rng);
  if (count && packSpots.length < count) {
    throw new Error(`Zone "${spec.id}" could only place ${packSpots.length} of ${count} packs.`);
  }
  for (const spot of packSpots) clearDisk(set, tiles, cols, rows, spot.col, spot.row, 3, T.GRASS);
  for (const gate of gates) fillRect(set, gate.col, gate.row, gate.w, gate.h, T.BRIDGE);

  // A guaranteed open patch so a fight has room, and tests can find one.
  fillRect(set, 6, 6, 10, 10, T.GRASS);

  plantTrees(tiles, cols, rows, rng, (col, row) => {
    if (col >= 6 && col < 16 && row >= 6 && row < 16) return true;
    if (boss && Math.hypot(col - boss.col, row - boss.row) < 9) return true;
    if (packSpots.some((spot) => Math.hypot(spot.col - col, spot.row - row) < 4)) return true;
    if (nearTile(tiles, cols, rows, col, row, (tile) => tile === T.PATH || tile === T.BRIDGE, 2)) return true;
    return false;
  });

  if (spec.theme === "graveyard" || spec.theme === "barrow" || spec.theme === "gibbet") {
    scatter(tiles, cols, rows, rng, 160, T.GRASS, T.GRAVE, (col, row) => nearTile(tiles, cols, rows, col, row, (tile) => tile === T.PATH || tile === T.BRIDGE, 1));
  }

  const props = gateProps(spec, gates);
  props.push({
    kind: "sign",
    ...px(gates[0] ? gates[0].arrival : { col: 8, row: 8 }),
    text: spec.blurb || spec.name,
  });
  if (spec.theme === "gallows" || spec.theme === "gibbet") {
    props.push(...along(tiles, cols, rows, T.PATH, spec.theme === "gibbet" ? "gibbet" : "rope", 14));
  }
  if (spec.theme === "pilgrim") {
    props.push(...along(tiles, cols, rows, T.GRASS, "fire", 22).slice(0, 8));
  }
  if (boss) {
    props.push({
      kind: "sign",
      ...px({ col: Math.max(2, boss.col - 8), row: Math.max(2, boss.row - 5) }),
      text: spec.boss === "old_tom"
        ? "Old Tom the Gravedigger.\nHe swings a shovel in a wide arc\nand digs the dead back up.\nKill the risen ones first."
        : "The keeper of this place waits ahead.",
    });
  }

  return finish(spec, cols, rows, tiles, gates, props, boss, packSpots);
}

function buildDungeon(spec, rng, cols, rows) {
  const floor = spec.theme === "mill" ? T.PATH : T.CRYPT;
  const tiles = new Array(cols * rows).fill(T.WALL);
  const set = painter(tiles, cols, rows);
  if (spec.theme === "chapel") return buildChapel(spec, tiles, set, cols, rows, floor);
  return buildRoomGrid(spec, rng, tiles, set, cols, rows, floor);
}

function buildRoomGrid(spec, rng, tiles, set, cols, rows, floor) {
  const grid = 4;
  const cell = Math.floor(cols / grid);
  const centers = [];
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      const x = gx * cell + 3;
      const y = gy * cell + 3;
      const w = cell - 8;
      const h = cell - 8;
      fillRect(set, x, y, w, h, floor);
      const center = { col: x + Math.floor(w / 2), row: y + Math.floor(h / 2), gx, gy };
      centers.push(center);
    }
  }
  for (const room of centers) {
    const east = centers.find((other) => other.gx === room.gx + 1 && other.gy === room.gy);
    const south = centers.find((other) => other.gx === room.gx && other.gy === room.gy + 1);
    if (east) carveOrtho(tiles, cols, rows, room, east, floor, 3);
    if (south) carveOrtho(tiles, cols, rows, room, south, floor, 3);
  }

  if (spec.theme === "mill") {
    for (let row = 1; row < rows - 1; row++) {
      for (let col = 1; col < cols - 1; col++) {
        if (tiles[row * cols + col] === T.WALL && rng() < 0.55) tiles[row * cols + col] = T.WATER;
      }
    }
  }

  const gates = (spec.gates || []).map((gate) => placeGate(gate, cols, rows));
  const start = centers[0];
  const bossRoom = centers[centers.length - 1];
  let boss = null;
  if (spec.boss) {
    boss = { col: bossRoom.col, row: bossRoom.row };
    clearDisk(set, tiles, cols, rows, boss.col, boss.row, 6, floor);
    if (spec.theme === "crypt") {
      set(boss.col - 4, boss.row - 3, T.WALL);
      set(boss.col + 4, boss.row - 3, T.WALL);
      set(boss.col - 4, boss.row + 3, T.WALL);
      set(boss.col + 4, boss.row + 3, T.WALL);
    }
  }
  for (const gate of gates) {
    const target = gate.forward && boss ? boss : start;
    carveOrtho(tiles, cols, rows, gate.center, target, floor, 3);
    fillRect(set, gate.col, gate.row, gate.w, gate.h, T.BRIDGE);
  }

  const skip = new Set(["0,0", "3,3", "1,0", "0,1"]);
  let packSpots = centers
    .filter((room) => !skip.has(`${room.gx},${room.gy}`))
    .map((room) => ({ col: room.col, row: room.row }));
  const count = spec.packs?.count || packSpots.length;
  packSpots = packSpots.slice(0, count);
  if (packSpots.length < count) {
    throw new Error(`Zone "${spec.id}" could only place ${packSpots.length} of ${count} packs.`);
  }

  if (spec.theme === "crypt") {
    for (const room of centers) {
      if (rng() < 0.7 && tiles[room.row * cols + room.col] === floor) {
        const graveCol = room.col + 5;
        const graveRow = room.row - 4;
        if (graveCol > 1 && graveCol < cols - 1 && tiles[graveRow * cols + graveCol] === floor) {
          tiles[graveRow * cols + graveCol] = T.GRAVE;
        }
      }
    }
  }

  const props = gateProps(spec, gates);
  props.push({ kind: "sign", ...px(start), text: spec.blurb || spec.name });
  for (const room of centers) {
    if (props.length > 40) break;
    props.push({ kind: "torch", ...px({ col: room.col - 5, row: room.row - 5 }) });
  }
  if (spec.theme === "mill") {
    props.push({ kind: "sign", ...px(boss || bossRoom), text: "The wheel room.\nThe drowned still work." });
  }
  if (boss && spec.boss === "crypt_warden") {
    props.push({
      kind: "sign",
      ...px({ col: boss.col, row: boss.row - 6 }),
      text: "Crypt of the Warden.\nDodge the red circle. Pillars block the bolts.",
    });
  }

  border(set, cols, rows);
  for (const gate of gates) fillRect(set, gate.col, gate.row, gate.w, gate.h, T.BRIDGE);

  return finish(spec, cols, rows, tiles, gates, props, boss, packSpots);
}

function buildChapel(spec, tiles, set, cols, rows, floor) {
  const hallLeft = 42;
  const hallRight = 58;
  fillRect(set, hallLeft, 4, hallRight - hallLeft, 92, floor);

  const rooms = [];
  for (const side of [0, 1]) {
    for (const column of [0, 1]) {
      for (const row of [0, 1, 2]) {
        const x = side === 0 ? 4 + column * 18 : 64 + column * 18;
        const y = 8 + row * 26;
        fillRect(set, x, y, 16, 18, floor);
        const center = { col: x + 8, row: y + 9 };
        rooms.push(center);
        const hallCol = side === 0 ? hallLeft + 2 : hallRight - 2;
        carveOrtho(tiles, cols, rows, center, { col: hallCol, row: center.row }, floor, 3);
      }
    }
  }

  const boss = { col: 50, row: 88 };
  clearDisk(set, tiles, cols, rows, boss.col, boss.row, 8, floor);
  fillRect(set, 36, 78, 28, 16, floor);

  const gates = (spec.gates || []).map((gate) => placeGate(gate, cols, rows));
  for (const gate of gates) {
    carveOrtho(tiles, cols, rows, gate.center, { col: 50, row: 8 }, floor, 4);
    fillRect(set, gate.col, gate.row, gate.w, gate.h, T.BRIDGE);
  }

  const count = spec.packs?.count || rooms.length;
  const packSpots = rooms.slice(0, count).map((room) => ({ col: room.col, row: room.row }));
  if (packSpots.length < count) {
    throw new Error(`Zone "${spec.id}" could only place ${packSpots.length} of ${count} packs.`);
  }

  const props = gateProps(spec, gates);
  props.push({
    kind: "sign",
    ...px({ col: 50, row: 10 }),
    text: spec.blurb || "Hanged Chapel.",
  });
  for (let row = 16; row < 76; row += 8) {
    props.push({ kind: "rope", ...px({ col: 46, row }) });
    props.push({ kind: "rope", ...px({ col: 54, row }) });
  }
  props.push({ kind: "gibbet", ...px({ col: 40, row: 84 }) });
  props.push({ kind: "gibbet", ...px({ col: 60, row: 84 }) });
  props.push({ kind: "gibbet", ...px({ col: 44, row: 92 }) });
  props.push({ kind: "gibbet", ...px({ col: 56, row: 92 }) });
  props.push({
    kind: "sign",
    ...px({ col: 50, row: 78 }),
    text: "The Gallows Knight.\nCircles mark falling cages.\nA line on the floor is the noose. Step off it.",
  });
  for (const room of rooms) props.push({ kind: "torch", ...px({ col: room.col, row: room.row - 6 }) });

  border(set, cols, rows);
  for (const gate of gates) fillRect(set, gate.col, gate.row, gate.w, gate.h, T.BRIDGE);
  return finish(spec, cols, rows, tiles, gates, props, boss, packSpots);
}

function finish(spec, cols, rows, tiles, gates, props, boss, packSpots) {
  const entrances = {};
  const exits = [];
  for (const gate of gates) {
    entrances[gate.id] = { col: gate.arrival.col, row: gate.arrival.row };
    exits.push({
      id: gate.id,
      edge: gate.edge,
      col: gate.col,
      row: gate.row,
      w: gate.w,
      h: gate.h,
      to: gate.to,
      entrance: gate.entrance,
    });
  }
  const spawnSpot = gates[0] ? gates[0].arrival : { col: Math.floor(cols / 2), row: Math.floor(rows / 2) };
  return {
    cols,
    rows,
    tileSize: TILE_SIZE,
    tiles,
    spawn: px(spawnSpot),
    npcs: [],
    props,
    exits,
    entrances,
    boss: boss ? { col: boss.col, row: boss.row } : null,
    packSpots,
  };
}

function placeGate(gate, cols, rows) {
  const edge = gate.edge || "north";
  let rect;
  if (edge === "north") rect = { col: Math.floor(cols / 2) - 3, row: 1, w: 6, h: 2 };
  else if (edge === "south") rect = { col: Math.floor(cols / 2) - 3, row: rows - 3, w: 6, h: 2 };
  else if (edge === "west") rect = { col: 1, row: Math.floor(rows / 2) - 3, w: 2, h: 6 };
  else rect = { col: cols - 3, row: Math.floor(rows / 2) - 3, w: 2, h: 6 };
  const center = {
    col: rect.col + Math.floor(rect.w / 2),
    row: rect.row + Math.floor(rect.h / 2),
  };
  let arrival;
  if (edge === "north") arrival = { col: center.col, row: rect.row + rect.h + 3 };
  else if (edge === "south") arrival = { col: center.col, row: rect.row - 4 };
  else if (edge === "west") arrival = { col: rect.col + rect.w + 3, row: center.row };
  else arrival = { col: rect.col - 4, row: center.row };
  arrival.col = clamp(arrival.col, 2, cols - 3);
  arrival.row = clamp(arrival.row, 2, rows - 3);
  return { ...gate, ...rect, edge, center, arrival };
}

function stepIn(edge, spot, dist, cols, rows) {
  let col = spot.col;
  let row = spot.row;
  if (edge === "north") row += dist;
  else if (edge === "south") row -= dist;
  else if (edge === "west") col += dist;
  else col -= dist;
  return { col: clamp(col, 8, cols - 9), row: clamp(row, 8, rows - 9) };
}

function painter(tiles, cols, rows) {
  return (col, row, tile) => {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return;
    tiles[row * cols + col] = tile;
  };
}

function fillRect(set, col, row, w, h, tile) {
  for (let y = row; y < row + h; y++) {
    for (let x = col; x < col + w; x++) set(x, y, tile);
  }
}

function border(set, cols, rows) {
  for (let col = 0; col < cols; col++) {
    set(col, 0, T.WALL);
    set(col, rows - 1, T.WALL);
  }
  for (let row = 0; row < rows; row++) {
    set(0, row, T.WALL);
    set(cols - 1, row, T.WALL);
  }
}

function carveOrtho(tiles, cols, rows, a, b, floor, width) {
  const half = Math.floor(width / 2);
  const paint = (c, r) => {
    if (c <= 0 || r <= 0 || c >= cols - 1 || r >= rows - 1) return;
    tiles[r * cols + c] = floor;
  };
  let col = a.col;
  let row = a.row;
  const stepCol = Math.sign(b.col - col);
  while (col !== b.col) {
    for (let o = -half; o <= half; o++) paint(col, row + o);
    col += stepCol || 0;
    if (!stepCol) break;
  }
  const stepRow = Math.sign(b.row - row);
  while (row !== b.row) {
    for (let o = -half; o <= half; o++) paint(col + o, row);
    row += stepRow || 0;
    if (!stepRow) break;
  }
  for (let oy = -half; oy <= half; oy++) {
    for (let ox = -half; ox <= half; ox++) paint(col + ox, row + oy);
  }
}

function clearDisk(set, tiles, cols, rows, col, row, radius, tile) {
  for (let y = row - radius; y <= row + radius; y++) {
    for (let x = col - radius; x <= col + radius; x++) {
      if (x <= 0 || y <= 0 || x >= cols - 1 || y >= rows - 1) continue;
      if (Math.hypot(x - col, y - row) <= radius) set(x, y, tile);
    }
  }
  void tiles;
}

function paintRiver(tiles, cols, rows, gates) {
  const band = Math.floor(rows * 0.48);
  for (let col = 1; col < cols - 1; col++) {
    for (let row = band; row < band + 5; row++) {
      const tile = tiles[row * cols + col];
      if (tile === T.PATH) tiles[row * cols + col] = T.BRIDGE;
      else if (tile !== T.WALL) tiles[row * cols + col] = T.WATER;
    }
  }
  for (const gate of gates) {
    for (let row = gate.row; row < gate.row + gate.h; row++) {
      for (let col = gate.col; col < gate.col + gate.w; col++) {
        if (row > 0 && col > 0 && row < rows - 1 && col < cols - 1) tiles[row * cols + col] = T.BRIDGE;
      }
    }
  }
}

function paintMounds(set, tiles, cols, rows, rng) {
  for (let n = 0; n < 7; n++) {
    const cx = 18 + Math.floor(rng() * (cols - 36));
    const cy = 18 + Math.floor(rng() * (rows - 36));
    if (nearTile(tiles, cols, rows, cx, cy, (tile) => tile === T.PATH || tile === T.BRIDGE, 6)) continue;
    for (let y = cy - 4; y <= cy + 4; y++) {
      for (let x = cx - 4; x <= cx + 4; x++) {
        const dist = Math.hypot(x - cx, y - cy);
        if (dist >= 3 && dist <= 4.2 && !(y > cy && Math.abs(x - cx) <= 1)) set(x, y, T.WALL);
      }
    }
  }
}

function paintRuins(set, tiles, cols, rows, rng) {
  for (let n = 0; n < 8; n++) {
    const x = 14 + Math.floor(rng() * (cols - 40));
    const y = 14 + Math.floor(rng() * (rows - 40));
    if (nearTile(tiles, cols, rows, x, y, (tile) => tile === T.PATH || tile === T.BRIDGE, 4)) continue;
    fillRect(set, x, y, 10, 8, T.WALL);
    fillRect(set, x + 1, y + 1, 8, 6, T.GRASS);
    set(x + 4, y + 7, T.GRASS);
    set(x + 5, y + 7, T.GRASS);
  }
}

function plantTrees(tiles, cols, rows, rng, skip) {
  const tries = Math.floor(cols * 1.6);
  for (let n = 0; n < tries; n++) {
    const col = 2 + Math.floor(rng() * (cols - 4));
    const row = 2 + Math.floor(rng() * (rows - 4));
    if (tiles[row * cols + col] !== T.GRASS) continue;
    if (skip(col, row)) continue;
    tiles[row * cols + col] = T.TREE;
  }
}

function scatter(tiles, cols, rows, rng, count, from, to, skip) {
  let placed = 0;
  for (let n = 0; n < count * 4 && placed < count; n++) {
    const col = 2 + Math.floor(rng() * (cols - 4));
    const row = 2 + Math.floor(rng() * (rows - 4));
    if (tiles[row * cols + col] !== from) continue;
    if (skip(col, row)) continue;
    tiles[row * cols + col] = to;
    placed += 1;
  }
}

function nearTile(tiles, cols, rows, col, row, pred, radius) {
  for (let y = row - radius; y <= row + radius; y++) {
    for (let x = col - radius; x <= col + radius; x++) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      if (pred(tiles[y * cols + x])) return true;
    }
  }
  return false;
}

function pickSpots(cols, rows, count, spacing, blocked, rng) {
  const cells = [];
  for (let row = 6; row < rows - 6; row += 2) {
    for (let col = 6; col < cols - 6; col += 2) {
      if (!blocked(col, row)) cells.push({ col, row });
    }
  }
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const swap = cells[i];
    cells[i] = cells[j];
    cells[j] = swap;
  }
  let gap = spacing;
  let spots = [];
  while (gap >= 18) {
    spots = [];
    for (const cell of cells) {
      if (spots.length >= count) break;
      if (spots.some((spot) => Math.hypot(spot.col - cell.col, spot.row - cell.row) < gap)) continue;
      spots.push(cell);
    }
    if (spots.length >= count) return spots;
    gap -= 2;
  }
  return spots;
}

function gateProps(spec, gates) {
  return gates.map((gate) => ({
    kind: "exit",
    ...px(gate.center),
    to: gate.to,
    name: gate.to,
    text: spec.name,
  }));
}

function along(tiles, cols, rows, tile, kind, step) {
  const props = [];
  let n = 0;
  for (let row = 2; row < rows - 2; row++) {
    for (let col = 2; col < cols - 2; col++) {
      if (tiles[row * cols + col] !== tile) continue;
      n += 1;
      if (n % step !== 0) continue;
      props.push({ kind, ...px({ col, row }) });
      if (props.length >= 28) return props;
    }
  }
  return props;
}

function reopenGates(built, floor) {
  const { tiles, cols, rows, exits, entrances } = built;
  for (const ex of exits || []) {
    const arrival = entrances[ex.id];
    const center = {
      col: ex.col + Math.floor(ex.w / 2),
      row: ex.row + Math.floor(ex.h / 2),
    };
    if (arrival) carveOrtho(tiles, cols, rows, arrival, center, T.BRIDGE, 3);
    for (let row = ex.row; row < ex.row + ex.h; row++) {
      for (let col = ex.col; col < ex.col + ex.w; col++) {
        if (col <= 0 || row <= 0 || col >= cols - 1 || row >= rows - 1) continue;
        tiles[row * cols + col] = T.BRIDGE;
      }
    }
    if (!arrival) continue;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const col = arrival.col + dx;
        const row = arrival.row + dy;
        if (col <= 0 || row <= 0 || col >= cols - 1 || row >= rows - 1) continue;
        const inside = col >= ex.col && col < ex.col + ex.w && row >= ex.row && row < ex.row + ex.h;
        if (inside) continue;
        if (isSolid(tiles[row * cols + col])) tiles[row * cols + col] = floor;
      }
    }
  }
}

function ensurePaths(tiles, cols, rows, origin, goals, floor) {
  for (const goal of goals) {
    if (!goal) continue;
    if (walkable(tiles, cols, origin.col, origin.row) && reaches(tiles, cols, rows, origin, goal)) continue;
    carveOrtho(tiles, cols, rows, origin, goal, floor, 2);
  }
}

function walkable(tiles, cols, col, row) {
  const tile = tiles[row * cols + col];
  return tile != null && !isSolid(tile);
}

function reaches(tiles, cols, rows, from, to) {
  const start = from.row * cols + from.col;
  const goal = to.row * cols + to.col;
  if (start === goal) return walkable(tiles, cols, from.col, from.row);
  const seen = new Uint8Array(tiles.length);
  const queue = [start];
  seen[start] = 1;
  let head = 0;
  while (head < queue.length) {
    const index = queue[head++];
    if (index === goal) return true;
    const col = index % cols;
    const row = (index / cols) | 0;
    const nexts = [
      [col + 1, row],
      [col - 1, row],
      [col, row + 1],
      [col, row - 1],
    ];
    for (const [nc, nr] of nexts) {
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const next = nr * cols + nc;
      if (seen[next] || isSolid(tiles[next])) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return false;
}

function firstArrival(built) {
  const values = Object.values(built.entrances || {});
  return values[0] || null;
}

function px(spot) {
  return {
    x: (spot.col + 0.5) * TILE_SIZE,
    y: (spot.row + 0.5) * TILE_SIZE,
  };
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}
