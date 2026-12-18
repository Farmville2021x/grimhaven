// Gallows Road is a narrow rutted lane through dark woods.
// Mossy banks, dead trees, and nooses occupy the blocked tiles, so the
// picture and the collision are the same thing.
//
// Model bounds are metres from the glb files. 1 metre = 21 world units.
// One tile is 32 units. Trees and banks overhang the lane. Their trunks
// and berms stand on blocked ground.

import { T, TILE_SIZE, isSolid } from "../shared/tiles.js";

const M = 21;

export const GALLOWS_MODELS = [
  "gallows_tree",
  "gallows_tree_b",
  "crow",
  "bramble",
  "milestone",
  "earthen_bank",
  "bank_ridge",
  "bank_root",
  "knoll",
  "root_wad",
  "tree_oak",
  "tree_pine",
  "tree_dead",
  "tree_yew",
  "bush_a",
  "bush_b",
  "grass_tufts",
  "rock_a",
  "rock_b",
  "rock_c",
  "outcrop",
  "cliff_a",
  "cliff_b",
  "cliff_end",
  "log",
  "fence_wood",
  "gibbet",
  "shrine",
  "exit_arch",
  "lantern_post",
  "signpost",
];

const BOUNDS = {
  rock_a: { minX: -1.12, maxX: 1.29, minZ: -0.96, maxZ: 0.91 },
  rock_b: { minX: -0.73, maxX: 1.27, minZ: -0.79, maxZ: 0.71 },
  rock_c: { minX: -0.75, maxX: 0.9, minZ: -0.56, maxZ: 0.74 },
  outcrop: { minX: -3, maxX: 3.01, minZ: -1.73, maxZ: 2.01 },
  cliff_a: { minX: -3.88, maxX: 3.65, minZ: -1.93, maxZ: 2.58 },
  cliff_b: { minX: -3.99, maxX: 3.69, minZ: -2.02, maxZ: 2.6 },
  cliff_end: { minX: -3.14, maxX: 2.63, minZ: -1.66, maxZ: 2.4 },
  log: { minX: -1.94, maxX: 1.86, minZ: -1, maxZ: 0.72 },
  fence_wood: { minX: -1.76, maxX: 1.97, minZ: -0.28, maxZ: 0.37 },
};

const ROAD = [
  { col: 8, row: 62 },
  { col: 26, row: 56 },
  { col: 40, row: 38 },
  { col: 58, row: 28 },
  { col: 76, row: 34 },
  { col: 84, row: 54 },
  { col: 102, row: 42 },
  { col: 118, row: 28 },
  { col: 122, row: 64 },
];

const SOUTH = [
  { col: 26, row: 56 },
  { col: 46, row: 66 },
  { col: 32, row: 82 },
  { col: 50, row: 96 },
  { col: 72, row: 88 },
  { col: 90, row: 74 },
  { col: 104, row: 86 },
  { col: 112, row: 58 },
  { col: 122, row: 64 },
];

const POCKETS = [
  { col: 26, row: 56, clear: 7 },
  { col: 40, row: 38, clear: 7 },
  { col: 58, row: 28, clear: 7 },
  { col: 76, row: 34, clear: 7 },
  { col: 64, row: 52, clear: 7 },
  { col: 46, row: 66, clear: 7 },
  { col: 32, row: 82, clear: 7 },
  { col: 50, row: 96, clear: 7 },
  { col: 72, row: 88, clear: 7 },
  { col: 90, row: 74, clear: 7 },
  { col: 84, row: 54, clear: 7 },
  { col: 102, row: 42, clear: 7 },
  { col: 118, row: 28, clear: 7 },
  { col: 112, row: 58, clear: 7 },
  { col: 104, row: 86, clear: 7 },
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
  const edge = gate.edge || "west";
  const wide = 6;
  let rect;
  if (edge === "west") rect = { col: 1, row: 59, w: 2, h: wide };
  else if (edge === "east") rect = { col: cols - 3, row: 61, w: 2, h: wide };
  else if (edge === "north") rect = { col: 59, row: 1, w: wide, h: 2 };
  else rect = { col: 59, row: rows - 3, w: wide, h: 2 };
  const center = { col: rect.col + rect.w / 2, row: rect.row + rect.h / 2 };
  let arrival;
  if (edge === "west") arrival = { col: rect.col + rect.w + 4, row: Math.round(center.row) };
  else if (edge === "east") arrival = { col: rect.col - 5, row: Math.round(center.row) };
  else if (edge === "north") arrival = { col: Math.round(center.col), row: rect.row + rect.h + 4 };
  else arrival = { col: Math.round(center.col), row: rect.row - 5 };
  arrival.col = clamp(arrival.col, 3, cols - 4);
  arrival.row = clamp(arrival.row, 3, rows - 4);
  return { ...gate, ...rect, edge, center, arrival };
}

