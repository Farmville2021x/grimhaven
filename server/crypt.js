// Crypt of the Warden is a carved catacomb, not a grid of skinny wall strips.
// Rooms and corridors stay where the fights are. The round hall in the east
// is the Warden's arena: open in the middle, pillars and braziers on the rim.
// Every solid tile is a real stone piece, so the picture and the collision match.
//
// Model bounds are metres from the glb files. 1 metre = 21 world units.
// One tile is 32 units. Pieces are scaled so the mesh stays on its tiles.
// Braziers, the shrine, signs, grates, and torches are the exception: they
// stand on open floor and do not block a step.

import { T, TILE_SIZE, isSolid } from "../shared/tiles.js";

const M = 21;

export const CRYPT_MODELS = [
  "crypt_face",
  "crypt_face_b",
  "crypt_face_moss",
  "crypt_corner",
  "crypt_cap",
  "crypt_cap_b",
  "crypt_cap_c",
  "crypt_wall",
  "crypt_arch",
  "crypt_pillar",
  "sarcophagus",
  "rubble_edge",
  "roots_edge",
  "bone_niche",
  "iron_grate",
  "crypt_brazier",
  "crypt_sconce",
  "rock_a",
  "rock_b",
  "rock_c",
  "shrine",
  "exit_arch",
  "signpost",
  "torch_post",
  "lantern_post",
];

const BOUNDS = {
  crypt_wall: { minX: -3.64, maxX: 3.92, minZ: -0.91, maxZ: 1.3 },
  crypt_arch: { minX: -2.56, maxX: 2.54, minZ: -0.65, maxZ: 1.12 },
  crypt_pillar: { minX: -0.4, maxX: 0.4, minZ: -0.4, maxZ: 0.4 },
  sarcophagus: { minX: -1.23, maxX: 1.23, minZ: -0.58, maxZ: 0.58 },
  rubble_edge: { minX: -3.45, maxX: 3.14, minZ: -1.34, maxZ: 1.43 },
  roots_edge: { minX: -3.85, maxX: 3.95, minZ: -2.0, maxZ: 2.09 },
  bone_niche: { minX: -0.89, maxX: 0.86, minZ: -0.41, maxZ: 0.33 },
  rock_a: { minX: -1.12, maxX: 1.29, minZ: -0.96, maxZ: 0.91 },
  rock_b: { minX: -0.73, maxX: 1.27, minZ: -0.79, maxZ: 0.71 },
  rock_c: { minX: -0.75, maxX: 0.9, minZ: -0.56, maxZ: 0.74 },
  crypt_brazier: { minX: -0.42, maxX: 0.42, minZ: -0.42, maxZ: 0.42 },
  crypt_sconce: { minX: -0.22, maxX: 0.22, minZ: -0.18, maxZ: 0.28 },
};

const ROOMS = [
  { id: "S", col: 18, row: 50, rx: 9.0, ry: 7.6, pack: false },
  { id: "B", col: 16, row: 20, rx: 7.6, ry: 7.1, pack: true },
  { id: "A", col: 36, row: 28, rx: 7.8, ry: 7.2, pack: true },
  { id: "F", col: 56, row: 18, rx: 7.6, ry: 7.0, pack: true },
  { id: "I", col: 78, row: 22, rx: 7.4, ry: 6.8, pack: true },
  { id: "C", col: 36, row: 50, rx: 7.8, ry: 7.2, pack: true },
  { id: "G", col: 56, row: 44, rx: 7.6, ry: 7.1, pack: true },
  { id: "J", col: 60, row: 64, rx: 7.4, ry: 6.9, pack: true },
  { id: "D", col: 22, row: 70, rx: 7.6, ry: 7.1, pack: true },
  { id: "E", col: 16, row: 88, rx: 7.0, ry: 6.6, pack: true },
  { id: "H", col: 44, row: 76, rx: 7.6, ry: 7.0, pack: true },
  { id: "K", col: 66, row: 82, rx: 7.4, ry: 6.8, pack: true },
  { id: "L", col: 84, row: 74, rx: 7.0, ry: 6.6, pack: true },
  { id: "BOSS", col: 82, row: 48, rx: 10.4, ry: 10.4, pack: false, round: true },
];

