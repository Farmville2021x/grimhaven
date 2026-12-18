// Barrow Downs is open windswept moor, not a dungeon maze.
// A peat trail wanders between grassy burial mounds, standing-stone
// circles, and rocky ravines. Cliffs, mounds, and stones occupy the
// blocked tiles, so the picture and the collision are the same thing.
//
// Model bounds are metres from the glb files. 1 metre = 21 world units.
// One tile is 32 units. Pieces are scaled so the mesh stays on its tiles.
// Trees are the exception: the trunk blocks, and the branches hang over.

import { T, TILE_SIZE, isSolid } from "../shared/tiles.js";

const M = 21;

export const BARROW_MODELS = [
  "burial_mound",
  "standing_stone",
  "standing_stone_pair",
  "tree_pine",
  "tree_dead",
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
  "shrine",
  "exit_arch",
  "torch_post",
  "lantern_post",
  "signpost",
];

const BOUNDS = {
  burial_mound: { minX: -3.91, maxX: 4.01, minZ: -3.22, maxZ: 3.48 },
  standing_stone: { minX: -0.59, maxX: 0.98, minZ: -0.58, maxZ: 0.42 },
  standing_stone_pair: { minX: -1.72, maxX: 1.92, minZ: -1.88, maxZ: 0.41 },
  rock_a: { minX: -1.12, maxX: 1.29, minZ: -0.96, maxZ: 0.91 },
  rock_b: { minX: -0.73, maxX: 1.27, minZ: -0.79, maxZ: 0.71 },
  rock_c: { minX: -0.75, maxX: 0.9, minZ: -0.56, maxZ: 0.74 },
  outcrop: { minX: -3, maxX: 3.01, minZ: -1.73, maxZ: 2.01 },
  cliff_a: { minX: -3.88, maxX: 3.65, minZ: -1.93, maxZ: 2.58 },
  cliff_b: { minX: -3.99, maxX: 3.69, minZ: -2.02, maxZ: 2.6 },
  cliff_end: { minX: -3.14, maxX: 2.63, minZ: -1.66, maxZ: 2.4 },
};

// Sixteen fight clearings. Orthogonal neighbours sit about 26 tiles apart,
// so a rare pocket is never beside another rare pocket.
const POCKETS = [
  { col: 24, row: 30, clear: 7 },
  { col: 50, row: 28, clear: 7 },
  { col: 76, row: 32, clear: 7 },
  { col: 102, row: 30, clear: 7 },
  { col: 26, row: 56, clear: 7 },
  { col: 52, row: 54, clear: 7 },
  { col: 78, row: 58, clear: 7 },
  { col: 104, row: 56, clear: 7 },
  { col: 24, row: 82, clear: 7 },
  { col: 50, row: 80, clear: 7 },
  { col: 76, row: 84, clear: 7 },
  { col: 102, row: 82, clear: 7 },
  { col: 26, row: 108, clear: 7 },
  { col: 52, row: 106, clear: 7 },
  { col: 78, row: 110, clear: 7 },
  { col: 104, row: 108, clear: 7 },
];

const TRAIL = [
  { col: 10, row: 56 },
  { col: 26, row: 56 },
  { col: 24, row: 30 },
  { col: 50, row: 28 },
  { col: 76, row: 32 },
  { col: 102, row: 30 },
  { col: 104, row: 56 },
  { col: 78, row: 58 },
  { col: 52, row: 54 },
  { col: 50, row: 80 },
  { col: 24, row: 82 },
  { col: 26, row: 108 },
  { col: 52, row: 106 },
  { col: 78, row: 110 },
  { col: 76, row: 84 },
  { col: 102, row: 82 },
  { col: 104, row: 108 },
  { col: 118, row: 82 },
];

const MOUNDS = [
  { col: 72, row: 16, face: "south" },
  { col: 90, row: 44, face: "west" },
  { col: 38, row: 68, face: "east" },
  { col: 90, row: 70, face: "north" },
  { col: 64, row: 95, face: "west" },
];

const CIRCLES = [
  { col: 64, row: 43, radius: 4.6, count: 7 },
  { col: 62, row: 22, radius: 4.2, count: 6 },
];

const RAVINES = [
  [
    { col: 28, row: 14 },
    { col: 42, row: 18 },
    { col: 52, row: 13 },
  ],
  [
    { col: 36, row: 118 },
    { col: 58, row: 122 },
    { col: 80, row: 118 },
  ],
  [
    { col: 112, row: 40 },
    { col: 116, row: 52 },
    { col: 112, row: 66 },
  ],
];

