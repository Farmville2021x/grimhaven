// North Road and Bridge is open country, not a dungeon maze.
// A muddy cart road follows a river. One stone bridge is the only crossing.
// Trees, cliffs, carts, tents, and the palisade occupy the blocked tiles, so
// the picture and the collision are the same thing.
//
// Model bounds are metres from the glb files. 1 metre = 21 world units.
// One tile is 32 units. Pieces are scaled so the mesh stays on its tiles.
// Trees and the bridge are the exception: the trunk or the parapet blocks,
// and the branches or the deck hang over the path.

import { T, TILE_SIZE, isSolid } from "../shared/tiles.js";

const M = 21;

export const ROAD_MODELS = [
  "road_alder",
  "road_beech",
  "road_dead",
  "road_dead_b",
  "road_snag",
  "road_bush_a",
  "road_bush_b",
  "road_grass",
  "road_fern",
  "road_fern_b",
  "road_reed",
  "road_rock_a",
  "road_rock_b",
  "road_rock_c",
  "road_outcrop",
  "road_outcrop_b",
  "road_cliff_a",
  "road_cliff_b",
  "road_cliff_end",
  "road_log",
  "road_fence",
  "road_gate",
  "road_cart",
  "road_wheel",
  "road_tent",
  "road_palisade",
  "road_watchtower",
  "road_brazier",
  "road_barrel",
  "road_crate",
  "road_milestone",
  "road_pillar",
  "shrine",
  "exit_arch",
  "road_lantern",
  "signpost",
  "bridge_stone",
];

const BOUNDS = {
  road_rock_a: { minX: -0.90, maxX: 0.90, minZ: -0.62, maxZ: 0.62 },
  road_rock_b: { minX: -0.72, maxX: 0.72, minZ: -0.52, maxZ: 0.52 },
  road_rock_c: { minX: -0.56, maxX: 0.56, minZ: -0.42, maxZ: 0.42 },
  road_outcrop: { minX: -2.81, maxX: 2.80, minZ: -0.70, maxZ: 0.69 },
  road_outcrop_b: { minX: -2.45, maxX: 2.45, minZ: -1.60, maxZ: 1.60 },
  road_cliff_a: { minX: -3.70, maxX: 3.70, minZ: -1.20, maxZ: 1.20 },
  road_cliff_b: { minX: -3.60, maxX: 3.60, minZ: -1.15, maxZ: 1.15 },
  road_cliff_end: { minX: -2.30, maxX: 2.30, minZ: -1.20, maxZ: 1.20 },
  road_log: { minX: -1.36, maxX: 1.36, minZ: -0.36, maxZ: 0.36 },
  road_fence: { minX: -1.55, maxX: 1.55, minZ: -0.11, maxZ: 0.11 },
  road_gate: { minX: -1.65, maxX: 1.65, minZ: -0.09, maxZ: 0.09 },
  road_cart: { minX: -1.95, maxX: 1.95, minZ: -1.44, maxZ: 1.44 },
  road_tent: { minX: -1.70, maxX: 1.70, minZ: -1.25, maxZ: 1.25 },
  road_palisade: { minX: -1.74, maxX: 1.74, minZ: -0.66, maxZ: 0.66 },
  road_watchtower: { minX: -1.76, maxX: 1.76, minZ: -1.76, maxZ: 1.76 },
  road_barrel: { minX: -0.41, maxX: 0.41, minZ: -0.41, maxZ: 0.41 },
  road_crate: { minX: -0.36, maxX: 0.36, minZ: -0.18, maxZ: 0.18 },
};

// Deck occupies two columns. The parapets sit on the columns to either side.
const BRIDGE_COL = 56;
const BRIDGE_ROW = 58;
const BRIDGE_LEN = 8;

const NORTH_ROAD = [
  { col: 62, row: 8 },
  { col: 56, row: 18 },
  { col: 76, row: 28 },
  { col: 48, row: 36 },
  { col: 66, row: 48 },
  { col: 57, row: 57 },
];

const SOUTH_ROAD = [
  { col: 57, row: 66 },
  { col: 70, row: 78 },
  { col: 56, row: 90 },
  { col: 48, row: 104 },
  { col: 64, row: 114 },
  { col: 88, row: 118 },
  { col: 108, row: 104 },
  { col: 122, row: 99 },
];

const CAMP_PATH = [
  { col: 48, row: 104 },
  { col: 32, row: 108 },
  { col: 18, row: 100 },
  { col: 36, row: 116 },
];

