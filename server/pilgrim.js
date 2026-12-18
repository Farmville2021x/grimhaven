// Pilgrim's Rest is a ruined waystation clearing on the way to the Gibbet Fields.
// Mossy wall stumps, a collapsed shrine, and dying fires occupy the blocked
// ground, so the picture and the collision are the same thing.
//
// Brother Aldric, the wayside shrine, Old Tom, the packs, and both gates stay
// on the tiles the zone already used.
// Model bounds are metres from the glb files. 1 metre = 21 world units.
// One tile is 32 units. Walkable ground stays flush at y = 0.

import { T, TILE_SIZE, isSolid } from "../shared/tiles.js";

const M = 21;

export const PILGRIM_MODELS = [
  "ruin_wall",
  "ruin_gate",
  "shrine_ruin",
  "ember_fire",
  "grave_mark",
  "headstone_a",
  "headstone_b",
  "headstone_c",
  "iron_fence",
  "grave_open",
  "cart_broken",
  "crate",
  "barrel",
  "tree_dead",
  "tree_oak",
  "tree_pine",
  "tree_yew",
  "bramble",
  "earthen_bank",
  "bank_ridge",
  "bank_root",
  "root_wad",
  "knoll",
  "rock_a",
  "rock_b",
  "outcrop",
  "cliff_a",
  "cliff_b",
  "cliff_end",
  "bush_a",
  "bush_b",
  "grass_tufts",
  "lantern_post",
  "exit_arch",
  "signpost",
  "log",
];

const BOUNDS = {
  rock_a: { minX: -1.12, maxX: 1.29, minZ: -0.96, maxZ: 0.91 },
  rock_b: { minX: -0.73, maxX: 1.27, minZ: -0.79, maxZ: 0.71 },
  outcrop: { minX: -3, maxX: 3.01, minZ: -1.73, maxZ: 2.01 },
  cliff_a: { minX: -3.88, maxX: 3.65, minZ: -1.93, maxZ: 2.58 },
  cliff_b: { minX: -3.99, maxX: 3.69, minZ: -2.02, maxZ: 2.6 },
  cliff_end: { minX: -3.14, maxX: 2.63, minZ: -1.66, maxZ: 2.4 },
  log: { minX: -1.94, maxX: 1.86, minZ: -1, maxZ: 0.72 },
};

const SHRINE = { col: 24, row: 68 };
const BOSS = { col: 65, row: 80 };
const PACKS = [
  { col: 35, row: 57, clear: 6 },
  { col: 31, row: 86, clear: 6 },
  { col: 33, row: 33, clear: 6 },
  { col: 50, row: 63, clear: 6 },
  { col: 46, row: 95, clear: 6 },
  { col: 50, row: 40, clear: 6 },
  { col: 65, row: 29, clear: 6 },
  { col: 67, row: 103, clear: 6 },
  { col: 80, row: 57, clear: 6 },
  { col: 86, row: 78, clear: 6 },
  { col: 93, row: 35, clear: 6 },
  { col: 101, row: 54, clear: 6 },
  { col: 103, row: 86, clear: 6 },
  { col: 107, row: 33, clear: 6 },
];

const MAIN = [
  { col: 6, row: 65 },
  { col: 14, row: 66 },
  { col: 24, row: 68 },
  { col: 35, row: 57 },
  { col: 50, row: 63 },
  { col: 80, row: 57 },
  { col: 101, row: 54 },
  { col: 116, row: 60 },
  { col: 123, row: 65 },
];

const BRANCHES = [
  [{ col: 35, row: 57 }, { col: 33, row: 33 }],
  [{ col: 35, row: 57 }, { col: 31, row: 86 }],
  [{ col: 50, row: 63 }, { col: 50, row: 40 }, { col: 65, row: 29 }],
  [{ col: 50, row: 63 }, { col: 58, row: 72 }, { col: 65, row: 80 }],
  [{ col: 65, row: 80 }, { col: 46, row: 95 }],
  [{ col: 65, row: 80 }, { col: 67, row: 103 }],
  [{ col: 80, row: 57 }, { col: 93, row: 35 }, { col: 107, row: 33 }],
  [{ col: 80, row: 57 }, { col: 86, row: 78 }, { col: 103, row: 86 }],
];