function hash(col, row) {
  return (Math.imul(col | 0, 374761393) ^ Math.imul(row | 0, 668265263)) >>> 0;
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function doorYaw(door) {
  if (door === "east") return -Math.PI / 2;
  if (door === "west") return Math.PI / 2;
  if (door === "south") return Math.PI;
  return 0;
}

function footprint(model, door) {
  const side = door === "east" || door === "west";
  if (model === "burial_mound") return side ? { w: 5, h: 6 } : { w: 6, h: 5 };
  if (model === "standing_stone_pair") return side ? { w: 2, h: 3 } : { w: 3, h: 2 };
  return { w: 1, h: 1 };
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
  if (edge === "west") rect = { col: 1, row: 53, w: 2, h: wide };
  else if (edge === "east") rect = { col: cols - 3, row: 79, w: 2, h: wide };
  else if (edge === "north") rect = { col: 59, row: 1, w: wide, h: 2 };
  else rect = { col: 59, row: rows - 3, w: wide, h: 2 };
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

export function buildBarrow(spec) {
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
  const locked = (i) => role[i] === "mound" || role[i] === "stone" || role[i] === "ravine" || role[i] === "gate";

  function paint(col, row, tile, nextRole, held) {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return;
    if (edgeCell(col, row) && tile !== T.PATH && tile !== T.WALL) return;
    const i = idx(col, row);
    if (locked(i)) return;
    tiles[i] = tile;
    if (nextRole) role[i] = nextRole;
    else if (tile !== T.WALL) role[i] = "";
    if (held) keep[i] = 1;
  }

  function disk(col, row, radius, tile, nextRole, held, noisy) {
    const r = Math.ceil(radius + (noisy ? 3.2 : 0));
    for (let y = row - r; y <= row + r; y++) {
      for (let x = col - r; x <= col + r; x++) {
        const n = noisy ? Math.sin(x * 0.31 + y * 0.17) * 1.85 + Math.sin(x * 0.12 - y * 0.23) * 1.25 : 0;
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
        const wobble = noisy ? Math.sin(s * 0.55 + i) * 1.4 : 0;
        disk(a.col + (b.col - a.col) * t + wobble, a.row + (b.row - a.row) * t, radius, tile, "", held, noisy);
      }
    }
  }

  function bend(a, b, amount) {
    const dx = b.col - a.col;
    const dy = b.row - a.row;
    const len = Math.hypot(dx, dy) || 1;
    return {
      col: (a.col + b.col) / 2 + (-dy / len) * amount,
      row: (a.row + b.row) / 2 + (dx / len) * amount,
    };
  }

  function linkLandmark(spot) {
    let best = TRAIL[0];
    let bestD = Infinity;
    for (const point of TRAIL) {
      const d = Math.hypot(point.col - spot.col, point.row - spot.row);
      if (d < bestD) {
        best = point;
        bestD = d;
      }
    }
    ribbon([spot, bend(spot, best, 2.4), best], 3.6, T.GRASS, false, true);
  }

  function curved(points, radius, tile, held, noisy) {
    const bent = [points[0]];
    for (let i = 0; i < points.length - 1; i++) {
      const push = 5.5 * Math.sin(i * 1.35 + 0.6);
      bent.push(bend(points[i], points[i + 1], push), points[i + 1]);
    }
    ribbon(bent, radius, tile, held, noisy);
  }

  for (const pocket of POCKETS) disk(pocket.col, pocket.row, pocket.clear + 4.5, T.GRASS, "", false, true);
  curved(TRAIL, 6.2, T.GRASS, false, true);
  for (const mound of MOUNDS) {
    disk(mound.col, mound.row, 5.2, T.GRASS, "", false, true);
    linkLandmark(mound);
  }
  for (const circle of CIRCLES) {
    disk(circle.col, circle.row, 6.4, T.GRASS, "", false, true);
    linkLandmark(circle);
  }
  disk(12, 58, 6, T.GRASS, "", false, true);
  disk(118, 82, 6, T.GRASS, "", false, true);

  curved(TRAIL, 2.15, T.PATH, true, false);
  for (const pocket of POCKETS) disk(pocket.col, pocket.row, pocket.clear, T.GRASS, "", true, false);

  const shrine = { col: 14, row: 60 };
  disk(shrine.col, shrine.row, 3.2, T.GRASS, "", true, false);
  tiles[idx(shrine.col, shrine.row)] = T.GRASS;
  role[idx(shrine.col, shrine.row)] = "";
  keep[idx(shrine.col, shrine.row)] = 1;

  const gates = (spec.gates || []).map((gate) => placeGate(gate, cols, rows));
  const entry = gates.find((gate) => !gate.forward) || gates[0];
  const exitGate = gates.find((gate) => gate.forward) || gates[gates.length - 1];

  for (const gate of gates) {
    for (let row = gate.row; row < gate.row + gate.h; row++) {
      for (let col = gate.col; col < gate.col + gate.w; col++) {
        if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
        tiles[idx(col, row)] = T.PATH;
        role[idx(col, row)] = "gate";
        keep[idx(col, row)] = 1;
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
    ribbon(
      [
        { col: gate.center.col, row: gate.center.row },
        { col: gate.arrival.col, row: gate.arrival.row },
      ],
      2.5,
      T.PATH,
      true,
      false,
    );
  }

  const goals = [entry.arrival, ...POCKETS.map((pocket) => ({ col: pocket.col, row: pocket.row })), exitGate.arrival, shrine];
  connectGoals(tiles, role, cols, rows, goals);

  function clearsPacks(col, row, w, h, pad) {
    const cx = col + w / 2;
    const cy = row + h / 2;
    if (Math.hypot(cx - shrine.col, cy - shrine.row) < 5) return false;
    if (Math.hypot(cx - entry.arrival.col, cy - entry.arrival.row) < 6) return false;
    if (Math.hypot(cx - exitGate.arrival.col, cy - exitGate.arrival.row) < 6) return false;
    return POCKETS.every((pocket) => Math.hypot(pocket.col - cx, pocket.row - cy) >= pocket.clear + (pad || 1.4));
  }

  function stamp(model, col, row, w, h, yaw, roleName) {
    if (col < 2 || row < 2 || col + w > cols - 2 || row + h > rows - 2) return false;
    if (!clearsPacks(col, row, w, h)) return false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(col + x, row + y);
        if (keep[i] || taken[i] || locked(i)) return false;
        const tile = tiles[i];
        if (tile !== T.GRASS && tile !== T.PATH) return false;
      }
    }
    const fit = maxScale(model, w, h, yaw);
    if (!(fit > 0.55)) return false;
    const scale = Math.min(1, fit * (0.96 + (hash(col + 2, row) % 4) / 100));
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

  function cutRavine(points) {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const mid = bend(a, b, 3.2 * (i % 2 ? 1 : -1));
      const chain = [a, mid, b];
      for (let s = 0; s < chain.length - 1; s++) {
        const p = chain[s];
        const q = chain[s + 1];
        const steps = Math.max(1, Math.ceil(Math.hypot(q.col - p.col, q.row - p.row) * 2));
        for (let t = 0; t <= steps; t++) {
          const u = t / steps;
          const col = p.col + (q.col - p.col) * u;
          const row = p.row + (q.row - p.row) * u;
          const radius = 1.7 + Math.sin(t * 0.4) * 0.35;
          const r = Math.ceil(radius);
          for (let y = -r; y <= r; y++) {
            for (let x = -r; x <= r; x++) {
              if (Math.hypot(x, y) > radius) continue;
              const c = Math.round(col + x);
              const rr = Math.round(row + y);
              if (c < 2 || rr < 2 || c >= cols - 2 || rr >= rows - 2) continue;
              const cell = idx(c, rr);
              if (keep[cell] || taken[cell] || locked(cell)) continue;
              if (tiles[cell] !== T.GRASS && tiles[cell] !== T.PATH) continue;
              if (!clearsPacks(c, rr, 1, 1, 2.2)) continue;
              tiles[cell] = T.WALL;
              role[cell] = "ravine";
            }
          }
        }
      }
    }
  }

  for (const line of RAVINES) cutRavine(line);

  let mounds = 0;
  for (const mound of MOUNDS) {
    const yaw = doorYaw(mound.face) + ((hash(mound.col, mound.row) % 7) - 3) * 0.012;
    const pad = footprint("burial_mound", mound.face);
    if (seek("burial_mound", mound.col - Math.floor(pad.w / 2), mound.row - Math.floor(pad.h / 2), pad.w, pad.h, yaw, "mound", 4)) {
      mounds += 1;
    }
  }
  if (mounds < 4) throw new Error("The burial mounds had nowhere to sit on the moor.");

  let circles = 0;
  for (const circle of CIRCLES) {
    let stones = 0;
    for (let i = 0; i < circle.count; i++) {
      const a = (i / circle.count) * Math.PI * 2 + 0.35;
      const jitter = 0.55 * Math.sin(i * 2.1 + circle.col);
      const col = Math.round(circle.col + Math.cos(a) * (circle.radius + jitter));
      const row = Math.round(circle.row + Math.sin(a) * (circle.radius * 0.9 + jitter * 0.4));
      const yaw = a + ((hash(col, row) % 9) - 4) * 0.04;
      if (seek("standing_stone", col, row, 1, 1, yaw, "stone", 1)) stones += 1;
    }
    const dolmenYaw = doorYaw(circle.col > 60 ? "west" : "south");
    const pad = footprint("standing_stone_pair", circle.col > 60 ? "west" : "south");
    seek(
      "standing_stone_pair",
      circle.col + 6,
      circle.row + 1,
      pad.w,
      pad.h,
      dolmenYaw,
      "stone",
      3,
    );
    if (stones >= 5) circles += 1;
  }
  if (circles < 2) throw new Error("The standing-stone circles did not close.");

  const menhirs = [
    { col: 18, row: 46 },
    { col: 20, row: 70 },
    { col: 46, row: 44 },
    { col: 70, row: 46 },
    { col: 84, row: 70 },
    { col: 112, row: 70 },
    { col: 58, row: 96 },
    { col: 96, row: 96 },
  ];
  for (const stone of menhirs) {
    const yaw = ((hash(stone.col, stone.row) % 20) - 10) * 0.05;
    seek("standing_stone", stone.col, stone.row, 1, 1, yaw, "stone", 3);
  }

  function plant(model, col, row, yaw) {
    if (col < 2 || row < 2 || col + 2 > cols - 2 || row + 2 > rows - 2) return false;
    if (!clearsPacks(col, row, 2, 2, 2)) return false;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        const i = idx(col + x, row + y);
        if (keep[i] || taken[i] || locked(i)) return false;
        if (tiles[i] !== T.GRASS && tiles[i] !== T.PATH) return false;
      }
    }
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        const i = idx(col + x, row + y);
        tiles[i] = T.WALL;
        role[i] = "stone";
        taken[i] = 1;
      }
    }
    props.push({
      model,
      x: (col + 1) * TILE_SIZE,
      y: (row + 1) * TILE_SIZE,
      yaw,
      scale: 0.9,
      overhang: true,
      blocks: [{ col, row, w: 2, h: 2 }],
    });
    return true;
  }
  function plantNear(model, col, row, yaw) {
    for (let rad = 0; rad <= 6; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (rad && Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          if (plant(model, col + dx, row + dy, yaw)) return true;
        }
      }
    }
    return false;
  }
  const pines = [
    [18, 46, 0.4],
    [34, 22, 1.2],
    [70, 20, 2.1],
    [108, 44, 0.8],
    [88, 118, 1.7],
  ];
  const deadwood = [
    [16, 74, 0.6],
    [46, 118, 2.4],
    [112, 96, 1.1],
    [60, 72, 0.2],
  ];
  let pineCount = 0;
  let deadCount = 0;
  for (const [col, row, yaw] of pines) if (plantNear("tree_pine", col, row, yaw)) pineCount += 1;
  for (const [col, row, yaw] of deadwood) if (plantNear("tree_dead", col, row, yaw)) deadCount += 1;
  if (pineCount < 3 || deadCount < 2) throw new Error(`The moor only found ${pineCount} pines and ${deadCount} dead trees.`);

  connectGoals(tiles, role, cols, rows, goals);
  curved(TRAIL, 2.45, T.PATH, true, false);
  for (const pocket of POCKETS) disk(pocket.col, pocket.row, pocket.clear - 0.4, T.GRASS, "", true, false);
  for (const gate of gates) {
    for (let row = gate.row; row < gate.row + gate.h; row++) {
      for (let col = gate.col; col < gate.col + gate.w; col++) {
        if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
        tiles[idx(col, row)] = T.PATH;
        role[idx(col, row)] = "gate";
        keep[idx(col, row)] = 1;
      }
    }
    ribbon(
      [
        { col: gate.center.col, row: gate.center.row },
        { col: gate.arrival.col, row: gate.arrival.row },
      ],
      2.2,
      T.PATH,
      true,
      false,
    );
  }
  tiles[idx(shrine.col, shrine.row)] = T.GRASS;
  keep[idx(shrine.col, shrine.row)] = 1;

  dress(tiles, role, taken, cols, rows, props);
  scatterLife(tiles, keep, cols, rows, props, POCKETS);
  placeLights(tiles, cols, rows, props, TRAIL);

  const shrinePos = { x: (shrine.col + 0.5) * TILE_SIZE, y: (shrine.row + 0.5) * TILE_SIZE };
  props.push({
    model: "shrine",
    kind: "shrine",
    x: shrinePos.x,
    y: shrinePos.y,
    yaw: 0.4,
    scale: 1,
    light: "shrine",
    overhang: true,
    blocks: [],
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: shrinePos.x + 38,
    y: shrinePos.y + 12,
    yaw: -0.35,
    scale: 0.9,
    overhang: true,
    blocks: [],
    text: "A wayside shrine.\nWalk up to it and it remembers you.\nIf you fall, you wake here.",
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (entry.arrival.col + 2.4) * TILE_SIZE,
    y: (entry.arrival.row + 2.2) * TILE_SIZE,
    yaw: 0.25,
    scale: 0.92,
    overhang: true,
    blocks: [],
    text: spec.blurb || spec.name,
  });
  const moundProp = props.find((prop) => prop.model === "burial_mound");
  if (moundProp) {
    props.push({
      model: "signpost",
      kind: "sign",
      x: moundProp.x + 78,
      y: moundProp.y + 20,
      yaw: 0.15,
      scale: 0.88,
      overhang: true,
      blocks: [],
      text: "Burial mounds.\nThe lintel is the door.\nSome of the dead still wear shields.",
    });
  }
  props.push({
    model: "signpost",
    kind: "sign",
    x: (exitGate.arrival.col - 2) * TILE_SIZE,
    y: (exitGate.arrival.row + 2.4) * TILE_SIZE,
    yaw: -0.4,
    scale: 0.88,
    overhang: true,
    blocks: [],
    text: "The drowned mill.\nThe east arch leaves the downs.",
  });

  for (const spot of [
    { col: 40, row: 36 },
    { col: 66, row: 36 },
    { col: 44, row: 88 },
    { col: 70, row: 100 },
    { col: 16, row: 64 },
    { col: 112, row: 78 },
  ]) {
    props.push({
      kind: "mist",
      x: spot.col * TILE_SIZE,
      y: spot.row * TILE_SIZE,
      w: 560 + (hash(spot.col, spot.row) % 5) * 40,
      h: 300 + (hash(spot.row, spot.col) % 4) * 28,
      lift: 4.5 + (hash(spot.col, spot.row) % 3),
    });
  }

  const bare = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== T.WALL || taken[i]) continue;
    bare.push(i);
  }
  if (bare.length) {
    const i = bare[0];
    throw new Error(`Barrow Downs left ${bare.length} bare walls, first at ${i % cols},${(i / cols) | 0}.`);
  }

  for (const pocket of POCKETS) {
    const room = openRadius(tiles, cols, rows, pocket.col, pocket.row);
    if (room < pocket.clear - 1) throw new Error(`Pocket ${pocket.col},${pocket.row} only has open radius ${room}.`);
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
    art: "barrow",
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
    shape: "Open windswept moor of burial mounds, standing stones, and rocky ravines",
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
  const blockedRole = (i) => role[i] === "mound" || role[i] === "stone" || role[i] === "ravine" || role[i] === "gate";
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
    if (hit < 0) throw new Error("The barrow downs could not join its paths.");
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
  throw new Error("The barrow downs paths still do not meet.");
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

  function put(model, col, row, w, h, yaw, overhang) {
    if (col < 0 || row < 0 || col + w > cols || row + h > rows) return false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (row + y) * cols + (col + x);
        if (taken[i] || tiles[i] !== T.WALL) return false;
      }
    }
    const fit = overhang ? 0.86 + (hash(col, row) % 10) / 120 : maxScale(model, w, h, yaw);
    if (!(fit > 0.4)) return false;
    const scale = overhang ? Math.min(1, fit) : fit * (0.94 + (hash(col + 1, row + 2) % 5) / 100);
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
    ["cliff_a", 5, 3],
    ["cliff_b", 5, 3],
    ["outcrop", 4, 3],
    ["cliff_end", 4, 3],
  ];

  function placeBig(col, row, h, yawJ) {
    const start = h % BIG.length;
    for (let n = 0; n < BIG.length; n++) {
      const piece = BIG[(start + n) % BIG.length];
      const yaw = yawJ;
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
    if (taken[index]) continue;
    if (dist[index] > 5 || dist[index] < 1) continue;
    if (role[index] === "ravine") continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    if (h % 6 !== 0) continue;
    const yaw = ((h % 360) * Math.PI) / 180;
    const tree = h % 2 ? "tree_pine" : "tree_dead";
    if (put(tree, col, row, 2, 2, yaw, true)) continue;
    if (put(tree, col - 1, row, 2, 2, yaw, true)) continue;
  }

  for (const index of order) {
    if (taken[index]) continue;
    if (dist[index] < 1 || dist[index] > 8) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const yawJ = ((h % 100) / 100 - 0.5) * 0.45;
    placeBig(col, row, h, yawJ);
  }

  for (const index of order) {
    if (taken[index]) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const yawJ = ((h % 100) / 100 - 0.5) * 0.35;
    if (dist[index] <= 4 && role[index] !== "ravine" && h % 9 === 0) {
      const tree = h % 2 ? "tree_dead" : "tree_pine";
      if (put(tree, col, row, 2, 2, ((h % 360) * Math.PI) / 180, true)) continue;
    }
    if (dist[index] >= 2 && placeBig(col, row, h, yawJ)) continue;
    if (put("rock_a", col, row, 2, 2, yawJ, false)) continue;
    if (put("rock_b", col, row, 2, 1, yawJ, false)) continue;
    if (put("rock_b", col, row, 1, 2, Math.PI / 2, false)) continue;
    if (put("outcrop", col, row, 3, 2, yawJ, false)) continue;
    put("rock_c", col, row, 1, 1, yawJ, false);
  }
}