const POCKETS = [
  { col: 68, row: 22, clear: 7 },
  { col: 50, row: 26, clear: 7 },
  { col: 92, row: 30, clear: 7 },
  { col: 60, row: 44, clear: 7 },
  { col: 42, row: 40, clear: 7 },
  { col: 78, row: 40, clear: 7 },
  { col: 70, row: 78, clear: 7 },
  { col: 52, row: 88, clear: 7 },
  { col: 46, row: 104, clear: 7 },
  { col: 64, row: 114, clear: 7 },
  { col: 84, row: 120, clear: 7 },
  { col: 100, row: 110, clear: 7 },
  { col: 36, row: 118, clear: 7 },
  { col: 104, row: 92, clear: 7 },
];

const CAMP = { col: 18, row: 100 };

function hash(col, row) {
  return (Math.imul(col | 0, 374761393) ^ Math.imul(row | 0, 668265263)) >>> 0;
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function riverWave(col) {
  return Math.sin(col * 0.046) * 6.2 + Math.sin(col * 0.112 + 1.15) * 2.3;
}

function riverCenter(col) {
  const anchor = BRIDGE_COL + 0.5;
  return 62 + riverWave(col) - riverWave(anchor);
}

function riverHalf(col) {
  const dist = Math.abs(col - (BRIDGE_COL + 0.5));
  let half = 3.35 + Math.sin(col * 0.21 + 0.6) * 0.55 + Math.sin(col * 0.07) * 0.35;
  if (dist < 4) half = Math.min(half, 2.65);
  return half;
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
  const wide = 6;
  let rect;
  if (edge === "north") rect = { col: 59, row: 1, w: wide, h: 2 };
  else if (edge === "south") rect = { col: 59, row: rows - 3, w: wide, h: 2 };
  else if (edge === "west") rect = { col: 1, row: 70, w: 2, h: wide };
  else rect = { col: cols - 3, row: 96, w: 2, h: wide };
  const center = { col: rect.col + rect.w / 2, row: rect.row + rect.h / 2 };
  let arrival;
  if (edge === "north") arrival = { col: Math.round(center.col), row: rect.row + rect.h + 4 };
  else if (edge === "south") arrival = { col: Math.round(center.col), row: rect.row - 5 };
  else if (edge === "west") arrival = { col: rect.col + rect.w + 4, row: Math.round(center.row) };
  else arrival = { col: rect.col - 5, row: Math.round(center.row) };
  arrival.col = clamp(arrival.col, 3, cols - 4);
  arrival.row = clamp(arrival.row, 3, rows - 4);
  return { ...gate, ...rect, edge, center, arrival };
}

export function buildNorthRoad(spec) {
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
    if (edgeCell(col, row) && tile !== T.BRIDGE && tile !== T.PATH && tile !== T.WALL) return;
    const i = idx(col, row);
    const locked = role[i];
    if (locked === "water" || locked === "rail" || locked === "gate" || locked === "deck") return;
    tiles[i] = tile;
    if (nextRole) role[i] = nextRole;
    if (held) keep[i] = 1;
  }

  function disk(col, row, radius, tile, nextRole, held, noisy) {
    const r = Math.ceil(radius + (noisy ? 3 : 0));
    for (let y = row - r; y <= row + r; y++) {
      for (let x = col - r; x <= col + r; x++) {
        const n = noisy ? Math.sin(x * 0.37 + y * 0.19) * 1.7 + Math.sin(x * 0.12 - y * 0.27) * 1.15 : 0;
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

  function sealRiver() {
    for (let col = 2; col < cols - 2; col++) {
      const center = riverCenter(col);
      const half = riverHalf(col);
      const top = Math.floor(center - half);
      const bot = Math.ceil(center + half);
      const deck = col === BRIDGE_COL || col === BRIDGE_COL + 1;
      const rail = col === BRIDGE_COL - 1 || col === BRIDGE_COL + 2;
      for (let row = top; row <= bot; row++) {
        if (row <= 1 || row >= rows - 2) continue;
        const i = idx(col, row);
        if (deck && row >= BRIDGE_ROW && row < BRIDGE_ROW + BRIDGE_LEN) {
          tiles[i] = T.BRIDGE;
          role[i] = "deck";
          keep[i] = 1;
        } else if (rail && row >= BRIDGE_ROW && row < BRIDGE_ROW + BRIDGE_LEN) {
          tiles[i] = T.WALL;
          role[i] = "rail";
          keep[i] = 0;
        } else if (!deck && !rail) {
          tiles[i] = T.WATER;
          role[i] = "water";
          keep[i] = 0;
        }
      }
      if (deck || rail) {
        for (let row = BRIDGE_ROW; row < BRIDGE_ROW + BRIDGE_LEN; row++) {
          const i = idx(col, row);
          if (deck) {
            tiles[i] = T.BRIDGE;
            role[i] = "deck";
            keep[i] = 1;
          } else {
            tiles[i] = T.WALL;
            role[i] = "rail";
            keep[i] = 0;
            taken[i] = 0;
          }
        }
      }
    }
  }

  ribbon(NORTH_ROAD, 12, T.GRASS, false, true);
  ribbon(SOUTH_ROAD, 12, T.GRASS, false, true);
  ribbon(CAMP_PATH, 9, T.GRASS, false, true);
  disk(CAMP.col, CAMP.row, 14, T.GRASS, "", false, true);
  for (const pocket of POCKETS) disk(pocket.col, pocket.row, pocket.clear + 2, T.GRASS, "", false, false);

  sealRiver();
  ribbon(NORTH_ROAD, 2.2, T.PATH, true, false);
  ribbon(SOUTH_ROAD, 2.2, T.PATH, true, false);
  ribbon(CAMP_PATH, 1.7, T.PATH, true, false);
  for (const pocket of POCKETS) disk(pocket.col, pocket.row, pocket.clear, T.GRASS, "", true, false);

  const shrine = { col: 74, row: 14 };
  disk(62, 12, 4, T.GRASS, "", true, false);
  disk(shrine.col, shrine.row, 3, T.GRASS, "", true, false);

  const gates = (spec.gates || []).map((gate) => placeGate(gate, cols, rows));
  const entry = gates.find((gate) => !gate.forward) || gates[0];
  const exitGate = gates.find((gate) => gate.forward) || gates[gates.length - 1];

  for (const gate of gates) {
    for (let row = gate.row; row < gate.row + gate.h; row++) {
      for (let col = gate.col; col < gate.col + gate.w; col++) {
        if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
        const i = idx(col, row);
        tiles[i] = T.PATH;
        role[i] = "gate";
        keep[i] = 1;
      }
    }
    const horizontal = gate.edge === "north" || gate.edge === "south";
    const yaw = horizontal ? 0 : Math.PI / 2;
    props.push({
      model: "exit_arch",
      kind: "exit",
      x: gate.center.col * TILE_SIZE,
      y: gate.center.row * TILE_SIZE,
      yaw,
      scale: 1.42,
      overhang: true,
      blocks: [],
      light: "torch",
      to: gate.to,
      name: gate.to,
      text: spec.name,
    });
    // A short mud tongue so the arch is not standing in the forest.
    if (gate.edge === "north") ribbon([{ col: gate.center.col, row: gate.row + gate.h }, { col: gate.arrival.col, row: gate.arrival.row }], 2.4, T.PATH, true, false);
    if (gate.edge === "east") ribbon([{ col: gate.col - 1, row: gate.center.row }, { col: gate.arrival.col, row: gate.arrival.row }], 2.4, T.PATH, true, false);
  }

  const goals = [
    entry.arrival,
    ...POCKETS.map((pocket) => ({ col: pocket.col, row: pocket.row })),
    exitGate.arrival,
    { col: CAMP.col + 8, row: CAMP.row + 2 },
  ];
  connectGoals(tiles, role, cols, rows, goals);
  sealRiver();
  for (const gate of gates) {
    for (let row = gate.row; row < gate.row + gate.h; row++) {
      for (let col = gate.col; col < gate.col + gate.w; col++) {
        if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
        tiles[idx(col, row)] = T.PATH;
        role[idx(col, row)] = "gate";
        keep[idx(col, row)] = 1;
      }
    }
  }
  ribbon(NORTH_ROAD, 2.15, T.PATH, true, false);
  ribbon(SOUTH_ROAD, 2.15, T.PATH, true, false);
  ribbon(CAMP_PATH, 1.6, T.PATH, true, false);
  for (const pocket of POCKETS) disk(pocket.col, pocket.row, pocket.clear, T.GRASS, "", true, false);

  tiles[idx(shrine.col, shrine.row)] = T.GRASS;
  role[idx(shrine.col, shrine.row)] = "";
  keep[idx(shrine.col, shrine.row)] = 1;
  disk(entry.arrival.col, entry.arrival.row, 4, T.PATH, "", true, false);
  disk(shrine.col, shrine.row, 2, T.GRASS, "", true, false);
  sealRiver();

  const railBlocks = [
    { col: BRIDGE_COL - 1, row: BRIDGE_ROW, w: 1, h: BRIDGE_LEN },
    { col: BRIDGE_COL + 2, row: BRIDGE_ROW, w: 1, h: BRIDGE_LEN },
  ];
  for (const block of railBlocks) {
    for (let y = 0; y < block.h; y++) {
      for (let x = 0; x < block.w; x++) taken[idx(block.col + x, block.row + y)] = 1;
    }
  }
  props.push({
    model: "bridge_stone",
    kind: "bridge",
    x: (BRIDGE_COL + 1) * TILE_SIZE,
    y: (BRIDGE_ROW + BRIDGE_LEN / 2) * TILE_SIZE,
    yaw: Math.PI / 2,
    scale: 1,
    overhang: true,
    blocks: railBlocks,
  });
  const bridgeLamps = [
    { col: BRIDGE_COL - 1, row: BRIDGE_ROW - 1 },
    { col: BRIDGE_COL + 2, row: BRIDGE_ROW - 1 },
    { col: BRIDGE_COL - 1, row: BRIDGE_ROW + BRIDGE_LEN },
    { col: BRIDGE_COL + 2, row: BRIDGE_ROW + BRIDGE_LEN },
  ];
  for (const lamp of bridgeLamps) {
    props.push({
      model: "road_lantern",
      x: (lamp.col + 0.5) * TILE_SIZE,
      y: (lamp.row + 0.5) * TILE_SIZE,
      yaw: lamp.col < BRIDGE_COL ? 0.4 : -0.4,
      scale: 1.22,
      light: "lantern",
      overhang: true,
      blocks: [],
    });
  }
  const marks = [
    { col: 64, row: 16, yaw: 0.3 },
    { col: 70, row: 50, yaw: -0.2 },
    { col: 52, row: 84, yaw: 0.5 },
    { col: 90, row: 116, yaw: -0.35 },
  ];
  for (const mark of marks) {
    if (isSolid(tiles[idx(mark.col, mark.row)])) continue;
    props.push({
      model: "road_milestone",
      x: (mark.col + 0.5) * TILE_SIZE,
      y: (mark.row + 0.5) * TILE_SIZE,
      yaw: mark.yaw,
      scale: 1,
      overhang: true,
      blocks: [],
    });
  }

  function clearsPacks(col, row, w, h) {
    const cx = col + w / 2;
    const cy = row + h / 2;
    if (Math.hypot(cx - shrine.col, cy - shrine.row) < 6) return false;
    if (Math.hypot(cx - entry.arrival.col, cy - entry.arrival.row) < 8) return false;
    return POCKETS.every((pocket) => Math.hypot(pocket.col - cx, pocket.row - cy) >= pocket.clear + 1.2);
  }

  function stamp(model, col, row, w, h, yaw, roleName) {
    if (col < 2 || row < 2 || col + w > cols - 2 || row + h > rows - 2) return false;
    if (!clearsPacks(col, row, w, h)) return false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(col + x, row + y);
        if (keep[i] || taken[i]) return false;
        const tile = tiles[i];
        if (tile !== T.GRASS && tile !== T.PATH) return false;
      }
    }
    const fit = maxScale(model, w, h, yaw);
    if (!(fit > 0.45)) return false;
    const scale = fit * (0.94 + (hash(col + 2, row + 1) % 6) / 100);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(col + x, row + y);
        tiles[i] = T.WALL;
        role[i] = roleName;
        taken[i] = 1;
      }
    }
    const spot = originFor(model, col, row, w, h, yaw, scale);
    props.push({
      model,
      x: spot.x,
      y: spot.y,
      yaw,
      scale,
      overhang: false,
      blocks: [{ col, row, w, h }],
    });
    return true;
  }

  function seek(model, originCol, originRow, w, h, yaw, roleName, reach) {
    for (let rad = 0; rad <= reach; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (rad && Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          if (stamp(model, originCol + dx, originRow + dy, w, h, yaw, roleName)) return true;
        }
      }
    }
    return false;
  }

  const carts = [
    { col: 55, row: 13, yaw: 0.85 },
    { col: 72, row: 34, yaw: -1.1 },
    { col: 52, row: 72, yaw: 1.7 },
    { col: 96, row: 100, yaw: 0.35 },
  ];
  let cartCount = 0;
  for (const cart of carts) {
    const along = Math.abs(Math.cos(cart.yaw)) >= Math.abs(Math.sin(cart.yaw));
    const w = along ? 4 : 3;
    const h = along ? 3 : 4;
    if (seek("road_cart", cart.col, cart.row, w, h, cart.yaw, "cart", 6)) cartCount += 1;
  }
  if (cartCount < 3) throw new Error("The fallen carts did not sit on the roadside.");
  for (const prop of props.filter((item) => item.model === "road_cart")) {
    const clutter = [
      ["road_barrel", 28, 18, 0.4],
      ["road_crate", -26, 22, -0.6],
      ["road_wheel", 36, -16, 1.1],
      ["road_barrel", -34, -20, 0.2],
    ];
    for (const [model, dx, dy, yaw] of clutter) {
      props.push({
        model,
        x: prop.x + dx,
        y: prop.y + dy,
        yaw,
        scale: 0.92,
        overhang: true,
        blocks: [],
      });
    }
  }

  const fences = [
    { col: 66, row: 12, yaw: 1.2 },
    { col: 80, row: 26, yaw: 0.35 },
    { col: 40, row: 34, yaw: 1.7 },
    { col: 74, row: 74, yaw: 0.5 },
    { col: 60, row: 96, yaw: 1.2 },
    { col: 112, row: 100, yaw: 0.2 },
    { col: 28, row: 110, yaw: 1.55 },
  ];
  let fenceCount = 0;
  for (const fence of fences) {
    const along = Math.abs(Math.cos(fence.yaw)) >= Math.abs(Math.sin(fence.yaw));
    const w = along ? 3 : 1;
    const h = along ? 1 : 3;
    if (seek("road_fence", fence.col, fence.row, w, h, fence.yaw, "fence", 5)) fenceCount += 1;
  }
  if (fenceCount < 4) throw new Error("The roadside fences had nowhere to stand.");

  const logs = [
    { col: 84, row: 24, yaw: 0.4 },
    { col: 38, row: 42, yaw: 1.2 },
    { col: 80, row: 86, yaw: -0.3 },
    { col: 70, row: 108, yaw: 0.8 },
  ];
  let logCount = 0;
  for (const log of logs) {
    const along = Math.abs(Math.cos(log.yaw)) >= Math.abs(Math.sin(log.yaw));
    const w = along ? 3 : 2;
    const h = along ? 2 : 3;
    if (seek("road_log", log.col, log.row, w, h, log.yaw, "log", 5)) logCount += 1;
  }
  if (logCount < 3) throw new Error("The fallen logs had nowhere to lie.");

  const tents = [
    { col: 20, row: 98, yaw: 0.35 },
    { col: 18, row: 106, yaw: 2.05 },
    { col: 28, row: 96, yaw: -0.5 },
  ];
  let tentCount = 0;
  for (const tent of tents) {
    if (seek("road_tent", tent.col, tent.row, 4, 3, tent.yaw, "tent", 4)) tentCount += 1;
  }
  if (tentCount < 3) throw new Error("The bandit tents did not fit in the clearing.");

  const stakes = [
    { col: 14, row: 100, yaw: 1.55 },
    { col: 14, row: 108, yaw: 1.4 },
    { col: 16, row: 112, yaw: 0.25 },
    { col: 22, row: 112, yaw: 0.15 },
  ];
  let stakeCount = 0;
  for (const stake of stakes) {
    const along = Math.abs(Math.cos(stake.yaw)) >= Math.abs(Math.sin(stake.yaw));
    const w = along ? 5 : 2;
    const h = along ? 2 : 5;
    if (seek("road_palisade", stake.col, stake.row, w, h, stake.yaw, "stake", 4)) stakeCount += 1;
  }
  if (stakeCount < 3) throw new Error("The palisade did not ring the camp.");

  const piles = [
    { model: "road_barrel", col: 26, row: 100 },
    { model: "road_barrel", col: 27, row: 101 },
    { model: "road_crate", col: 25, row: 108 },
    { model: "road_crate", col: 30, row: 104 },
    { model: "road_barrel", col: 22, row: 102 },
    { model: "road_crate", col: 31, row: 98 },
  ];
  for (const pile of piles) {
    const yaw = ((hash(pile.col, pile.row) % 20) - 10) * 0.04;
    seek(pile.model, pile.col, pile.row, 1, 1, yaw, "pile", 3);
  }

  const fires = [
    { col: 24, row: 104 },
    { col: 29, row: 108 },
    { col: 21, row: 100 },
  ];
  let fireCount = 0;
  for (const fire of fires) {
    const col = fire.col;
    const row = fire.row;
    if (col < 2 || row < 2 || isSolid(tiles[idx(col, row)])) continue;
    if (POCKETS.some((pocket) => Math.hypot(pocket.col - col, pocket.row - row) < pocket.clear - 1)) continue;
    props.push({
      model: "road_brazier",
      kind: "fire",
      x: (col + 0.5) * TILE_SIZE,
      y: (row + 0.5) * TILE_SIZE,
      yaw: ((hash(col, row) % 16) - 8) * 0.08,
      scale: 0.96,
      light: "fire",
      overhang: true,
      blocks: [],
    });
    fireCount += 1;
  }
  if (fireCount < 2) throw new Error("The campfires had no clear ground.");

  function plant(model, col, row, yaw) {
    if (col < 2 || row < 2 || col + 2 > cols - 2 || row + 2 > rows - 2) return false;
    if (!clearsPacks(col, row, 2, 2)) return false;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        const i = idx(col + x, row + y);
        if (keep[i] || taken[i]) return false;
        if (tiles[i] !== T.GRASS && tiles[i] !== T.PATH) return false;
      }
    }
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        const i = idx(col + x, row + y);
        tiles[i] = T.WALL;
        role[i] = "tree";
        taken[i] = 1;
      }
    }
    props.push({
      model,
      x: (col + 1) * TILE_SIZE,
      y: (row + 1) * TILE_SIZE,
      yaw,
      scale: 0.94,
      overhang: true,
      blocks: [{ col, row, w: 2, h: 2 }],
    });
    return true;
  }
  function plantNear(model, col, row, yaw) {
    for (let rad = 0; rad <= 5; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (rad && Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          if (plant(model, col + dx, row + dy, yaw)) return true;
        }
      }
    }
    return false;
  }
  plantNear("road_beech", 78, 12, 0.6);
  plantNear("road_alder", 46, 14, 1.4);
  plantNear("road_dead", 58, 22, 2.2);
  seek("road_rock_b", 72, 20, 2, 1, 0.4, "rock", 4);
  seek("road_watchtower", 24, 94, 3, 3, 0.4, "tower", 5);
  seek("road_gate", 32, 112, 3, 1, 0.2, "gate", 4);
  dress(tiles, role, taken, cols, rows, props);
  scatterLife(tiles, keep, cols, rows, props, POCKETS);
  dressBanks(tiles, keep, cols, rows, props, POCKETS);
  placeLights(tiles, cols, rows, props);

  const shrinePos = { x: (shrine.col + 0.5) * TILE_SIZE, y: (shrine.row + 0.5) * TILE_SIZE };
  props.push({
    model: "shrine",
    kind: "shrine",
    x: shrinePos.x,
    y: shrinePos.y,
    yaw: 0.35,
    scale: 1,
    light: "shrine",
    overhang: true,
    blocks: [],
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: shrinePos.x + 34,
    y: shrinePos.y + 8,
    yaw: -0.45,
    scale: 0.9,
    overhang: true,
    blocks: [],
    text: "A wayside shrine.\nWalk up to it and it remembers you.\nIf you fall, you wake here.",
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (entry.arrival.col + 3.4) * TILE_SIZE,
    y: (entry.arrival.row + 1.4) * TILE_SIZE,
    yaw: 0.25,
    scale: 0.92,
    overhang: true,
    blocks: [],
    text: spec.blurb || spec.name,
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (BRIDGE_COL + 4) * TILE_SIZE,
    y: (BRIDGE_ROW - 3) * TILE_SIZE,
    yaw: 0.6,
    scale: 0.9,
    overhang: true,
    blocks: [],
    text: "Stone bridge.\nThe river is the only way across.\nThieves watch both banks.",
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (CAMP.col + 10) * TILE_SIZE,
    y: (CAMP.row + 1) * TILE_SIZE,
    yaw: -0.2,
    scale: 0.88,
    overhang: true,
    blocks: [],
    text: "Bandit camp.\nThe fires stay lit.\nKeep to the road if you can.",
  });

  const bare = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== T.WALL || taken[i]) continue;
    bare.push(i);
  }
  if (bare.length) {
    const i = bare[0];
    throw new Error(`North Road left ${bare.length} bare walls, first at ${i % cols},${(i / cols) | 0}.`);
  }

  for (const pocket of POCKETS) {
    const room = openRadius(tiles, cols, rows, pocket.col, pocket.row);
    if (room < pocket.clear - 1) {
      throw new Error(`Pocket ${pocket.col},${pocket.row} only has open radius ${room}.`);
    }
  }

  const packSpots = POCKETS.map((pocket) => ({ col: pocket.col, row: pocket.row })).sort(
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
    art: "road",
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
    boss: null,
    packSpots,
    checkpoint: {
      col: shrine.col,
      row: shrine.row,
      x: shrinePos.x,
      y: shrinePos.y,
    },
    shape: "Open muddy road along a river, crossed by one stone bridge",
  };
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