function hash(col, row) {
  return (Math.imul(col | 0, 374761393) ^ Math.imul(row | 0, 668265263)) >>> 0;
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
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

function openRadius(tiles, cols, rows, col, row) {
  let radius = 0;
  for (let rad = 1; rad < 16; rad++) {
    let open = true;
    for (let y = row - rad; y <= row + rad && open; y++) {
      for (let x = col - rad; x <= col + rad; x++) {
        if (Math.hypot(x - col, y - row) > rad) continue;
        if (x < 0 || y < 0 || x >= cols || y >= rows || isSolid(tiles[y * cols + x])) open = false;
      }
    }
    if (!open) break;
    radius = rad;
  }
  return radius;
}

export function buildPilgrim(spec) {
  const cols = spec.cols;
  const rows = spec.rows;
  if (!(cols >= 8) || !(rows >= 8)) throw new Error(`Zone "${spec.id}" needs cols and rows.`);
  const tiles = new Array(cols * rows).fill(T.WALL);
  const role = new Array(cols * rows).fill("");
  const keep = new Uint8Array(cols * rows);
  const taken = new Uint8Array(cols * rows);
  const props = [];
  const idx = (col, row) => row * cols + col;
  const edgeCell = (col, row) => col <= 1 || row <= 1 || col >= cols - 2 || row >= rows - 2;

  function paint(col, row, tile, nextRole, held) {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return;
    if (edgeCell(col, row) && tile !== T.WALL) return;
    const i = idx(col, row);
    if (role[i] === "gate") return;
    tiles[i] = tile;
    if (nextRole) role[i] = nextRole;
    if (held) keep[i] = 1;
  }

  function disk(col, row, radius, tile, nextRole, held, noisy) {
    const r = Math.ceil(radius + (noisy ? 2.2 : 0));
    for (let y = row - r; y <= row + r; y++) {
      for (let x = col - r; x <= col + r; x++) {
        const n = noisy ? Math.sin(x * 0.37 + y * 0.19) * 1.25 + Math.sin(x * 0.13 - y * 0.27) * 0.85 : 0;
        if (Math.hypot(x - col, y - row) > radius + n) continue;
        paint(x, y, tile, nextRole, held);
      }
    }
  }

  function ribbon(points, radius, tile, held, noisy) {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.col - a.col, b.row - a.row) * 2));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        disk(a.col + (b.col - a.col) * t, a.row + (b.row - a.row) * t, radius, tile, "", held, noisy);
      }
    }
  }

  ribbon(MAIN, 5.6, T.GRASS, false, true);
  for (const branch of BRANCHES) ribbon(branch, 4.8, T.GRASS, false, true);
  disk(28, 64, 15.5, T.GRASS, "", false, true);
  disk(BOSS.col, BOSS.row, 14.5, T.GRASS, "", false, true);
  for (const pack of PACKS) disk(pack.col, pack.row, pack.clear + 1.6, T.GRASS, "", false, false);
  disk(SHRINE.col, SHRINE.row, 3.6, T.GRASS, "", true, false);
  disk(10, 65, 3.2, T.GRASS, "", true, false);

  ribbon(MAIN, 2.15, T.PATH, true, false);
  for (const branch of BRANCHES) ribbon(branch, 1.85, T.PATH, true, false);
  disk(28, 63, 8.2, T.CRYPT, "", false, true);
  disk(BOSS.col, BOSS.row, 12.4, T.GRAVE, "", false, true);
  disk(BOSS.col, BOSS.row, 8.6, T.PATH, "", true, false);
  for (const pack of PACKS) disk(pack.col, pack.row, pack.clear, T.GRASS, "", true, false);
  disk(SHRINE.col, SHRINE.row, 2.6, T.PATH, "", true, false);
  disk(10, 65, 2.4, T.PATH, "", true, false);

  const gates = (spec.gates || []).map((gate) => placeGate(gate, cols, rows));
  const entry = gates.find((gate) => !gate.forward) || gates[0];
  const exitGate = gates.find((gate) => gate.forward) || gates[gates.length - 1];

  function stampGate(gate, arch) {
    for (let row = gate.row; row < gate.row + gate.h; row++) {
      for (let col = gate.col; col < gate.col + gate.w; col++) {
        if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
        const i = idx(col, row);
        tiles[i] = T.CRYPT;
        role[i] = "gate";
        keep[i] = 1;
      }
    }
    if (!arch) return;
    const horizontal = gate.edge === "north" || gate.edge === "south";
    props.push({
      model: "exit_arch",
      kind: "exit",
      x: gate.center.col * TILE_SIZE,
      y: gate.center.row * TILE_SIZE,
      yaw: horizontal ? 0 : Math.PI / 2,
      scale: 1.28,
      overhang: true,
      blocks: [],
      light: "torch",
      to: gate.to,
      name: gate.to,
      text: spec.name,
    });
  }

  for (const gate of gates) stampGate(gate, true);
  const goals = [
    entry.arrival,
    { col: 10, row: 65 },
    SHRINE,
    BOSS,
    ...PACKS.map((pack) => ({ col: pack.col, row: pack.row })),
    exitGate.arrival,
  ];
  connectGoals(tiles, role, cols, rows, goals);
  ribbon(MAIN, 2.05, T.PATH, true, false);
  for (const branch of BRANCHES) ribbon(branch, 1.7, T.PATH, true, false);
  disk(28, 63, 7.4, T.CRYPT, "", false, true);
  disk(BOSS.col, BOSS.row, 12.2, T.GRAVE, "", false, true);
  disk(BOSS.col, BOSS.row, 8.6, T.PATH, "", true, false);
  ribbon(
    [
      { col: 50, row: 63 },
      { col: 58, row: 72 },
      BOSS,
    ],
    1.7,
    T.PATH,
    true,
    false,
  );
  for (const pack of PACKS) disk(pack.col, pack.row, pack.clear, T.GRASS, "", true, false);
  disk(SHRINE.col, SHRINE.row, 2.4, T.PATH, "", true, false);
  disk(10, 65, 2.2, T.PATH, "", true, false);
  disk(entry.arrival.col, entry.arrival.row, 3, T.PATH, "", true, false);
  for (const gate of gates) stampGate(gate, false);

  function clears(col, row, w, h) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = col + x + 0.5;
        const r = row + y + 0.5;
        if (Math.hypot(c - (BOSS.col + 0.5), r - (BOSS.row + 0.5)) < 8.3) return false;
        if (Math.hypot(c - (SHRINE.col + 0.5), r - (SHRINE.row + 0.5)) < 2.7) return false;
        if (Math.hypot(c - (entry.arrival.col + 0.5), r - (entry.arrival.row + 0.5)) < 4.2) return false;
        if (Math.hypot(c - 10.5, r - 65.5) < 2.3) return false;
        if (Math.hypot(c - (exitGate.arrival.col + 0.5), r - (exitGate.arrival.row + 0.5)) < 4.2) return false;
        if (PACKS.some((pack) => Math.hypot(c - (pack.col + 0.5), r - (pack.row + 0.5)) < pack.clear - 0.15)) return false;
      }
    }
    return true;
  }

  function stamp(model, col, row, w, h, yaw, roleName, overhang, allow) {
    if (col < 1 || row < 1 || col + w >= cols - 1 || row + h >= rows - 1) return false;
    if (!clears(col, row, w, h)) return false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(col + x, row + y);
        if (keep[i] || taken[i] || role[i] === "gate") return false;
        if (!allow.has(tiles[i])) return false;
      }
    }
    const fit = overhang ? 0.92 + (hash(col, row) % 8) / 100 : maxScale(model, w, h, yaw);
    if (!(fit > 0.35)) return false;
    const scale = overhang ? Math.min(1.05, fit) : fit * (0.92 + (hash(col + 3, row) % 7) / 80);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(col + x, row + y);
        tiles[i] = T.WALL;
        role[i] = roleName;
        taken[i] = 1;
      }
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
    });
    return true;
  }

  function seek(model, originCol, originRow, w, h, yaw, roleName, reach, overhang, allow) {
    for (let rad = 0; rad <= reach; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (rad && Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          if (stamp(model, originCol + dx, originRow + dy, w, h, yaw, roleName, overhang, allow)) return true;
        }
      }
    }
    return false;
  }

  const wallTiles = new Set([T.WALL]);
  const graveTiles = new Set([T.GRAVE]);
  let walls = 0;
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + 0.11;
    const turn = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    if (Math.abs(turn - Math.PI) < 0.62) continue;
    if (turn < 0.38 || turn > Math.PI * 2 - 0.22) continue;
    const col = Math.round(28 + Math.cos(a) * (15.2 + (hash(i, 3) % 5) * 0.35));
    const row = Math.round(64 + Math.sin(a) * (14.6 + (hash(i, 9) % 4) * 0.4));
    const yaw = Math.atan2(-Math.cos(a), -Math.sin(a)) + ((hash(col, row) % 7) - 3) * 0.06;
    const alongX = Math.abs(Math.cos(yaw)) >= Math.abs(Math.sin(yaw));
    const w = alongX ? 3 : 1;
    const h = alongX ? 1 : 3;
    if (seek("ruin_wall", col, row, w, h, yaw, "ruin", 3, true, wallTiles)) walls += 1;
  }
  if (walls < 8) throw new Error(`Only ${walls} ruined walls found the courtyard.`);

  const stones = ["headstone_a", "headstone_b", "headstone_c"];
  let graves = 0;
  let fences = 0;
  let marks = 0;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + 0.2;
    const turn = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    if (Math.abs(turn - Math.atan2(72 - BOSS.row, 58 - BOSS.col)) < 0.45) continue;
    const rad = 10.3 + (hash(i, 4) % 5) * 0.45;
    const col = Math.round(BOSS.col + Math.cos(a) * rad);
    const row = Math.round(BOSS.row + Math.sin(a) * rad);
    const yaw = a + ((hash(col, row) % 9) - 4) * 0.08;
    const kind = hash(col, row) % 5;
    if (kind === 0) {
      const alongX = Math.abs(Math.cos(yaw)) >= Math.abs(Math.sin(yaw));
      if (seek("iron_fence", col, row, alongX ? 3 : 1, alongX ? 1 : 3, yaw, "fence", 2, true, graveTiles)) fences += 1;
    } else if (kind === 1) {
      if (seek("grave_mark", col, row, 1, 1, yaw, "mark", 2, true, graveTiles)) marks += 1;
    } else if (seek(stones[hash(col, row) % 3], col, row, 1, 1, yaw, "stone", 2, true, graveTiles)) graves += 1;
  }
  if (graves < 8) throw new Error(`Only ${graves} headstones found the burial yard.`);
  if (fences < 4) throw new Error(`Only ${fences} fence runs found the burial yard.`);

  const yardTrees = [
    [52, 70],
    [78, 70],
    [54, 92],
    [76, 90],
    [60, 68],
    [72, 93],
  ];
  for (const [col, row] of yardTrees) {
    const yaw = ((hash(col, row) % 12) - 6) * 0.2;
    seek("tree_dead", col, row, 2, 2, yaw, "tree", 3, true, wallTiles);
  }

  dress(tiles, role, taken, cols, rows, props, clears);

  function stand(col, row) {
    let best = null;
    let bestD = 99;
    for (let rad = 0; rad <= 4; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const c = col + dx;
          const r = row + dy;
          if (c < 2 || r < 2 || c >= cols - 2 || r >= rows - 2) continue;
          if (isSolid(tiles[idx(c, r)])) continue;
          if (Math.hypot(c - BOSS.col, r - BOSS.row) < 8.4) continue;
          if (PACKS.some((pack) => Math.hypot(pack.col - c, pack.row - r) < pack.clear - 1)) continue;
          const dist = Math.hypot(dx, dy);
          if (dist < bestD) {
            bestD = dist;
            best = { col: c, row: r };
          }
        }
      }
      if (best) break;
    }
    return best;
  }

  function decor(model, col, row, yaw, scale, extra) {
    const spot = stand(col, row);
    if (!spot) return false;
    props.push({
      model,
      x: (spot.col + 0.5) * TILE_SIZE,
      y: (spot.row + 0.5) * TILE_SIZE,
      yaw,
      scale,
      overhang: true,
      blocks: [],
      ...extra,
    });
    return true;
  }

  props.push({
    model: "ruin_gate",
    x: 18.2 * TILE_SIZE,
    y: 66.2 * TILE_SIZE,
    yaw: 0.08,
    scale: 1.12,
    overhang: true,
    blocks: [],
  });
  props.push({
    model: "ruin_gate",
    x: 40.4 * TILE_SIZE,
    y: 61.6 * TILE_SIZE,
    yaw: 0.35,
    scale: 0.96,
    overhang: true,
    blocks: [],
  });

  const shrinePos = { x: (SHRINE.col + 0.5) * TILE_SIZE, y: (SHRINE.row + 0.5) * TILE_SIZE };
  props.push({
    model: "shrine_ruin",
    kind: "shrine",
    x: shrinePos.x,
    y: shrinePos.y,
    yaw: -0.4,
    scale: 1.15,
    light: "shrine",
    overhang: true,
    blocks: [],
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: shrinePos.x + 40,
    y: shrinePos.y + 18,
    yaw: 0.4,
    scale: 0.9,
    overhang: true,
    blocks: [],
    text: "A wayside shrine.\nWalk up to it and it remembers you.\nIf you fall, you wake here.",
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (entry.arrival.col + 2.4) * TILE_SIZE,
    y: (entry.arrival.row - 2.1) * TILE_SIZE,
    yaw: 0.2,
    scale: 0.9,
    overhang: true,
    blocks: [],
    text: spec.blurb || spec.name,
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (exitGate.arrival.col - 1.6) * TILE_SIZE,
    y: (exitGate.arrival.row + 2.2) * TILE_SIZE,
    yaw: -0.4,
    scale: 0.88,
    overhang: true,
    blocks: [],
    text: "Gibbet Fields.\nThe east arch leaves the rest.",
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: 54.5 * TILE_SIZE,
    y: 70.5 * TILE_SIZE,
    yaw: 0.6,
    scale: 0.92,
    overhang: true,
    blocks: [],
    text: "Old Tom the Gravedigger.\nHe swings a shovel in a wide arc\nand digs the dead back up.\nKill the risen ones first.",
  });

  const fires = [
    [30, 60],
    [26, 74],
    [36, 36],
    [62, 26],
    [42, 98],
    [96, 32],
    [110, 36],
    [108, 84],
    [28, 90],
    [72, 100],
  ];
  let fireCount = 0;
  for (const [col, row] of fires) {
    if (decor("ember_fire", col, row, ((hash(col, row) % 8) - 4) * 0.1, 1.55, { kind: "fire", light: "fire" })) fireCount += 1;
  }
  if (fireCount < 6) throw new Error("The campfires had no clearing.");

  const door = { x: (entry.arrival.col + 0.5) * TILE_SIZE, y: (entry.arrival.row + 0.5) * TILE_SIZE };
  for (const prop of props) {
    if (prop.kind !== "fire" && prop.kind !== "shrine") continue;
    const dist = Math.hypot(prop.x - door.x, prop.y - door.y);
    if (prop.kind === "shrine") continue;
    if (dist < 460) throw new Error(`A fire sits too close to Brother Aldric (${dist.toFixed(0)}).`);
  }
  const shrineDist = Math.hypot(shrinePos.x - door.x, shrinePos.y - door.y);
  if (shrineDist < 460) throw new Error("The shrine moved off its tile.");

  decor("cart_broken", 34, 70, 0.7, 0.92, {});
  decor("crate", 22, 60, 0.2, 1, {});
  decor("barrel", 23, 61, 0.4, 1, {});
  decor("crate", 33, 58, -0.3, 0.9, {});
  decor("barrel", 36, 72, 1.1, 1, {});
  decor("grave_open", 56, 88, 0.4, 0.9, {});
  decor("grave_open", 74, 86, -0.5, 0.85, {});
  decor("cart_broken", 70, 92, 1.4, 0.88, {});

  const lanterns = [
    [13, 62],
    [12, 69],
    [22, 66],
    [27, 64],
    [32, 70],
    [48, 66],
    [58, 74],
    [74, 74],
    [60, 92],
    [90, 52],
    [108, 60],
  ];
  let lamps = 0;
  for (const [col, row] of lanterns) {
    if (decor("lantern_post", col, row, ((hash(col, row) % 6) - 3) * 0.08, 0.98, { light: "lantern" })) lamps += 1;
  }
  if (lamps < 6) throw new Error("The lanterns had nowhere to stand.");

  scatterLife(tiles, keep, cols, rows, props);

  const bare = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== T.WALL || taken[i]) continue;
    bare.push(i);
  }
  if (bare.length) {
    const i = bare[0];
    throw new Error(`Pilgrim's Rest left ${bare.length} bare walls, first at ${i % cols},${(i / cols) | 0}.`);
  }

  if (openRadius(tiles, cols, rows, BOSS.col, BOSS.row) < 8) {
    throw new Error("Old Tom's arena is cramped.");
  }
  for (const pack of PACKS) {
    const room = openRadius(tiles, cols, rows, pack.col, pack.row);
    if (room < pack.clear) throw new Error(`Pocket ${pack.col},${pack.row} only has open radius ${room}.`);
  }

  const packSpots = PACKS.map((pack) => ({ col: pack.col, row: pack.row })).sort(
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
    art: "pilgrim",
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
    boss: { col: BOSS.col, row: BOSS.row },
    packSpots,
    checkpoint: {
      col: SHRINE.col,
      row: SHRINE.row,
      x: shrinePos.x,
      y: shrinePos.y,
    },
    shape: "A ruined waystation clearing and an overgrown burial yard",
  };
}