function scatterLife(tiles, keep, cols, rows, props, pockets) {
  let bushes = 0;
  let tufts = 0;
  for (let row = 3; row < rows - 3; row++) {
    for (let col = 3; col < cols - 3; col++) {
      const i = row * cols + col;
      if (isSolid(tiles[i]) || keep[i]) continue;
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
      const h = hash(col, row);
      if (!beside && h % 19 !== 0) continue;
      const yaw = ((h % 20) - 10) * 0.1;
      if (bushes < 70 && beside && h % 7 === 0) {
        props.push({
          model: h % 2 ? "bush_b" : "bush_a",
          x: (col + 0.45 + (h % 5) * 0.03) * TILE_SIZE,
          y: (row + 0.5) * TILE_SIZE,
          yaw,
          scale: 0.78 + (h % 4) * 0.05,
          overhang: true,
          blocks: [],
        });
        bushes += 1;
      } else if (tufts < 140 && h % 6 === 0) {
        props.push({
          model: "grass_tufts",
          x: (col + 0.5) * TILE_SIZE,
          y: (row + 0.42) * TILE_SIZE,
          yaw,
          scale: 0.72 + (h % 5) * 0.06,
          overhang: true,
          blocks: [],
        });
        tufts += 1;
      }
    }
  }
}

function placeLights(tiles, cols, rows, props, trail) {
  let torches = 0;
  let lanterns = 0;
  for (let i = 1; i < trail.length - 1 && torches < 8; i += 2) {
    const spot = trail[i];
    const col = clamp(spot.col + (i % 4 === 1 ? 4 : -4), 3, cols - 4);
    const row = clamp(spot.row + (i % 3 === 0 ? 3 : -2), 3, rows - 4);
    if (isSolid(tiles[row * cols + col])) continue;
    const lantern = lanterns < 2 && i % 5 === 1;
    props.push({
      model: lantern ? "lantern_post" : "torch_post",
      x: (col + 0.5) * TILE_SIZE,
      y: (row + 0.5) * TILE_SIZE,
      yaw: ((hash(col, row) % 8) - 4) * 0.08,
      scale: 0.94,
      light: lantern ? "lantern" : "torch",
      overhang: true,
      blocks: [],
    });
    if (lantern) lanterns += 1;
    else torches += 1;
  }
}