function connectGoals(tiles, role, cols, rows, goals) {
  const blockedRole = (i) => role[i] === "water" || role[i] === "rail" || role[i] === "gate" || role[i] === "deck";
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
    if (hit < 0) throw new Error("The north road could not join its paths.");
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
  throw new Error("The north road paths still do not meet.");
}

function walkable(tiles, cols, col, row) {
  const rows = tiles.length / cols;
  if (col < 0 || row < 0 || col >= cols || row >= rows) return false;
  return !isSolid(tiles[row * cols + col]);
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

function dress(tiles, role, taken, cols, rows, props) {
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
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (row + y) * cols + (col + x);
        if (taken[i] || tiles[i] !== T.WALL) return false;
      }
    }
    const fit = overhang ? 0.9 + (hash(col, row) % 14) / 100 : maxScale(model, w, h, yaw);
    if (!(fit > 0.4)) return false;
    const scale = overhang ? Math.min(1.04, fit) : fit * (0.94 + (hash(col + 1, row + 2) % 6) / 100);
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

  const BIG = [
    ["road_cliff_a", 5, 3],
    ["road_cliff_b", 5, 3],
    ["road_outcrop", 4, 3],
    ["road_outcrop_b", 4, 3],
    ["road_cliff_end", 4, 3],
  ];

  function placeBig(col, row, h, yawJ) {
    const start = h % BIG.length;
    for (let n = 0; n < BIG.length; n++) {
      const piece = BIG[(start + n) % BIG.length];
      const yaw = yawJ * 0.35;
      if (put(piece[0], col, row, piece[1], piece[2], yaw, false)) return true;
      if (put(piece[0], col, row, piece[2], piece[1], Math.PI / 2 + yaw, false)) return true;
    }
    return false;
  }

  const order = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== T.WALL || taken[i]) continue;
    order.push(i);
  }
  order.sort((a, b) => dist[a] - dist[b] || (hash(a, 3) % 997) - (hash(b, 3) % 997));

  for (const index of order) {
    if (taken[index] || role[index] === "rail") continue;
    if (dist[index] > 4) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const yaw = ((h % 360) * Math.PI) / 180;
    const clump = Math.sin(col * 0.16) + Math.sin(row * 0.12 + 0.7);
    const tree = clump > 0.55 ? "road_snag" : clump < -0.35 ? "road_beech" : h % 5 === 0 ? "road_dead" : h % 3 === 0 ? "road_dead_b" : "road_alder";
    const beside = edge(col, row) || { dc: 0, dr: 0 };
    const c = beside.dc > 0 ? col - 1 : col;
    const r = beside.dr > 0 ? row - 1 : row;
    if (put(tree, c, r, 2, 2, yaw, true)) continue;
    if (put(tree, col, row, 2, 2, yaw, true)) continue;
  }

  for (const index of order) {
    if (taken[index] || role[index] === "rail") continue;
    if (dist[index] < 3) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    placeBig(col, row, h, ((h % 100) / 100 - 0.5) * 0.4);
  }

  for (const index of order) {
    if (taken[index]) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const yawJ = ((h % 100) / 100 - 0.5) * 0.3;
    if (dist[index] <= 5) {
      const beside = edge(col, row);
      if (beside && h % 3 !== 0) {
        const alongX = beside.dr !== 0;
        const fenceYaw = (alongX ? 0.15 * (h % 5) : Math.PI / 2) + yawJ;
        if (alongX && put("road_fence", col, row, 3, 1, fenceYaw, false)) continue;
        if (!alongX && put("road_fence", col, row, 1, 3, fenceYaw, false)) continue;
      }
      const tree = h % 2 ? "road_snag" : "road_alder";
      if (put(tree, col, row, 2, 2, ((h % 360) * Math.PI) / 180, true)) continue;
    }
    if (placeBig(col, row, h, yawJ)) continue;
    if (put("road_rock_a", col, row, 2, 2, yawJ, false)) continue;
    if (put("road_rock_b", col, row, 2, 1, yawJ, false)) continue;
    if (put("road_rock_b", col, row, 1, 2, Math.PI / 2, false)) continue;
    if (put("road_log", col, row, 3, 2, yawJ, false)) continue;
    put("road_rock_c", col, row, 1, 1, yawJ, false);
  }
}