function connectGoals(tiles, role, cols, rows, goals) {
  const blockedRole = (i) => role[i] === "gate";
  for (let guard = 0; guard < goals.length + 2; guard++) {
    const seen = flood(tiles, cols, rows, goals[0]);
    const missing = goals.find((goal) => !walkable(tiles, cols, goal.col, goal.row) || !seen[goal.row * cols + goal.col]);
    if (!missing) return;
    const prev = new Int32Array(tiles.length).fill(-1);
    const queue = [missing.row * cols + missing.col];
    prev[queue[0]] = queue[0];
    let hit = -1;
    for (let head = 0; head < queue.length && hit < 0; head++) {
      const index = queue[head];
      if (seen[index] && index !== queue[0]) {
        hit = index;
        break;
      }
      const col = index % cols;
      const row = (index / cols) | 0;
      for (const [nc, nr] of [
        [col + 1, row],
        [col - 1, row],
        [col, row + 1],
        [col, row - 1],
      ]) {
        if (nc <= 1 || nr <= 1 || nc >= cols - 2 || nr >= rows - 2) continue;
        const next = nr * cols + nc;
        if (prev[next] >= 0 || blockedRole(next)) continue;
        prev[next] = index;
        queue.push(next);
      }
    }
    if (hit < 0) throw new Error("Pilgrim's Rest could not join its paths.");
    let cursor = hit;
    while (cursor !== queue[0]) {
      const col = cursor % cols;
      const row = (cursor / cols) | 0;
      for (let y = row - 1; y <= row + 1; y++) {
        for (let x = col - 1; x <= col + 1; x++) {
          if (x <= 1 || y <= 1 || x >= cols - 2 || y >= rows - 2) continue;
          const i = y * cols + x;
          if (blockedRole(i)) continue;
          tiles[i] = T.PATH;
          role[i] = "";
        }
      }
      cursor = prev[cursor];
    }
  }
  throw new Error("Pilgrim's Rest paths still do not meet.");
}