export function buildGallows(spec) {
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
    if (edgeCell(col, row) && tile !== T.PATH && tile !== T.WALL) return;
    const i = idx(col, row);
    const locked = role[i];
    if (locked === "gate") return;
    tiles[i] = tile;
    if (nextRole) role[i] = nextRole;
    if (held) keep[i] = 1;
  }

  function disk(col, row, radius, tile, nextRole, held, noisy) {
    const r = Math.ceil(radius + (noisy ? 2.4 : 0));
    for (let y = row - r; y <= row + r; y++) {
      for (let x = col - r; x <= col + r; x++) {
        const n = noisy ? Math.sin(x * 0.41 + y * 0.17) * 1.35 + Math.sin(x * 0.11 - y * 0.29) * 0.9 : 0;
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

  ribbon(ROAD, 5.1, T.GRASS, false, true);
  ribbon(SOUTH, 4.6, T.GRASS, false, true);
  ribbon([{ col: 84, row: 54 }, { col: 64, row: 52 }], 4.4, T.GRASS, false, true);
  for (const pocket of POCKETS) disk(pocket.col, pocket.row, pocket.clear + 2.2, T.GRASS, "", false, false);

  const shrine = { col: 14, row: 50 };
  disk(shrine.col, shrine.row, 3.2, T.GRASS, "", true, false);

  ribbon(ROAD, 2.05, T.PATH, true, false);
  ribbon(SOUTH, 1.85, T.PATH, true, false);
  ribbon([{ col: 84, row: 54 }, { col: 64, row: 52 }], 1.7, T.PATH, true, false);
  for (const pocket of POCKETS) disk(pocket.col, pocket.row, pocket.clear, T.GRASS, "", true, false);
  disk(shrine.col, shrine.row, 2.4, T.GRASS, "", true, false);

  const gates = (spec.gates || []).map((gate) => placeGate(gate, cols, rows));
  const entry = gates.find((gate) => !gate.forward) || gates[0];
  const exitGate = gates.find((gate) => gate.forward) || gates[gates.length - 1];

  function stampGate(gate, arch) {
    for (let row = gate.row; row < gate.row + gate.h; row++) {
      for (let col = gate.col; col < gate.col + gate.w; col++) {
        if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
        const i = idx(col, row);
        tiles[i] = T.PATH;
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
      scale: 1.35,
      overhang: true,
      blocks: [],
      light: "torch",
      to: gate.to,
      name: gate.to,
      text: spec.name,
    });
    if (gate.edge === "west") {
      ribbon(
        [
          { col: gate.col + gate.w, row: gate.center.row },
          { col: gate.arrival.col, row: gate.arrival.row },
        ],
        2.5,
        T.PATH,
        true,
        false,
      );
    }
    if (gate.edge === "east") {
      ribbon(
        [
          { col: gate.col - 1, row: gate.center.row },
          { col: gate.arrival.col, row: gate.arrival.row },
        ],
        2.5,
        T.PATH,
        true,
        false,
      );
    }
  }

  for (const gate of gates) stampGate(gate, true);
  const goals = [entry.arrival, shrine, ...POCKETS.map((pocket) => ({ col: pocket.col, row: pocket.row })), exitGate.arrival];
  connectGoals(tiles, role, cols, rows, goals);
  for (const pocket of POCKETS) disk(pocket.col, pocket.row, pocket.clear, T.GRASS, "", true, false);
  disk(shrine.col, shrine.row, 2.2, T.GRASS, "", true, false);
  ribbon(ROAD, 2.25, T.PATH, true, false);
  ribbon(SOUTH, 2.05, T.PATH, true, false);
  ribbon([{ col: 84, row: 54 }, { col: 64, row: 52 }], 1.45, T.PATH, true, false);
  disk(entry.arrival.col, entry.arrival.row, 3.2, T.PATH, "", true, false);
  disk(shrine.col, shrine.row, 2, T.GRASS, "", true, false);
  for (const gate of gates) stampGate(gate, false);

  function clearsPacks(col, row, w, h) {
    const cx = col + w / 2;
    const cy = row + h / 2;
    if (Math.hypot(cx - shrine.col, cy - shrine.row) < 6) return false;
    if (Math.hypot(cx - entry.arrival.col, cy - entry.arrival.row) < 7) return false;
    if (Math.hypot(cx - exitGate.arrival.col, cy - exitGate.arrival.row) < 6) return false;
    return POCKETS.every((pocket) => Math.hypot(pocket.col - cx, pocket.row - cy) >= pocket.clear + 1.35);
  }

  function plantTree(model, col, row, yaw) {
    if (col < 2 || row < 2 || col + 2 > cols - 2 || row + 2 > rows - 2) return false;
    if (!clearsPacks(col, row, 2, 2)) return false;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        const i = idx(col + x, row + y);
        if (keep[i] || taken[i] || tiles[i] !== T.WALL) return false;
      }
    }
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        const i = idx(col + x, row + y);
        taken[i] = 1;
        role[i] = "noose";
      }
    }
    const branch = model === "gallows_tree_b" ? -1.65 : 1.65;
    props.push({
      model,
      x: (col + 1) * TILE_SIZE,
      y: (row + 1) * TILE_SIZE,
      yaw,
      scale: 0.96,
      overhang: true,
      branch,
      blocks: [{ col, row, w: 2, h: 2 }],
    });
    return true;
  }

  function putBank(col, row, yaw) {
    const along = Math.abs(Math.cos(yaw)) >= Math.abs(Math.sin(yaw));
    const w = along ? 3 : 2;
    const h = along ? 2 : 3;
    if (col < 2 || row < 2 || col + w > cols - 2 || row + h > rows - 2) return false;
    if (!clearsPacks(col, row, w, h)) return false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(col + x, row + y);
        if (keep[i] || taken[i] || tiles[i] !== T.WALL) return false;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) taken[idx(col + x, row + y)] = 1;
    }
    props.push({
      model: "earthen_bank",
      x: (col + w / 2) * TILE_SIZE,
      y: (row + h / 2) * TILE_SIZE,
      yaw,
      scale: 1.05,
      overhang: true,
      blocks: [{ col, row, w, h }],
    });
    return true;
  }

  function beside(points, every, plant) {
    let n = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const dx = b.col - a.col;
      const dy = b.row - a.row;
      const len = Math.hypot(dx, dy) || 1;
      const px = -dy / len;
      const py = dx / len;
      const steps = Math.max(1, Math.ceil(len / every));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const col = a.col + dx * t;
        const row = a.row + dy * t;
        for (const side of [1, -1]) {
          if (hash(Math.round(col) + side * 3, Math.round(row)) % 5 === 0) continue;
          const dc = -side * px;
          const dr = -side * py;
          const yaw = Math.atan2(-dr, dc);
          let planted = false;
          for (let d = 3; d <= 9 && !planted; d++) {
            const c = Math.round(col + px * side * d);
            const r = Math.round(row + py * side * d);
            planted = plant(c, r, yaw, side);
          }
          if (planted) n += 1;
        }
      }
    }
    return n;
  }

  const trees = beside(ROAD, 7, (col, row, yaw) => {
    const model = hash(col, row) % 2 ? "gallows_tree" : "gallows_tree_b";
    return plantTree(model, col - 1, row - 1, yaw);
  });
  const southTrees = beside(SOUTH, 9, (col, row, yaw) => {
    const model = hash(col + 4, row) % 2 ? "gallows_tree_b" : "gallows_tree";
    return plantTree(model, col - 1, row - 1, yaw);
  });
  const banks = beside(ROAD, 8, (col, row, yaw) => putBank(col, row, yaw + Math.PI / 2));
  if (trees + southTrees < 8) throw new Error(`Only ${trees + southTrees} noose trees found the roadside.`);
  if (banks < 6) throw new Error(`Only ${banks} earthen banks found the roadside.`);

  function seek(model, originCol, originRow, w, h, yaw, roleName, reach, overhang) {
    for (let rad = 0; rad <= reach; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (rad && Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          if (stamp(model, originCol + dx, originRow + dy, w, h, yaw, roleName, overhang)) return true;
        }
      }
    }
    return false;
  }

  function stamp(model, col, row, w, h, yaw, roleName, overhang) {
    if (col < 2 || row < 2 || col + w > cols - 2 || row + h > rows - 2) return false;
    if (!clearsPacks(col, row, w, h)) return false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(col + x, row + y);
        if (keep[i] || taken[i]) return false;
        if (tiles[i] === T.PATH) return false;
        if (tiles[i] !== T.GRASS && tiles[i] !== T.WALL) return false;
        if (!overhang && tiles[i] === T.WALL) return false;
      }
    }
    const fit = overhang ? 0.96 : maxScale(model, w, h, yaw);
    if (!(fit > 0.4)) return false;
    const scale = fit * (0.94 + (hash(col, row) % 6) / 80);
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

  const gibbets = [
    { col: 30, row: 48, yaw: 0.4 },
    { col: 48, row: 32, yaw: 1.2 },
    { col: 70, row: 42, yaw: -0.6 },
    { col: 96, row: 48, yaw: 0.8 },
    { col: 40, row: 74, yaw: 1.7 },
    { col: 80, row: 80, yaw: 0.2 },
  ];
  let gibbetCount = 0;
  for (const post of gibbets) {
    if (seek("gibbet", post.col, post.row, 2, 2, post.yaw, "gibbet", 6, true)) gibbetCount += 1;
  }
  if (gibbetCount < 3) throw new Error("The gibbet posts had nowhere to stand.");

  const logs = [
    { col: 34, row: 46, yaw: 0.5 },
    { col: 66, row: 40, yaw: 1.3 },
    { col: 54, row: 74, yaw: -0.4 },
    { col: 96, row: 66, yaw: 0.9 },
  ];
  let logCount = 0;
  for (const log of logs) {
    const along = Math.abs(Math.cos(log.yaw)) >= Math.abs(Math.sin(log.yaw));
    const w = along ? 3 : 2;
    const h = along ? 2 : 3;
    if (seek("log", log.col, log.row, w, h, log.yaw, "log", 5, false)) logCount += 1;
  }
  if (logCount < 2) throw new Error("The fallen logs had nowhere to lie.");

  dress(tiles, role, taken, cols, rows, props, clearsPacks);
  scatterLife(tiles, keep, cols, rows, props);
  placeLights(tiles, cols, rows, props);
  placeMarks(tiles, cols, rows, props);
  perchCrows(props);

  const shrinePos = { x: (shrine.col + 0.5) * TILE_SIZE, y: (shrine.row + 0.5) * TILE_SIZE };
  props.push({
    model: "shrine",
    kind: "shrine",
    x: shrinePos.x,
    y: shrinePos.y,
    yaw: 0.5,
    scale: 1,
    light: "shrine",
    overhang: true,
    blocks: [],
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: shrinePos.x + 36,
    y: shrinePos.y - 10,
    yaw: -0.4,
    scale: 0.9,
    overhang: true,
    blocks: [],
    text: "A wayside shrine.\nWalk up to it and it remembers you.\nIf you fall, you wake here.",
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (entry.arrival.col + 2.6) * TILE_SIZE,
    y: (entry.arrival.row - 2.2) * TILE_SIZE,
    yaw: 0.35,
    scale: 0.92,
    overhang: true,
    blocks: [],
    text: spec.blurb || spec.name,
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (exitGate.arrival.col - 1.5) * TILE_SIZE,
    y: (exitGate.arrival.row + 2.4) * TILE_SIZE,
    yaw: -0.5,
    scale: 0.88,
    overhang: true,
    blocks: [],
    text: "Pilgrim's Rest.\nThe east arch leaves the road.",
  });

  for (const spot of [
    { col: 34, row: 48 },
    { col: 70, row: 40 },
    { col: 48, row: 86 },
    { col: 100, row: 64 },
  ]) {
    props.push({
      kind: "mist",
      x: spot.col * TILE_SIZE,
      y: spot.row * TILE_SIZE,
      w: 480,
      h: 260,
      lift: 4,
    });
  }

  const bare = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== T.WALL || taken[i]) continue;
    bare.push(i);
  }
  if (bare.length) {
    const i = bare[0];
    throw new Error(`Gallows Road left ${bare.length} bare walls, first at ${i % cols},${(i / cols) | 0}.`);
  }

  for (const pocket of POCKETS) {
    const room = openRadius(tiles, cols, rows, pocket.col, pocket.row);
    if (room < pocket.clear - 1) throw new Error(`Pocket ${pocket.col},${pocket.row} only has open radius ${room}.`);
  }

  const nooseTrees = props.filter((prop) => prop.model === "gallows_tree" || prop.model === "gallows_tree_b").length;
  const crows = props.filter((prop) => prop.model === "crow").length;
  if (nooseTrees < 8) throw new Error(`Only ${nooseTrees} noose trees were placed.`);
  if (crows < 5) throw new Error(`Only ${crows} crows found a branch.`);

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
    art: "gallows",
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
    shape: "A sunken rutted road through gallows trees, between mossy banks",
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
    if (hit < 0) throw new Error("Gallows Road could not join its paths.");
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
  throw new Error("Gallows Road paths still do not meet.");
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