function dressBanks(tiles, keep, cols, rows, props, pockets) {
  let bushes = 0;
  let tufts = 0;
  let rocks = 0;
  for (let row = 3; row < rows - 3; row++) {
    for (let col = 3; col < cols - 3; col++) {
      const i = row * cols + col;
      if (isSolid(tiles[i]) || keep[i]) continue;
      if (pockets.some((pocket) => Math.hypot(pocket.col - col, pocket.row - row) < pocket.clear)) continue;
      let beside = false;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1]]) {
        const c = col + dc;
        const r = row + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        if (tiles[r * cols + c] === T.WATER) beside = true;
      }
      if (!beside) continue;
      const h = hash(col, row);
      const yaw = ((h % 20) - 10) * 0.12;
      if (bushes < 140 && h % 3 === 0) {
        props.push({
          model: h % 3 === 0 ? "road_reed" : h % 2 ? "road_fern" : "road_bush_a",
          x: (col + 0.5) * TILE_SIZE,
          y: (row + 0.5) * TILE_SIZE,
          yaw,
          scale: 0.84 + (h % 4) * 0.05,
          overhang: true,
          blocks: [],
        });
        bushes += 1;
      } else if (tufts < 70 && h % 3 === 1) {
        props.push({
          model: h % 2 ? "road_fern_b" : "road_grass",
          x: (col + 0.45) * TILE_SIZE,
          y: (row + 0.55) * TILE_SIZE,
          yaw,
          scale: 0.9,
          overhang: true,
          blocks: [],
        });
        tufts += 1;
      } else if (rocks < 40 && h % 9 === 2) {
        props.push({
          model: "road_rock_c",
          x: (col + 0.5) * TILE_SIZE,
          y: (row + 0.5) * TILE_SIZE,
          yaw,
          scale: 0.72,
          overhang: true,
          blocks: [],
        });
        rocks += 1;
      }
    }
  }
}

