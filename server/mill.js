// The Drowned Mill is a ruined timber dungeon, not a grid of square pools.
// Rooms and corridors stay where the fights are. The east hall holds a
// collapsed wheel in a dried riverbed. Every solid tile is a real stone or
// timber piece, so the picture and the collision match. The bed is paint on
// the floor, and every walkable tile stays at ground level.
//
// Model bounds are metres from the glb files. 1 metre = 21 world units.
// One tile is 32 units. Pieces are scaled so the mesh stays on its tiles.
// Lanterns, sacks, the shrine, and signs stand on open floor and do not block a step.

import { T, TILE_SIZE, isSolid } from "../shared/tiles.js";

const M = 21;

export const MILL_MODELS = [
  "mill_face",
  "mill_face_b",
  "mill_face_moss",
  "mill_corner",
  "mill_cap",
  "mill_cap_b",
  "mill_cap_c",
  "mill_post",
  "mill_gear",
  "mill_sack",
  "mill_beam",
  "mill_wheel_broken",
  "rock_a",
  "rock_b",
  "rock_c",
  "tree_dead",
  "tree_pine",
  "barrel",
  "crate",
  "lantern_post",
  "torch_post",
  "shrine",
  "signpost",
  "exit_arch",
];

const BOUNDS = {
  barrel: { minX: -0.47, maxX: 0.5, minZ: -0.47, maxZ: 0.45 },
  crate: { minX: -0.55, maxX: 0.55, minZ: -0.55, maxZ: 0.55 },
  log: { minX: -1.94, maxX: 1.86, minZ: -1.0, maxZ: 0.72 },
  mill_post: { minX: -0.19, maxX: 0.22, minZ: -0.16, maxZ: 0.22 },
  mill_sack: { minX: -0.36, maxX: 0.36, minZ: -0.25, maxZ: 0.27 },
  mill_beam: { minX: -1.08, maxX: 1.08, minZ: -0.14, maxZ: 0.19 },
  mill_gear: { minX: -0.92, maxX: 0.92, minZ: -0.92, maxZ: 0.92 },
};

const ROOMS = [
  { id: "S", col: 20, row: 50, rx: 8.4, ry: 7.4, pack: false },
  { id: "D", col: 16, row: 22, rx: 7.2, ry: 6.6, pack: true },
  { id: "C", col: 34, row: 34, rx: 7.6, ry: 7.0, pack: true },
  { id: "E", col: 52, row: 20, rx: 7.2, ry: 6.6, pack: true },
  { id: "H", col: 70, row: 26, rx: 7.2, ry: 6.6, pack: true },
  { id: "J", col: 86, row: 16, rx: 6.8, ry: 6.3, pack: true },
  { id: "F", col: 48, row: 46, rx: 7.6, ry: 7.0, pack: true },
  { id: "A", col: 30, row: 66, rx: 7.4, ry: 6.8, pack: true },
  { id: "B", col: 14, row: 84, rx: 6.8, ry: 6.4, pack: true },
  { id: "G", col: 48, row: 74, rx: 7.2, ry: 6.8, pack: true },
  { id: "I", col: 68, row: 54, rx: 7.4, ry: 6.8, pack: true },
  { id: "K", col: 66, row: 80, rx: 7.2, ry: 6.6, pack: true },
  { id: "L", col: 86, row: 78, rx: 6.8, ry: 6.4, pack: true },
  { id: "WHEEL", col: 80, row: 46, rx: 11.0, ry: 9.6, pack: false, hall: true },
];

const LINKS = [
  ["S", "C"],
  ["S", "A"],
  ["S", "F"],
  ["C", "D"],
  ["C", "F"],
  ["F", "E"],
  ["E", "H"],
  ["H", "J"],
  ["F", "I"],
  ["F", "G"],
  ["A", "G"],
  ["A", "B"],
  ["G", "K"],
  ["K", "L"],
  ["I", "WHEEL"],
  ["I", "K"],
];

const WHEEL = { col: 77, row: 43 };
const WHEEL_RX = 4.55 * M;
const WHEEL_RZ = 3.85 * M;