function dress(tiles, role, taken, cols, rows, props, clearsPacks) {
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
    const fit = overhang ? 0.9 + (hash(col, row) % 12) / 100 : maxScale(model, w, h, yaw);
    if (!(fit > 0.4)) return false;
    const scale = overhang ? Math.min(1.02, fit) : fit * (0.94 + (hash(col + 1, row) % 6) / 100);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) taken[(row + y) * cols + (col + x)] = 1;
    }
    const spot = overhang
      ? { x: (col + w / 2) * TILE_SIZE, y: (row + h / 2) * TILE_SIZE }
      : originFor(model, col, row, w, h, yaw, scale);
    const prop = {
      model,
      x: spot.x,
      y: spot.y,
      yaw,
      scale,
      overhang: !!overhang,
      blocks: [{ col, row, w, h }],
    };
    if (model === "gallows_tree" || model === "gallows_tree_b") prop.branch = model === "gallows_tree_b" ? -1.65 : 1.65;
    props.push(prop);
    return true;
  }

  const order = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== T.WALL || taken[i]) continue;
    order.push(i);
  }
  order.sort((a, b) => dist[a] - dist[b] || (hash(a, 5) % 997) - (hash(b, 5) % 997));

  for (const index of order) {
    if (taken[index]) continue;
    if (dist[index] > 3) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const beside = edge(col, row);
    if (!beside) continue;
    const yaw = Math.atan2(-beside.dr, beside.dc);
    if (h % 4 === 0 && put("earthen_bank", col, row, beside.dr ? 2 : 3, beside.dr ? 3 : 2, yaw + Math.PI / 2, true)) continue;
    if (h % 3 !== 2) {
      const model = h % 2 ? "gallows_tree" : "gallows_tree_b";
      const c = beside.dc > 0 ? col - 1 : col;
      const r = beside.dr > 0 ? row - 1 : row;
      if (put(model, c, r, 2, 2, yaw, true)) continue;
      if (put(model, col, row, 2, 2, yaw, true)) continue;
    }
    if (h % 2 === 0 && put("bramble", col, row, 2, 2, yaw, true)) continue;
  }

  const BIG = [
    ["cliff_a", 5, 3],
    ["cliff_b", 5, 3],
    ["outcrop", 4, 3],
    ["cliff_end", 4, 3],
  ];

  const deep = order.filter((index) => dist[index] > 5).sort((a, b) => dist[b] - dist[a] || (hash(a, 9) % 97) - (hash(b, 9) % 97));
  const fringe = order.filter((index) => dist[index] <= 5);
  for (const index of deep) {
    if (taken[index]) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const piece = BIG[h % BIG.length];
    if (put(piece[0], col, row, piece[1], piece[2], (h % 5) * 0.18, false)) continue;
    if (put(piece[0], col, row, piece[2], piece[1], Math.PI / 2, false)) continue;
    if (put("outcrop", col, row, 4, 3, (h % 6) * 0.2, false)) continue;
    if (h % 7 === 0 && put("rock_a", col, row, 2, 2, (h % 8) * 0.4, false)) continue;
    const tree = h % 2 ? "tree_oak" : "tree_dead";
    if (put(tree, col, row, 2, 2, (h % 12) * 0.4, true)) continue;
  }
  const BANKS = [
    ["bank_ridge", 5, 2],
    ["bank_root", 4, 2],
    ["earthen_bank", 4, 2],
  ];
  for (const index of fringe) {
    if (taken[index]) continue;
    if (dist[index] > 4) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const beside = edge(col, row);
    const alongX = beside ? beside.dr !== 0 : h % 2 === 0;
    const yaw = (alongX ? 0 : Math.PI / 2) + ((h % 11) - 5) * 0.07;
    if (h % 9 === 0) {
      const boulder = h % 3 === 0 ? "rock_b" : h % 3 === 1 ? "rock_a" : "outcrop";
      const bw = boulder === "outcrop" ? 3 : 2;
      const bh = boulder === "rock_b" ? 1 : 2;
      if (put(boulder, col, row, alongX ? bw : bh, alongX ? bh : bw, yaw + h, false)) continue;
    }
    let banked = false;
    const orderBanks = [BANKS[h % BANKS.length], BANKS[(h + 1) % BANKS.length], ["earthen_bank", 3, 2], ["bank_root", 2, 2]];
    for (const bank of orderBanks) {
      const len = bank[1];
      const thick = bank[2];
      const w = alongX ? len : thick;
      const tall = alongX ? thick : len;
      const c = col - Math.floor((w - 1) / 2);
      const r = row - Math.floor((tall - 1) / 2);
      if (put(bank[0], c, r, w, tall, yaw, true) || put(bank[0], col, row, w, tall, yaw, true)) {
        banked = true;
        break;
      }
    }
    if (banked) continue;
    if (h % 2 === 0 && put("bramble", col, row, 2, 2, yaw, true)) continue;
  }
  for (const index of fringe.concat(deep)) {
    if (taken[index]) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const yaw = ((h % 360) * Math.PI) / 180 + ((h % 7) - 3) * 0.08;
    if (dist[index] > 3) {
      const tree = h % 5 === 0 ? "tree_dead" : h % 5 === 1 ? "tree_yew" : h % 2 ? "tree_oak" : "tree_pine";
      if (put(tree, col, row, 2, 2, yaw, true)) continue;
    }
    if (h % 5 === 0 && put("bramble", col, row, 2, 2, yaw, true)) continue;
    if (dist[index] <= 7) {
      if (put("bramble", col, row, 2, 2, yaw, true)) continue;
      if (put("root_wad", col, row, 2, 2, yaw, true)) continue;
      if (put("root_wad", col, row, 1, 1, yaw, true)) continue;
    }
    if (h % 7 === 0 && put("rock_b", col, row, 2, 1, yaw, false)) continue;
    if (dist[index] > 8 && put("knoll", col, row, 2, 2, yaw, true)) continue;
    if (put("root_wad", col, row, 1, 1, yaw, true)) continue;
    put("knoll", col, row, 1, 1, yaw, true);
  }
}