function flood(tiles, cols, rows, origin) {
  const seen = new Uint8Array(tiles.length);
  const start = origin.row * cols + origin.col;
  if (!walkable(tiles, cols, origin.col, origin.row)) return seen;
  const queue = [start];
  seen[start] = 1;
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
      const next = nr * cols + nc;
      if (seen[next] || isSolid(tiles[next])) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return seen;
}

function walkable(tiles, cols, col, row) {
  const rows = tiles.length / cols;
  if (col < 0 || row < 0 || col >= cols || row >= rows) return false;
  return !isSolid(tiles[row * cols + col]);
}

function dress(tiles, role, taken, cols, rows, props, clears) {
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
      const next = nr * cols + nc;
      if (dist[next] <= dist[index] + 1) continue;
      dist[next] = dist[index] + 1;
      queue.push(next);
    }
  }

  function edge(col, row) {
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const c = col + dc;
      const r = row + dr;
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
      if (!isSolid(tiles[r * cols + c])) return { dc, dr };
    }
    return null;
  }

  function put(model, col, row, w, h, yaw, overhang) {
    if (col < 0 || row < 0 || col + w > cols || row + h > rows) return false;
    if (!clears(col, row, w, h)) return false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (row + y) * cols + (col + x);
        if (taken[i] || tiles[i] !== T.WALL || role[i] === "gate") return false;
      }
    }
    const fit = overhang ? 0.9 + (hash(col, row) % 10) / 100 : maxScale(model, w, h, yaw);
    if (!(fit > 0.35)) return false;
    const scale = overhang ? Math.min(1.04, fit) : fit * (0.94 + (hash(col + 1, row) % 6) / 100);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) taken[(row + y) * cols + (col + x)] = 1;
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
    });
    return true;
  }

  const order = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== T.WALL || taken[i]) continue;
    order.push(i);
  }
  order.sort((a, b) => dist[a] - dist[b] || (hash(a, 5) % 997) - (hash(b, 5) % 997));

  const BIG = [
    ["cliff_a", 5, 3],
    ["cliff_b", 5, 3],
    ["outcrop", 4, 3],
    ["cliff_end", 4, 3],
  ];
  const BANKS = [
    ["bank_ridge", 5, 2],
    ["bank_root", 4, 2],
    ["earthen_bank", 4, 2],
  ];
  const deep = order.filter((index) => dist[index] > 5).sort((a, b) => dist[b] - dist[a] || (hash(a, 9) % 97) - (hash(b, 9) % 97));
  const fringe = order.filter((index) => dist[index] <= 5);

  for (const index of deep) {
    if (taken[index]) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const piece = BIG[h % BIG.length];
    const twist = ((h % 7) - 3) * 0.08;
    if (put(piece[0], col, row, piece[1], piece[2], twist, false)) continue;
    if (put(piece[0], col, row, piece[2], piece[1], twist + Math.PI / 2, false)) continue;
    if (put("outcrop", col, row, 4, 3, twist, false)) continue;
    const tree = h % 5 === 0 ? "tree_yew" : h % 3 === 0 ? "tree_pine" : "tree_dead";
    if (put(tree, col, row, 2, 2, (h % 12) * 0.4, true)) continue;
  }
  for (const index of fringe) {
    if (taken[index]) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const beside = edge(col, row);
    const alongX = beside ? beside.dr !== 0 : h % 2 === 0;
    const face = beside ? Math.atan2(-beside.dc, -beside.dr) : (h % 8) * 0.4;
    const lean = face + ((h % 9) - 4) * 0.07;
    const bank = BANKS[h % BANKS.length];
    const w = alongX ? bank[1] : bank[2];
    const tall = alongX ? bank[2] : bank[1];
    if (h % 3 !== 2 && (put(bank[0], col, row, w, tall, lean, true) || put("earthen_bank", col, row, alongX ? 3 : 2, alongX ? 2 : 3, lean, true))) continue;
    if (h % 2 === 0 && put("bramble", col, row, 2, 2, lean, true)) continue;
    if (put("tree_dead", col, row, 2, 2, lean, true)) continue;
    if (put("tree_yew", col, row, 2, 2, lean, true)) continue;
  }
  for (const index of fringe.concat(deep)) {
    if (taken[index]) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const yaw = ((h % 12) - 6) * 0.2;
    if (dist[index] > 4) {
      const tree = h % 4 === 0 ? "tree_yew" : h % 3 === 0 ? "tree_pine" : "tree_dead";
      if (put(tree, col, row, 2, 2, yaw, true)) continue;
    }
    if (put("bramble", col, row, 2, 2, yaw, true)) continue;
    if (put("knoll", col, row, 2, 2, yaw, true)) continue;
    if (h % 5 === 0 && put("rock_b", col, row, 2, 1, yaw, false)) continue;
    if (put("root_wad", col, row, 1, 1, yaw, true)) continue;
    put("knoll", col, row, 1, 1, yaw, true);
  }
}

function scatterLife(tiles, keep, cols, rows, props) {
  let tufts = 0;
  for (let row = 2; row < rows - 2; row++) {
    for (let col = 2; col < cols - 2; col++) {
      const i = row * cols + col;
      if (isSolid(tiles[i]) || keep[i]) continue;
      if (Math.hypot(col - BOSS.col, row - BOSS.row) < 9) continue;
      if (PACKS.some((pack) => Math.hypot(pack.col - col, pack.row - row) < pack.clear - 1)) continue;
      const h = hash(col, row);
      let beside = false;
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const c = col + dc;
        const r = row + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        if (isSolid(tiles[r * cols + c])) beside = true;
      }
      if (!beside) continue;
      if (tufts < 70 && h % 17 === 0) {
        props.push({
          model: "grass_tufts",
          x: (col + 0.5) * TILE_SIZE,
          y: (row + 0.5) * TILE_SIZE,
          yaw: ((h % 12) - 6) * 0.2,
          scale: 0.7,
          overhang: true,
          blocks: [],
        });
        tufts += 1;
      }
    }
  }
}