function hash(col, row) {
  return (Math.imul(col | 0, 374761393) ^ Math.imul(row | 0, 668265263)) >>> 0;
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

export function propMeshFits(prop) {
  if (prop.overhang || !prop.blocks || !prop.blocks.length) return true;
  const b = BOUNDS[prop.model];
  if (!b) return false;
  const scale = M * (prop.scale || 1);
  const yaw = prop.yaw || 0;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const corners = [
    [b.minX, b.minZ],
    [b.minX, b.maxZ],
    [b.maxX, b.minZ],
    [b.maxX, b.maxZ],
  ];
  for (const [mx, mz] of corners) {
    const ox = mx * scale;
    const oz = mz * scale;
    const wx = prop.x + ox * cos + oz * sin;
    const wy = prop.y - ox * sin + oz * cos;
    const inside = prop.blocks.some((block) => {
      const x0 = block.col * TILE_SIZE - 0.75;
      const z0 = block.row * TILE_SIZE - 0.75;
      const x1 = (block.col + block.w) * TILE_SIZE + 0.75;
      const z1 = (block.row + block.h) * TILE_SIZE + 0.75;
      return wx >= x0 && wx <= x1 && wy >= z0 && wy <= z1;
    });
    if (!inside) return false;
  }
  return true;
}

function roomHas(room, col, row) {
  const dx = (col + 0.5 - room.col) / room.rx;
  const dy = (row + 0.5 - room.row) / room.ry;
  const ang = Math.atan2(dy * room.ry, dx * room.rx);
  const wobble =
    1 +
    0.05 * Math.sin(ang * 3 + room.col * 0.13) +
    0.032 * Math.sin(ang * 5 + room.row * 0.09) +
    0.018 * Math.sin(ang * 2.1 + 0.7);
  return dx * dx + dy * dy <= wobble * wobble;
}

export function buildMill(spec) {
  const cols = spec.cols;
  const rows = spec.rows;
  if (!(cols >= 8) || !(rows >= 8)) throw new Error(`Zone "${spec.id}" needs cols and rows.`);
  const tiles = new Array(cols * rows).fill(T.WALL);
  const taken = new Uint8Array(cols * rows);
  const props = [];
  const byId = Object.fromEntries(ROOMS.map((room) => [room.id, room]));
  const packs = ROOMS.filter((room) => room.pack);
  const hall = byId.WHEEL;
  if (packs.length !== (spec.packs?.count || 12)) {
    throw new Error(`Mill layout has ${packs.length} pack rooms and the data asks for ${spec.packs?.count}.`);
  }
  for (let i = 0; i < packs.length; i++) {
    for (let j = i + 1; j < packs.length; j++) {
      const dist = Math.hypot(packs[i].col - packs[j].col, packs[i].row - packs[j].row);
      if (dist < 15) throw new Error(`Mill packs ${packs[i].id} and ${packs[j].id} are only ${dist.toFixed(1)} apart.`);
    }
  }

  const idx = (col, row) => row * cols + col;
  const at = (col, row) => {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return null;
    return tiles[idx(col, row)];
  };

  function disk(cx, cy, rad, tile) {
    const r = Math.ceil(rad + 1);
    for (let y = Math.floor(cy) - r; y <= Math.floor(cy) + r; y++) {
      for (let x = Math.floor(cx) - r; x <= Math.floor(cx) + r; x++) {
        if (x < 2 || y < 2 || x >= cols - 2 || y >= rows - 2) continue;
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= rad * rad) tiles[idx(x, y)] = tile;
      }
    }
  }

  function carveLink(a, b, width, tile) {
    const dx = b.col - a.col;
    const dy = b.row - a.row;
    const len = Math.hypot(dx, dy) || 1;
    const steps = Math.max(1, Math.ceil(len * 2));
    const px = -dy / len;
    const py = dx / len;
    const amp = 1.55 + (hash(Math.round(a.col), Math.round(b.row)) % 5) * 0.18;
    const phase = (hash(Math.round(b.col), Math.round(a.row)) % 100) / 18;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const bow = Math.sin(t * Math.PI) * amp * Math.sin(phase + t * 2.2);
      const cx = a.col + dx * t + px * bow;
      const cy = a.row + dy * t + py * bow;
      const span = width + 0.18 * Math.sin(t * 5.5 + phase);
      disk(cx, cy, span, tile);
    }
  }

  for (let row = 2; row < rows - 2; row++) {
    for (let col = 2; col < cols - 2; col++) {
      if (!ROOMS.some((room) => roomHas(room, col, row))) continue;
      const room = ROOMS.find((entry) => roomHas(entry, col, row));
      tiles[idx(col, row)] = T.CRYPT;
    }
  }
  for (const link of LINKS) {
    carveLink(byId[link[0]], byId[link[1]], 2.25, T.CRYPT);
    carveLink(byId[link[0]], byId[link[1]], 1.05, T.PATH);
  }

  const gates = (spec.gates || []).map((gate) => {
    const edge = gate.edge || "west";
    const wide = 6;
    const rect = edge === "west" ? { col: 1, row: 47, w: 2, h: wide } : { col: cols - 3, row: 47, w: 2, h: wide };
    const center = { col: rect.col + Math.floor(rect.w / 2), row: rect.row + Math.floor(rect.h / 2) };
    const arrival = edge === "west" ? { col: rect.col + rect.w + 3, row: center.row } : { col: rect.col - 4, row: center.row };
    return { ...gate, ...rect, edge, center, arrival };
  });
  const entry = gates.find((gate) => gate.edge === "west") || gates[0];
  const exit = gates.find((gate) => gate.edge === "east") || gates[gates.length - 1];

  carveLink(entry.arrival, byId.S, 2.2, T.CRYPT);
  carveLink(entry.arrival, byId.S, 1.15, T.PATH);
  carveLink(hall, exit.arrival, 2.15, T.CRYPT);
  carveLink({ col: 80, row: 52 }, exit.arrival, 1.15, T.PATH);
  carveLink(hall, { col: 80, row: 52 }, 1.05, T.PATH);

  for (const room of packs) disk(room.col, room.row, 6.55, T.CRYPT);
  disk(byId.S.col, byId.S.row, 5.4, T.CRYPT);
  carveLink(entry.arrival, byId.S, 1.05, T.PATH);

  function sealEdge() {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (col <= 1 || row <= 1 || col >= cols - 2 || row >= rows - 2) tiles[idx(col, row)] = T.WALL;
      }
    }
    for (const gate of gates) {
      for (let y = 0; y < gate.h; y++) {
        for (let x = 0; x < gate.w; x++) tiles[idx(gate.col + x, gate.row + y)] = T.BRIDGE;
      }
    }
  }
  sealEdge();

  function walkable(col, row) {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return false;
    return !isSolid(tiles[idx(col, row)]);
  }
  function flood(origin) {
    const seen = new Uint8Array(tiles.length);
    if (!walkable(origin.col, origin.row)) return seen;
    const queue = [idx(origin.col, origin.row)];
    seen[queue[0]] = 1;
    for (let head = 0; head < queue.length; head++) {
      const index = queue[head];
      const col = index % cols;
      const row = (index / cols) | 0;
      for (const [nc, nr] of [
        [col + 1, row],
        [col - 1, row],
        [col, row + 1],
        [col, row - 1],
      ]) {
        if (!walkable(nc, nr)) continue;
        const next = idx(nc, nr);
        if (seen[next]) continue;
        seen[next] = 1;
        queue.push(next);
      }
    }
    return seen;
  }

  function dig(ax, ay, bx, by, tile) {
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = ax + (bx - ax) * t;
      const cy = ay + (by - ay) * t;
      for (let y = Math.floor(cy - 2.2); y <= Math.ceil(cy + 2.2); y++) {
        for (let x = Math.floor(cx - 2.2); x <= Math.ceil(cx + 2.2); x++) {
          if (x < 1 || y < 1 || x >= cols - 1 || y >= rows - 1) continue;
          const dx = x + 0.5 - cx;
          const dy = y + 0.5 - cy;
          if (dx * dx + dy * dy > 2.05 * 2.05) continue;
          const onBorder = x <= 1 || y <= 1 || x >= cols - 2 || y >= rows - 2;
          const onGate = gates.some((gate) => x >= gate.col && x < gate.col + gate.w && y >= gate.row && y < gate.row + gate.h);
          if (onBorder && !onGate) continue;
          const plank = dx * dx + dy * dy < 0.95 * 0.95;
          tiles[idx(x, y)] = onGate ? T.BRIDGE : plank ? T.PATH : tile;
        }
      }
    }
  }
  for (const gate of gates) dig(gate.center.col, gate.center.row, gate.arrival.col, gate.arrival.row, T.CRYPT);
  sealEdge();

  let shrine = { col: 14, row: 45 };
  disk(shrine.col, shrine.row, 3.1, T.CRYPT);
  sealEdge();
  for (const gate of gates) dig(gate.center.col, gate.center.row, gate.arrival.col, gate.arrival.row, T.CRYPT);

  let seen = flood(entry.arrival);
  const goals = [...packs, hall, exit.arrival, shrine];
  for (const goal of goals) {
    if (walkable(goal.col, goal.row) && seen[idx(goal.col, goal.row)]) continue;
    carveLink(entry.arrival, goal, 2.1, T.CRYPT);
    carveLink(entry.arrival, goal, 1.0, T.PATH);
    sealEdge();
    for (const gate of gates) dig(gate.center.col, gate.center.row, gate.arrival.col, gate.arrival.row, T.CRYPT);
    seen = flood(entry.arrival);
    if (!seen[idx(goal.col, goal.row)]) {
      throw new Error(`The mill could not reach ${goal.id || "a gate"} at ${goal.col},${goal.row}.`);
    }
  }

  for (const room of packs) disk(room.col, room.row, 6.45, T.CRYPT);
  disk(shrine.col, shrine.row, 2.8, T.CRYPT);
  for (const gate of gates) dig(gate.center.col, gate.center.row, gate.arrival.col, gate.arrival.row, T.CRYPT);
  carveLink({ col: 74, row: 52 }, exit.arrival, 1.2, T.PATH);

  const wheelBlocks = [];
  const wheelX = WHEEL.col * TILE_SIZE;
  const wheelZ = WHEEL.row * TILE_SIZE;
  for (let row = 2; row < rows - 2; row++) {
    for (let col = 2; col < cols - 2; col++) {
      if (isSolid(tiles[idx(col, row)])) continue;
      const dx = (col + 0.5) * TILE_SIZE - wheelX;
      const dz = (row + 0.5) * TILE_SIZE - wheelZ;
      if ((dx * dx) / (WHEEL_RX * WHEEL_RX) + (dz * dz) / (WHEEL_RZ * WHEEL_RZ) > 1) continue;
      tiles[idx(col, row)] = T.WALL;
      taken[idx(col, row)] = 1;
      wheelBlocks.push({ col, row, w: 1, h: 1 });
    }
  }
  if (wheelBlocks.length < 12) throw new Error("The mill wheel has no flooded footprint.");
  props.push({
    model: "mill_wheel_broken",
    x: wheelX,
    y: wheelZ,
    yaw: 0.2,
    scale: 1.0,
    overhang: true,
    blocks: wheelBlocks,
  });

  seen = flood(entry.arrival);
  for (const goal of [...packs, exit.arrival, shrine, entry.arrival]) {
    if (!seen[idx(goal.col, goal.row)]) {
      throw new Error(`The wheel blocked ${goal.id || "the path"} at ${goal.col},${goal.row}.`);
    }
  }

  function inFight(col, row) {
    return packs.some((room) => Math.hypot(col + 0.5 - room.col, row + 0.5 - room.row) < 5.4);
  }

  function openDirs(col, row) {
    const dirs = [];
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const tile = at(col + dc, row + dr);
      if (tile != null && !isSolid(tile)) dirs.push({ dc, dr });
    }
    return dirs;
  }

  function stampMass(model, col, row, w, h, yaw) {
    if (col < 0 || row < 0 || col + w > cols || row + h > rows) return false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(col + x, row + y);
        if (taken[i] || tiles[i] !== T.WALL) return false;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) taken[idx(col + x, row + y)] = 1;
    }
    props.push({
      model,
      x: (col + w / 2) * TILE_SIZE,
      y: (row + h / 2) * TILE_SIZE,
      yaw,
      scale: 1,
      overhang: true,
      blocks: [{ col, row, w, h }],
    });
    return true;
  }

  function cornerYaw(dirs) {
    const has = (dc, dr) => dirs.some((dir) => dir.dc === dc && dir.dr === dr);
    if (has(0, 1) && has(1, 0)) return 0;
    if (has(1, 0) && has(0, -1)) return Math.PI / 2;
    if (has(0, -1) && has(-1, 0)) return Math.PI;
    if (has(-1, 0) && has(0, 1)) return -Math.PI / 2;
    return Math.atan2(dirs[0].dc, dirs[0].dr);
  }

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (taken[idx(col, row)] || tiles[idx(col, row)] !== T.WALL) continue;
      const dirs = openDirs(col, row);
      if (dirs.length < 2) continue;
      const perpendicular = dirs.some((a) => dirs.some((b) => a.dc * b.dc + a.dr * b.dr === 0));
      if (!perpendicular) continue;
      stampMass("mill_corner", col, row, 1, 1, cornerYaw(dirs));
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (taken[idx(col, row)] || tiles[idx(col, row)] !== T.WALL) continue;
      const dirs = openDirs(col, row);
      if (!dirs.length) continue;
      const h = hash(col, row);
      const model = h % 11 === 0 ? "mill_face_moss" : h % 2 ? "mill_face" : "mill_face_b";
      stampMass(model, col, row, 1, 1, Math.atan2(dirs[0].dc, dirs[0].dr));
    }
  }
  for (let row = 0; row < rows; row += 4) {
    for (let col = 0; col < cols; col += 4) stampMass("mill_cap", col, row, 4, 4, 0);
  }
  for (let row = 0; row < rows; row += 2) {
    for (let col = 0; col < cols; col += 2) stampMass("mill_cap_b", col, row, 2, 2, 0);
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (taken[idx(col, row)] || tiles[idx(col, row)] !== T.WALL) continue;
      if (!stampMass("mill_cap_c", col, row, 1, 1, 0)) throw new Error(`The mill left a bare wall at ${col},${row}.`);
    }
  }

  function dress(model, col, row, yaw, scale, extra) {
    if (!walkable(col, row) || inFight(col, row)) return false;
    props.push({
      model,
      x: (col + 0.5) * TILE_SIZE,
      y: (row + 0.5) * TILE_SIZE,
      yaw,
      scale,
      overhang: true,
      blocks: [],
      ...(extra || {}),
    });
    return true;
  }

  let lanterns = 0;
  let clutter = 0;
  let posts = 0;
  for (let row = 3; row < rows - 3; row++) {
    for (let col = 3; col < cols - 3; col++) {
      if (!walkable(col, row) || inFight(col, row)) continue;
      if (Math.hypot(col - shrine.col, row - shrine.row) < 3.2) continue;
      const beside = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].filter(([dc, dr]) => at(col + dc, row + dr) === T.WALL);
      if (!beside.length) continue;
      const h = hash(col, row);
      const yaw = Math.atan2(beside[0][0], beside[0][1]) + ((h % 5) - 2) * 0.05;
      if (lanterns < 16 && h % 17 === 3) {
        const lantern = h % 3 !== 0;
        dress(lantern ? "lantern_post" : "torch_post", col, row, yaw, 0.92, { light: lantern ? "lantern" : "torch" });
        lanterns += 1;
      } else if (clutter < 8 && h % 19 === 5) {
        dress(h % 2 ? "mill_sack" : "barrel", col, row, yaw, h % 2 ? 1 : 0.94);
        clutter += 1;
      } else if (clutter < 12 && h % 23 === 8) {
        dress(h % 2 ? "crate" : "mill_beam", col, row, yaw + 0.4, 0.9);
        clutter += 1;
      } else if (posts < 8 && h % 29 === 4) {
        dress("mill_post", col, row, yaw, 1);
        posts += 1;
      }
    }
  }

  const hallLights = [
    [84, 38],
    [90, 44],
    [70, 46],
    [86, 56],
    [73, 38],
  ];
  for (const [col, row] of hallLights) {
    if (!walkable(col, row)) continue;
    dress("lantern_post", col, row, 0.2, 0.96, { light: "lantern" });
    lanterns += 1;
  }
  const sacks = [
    [22, 56],
    [18, 28],
    [36, 28],
    [56, 26],
    [44, 70],
    [28, 72],
    [62, 30],
    [80, 54],
  ];
  for (const [col, row] of sacks) {
    if (dress("mill_sack", col, row, 0.35, 1)) clutter += 1;
  }
  const seat = [
    { col: 77, row: 47, model: "mill_beam", yaw: 0.35, scale: 0.92 },
    { col: 74, row: 46, model: "mill_beam", yaw: 1.15, scale: 0.84 },
    { col: 81, row: 46, model: "rock_a", yaw: 0.4, scale: 0.4 },
    { col: 76, row: 40, model: "rock_a", yaw: 0.9, scale: 0.36 },
    { col: 73, row: 44, model: "mill_beam", yaw: -0.55, scale: 0.78 },
    { col: 84, row: 40, model: "rock_a", yaw: 0.2, scale: 0.34 },
    { col: 70, row: 45, model: "rock_a", yaw: 1.1, scale: 0.32 },
    { col: 88, row: 46, model: "mill_beam", yaw: 0.15, scale: 0.8 },
  ];
  for (const piece of seat) dress(piece.model, piece.col, piece.row, piece.yaw, piece.scale);
  const gears = [
    [74, 47],
    [82, 40],
    [50, 40],
  ];
  let gearCount = 0;
  for (const [col, row] of gears) {
    if (dress("mill_gear", col, row, 0.4, 1.05)) gearCount += 1;
  }
  let trees = 0;
  let rocks = 0;
  for (let row = 3; row < rows - 3; row++) {
    for (let col = 3; col < cols - 3; col++) {
      if (tiles[idx(col, row)] !== T.WALL) continue;
      const dirs = openDirs(col, row);
      if (!dirs.length) continue;
      const h = hash(col, row);
      const yaw = ((h % 360) * Math.PI) / 180;
      if (trees < 18 && h % 17 === 2) {
        props.push({
          model: h % 2 ? "tree_dead" : "tree_pine",
          x: (col + 0.5) * TILE_SIZE,
          y: (row + 0.5) * TILE_SIZE,
          yaw,
          scale: 1.08,
          overhang: true,
          blocks: [],
        });
        trees += 1;
      } else if (rocks < 22 && h % 13 === 4) {
        props.push({
          model: h % 3 === 0 ? "rock_a" : h % 3 === 1 ? "rock_b" : "rock_c",
          x: (col + 0.5) * TILE_SIZE,
          y: (row + 0.5) * TILE_SIZE,
          yaw,
          scale: 0.42 + (h % 5) * 0.04,
          overhang: true,
          blocks: [],
        });
        rocks += 1;
      }
    }
  }
  const bankDress = [
    { col: 10, row: 46, model: "tree_dead", yaw: 0.4, scale: 0.96 },
    { col: 11, row: 54, model: "tree_pine", yaw: 1.1, scale: 0.9 },
    { col: 8, row: 48, model: "rock_b", yaw: 0.3, scale: 0.48 },
    { col: 13, row: 54, model: "rock_c", yaw: 1.4, scale: 0.44 },
    { col: 10, row: 49, model: "rock_a", yaw: 0.6, scale: 0.5 },
    { col: 15, row: 56, model: "tree_dead", yaw: 0.8, scale: 0.94 },
    { col: 42, row: 36, model: "tree_dead", yaw: 0.5, scale: 1.05 },
    { col: 48, row: 35, model: "tree_pine", yaw: 1.2, scale: 0.98 },
    { col: 41, row: 40, model: "rock_a", yaw: 0.3, scale: 0.52 },
    { col: 49, row: 38, model: "rock_b", yaw: 1.1, scale: 0.5 },
    { col: 44, row: 42, model: "rock_c", yaw: 0.7, scale: 0.46 },
    { col: 50, row: 41, model: "tree_dead", yaw: 2.1, scale: 1.02 },
    { col: 39, row: 38, model: "tree_pine", yaw: 0.2, scale: 0.94 },
  ];
  for (const piece of bankDress) {
    if (tiles[idx(piece.col, piece.row)] !== T.WALL) continue;
    props.push({
      model: piece.model,
      x: (piece.col + 0.5) * TILE_SIZE,
      y: (piece.row + 0.5) * TILE_SIZE,
      yaw: piece.yaw,
      scale: piece.scale,
      overhang: true,
      blocks: [],
    });
    if (piece.model.startsWith("tree")) trees += 1;
    else rocks += 1;
  }
  if (trees < 6) throw new Error(`The mill only grew ${trees} marsh trees.`);
  if (rocks < 8) throw new Error(`The mill only set ${rocks} mossy boulders.`);

  if (lanterns < 8) throw new Error(`The mill only lit ${lanterns} lanterns.`);
  if (clutter < 6) throw new Error(`The mill only set ${clutter} sacks and barrels.`);
  if (gearCount < 1) throw new Error("The mill wheel has no broken gears.");

  for (const gate of gates) {
    const wings = [
      { col: gate.col, row: gate.row - 2, w: gate.w, h: 2 },
      { col: gate.col, row: gate.row + gate.h, w: gate.w, h: 2 },
    ];
    const blocks = [];
    for (const wing of wings) {
      let ok = wing.col >= 0 && wing.row >= 0 && wing.col + wing.w <= cols && wing.row + wing.h <= rows;
      for (let y = 0; y < wing.h && ok; y++) {
        for (let x = 0; x < wing.w; x++) {
          const i = idx(wing.col + x, wing.row + y);
          if (taken[i] || tiles[i] !== T.WALL) ok = false;
        }
      }
      if (!ok) continue;
      for (let y = 0; y < wing.h; y++) {
        for (let x = 0; x < wing.w; x++) taken[idx(wing.col + x, wing.row + y)] = 1;
      }
      blocks.push(wing);
    }
    const yaw = gate.edge === "east" ? -Math.PI / 2 : Math.PI / 2;
    props.push({
      model: "exit_arch",
      kind: "exit",
      x: gate.center.col * TILE_SIZE,
      y: gate.center.row * TILE_SIZE,
      yaw,
      scale: 0.94,
      overhang: true,
      blocks,
      to: gate.to,
      name: gate.to,
      text: gate.edge === "east" ? "Gallows Road.\nThe east arch leaves the mill." : "Barrow Downs.\nThe west arch leaves the mill.",
    });
  }

  const shrinePos = { x: (shrine.col + 0.5) * TILE_SIZE, y: (shrine.row + 0.5) * TILE_SIZE };
  props.push({
    model: "shrine",
    kind: "shrine",
    x: shrinePos.x,
    y: shrinePos.y,
    yaw: 0.35,
    scale: 0.96,
    light: "shrine",
    overhang: true,
    blocks: [],
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: shrinePos.x + 38,
    y: shrinePos.y + 18,
    yaw: -0.35,
    scale: 0.88,
    overhang: true,
    blocks: [],
    text: "A wayside shrine.\nWalk up to it and it remembers you.\nIf you fall, you wake here.",
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (entry.arrival.col + 2.1) * TILE_SIZE,
    y: (entry.arrival.row + 1.8) * TILE_SIZE,
    yaw: 0.25,
    scale: 0.88,
    overhang: true,
    blocks: [],
    text: spec.blurb || spec.name,
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (WHEEL.col + 6) * TILE_SIZE,
    y: (WHEEL.row + 8) * TILE_SIZE,
    yaw: -0.4,
    scale: 0.86,
    overhang: true,
    blocks: [],
    text: "The wheel room.\nThe drowned still work.",
  });

  const packSpots = packs
    .map((room) => ({ col: room.col, row: room.row }))
    .sort(
      (a, b) =>
        Math.hypot(a.col - entry.arrival.col, a.row - entry.arrival.row) -
        Math.hypot(b.col - entry.arrival.col, b.row - entry.arrival.row),
    );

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

  return {
    art: "mill",
    cols,
    rows,
    tileSize: TILE_SIZE,
    tiles,
    spawn: {
      x: (entry.arrival.col + 0.5) * TILE_SIZE,
      y: (entry.arrival.row + 0.5) * TILE_SIZE,
    },
    npcs: [],
    props,
    exits,
    entrances,
    packSpots,
    checkpoint: {
      col: shrine.col,
      row: shrine.row,
      x: shrinePos.x,
      y: shrinePos.y,
    },
    shape: "Flooded mill rooms, timber walkways, and a broken wheel hall",
  };
}