function scatterLife(tiles, keep, cols, rows, props) {
  let bushes = 0;
  let tufts = 0;
  for (let row = 2; row < rows - 2; row++) {
    for (let col = 2; col < cols - 2; col++) {
      const i = row * cols + col;
      if (isSolid(tiles[i]) || keep[i]) continue;
      if (POCKETS.some((pocket) => Math.hypot(pocket.col - col, pocket.row - row) < pocket.clear - 1)) continue;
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
      if (bushes < 80 && h % 11 === 0) {
        props.push({
          model: h % 2 ? "bush_b" : "bush_a",
          x: (col + 0.4) * TILE_SIZE,
          y: (row + 0.45) * TILE_SIZE,
          yaw: ((h % 16) - 8) * 0.12,
          scale: 0.8,
          overhang: true,
          blocks: [],
        });
        bushes += 1;
      } else if (tufts < 110 && h % 9 === 0) {
        props.push({
          model: "grass_tufts",
          x: (col + 0.5) * TILE_SIZE,
          y: (row + 0.5) * TILE_SIZE,
          yaw: ((h % 12) - 6) * 0.2,
          scale: 0.72,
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
    { col: 16, row: 60 },
    { col: 32, row: 50 },
    { col: 48, row: 34 },
    { col: 70, row: 30 },
    { col: 90, row: 48 },
    { col: 108, row: 36 },
    { col: 40, row: 72 },
    { col: 58, row: 90 },
    { col: 86, row: 80 },
    { col: 114, row: 66 },
  ];
  let count = 0;
  for (const post of posts) {
    let col = clamp(post.col, 3, cols - 4);
    let row = clamp(post.row, 3, rows - 4);
    if (isSolid(tiles[row * cols + col]) || POCKETS.some((pocket) => Math.hypot(pocket.col - col, pocket.row - row) < pocket.clear - 2)) {
      let found = false;
      for (let rad = 1; rad <= 5 && !found; rad++) {
        for (let dy = -rad; dy <= rad && !found; dy++) {
          for (let dx = -rad; dx <= rad; dx++) {
            const c = col + dx;
            const r = row + dy;
            if (c < 3 || r < 3 || c >= cols - 3 || r >= rows - 3) continue;
            if (isSolid(tiles[r * cols + c])) continue;
            if (POCKETS.some((pocket) => Math.hypot(pocket.col - c, pocket.row - r) < pocket.clear - 2)) continue;
            col = c;
            row = r;
            found = true;
            break;
          }
        }
      }
      if (!found) continue;
    }
    props.push({
      model: "lantern_post",
      x: (col + 0.5) * TILE_SIZE,
      y: (row + 0.5) * TILE_SIZE,
      yaw: ((hash(col, row) % 10) - 5) * 0.08,
      scale: 0.98,
      light: "lantern",
      overhang: true,
      blocks: [],
    });
    count += 1;
  }
  if (count < 6) throw new Error("The road lanterns had no shoulder to hang from.");
}

function placeMarks(tiles, cols, rows, props) {
  const spots = [
    { col: 22, row: 64 },
    { col: 52, row: 36 },
    { col: 78, row: 46 },
    { col: 100, row: 52 },
    { col: 60, row: 84 },
  ];
  let count = 0;
  for (const spot of spots) {
    let col = spot.col;
    let row = spot.row;
    if (isSolid(tiles[row * cols + col])) {
      let found = false;
      for (let rad = 1; rad <= 4 && !found; rad++) {
        for (let dy = -rad; dy <= rad && !found; dy++) {
          for (let dx = -rad; dx <= rad; dx++) {
            const c = col + dx;
            const r = row + dy;
            if (c < 3 || r < 3 || c >= cols - 3 || r >= rows - 3) continue;
            if (isSolid(tiles[r * cols + c])) continue;
            col = c;
            row = r;
            found = true;
            break;
          }
        }
      }
      if (!found) continue;
    }
    if (POCKETS.some((pocket) => Math.hypot(pocket.col - col, pocket.row - row) < 3)) continue;
    props.push({
      model: "milestone",
      x: (col + 0.5) * TILE_SIZE,
      y: (row + 0.5) * TILE_SIZE,
      yaw: ((hash(col, row) % 8) - 4) * 0.08,
      scale: 1.15,
      overhang: true,
      blocks: [],
    });
    count += 1;
  }
  if (count < 3) throw new Error("The milestones had no roadside.");
}

function perchCrows(props) {
  const trees = props.filter((prop) => prop.model === "gallows_tree" || prop.model === "gallows_tree_b");
  let count = 0;
  trees.forEach((tree, index) => {
    if (index % 2 !== 0) return;
    const scale = 21 * (tree.scale || 1);
    const yaw = tree.yaw || 0;
    const lx = tree.branch || 1.65;
    const lz = 0.06;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    props.push({
      model: "crow",
      x: tree.x + (lx * cos + lz * sin) * scale,
      y: tree.y + (-lx * sin + lz * cos) * scale,
      lift: 4.58 * scale,
      yaw: yaw + (index % 4 === 0 ? 0.35 : -0.25),
      scale: 1.8,
      overhang: true,
      blocks: [],
    });
    count += 1;
  });
  if (count < 5) throw new Error("The crows had no branches.");
}