function scatterLife(tiles, keep, cols, rows, props, pockets) {
  let bushes = 0;
  let tufts = 0;
  for (let row = 2; row < rows - 2; row++) {
    for (let col = 2; col < cols - 2; col++) {
      const i = row * cols + col;
      if (isSolid(tiles[i]) || keep[i]) continue;
      const h = hash(col, row);
      if (pockets.some((pocket) => Math.hypot(pocket.col - col, pocket.row - row) < pocket.clear - 1)) continue;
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
      if (bushes < 140 && h % 9 === 0) {
        props.push({
          model: h % 2 ? "road_bush_b" : "road_bush_a",
          x: (col + 0.35 + (h % 5) * 0.08) * TILE_SIZE,
          y: (row + 0.4) * TILE_SIZE,
          yaw: ((h % 20) - 10) * 0.12,
          scale: 0.82 + (h % 6) * 0.04,
          overhang: true,
          blocks: [],
        });
        bushes += 1;
      } else if (tufts < 200 && h % 7 === 0) {
        props.push({
          model: "road_grass",
          x: (col + 0.5) * TILE_SIZE,
          y: (row + 0.5) * TILE_SIZE,
          yaw: ((h % 16) - 8) * 0.15,
          scale: 0.7 + (h % 5) * 0.07,
          overhang: true,
          blocks: [],
        });
        tufts += 1;
      }
    }
  }
}

function placeLights(tiles, cols, rows, props) {
  const posts = [
    { col: 66, row: 12, lantern: true },
    { col: 52, row: 30, lantern: false },
    { col: 84, row: 36, lantern: true },
    { col: 64, row: 54, lantern: true },
    { col: 74, row: 82, lantern: true },
    { col: 60, row: 100, lantern: false },
    { col: 96, row: 112, lantern: true },
    { col: 116, row: 96, lantern: true },
    { col: 28, row: 104, lantern: false },
  ];
  for (const post of posts) {
    const col = clamp(post.col, 3, cols - 4);
    const row = clamp(post.row, 3, rows - 4);
    if (isSolid(tiles[row * cols + col])) continue;
    props.push({
      model: post.lantern ? "road_lantern" : "road_brazier",
      x: (col + 0.5) * TILE_SIZE,
      y: (row + 0.5) * TILE_SIZE,
      yaw: ((hash(col, row) % 10) - 5) * 0.08,
      scale: 0.96,
      light: post.lantern ? "lantern" : "fire",
      overhang: true,
      blocks: [],
    });
  }
}