const LINKS = [
  ["S", "C"],
  ["C", "A"],
  ["A", "B"],
  ["A", "F"],
  ["F", "I"],
  ["C", "D"],
  ["D", "E"],
  ["C", "G"],
  ["G", "J"],
  ["J", "BOSS"],
  ["D", "H"],
  ["H", "K"],
  ["K", "L"],
  ["J", "K"],
  ["H", "G"],
];

function hash(col, row) {
  return (Math.imul(col | 0, 374761393) ^ Math.imul(row | 0, 668265263)) >>> 0;
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function maxScale(model, w, h, yaw) {
  const b = BOUNDS[model];
  if (!b) return 1;
  const hx = ((b.maxX - b.minX) / 2) * M;
  const hz = ((b.maxZ - b.minZ) / 2) * M;
  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  const rx = hx * c + hz * s;
  const rz = hx * s + hz * c;
  const limX = (w * TILE_SIZE) / 2 - 1.25;
  const limZ = (h * TILE_SIZE) / 2 - 1.25;
  if (rx < 0.01 || rz < 0.01) return 1;
  return Math.min(1, limX / rx, limZ / rz);
}

function originFor(model, col, row, w, h, yaw, scale) {
  const b = BOUNDS[model];
  const cx = ((b.minX + b.maxX) / 2) * M * scale;
  const cz = ((b.minZ + b.maxZ) / 2) * M * scale;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const fx = (col + w / 2) * TILE_SIZE;
  const fz = (row + h / 2) * TILE_SIZE;
  return {
    x: fx - (cx * cos + cz * sin),
    y: fz - (-cx * sin + cz * cos),
  };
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
  const wobble = room.round
    ? 1 + 0.03 * Math.sin(ang * 5 + 0.6)
    : 1 +
      0.055 * Math.sin(ang * 3 + room.col * 0.17) +
      0.035 * Math.sin(ang * 5 + room.row * 0.11) +
      0.02 * Math.sin(ang * 2.2 + 1.4);
  return dx * dx + dy * dy <= wobble * wobble;
}

export function buildCrypt(spec) {
  const cols = spec.cols;
  const rows = spec.rows;
  if (!(cols >= 8) || !(rows >= 8)) throw new Error(`Zone "${spec.id}" needs cols and rows.`);
  const tiles = new Array(cols * rows).fill(T.WALL);
  const taken = new Uint8Array(cols * rows);
  const props = [];
  const byId = Object.fromEntries(ROOMS.map((room) => [room.id, room]));
  const packs = ROOMS.filter((room) => room.pack);
  const boss = byId.BOSS;
  if (packs.length !== (spec.packs?.count || 12)) {
    throw new Error(`Crypt layout has ${packs.length} pack rooms and the data asks for ${spec.packs?.count}.`);
  }
  for (let i = 0; i < packs.length; i++) {
    for (let j = i + 1; j < packs.length; j++) {
      const dist = Math.hypot(packs[i].col - packs[j].col, packs[i].row - packs[j].row);
      if (dist < 15) throw new Error(`Crypt packs ${packs[i].id} and ${packs[j].id} are only ${dist.toFixed(1)} apart.`);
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

  function carveLink(a, b, width) {
    const dx = b.col - a.col;
    const dy = b.row - a.row;
    const len = Math.hypot(dx, dy) || 1;
    const steps = Math.max(1, Math.ceil(len * 2));
    const px = -dy / len;
    const py = dx / len;
    const amp = 1.8 + (hash(Math.round(a.col), Math.round(b.row)) % 5) * 0.22;
    const phase = (hash(Math.round(b.col), Math.round(a.row)) % 100) / 18;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const bow = Math.sin(t * Math.PI) * amp * Math.sin(phase + t * 2.1);
      const cx = a.col + dx * t + px * bow;
      const cy = a.row + dy * t + py * bow;
      const span = (width || 2.15) + 0.22 * Math.sin(t * 6.5 + phase);
      disk(cx, cy, span, T.CRYPT);
    }
  }

  for (let row = 2; row < rows - 2; row++) {
    for (let col = 2; col < cols - 2; col++) {
      if (ROOMS.some((room) => roomHas(room, col, row))) tiles[idx(col, row)] = T.CRYPT;
    }
  }
  for (const link of LINKS) carveLink(byId[link[0]], byId[link[1]], 2.2);

  const gates = (spec.gates || []).map((gate) => {
    const edge = gate.edge || "west";
    const wide = 6;
    const rect = edge === "west"
      ? { col: 1, row: 47, w: 2, h: wide }
      : { col: cols - 3, row: 45, w: 2, h: wide };
    const center = { col: rect.col + rect.w / 2, row: rect.row + rect.h / 2 };
    const arrival = edge === "west"
      ? { col: rect.col + rect.w + 4, row: Math.round(center.row) }
      : { col: rect.col - 5, row: Math.round(center.row) };
    return { ...gate, ...rect, edge, center, arrival };
  });
  const entry = gates.find((gate) => gate.edge === "west") || gates[0];
  const exit = gates.find((gate) => gate.edge === "east") || gates[gates.length - 1];

  carveLink(entry.arrival, byId.S, 2.35);
  carveLink(boss, exit.arrival, 2.25);
  disk(entry.arrival.col, entry.arrival.row, 2.6, T.CRYPT);
  disk(exit.arrival.col, exit.arrival.row, 2.4, T.CRYPT);
  for (const room of packs) disk(room.col, room.row, 7.05, T.CRYPT);
  disk(boss.col, boss.row, 6.7, T.CRYPT);

  for (let row = 2; row < rows - 2; row++) {
    for (let col = 2; col < cols - 2; col++) {
      if (tiles[idx(col, row)] !== T.CRYPT) continue;
      const dx = col + 0.5 - boss.col;
      const dy = row + 0.5 - boss.row;
      const dist = Math.hypot(dx, dy);
      if (dist < 6.85 || dist > 8.25) continue;
      const ang = Math.atan2(dy, dx);
      if (angleDiff(ang, Math.PI) < 0.55) continue;
      if (angleDiff(ang, 0) < 0.48) continue;
      tiles[idx(col, row)] = T.PATH;
    }
  }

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
  disk(entry.arrival.col, entry.arrival.row, 2.3, T.CRYPT);
  disk(exit.arrival.col, exit.arrival.row, 2.2, T.CRYPT);
  carveLink(entry.arrival, byId.S, 2.15);
  carveLink({ col: boss.col + 8, row: boss.row }, exit.arrival, 2.05);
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
  let seen = flood(entry.arrival);
  const goals = [...packs, boss, exit.arrival, entry.arrival];
  for (const goal of goals) {
    if (walkable(goal.col, goal.row) && seen[idx(goal.col, goal.row)]) continue;
    carveLink(entry.arrival, goal, 2.2);
    sealEdge();
    seen = flood(entry.arrival);
    if (!seen[idx(goal.col, goal.row)]) {
      throw new Error(`Crypt could not reach ${goal.id || "a gate"} at ${goal.col},${goal.row}.`);
    }
  }

  let shrine = { col: 20, row: 46 };
  if (!walkable(shrine.col, shrine.row) || packs.some((room) => Math.hypot(room.col - shrine.col, room.row - shrine.row) < 8)) {
    shrine = { col: entry.arrival.col + 3, row: entry.arrival.row - 4 };
  }
  for (let rad = 0; rad < 8 && !walkable(shrine.col, shrine.row); rad++) {
    shrine = { col: 20 + (rad % 3) - 1, row: 46 + Math.floor(rad / 3) };
  }
  disk(shrine.col, shrine.row, 3.2, T.CRYPT);
  sealEdge();
  if (!walkable(shrine.col, shrine.row)) disk(shrine.col, shrine.row, 2.2, T.CRYPT);

  function dig(ax, ay, bx, by) {
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = ax + (bx - ax) * t;
      const cy = ay + (by - ay) * t;
      for (let y = Math.floor(cy - 2); y <= Math.ceil(cy + 2); y++) {
        for (let x = Math.floor(cx - 2); x <= Math.ceil(cx + 2); x++) {
          if (x < 1 || y < 1 || x >= cols - 1 || y >= rows - 1) continue;
          const dx = x + 0.5 - cx;
          const dy = y + 0.5 - cy;
          if (dx * dx + dy * dy > 1.85 * 1.85) continue;
          const onBorder = x <= 1 || y <= 1 || x >= cols - 2 || y >= rows - 2;
          const onGate = gates.some((gate) => x >= gate.col && x < gate.col + gate.w && y >= gate.row && y < gate.row + gate.h);
          if (onBorder && !onGate) continue;
          tiles[idx(x, y)] = onGate ? T.BRIDGE : T.CRYPT;
        }
      }
    }
  }
  for (const gate of gates) dig(gate.center.col, gate.center.row, gate.arrival.col, gate.arrival.row);
  seen = flood(entry.arrival);
  for (const gate of gates) {
    const spot = { col: Math.round(gate.center.col), row: Math.round(gate.center.row) };
    if (seen[idx(spot.col, spot.row)]) continue;
    dig(gate.center.col, gate.center.row, gate.arrival.col, gate.arrival.row);
    dig(entry.arrival.col, entry.arrival.row, gate.arrival.col, gate.arrival.row);
  }

  for (const room of packs) disk(room.col, room.row, 7.05, T.CRYPT);
  disk(shrine.col, shrine.row, 3.2, T.CRYPT);
  for (const gate of gates) dig(gate.center.col, gate.center.row, gate.arrival.col, gate.arrival.row);

  function inFight(col, row) {
    if (Math.hypot(col + 0.5 - boss.col, row + 0.5 - boss.row) < 6.6) return true;
    return packs.some((room) => Math.hypot(col + 0.5 - room.col, row + 0.5 - room.row) < 6.05);
  }

  function put(model, col, row, w, h, yaw, overhang, extra) {
    if (col < 0 || row < 0 || col + w > cols || row + h > rows) return false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(col + x, row + y);
        if (taken[i] || tiles[i] !== T.WALL) return false;
      }
    }
    const fit = overhang ? 0.94 : maxScale(model, w, h, yaw);
    if (!(fit > 0.42)) return false;
    const scale = overhang ? Math.min(1, fit) : fit * (0.96 + (hash(col + 1, row) % 5) / 140);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) taken[idx(col + x, row + y)] = 1;
    }
    const spot = overhang
      ? { x: (col + w / 2) * TILE_SIZE, y: (row + h / 2) * TILE_SIZE }
      : originFor(model, col, row, w, h, yaw, scale);
    props.push({
      model,
      x: spot.x,
      y: spot.y,
      yaw,
      scale,
      overhang: !!overhang,
      blocks: [{ col, row, w, h }],
      ...(extra || {}),
    });
    return true;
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

  function placeFacing(model, col, row, along, deep, extra) {
    const dirs = openDirs(col, row);
    if (!dirs.length) return false;
    const open = dirs[0];
    const jitter = ((hash(col + 3, row + 1) % 5) - 2) * 0.03;
    const yaw = Math.atan2(open.dc, open.dr) + jitter;
    let c0;
    let r0;
    let w;
    let h;
    if (Math.abs(open.dr) >= Math.abs(open.dc)) {
      w = along;
      h = deep;
      c0 = col - Math.floor((along - 1) / 2);
      r0 = open.dr > 0 ? row - (deep - 1) : row;
    } else {
      w = deep;
      h = along;
      r0 = row - Math.floor((along - 1) / 2);
      c0 = open.dc > 0 ? col - (deep - 1) : col;
    }
    return put(model, c0, r0, w, h, yaw, false, extra);
  }

  function seekFacing(model, col, row, along, deep, reach, extra) {
    for (let rad = 0; rad <= reach; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (rad && Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          if (placeFacing(model, col + dx, row + dy, along, deep, extra)) return true;
        }
      }
    }
    return false;
  }

  function around(room, count, turn, fn) {
    for (let i = 0; i < count; i++) {
      const ang = turn + (i / count) * Math.PI * 2;
      const col = Math.round(room.col + Math.cos(ang) * (room.rx + 0.35));
      const row = Math.round(room.row + Math.sin(ang) * (room.ry + 0.35));
      fn(col, row, ang);
    }
  }

  let coffins = 0;
  let niches = 0;
  for (const room of [...packs, byId.S]) {
    around(room, 7, 0.6, (col, row, ang) => {
      if (coffins >= 12) return;
      if ((hash(col, row) % 3) === 0 && seekFacing("sarcophagus", col, row, 3, 2, 4)) coffins += 1;
      else if (niches < 16 && seekFacing("bone_niche", col, row, 2, 1, 3)) niches += 1;
      else if (Math.sin(ang * 3) > 0 && niches < 16 && seekFacing("bone_niche", col, row, 2, 1, 3)) niches += 1;
    });
  }
  around(boss, 10, 0.35, (col, row, ang) => {
    if (angleDiff(ang, 0) < 0.5 || angleDiff(ang, Math.PI) < 0.58) return;
    if (coffins < 14 && hash(col, row) % 2 === 0 && seekFacing("sarcophagus", col, row, 3, 2, 3)) coffins += 1;
    else if (niches < 18 && seekFacing("bone_niche", col, row, 2, 1, 3)) niches += 1;
  });
  if (coffins < 6) throw new Error(`The crypt only seated ${coffins} sarcophagi.`);
  if (niches < 6) throw new Error(`The crypt only carved ${niches} bone niches.`);

  let pillars = 0;
  let braziers = 0;
  const fire = { light: "fire", kind: "fire" };
  function placeBrazier(col, row) {
    const yaw = ((hash(col, row) % 10) - 5) * 0.08;
    if (put("crypt_brazier", col, row, 1, 1, yaw, false, fire)) {
      braziers += 1;
      return true;
    }
    return false;
  }
  function onRim(ang, fn) {
    for (let rad = 8.6; rad <= 14.5; rad += 0.4) {
      const col = Math.round(boss.col + Math.cos(ang) * rad);
      const row = Math.round(boss.row + Math.sin(ang) * rad);
      if (at(col, row) !== T.WALL) continue;
      if (fn(col, row)) return true;
    }
    return false;
  }
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.2;
    if (angleDiff(ang, 0) < 0.46 || angleDiff(ang, Math.PI) < 0.55) continue;
    if (onRim(ang, (col, row) => seekFacing("crypt_pillar", col, row, 2, 2, 2))) pillars += 1;
  }
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.58;
    if (angleDiff(ang, 0) < 0.4 || angleDiff(ang, Math.PI) < 0.48) continue;
    onRim(ang, (col, row) => placeBrazier(col, row) || (seekFacing("crypt_brazier", col, row, 1, 1, 2, fire) && ++braziers));
  }
  for (const room of [byId.S, ...packs]) {
    const ang = 0.8 + (hash(room.col, room.row) % 6) * 0.35;
    const col = clamp(Math.round(room.col + Math.cos(ang) * (room.rx + 0.4)), 3, cols - 4);
    const row = clamp(Math.round(room.row + Math.sin(ang) * (room.ry + 0.4)), 3, rows - 4);
    if (!placeBrazier(col, row) && seekFacing("crypt_brazier", col, row, 1, 1, 5, fire)) braziers += 1;
  }
  if (pillars < 4) throw new Error(`The burial hall only raised ${pillars} pillars.`);
  if (braziers < 8) throw new Error(`The crypt only lit ${braziers} braziers.`);

  for (const gate of gates) {
    const horizontal = gate.edge === "north" || gate.edge === "south";
    const wings = horizontal
      ? [
          { col: gate.col - 2, row: gate.row, w: 2, h: gate.h },
          { col: gate.col + gate.w, row: gate.row, w: 2, h: gate.h },
        ]
      : [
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
        for (let x = 0; x < wing.w; x++) {
          taken[idx(wing.col + x, wing.row + y)] = 1;
        }
      }
      blocks.push(wing);
    }
    const yaw = gate.edge === "east" ? -Math.PI / 2 : gate.edge === "west" ? Math.PI / 2 : 0;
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
      text: gate.edge === "east" ? "Barrow Downs.\nThe mounds are east of here." : "North Road.\nThe bridge is back the way you came.",
    });
  }

  const dist = new Int16Array(tiles.length).fill(999);
  const queue = [];
  for (let i = 0; i < tiles.length; i++) {
    if (isSolid(tiles[i])) continue;
    dist[i] = 0;
    queue.push(i);
  }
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
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const next = idx(nc, nr);
      if (dist[next] <= dist[index] + 1) continue;
      dist[next] = dist[index] + 1;
      queue.push(next);
    }
  }

  // One carved face on each tile that touches the floor, and one solid cap
  // on everything behind it. The caps share a height with the faces, so the
  // rock reads as a single mass instead of rows of walls with slits between them.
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

  // Low dressing must not punch a hole in the wall. The stone fills those
  // tiles, and coffins, niches, and braziers sit out in front of it.
  function floorStep(col, row) {
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const tile = at(col + dc, row + dr);
      if (tile != null && !isSolid(tile)) return [dc, dr];
    }
    return [0, 0];
  }
  for (const prop of props) {
    const dress = prop.model === "sarcophagus" || prop.model === "bone_niche" || prop.model === "crypt_brazier" || prop.model === "crypt_pillar";
    if (!dress || !prop.blocks || !prop.blocks.length) continue;
    const block = prop.blocks[0];
    const step = floorStep(block.col + Math.floor(block.w / 2), block.row + Math.floor(block.h / 2));
    for (const piece of prop.blocks) {
      for (let y = 0; y < piece.h; y++) {
        for (let x = 0; x < piece.w; x++) taken[idx(piece.col + x, piece.row + y)] = 0;
      }
    }
    const nudge = prop.model === "crypt_pillar" ? 1.15 : 0.8;
    prop.x += step[0] * TILE_SIZE * nudge;
    prop.y += step[1] * TILE_SIZE * nudge;
    if (prop.model === "crypt_pillar") prop.scale *= 1.22;
    prop.overhang = true;
    prop.blocks = [];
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
      stampMass("crypt_corner", col, row, 1, 1, cornerYaw(dirs));
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (taken[idx(col, row)] || tiles[idx(col, row)] !== T.WALL) continue;
      const dirs = openDirs(col, row);
      if (!dirs.length) continue;
      const h = hash(col, row);
      const model = h % 11 === 0 ? "crypt_face_moss" : h % 2 ? "crypt_face" : "crypt_face_b";
      stampMass(model, col, row, 1, 1, Math.atan2(dirs[0].dc, dirs[0].dr));
    }
  }

  function stampCap(model, col, row, n) {
    return stampMass(model, col, row, n, n, 0);
  }
  for (let row = 0; row < rows; row += 4) {
    for (let col = 0; col < cols; col += 4) stampCap("crypt_cap", col, row, 4);
  }
  for (let row = 0; row < rows; row += 2) {
    for (let col = 0; col < cols; col += 2) stampCap("crypt_cap_b", col, row, 2);
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (taken[idx(col, row)] || tiles[idx(col, row)] !== T.WALL) continue;
      if (!stampCap("crypt_cap_c", col, row, 1)) throw new Error(`Crypt left a bare wall at ${col},${row}.`);
    }
  }

  let rubble = 0;
  for (let row = 3; row < rows - 3 && rubble < 6; row++) {
    for (let col = 3; col < cols - 3 && rubble < 6; col++) {
      if (isSolid(tiles[idx(col, row)]) || inFight(col, row)) continue;
      if (hash(col, row) % 29 !== 0) continue;
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].filter(([dc, dr]) => at(col + dc, row + dr) === T.WALL);
      if (dirs.length < 2) continue;
      props.push({
        model: "rubble_edge",
        x: (col + 0.5) * TILE_SIZE,
        y: (row + 0.5) * TILE_SIZE,
        yaw: Math.atan2(dirs[0][0], dirs[0][1]),
        scale: 0.28,
        overhang: true,
        blocks: [],
      });
      rubble += 1;
    }
  }

  let grates = 0;
  let torches = 0;
  for (let row = 3; row < rows - 3; row++) {
    for (let col = 3; col < cols - 3; col++) {
      if (isSolid(tiles[idx(col, row)]) || inFight(col, row)) continue;
      const beside = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dc, dr]) => at(col + dc, row + dr) === T.WALL);
      if (!beside) continue;
      const h = hash(col, row);
      if (grates < 12 && h % 17 === 0) {
        props.push({
          model: "iron_grate",
          x: (col + 0.5) * TILE_SIZE,
          y: (row + 0.5) * TILE_SIZE,
          yaw: h % 2 ? 0.15 : Math.PI / 2,
          scale: 0.96,
          overhang: true,
          blocks: [],
        });
        grates += 1;
      } else if (torches < 18 && h % 17 === 4) {
        const dirs = openDirs(col, row);
        const open = dirs[0] || { dc: 0, dr: 1 };
        props.push({
          model: "crypt_sconce",
          x: (col + 0.5) * TILE_SIZE,
          y: (row + 0.5) * TILE_SIZE,
          yaw: Math.atan2(open.dc, open.dr),
          scale: 2.35,
          light: "torch",
          overhang: true,
          blocks: [],
        });
        torches += 1;
      }
    }
  }

  const shrinePos = { x: (shrine.col + 0.5) * TILE_SIZE, y: (shrine.row + 0.5) * TILE_SIZE };
  props.push({
    model: "shrine",
    kind: "shrine",
    x: shrinePos.x,
    y: shrinePos.y,
    yaw: 0.4,
    scale: 0.96,
    light: "shrine",
    overhang: true,
    blocks: [],
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: shrinePos.x + 40,
    y: shrinePos.y + 16,
    yaw: -0.4,
    scale: 0.88,
    overhang: true,
    blocks: [],
    text: "A wayside shrine.\nWalk up to it and it remembers you.\nIf you fall, you wake here.",
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (entry.arrival.col + 2.2) * TILE_SIZE,
    y: (entry.arrival.row + 1.6) * TILE_SIZE,
    yaw: 0.2,
    scale: 0.88,
    overhang: true,
    blocks: [],
    text: spec.blurb || spec.name,
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (boss.col - 4) * TILE_SIZE,
    y: (boss.row - 2) * TILE_SIZE,
    yaw: 0.5,
    scale: 0.86,
    overhang: true,
    blocks: [],
    text: "Crypt of the Warden.\nDodge the red circle. Pillars block the bolts.",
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
    art: "crypt",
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
    boss: { col: boss.col, row: boss.row },
    packSpots,
    checkpoint: {
      col: shrine.col,
      row: shrine.row,
      x: shrinePos.x,
      y: shrinePos.y,
    },
    shape: "Carved crypt rooms and a round burial hall",
  };
}
