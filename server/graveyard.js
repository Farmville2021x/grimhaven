// The Graveyard is an open cemetery, not a dungeon maze.
// Walkable ground is graveyard earth and mud. Everything solid is a real
// piece: a headstone, fence, tree, cliff, pit, or mausoleum. The piece's
// footprint is the blocked tiles, so you cannot walk through the art or
// bump an invisible wall.
//
// Model bounds are metres, measured from the glb files. 1 metre = 21 world
// units, and one tile is 32 units. Pieces are scaled so the painted mesh
// stays inside its tiles. Trees are the exception: the trunk blocks, and
// the branches hang over the path.

import { T, TILE_SIZE, isSolid } from "../shared/tiles.js";

const M = 21;

export const GRAVEYARD_MODELS = [
  "headstone_a",
  "headstone_b",
  "headstone_c",
  "headstone_cross",
  "headstone_ledger",
  "yard_sarcophagus",
  "yard_column",
  "yard_rail",
  "grave_open",
  "mausoleum",
  "iron_fence",
  "yard_yew",
  "yard_dead",
  "yard_dead_b",
  "yard_rock_a",
  "yard_rock_b",
  "yard_rock_c",
  "yard_rubble",
  "yard_outcrop",
  "yard_cliff_a",
  "yard_cliff_b",
  "yard_cliff_end",
  "yard_bush_a",
  "yard_bush_b",
  "yard_fern",
  "yard_moss",
  "yard_grass",
  "shrine",
  "yard_gate",
  "yard_brazier",
  "yard_lantern",
  "signpost",
];

// Ground-plane bounds of each mesh, in metres, Y-up (x and z).
const BOUNDS = {
  headstone_a: { minX: -0.41, maxX: 0.41, minZ: -0.11, maxZ: 0.11 },
  headstone_b: { minX: -0.49, maxX: 0.49, minZ: -0.12, maxZ: 0.12 },
  headstone_c: { minX: -0.48, maxX: 0.48, minZ: -0.23, maxZ: 0.23 },
  headstone_cross: { minX: -0.41, maxX: 0.41, minZ: -0.28, maxZ: 0.28 },
  headstone_ledger: { minX: -0.21, maxX: 0.21, minZ: -0.43, maxZ: 0.43 },
  yard_sarcophagus: { minX: -1.02, maxX: 1.02, minZ: -0.47, maxZ: 0.47 },
  yard_column: { minX: -0.79, maxX: 0.79, minZ: -0.49, maxZ: 0.49 },
  yard_rail: { minX: -0.65, maxX: 0.65, minZ: -0.03, maxZ: 0.03 },
  grave_open: { minX: -1.39, maxX: 1.39, minZ: -1.26, maxZ: 1.26 },
  mausoleum: { minX: -3.23, maxX: 3.23, minZ: -3.90, maxZ: 3.90 },
  iron_fence: { minX: -1.30, maxX: 1.30, minZ: -0.05, maxZ: 0.05 },
  yard_yew: { minX: -1.32, maxX: 0.88, minZ: -0.92, maxZ: 0.94 },
  yard_dead: { minX: -5.49, maxX: 5.49, minZ: -4.61, maxZ: 4.61 },
  yard_dead_b: { minX: -4.82, maxX: 4.82, minZ: -4.05, maxZ: 4.05 },
  yard_rock_a: { minX: -1.10, maxX: 1.10, minZ: -0.71, maxZ: 0.71 },
  yard_rock_b: { minX: -0.90, maxX: 0.90, minZ: -0.58, maxZ: 0.58 },
  yard_rock_c: { minX: -0.75, maxX: 0.75, minZ: -0.49, maxZ: 0.49 },
  yard_outcrop: { minX: -2.80, maxX: 2.80, minZ: -0.68, maxZ: 0.68 },
  yard_cliff_a: { minX: -3.70, maxX: 3.70, minZ: -1.20, maxZ: 1.20 },
  yard_cliff_b: { minX: -3.60, maxX: 3.60, minZ: -1.15, maxZ: 1.15 },
  yard_cliff_end: { minX: -2.30, maxX: 2.30, minZ: -1.20, maxZ: 1.20 },
  yard_rubble: { minX: -0.80, maxX: 0.80, minZ: -0.75, maxZ: 0.75 },
  yard_bush_a: { minX: -0.81, maxX: 0.81, minZ: -0.80, maxZ: 0.80 },
  yard_bush_b: { minX: -0.76, maxX: 0.76, minZ: -0.75, maxZ: 0.75 },
  yard_fern: { minX: -0.48, maxX: 0.50, minZ: -0.47, maxZ: 0.55 },
  yard_moss: { minX: -0.45, maxX: 0.45, minZ: -0.34, maxZ: 0.34 },
  yard_grass: { minX: -0.61, maxX: 0.61, minZ: -0.65, maxZ: 0.65 },
  shrine: { minX: -1.39, maxX: 1.42, minZ: -1.42, maxZ: 1.4 },
  yard_gate: { minX: -2.18, maxX: 2.18, minZ: -0.36, maxZ: 0.36 },
  yard_brazier: { minX: -0.44, maxX: 0.44, minZ: -0.45, maxZ: 0.45 },
  yard_lantern: { minX: -0.61, maxX: 0.61, minZ: -0.31, maxZ: 0.31 },
  signpost: { minX: -1.1, maxX: 1.33, minZ: -0.73, maxZ: 0.3 },
};

const POCKETS = [
  { row: 17, side: 0, clear: 4 },
  { row: 30, side: -11, clear: 6 },
  { row: 33, side: 12, clear: 6 },
  { row: 44, side: -2, clear: 6 },
  { row: 54, side: -15, clear: 7 },
  { row: 56, side: 14, clear: 7 },
  { row: 66, side: -3, clear: 7 },
  { row: 72, side: 11, clear: 7 },
  { row: 80, side: -13, clear: 7 },
  { row: 86, side: 6, clear: 7 },
  { row: 94, side: -8, clear: 7 },
  { row: 102, side: 16, clear: 8 },
  { row: 108, side: -16, clear: 7 },
  { row: 114, side: 12, clear: 8 },
  { row: 96, side: -22, clear: 8 },
];

const TOMBS = [
  { row: 40, side: -18, door: "east" },
  { row: 70, side: 18, door: "west" },
  { row: 92, side: -18, door: "east" },
  { row: 112, side: -14, door: "south" },
];

const PITS = [
  { row: 48, side: 6 },
  { row: 76, side: -6 },
];

function hash(col, row) {
  return (Math.imul(col | 0, 374761393) ^ Math.imul(row | 0, 668265263)) >>> 0;
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

// The model's front (its local -Z, the mausoleum door) points this way.
function doorYaw(door) {
  if (door === "east") return -Math.PI / 2;
  if (door === "west") return Math.PI / 2;
  if (door === "south") return Math.PI;
  return 0;
}

function maxScale(model, w, h, yaw) {
  const b = BOUNDS[model];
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

// World position of the model origin so the mesh's bounds sit on the tiles.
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

export function buildGraveyard(spec) {
  const cols = spec.cols;
  const rows = spec.rows;
  if (!(cols >= 8) || !(rows >= 8)) throw new Error(`Zone "${spec.id}" needs cols and rows.`);
  const tiles = new Array(cols * rows).fill(T.WALL);
  const role = new Array(cols * rows).fill("");
  const keep = new Uint8Array(cols * rows);
  const props = [];
  const taken = new Uint8Array(cols * rows);

  const at = (col, row) => {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return null;
    return tiles[row * cols + col];
  };
  const idx = (col, row) => row * cols + col;
  const solid = (col, row) => {
    const tile = at(col, row);
    return tile != null && isSolid(tile);
  };
  const edgeCell = (col, row) => col <= 1 || row <= 1 || col >= cols - 2 || row >= rows - 2;

  function centerOf(row) {
    const t = row / (rows - 1);
    const wobble = Math.sin(t * 5.1) * 0.09 + Math.sin(t * 12.4 + 1.1) * 0.04;
    return cols * (0.5 + wobble);
  }

  function halfOf(row) {
    const t = row / (rows - 1);
    let half = 26 + 7 * Math.sin(t * 3.3 + 0.5) + 4 * Math.sin(t * 8.1 + 1.4);
    const gate = Math.min(t, 1 - t);
    if (gate < 0.09) half *= 0.34 + gate * 6.2;
    return half;
  }

  function inYard(col, row) {
    const n = Math.sin(col * 0.37 + row * 0.15) * 2.1 + Math.sin(col * 0.11 - row * 0.27) * 1.5;
    return Math.abs(col - centerOf(row)) <= halfOf(row) + n;
  }

  function paint(col, row, tile, nextRole, held) {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return;
    if (edgeCell(col, row) && tile !== T.BRIDGE && tile !== T.WALL) return;
    const i = idx(col, row);
    if (role[i] === "tomb" || role[i] === "pit" || role[i] === "gate") return;
    tiles[i] = tile;
    role[i] = nextRole || "";
    if (held) keep[i] = 1;
  }

  function disk(col, row, radius, tile, nextRole, held) {
    const r = Math.ceil(radius);
    for (let y = row - r; y <= row + r; y++) {
      for (let x = col - r; x <= col + r; x++) {
        if (Math.hypot(x - col, y - row) > radius) continue;
        paint(Math.round(x), Math.round(y), tile, nextRole, held);
      }
    }
  }

  function ribbon(points, radius, tile, held) {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.col - a.col, b.row - a.row)));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        disk(a.col + (b.col - a.col) * t, a.row + (b.row - a.row) * t, radius, tile, "", held);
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

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (edgeCell(col, row)) continue;
      if (!inYard(col, row)) continue;
      tiles[idx(col, row)] = T.GRASS;
    }
  }

  const gates = (spec.gates || []).map((gate) => placeGate(gate, cols, rows));
  const entry = gates.find((gate) => !gate.forward) || gates[0];
  const exitGate = gates.find((gate) => gate.forward) || gates[gates.length - 1];

  for (const gate of gates) {
    for (let row = gate.row; row < gate.row + gate.h; row++) {
      for (let col = gate.col; col < gate.col + gate.w; col++) {
        tiles[idx(col, row)] = T.BRIDGE;
        role[idx(col, row)] = "";
        keep[idx(col, row)] = 1;
      }
    }
    // Pillars sit just outside the opening and stay solid.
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
      let ok = true;
      for (let y = 0; y < wing.h && ok; y++) {
        for (let x = 0; x < wing.w; x++) {
          const c = wing.col + x;
          const r = wing.row + y;
          if (c < 1 || r < 1 || c >= cols - 1 || r >= rows - 1) ok = false;
        }
      }
      if (!ok) continue;
      for (let y = 0; y < wing.h; y++) {
        for (let x = 0; x < wing.w; x++) {
          const c = wing.col + x;
          const r = wing.row + y;
          tiles[idx(c, r)] = T.WALL;
          role[idx(c, r)] = "gate";
          taken[idx(c, r)] = 1;
        }
      }
      blocks.push(wing);
    }
    const yaw = horizontal ? 0 : Math.PI / 2;
    const scale = Math.min(1, maxScale("yard_gate", horizontal ? 6 : 2, horizontal ? 2 : 6, yaw));
    props.push({
      model: "yard_gate",
      kind: "exit",
      x: gate.center.col * TILE_SIZE,
      y: gate.center.row * TILE_SIZE,
      yaw,
      scale: Math.min(scale, 0.98),
      overhang: true,
      blocks,
      to: gate.to,
      name: gate.to,
      text: spec.name,
    });
  }

  const pockets = POCKETS.map((pocket) => {
    const row = clamp(pocket.row, 8, rows - 10);
    const col = clamp(Math.round(centerOf(row) + pocket.side), 6, cols - 7);
    return { col, row, clear: pocket.clear };
  });

  for (const tomb of TOMBS) stampTomb(tomb);

  const lane = (gate) => ({ col: gate.center.col, row: gate.arrival.row });
  const spots = [lane(entry), ...pockets.map((pocket) => ({ col: pocket.col, row: pocket.row })), lane(exitGate)];
  for (let i = 0; i < spots.length - 1; i++) {
    const a = spots[i];
    const b = spots[i + 1];
    const push = 4.5 * Math.sin(i * 1.7 + 0.4);
    ribbon([a, bend(a, b, push), b], 2.35, T.PATH, true);
  }
  for (const pocket of pockets) disk(pocket.col, pocket.row, pocket.clear, T.GRASS, "", true);
  for (let i = 0; i < spots.length - 1; i++) {
    const a = spots[i];
    const b = spots[i + 1];
    const push = 4.5 * Math.sin(i * 1.7 + 0.4);
    ribbon([a, bend(a, b, push), b], 1.35, T.PATH, true);
  }

  // A few hand-bent rows so the graves read as a cemetery, not a scatter.
  for (const line of [
    { row: 28, col: 92, n: 8, bend: 0.55 },
    { row: 31, col: 93, n: 7, bend: -0.4 },
    { row: 34, col: 91, n: 8, bend: 0.35 },
  ]) {
    for (let i = 0; i < line.n; i++) {
      const col = line.col + i * 2;
      const row = line.row + Math.round(Math.sin(i * 0.9) * line.bend);
      const spot = idx(col, row);
      if (col < 4 || row < 4 || col >= cols - 4 || row >= rows - 4) continue;
      if (tiles[spot] !== T.GRASS || keep[spot]) continue;
      if (pockets.some((pocket) => Math.hypot(pocket.col - col, pocket.row - row) < pocket.clear)) continue;
      tiles[spot] = T.WALL;
      role[spot] = "grave";
      if (tiles[idx(col, row + 1)] === T.GRASS && !keep[idx(col, row + 1)]) {
        tiles[idx(col, row + 1)] = T.WALL;
        role[idx(col, row + 1)] = "grave";
      }
    }
  }

  // Crooked rows on the open earth, kept off the path and the fight circles.
  for (let row = 4; row < rows - 4; row++) {
    for (let col = 4; col < cols - 4; col++) {
      const i = idx(col, row);
      if (tiles[i] !== T.GRASS || keep[i]) continue;
      if (Math.abs(col - centerOf(row)) < 5) continue;
      const along = row * 0.82 + col * 0.16;
      const across = col * 0.9 - row * 0.2 + Math.sin(row * 0.21) * 1.4;
      const onRow = Math.abs((across % 8) - 4) < 0.55;
      const onStone = Math.abs((along % 3.2) - 1.6) < 0.55;
      if (!onRow || !onStone) continue;
      tiles[i] = T.WALL;
      role[i] = "grave";
    }
  }

  function placeBlock(model, col, row, w, h, yaw, overhang, extra) {
    if (col < 1 || row < 1 || col + w >= cols - 1 || row + h >= rows - 1) return false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(col + x, row + y);
        if (taken[i] || !isSolid(tiles[i])) return false;
      }
    }
    const fit = overhang ? 0.92 + (hash(col, row) % 10) / 120 : maxScale(model, w, h, yaw);
    if (!(fit > 0.35)) return false;
    const scale = overhang ? Math.min(1.02, fit) : fit * (0.94 + (hash(col + 3, row) % 6) / 100);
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
      overhang: overhang || false,
      blocks: [{ col, row, w, h }],
      ...(extra || {}),
    });
    return true;
  }

  function stampTomb(tomb) {
    const row = clamp(tomb.row, 10, rows - 16);
    let side = tomb.side;
    const door = tomb.door;
    const yaw = doorYaw(door);
    const wide = door === "east" || door === "west";
    const w = wide ? 6 : 5;
    const h = wide ? 5 : 6;
    for (let attempt = 0; attempt < 8; attempt++) {
      const col = clamp(Math.round(centerOf(row) + side), 4, cols - w - 4);
      const top = clamp(row - Math.floor(h / 2), 4, rows - h - 4);
      let room = true;
      for (let y = 0; y < h && room; y++) {
        for (let x = 0; x < w; x++) {
          const i = idx(col + x, top + y);
          if (tiles[i] !== T.GRASS) room = false;
        }
      }
      const nearPocket = pockets.some((pocket) => Math.hypot(pocket.col - (col + w / 2), pocket.row - (top + h / 2)) < pocket.clear + 3);
      if (!room || nearPocket) {
        side = side > 0 ? side - 2 : side + 2;
        continue;
      }
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = idx(col + x, top + y);
          tiles[i] = T.WALL;
          role[i] = "tomb";
          keep[i] = 0;
        }
      }
      // A step in front of the door, so the tomb reads as an alcove.
      const alcove = door === "north"
        ? { col: col + 1, row: top - 2, w: w - 2, h: 2 }
        : door === "south"
          ? { col: col + 1, row: top + h, w: w - 2, h: 2 }
          : door === "west"
            ? { col: col - 2, row: top + 1, w: 2, h: h - 2 }
            : { col: col + w, row: top + 1, w: 2, h: h - 2 };
      for (let y = 0; y < alcove.h; y++) {
        for (let x = 0; x < alcove.w; x++) {
          paint(alcove.col + x, alcove.row + y, T.GRASS, "", false);
        }
      }
      if (!placeBlock("mausoleum", col, top, w, h, yaw + (((hash(col, top) % 7) - 3) * 0.012), false)) {
        throw new Error("Mausoleum did not fit its own footprint.");
      }
      return;
    }
  }

  for (const pit of PITS) {
    const row = clamp(pit.row, 12, rows - 14);
    const col = clamp(Math.round(centerOf(row) + pit.side), 6, cols - 10);
    let placed = false;
    for (let dy = 0; dy <= 6 && !placed; dy += 2) {
      for (const dx of [0, 2, -2, 4, -4]) {
        const c = col + dx;
        const r = row + dy;
        if (pockets.some((pocket) => Math.hypot(pocket.col - c, pocket.row - r) < pocket.clear + 2)) continue;
        let room = true;
        for (let y = 0; y < 2 && room; y++) {
          for (let x = 0; x < 3; x++) {
            const tile = at(c + x, r + y);
            if (tile !== T.GRASS && tile !== T.PATH) room = false;
          }
        }
        if (!room) continue;
        for (let y = 0; y < 2; y++) {
          for (let x = 0; x < 3; x++) {
            const i = idx(c + x, r + y);
            tiles[i] = T.WALL;
            role[i] = "pit";
          }
        }
        const yaw = ((hash(c, r) % 5) - 2) * 0.06;
        placeBlock("grave_open", c, r, 3, 2, yaw, false);
        placed = true;
        break;
      }
    }
  }

  // Fight circles stay open even if a row or a bend wandered in.
  for (const pocket of pockets) {
    disk(pocket.col, pocket.row, pocket.clear - 1, T.GRASS, "", true);
  }
  ribbon(spots, 1.15, T.PATH, true);
  for (const gate of gates) {
    for (let row = gate.row; row < gate.row + gate.h; row++) {
      for (let col = gate.col; col < gate.col + gate.w; col++) {
        tiles[idx(col, row)] = T.BRIDGE;
        role[idx(col, row)] = "";
        keep[idx(col, row)] = 1;
      }
    }
  }

  const goals = [
    entry.arrival,
    ...pockets.map((pocket) => ({ col: pocket.col, row: pocket.row })),
    exitGate.arrival,
  ];
  connectGoals(tiles, role, cols, rows, goals);

  const shrine = shrineSpot(tiles, cols, rows, entry.arrival, pockets);
  const shrineI = idx(shrine.col, shrine.row);
  tiles[shrineI] = T.GRASS;
  role[shrineI] = "";
  keep[shrineI] = 1;

  // Thicken existing grave rows without cutting lanes or fight circles.
  for (let row = 4; row < rows - 4; row++) {
    for (let col = 4; col < cols - 4; col++) {
      const i = idx(col, row);
      if (tiles[i] !== T.GRASS || keep[i]) continue;
      if (pockets.some((pocket) => Math.hypot(pocket.col - col, pocket.row - row) < pocket.clear + 2)) continue;
      if (Math.hypot(shrine.col - col, shrine.row - row) < 4) continue;
      let besideGrave = false;
      let besidePath = false;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = idx(col + dc, row + dr);
        if (role[n] === "grave") besideGrave = true;
        if (tiles[n] === T.PATH || tiles[n] === T.BRIDGE) besidePath = true;
      }
      if (!besideGrave || besidePath) continue;
      if (hash(col, row) % 3 !== 0) continue;
      tiles[i] = T.WALL;
      role[i] = "grave";
    }
  }

  dress(tiles, role, taken, cols, rows, props);

  const shrinePos = { x: (shrine.col + 0.5) * TILE_SIZE, y: (shrine.row + 0.5) * TILE_SIZE };
  props.push({
    model: "shrine",
    kind: "shrine",
    x: shrinePos.x,
    y: shrinePos.y,
    yaw: ((hash(shrine.col, shrine.row) % 7) - 3) * 0.04,
    scale: 1,
    light: "shrine",
    overhang: true,
    blocks: [],
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: shrinePos.x + 36,
    y: shrinePos.y + 10,
    yaw: -0.4,
    scale: 0.9,
    overhang: true,
    blocks: [],
    text: "A wayside shrine.\nWalk up to it and it remembers you.\nIf you fall, you wake here.",
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (entry.arrival.col + 3.2) * TILE_SIZE,
    y: (entry.arrival.row + 1.2) * TILE_SIZE,
    yaw: 0.3,
    scale: 0.92,
    overhang: true,
    blocks: [],
    text: spec.blurb || spec.name,
  });
  const farTomb = props.find((prop) => prop.model === "mausoleum" && prop.y > rows * TILE_SIZE * 0.7);
  if (farTomb) {
    props.push({
      model: "signpost",
      kind: "sign",
      x: farTomb.x + 70,
      y: farTomb.y - 40,
      yaw: 0.2,
      scale: 0.9,
      overhang: true,
      blocks: [],
      text: "Crypt of the Warden.\nThe tomb door is shut.\nThe south arch leaves for the road.",
    });
  }

  scatterLife(tiles, keep, cols, rows, props, pockets);
  placeLights(spots, tiles, cols, rows, props);

  const packSpots = pockets
    .map((pocket) => nearestWalkable(tiles, cols, rows, pocket.col, pocket.row))
    .sort((a, b) => Math.hypot(a.col - entry.arrival.col, a.row - entry.arrival.row) - Math.hypot(b.col - entry.arrival.col, b.row - entry.arrival.row));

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
    art: "graveyard",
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
    shape: "Open moonlit cemetery of crooked graves, yews, and a warden's tomb",
  };
}

function placeGate(gate, cols, rows) {
  const edge = gate.edge || "north";
  const openW = edge === "north" || edge === "south" ? 2 : 6;
  const openH = edge === "east" || edge === "west" ? 2 : 6;
  let rect;
  if (edge === "north") rect = { col: Math.floor(cols / 2) - 1, row: 1, w: openW, h: 2 };
  else if (edge === "south") rect = { col: Math.floor(cols / 2) - 1, row: rows - 3, w: openW, h: 2 };
  else if (edge === "west") rect = { col: 1, row: Math.floor(rows / 2) - 1, w: 2, h: openH };
  else rect = { col: cols - 3, row: Math.floor(rows / 2) - 1, w: 2, h: openH };
  const center = {
    col: rect.col + rect.w / 2,
    row: rect.row + rect.h / 2,
  };
  let arrival;
  if (edge === "north") arrival = { col: Math.round(center.col), row: rect.row + rect.h + 4 };
  else if (edge === "south") arrival = { col: Math.round(center.col), row: rect.row - 5 };
  else if (edge === "west") arrival = { col: rect.col + rect.w + 4, row: Math.round(center.row) };
  else arrival = { col: rect.col - 5, row: Math.round(center.row) };
  arrival.col = clamp(arrival.col, 2, cols - 3);
  arrival.row = clamp(arrival.row, 2, rows - 3);
  return { ...gate, ...rect, edge, center, arrival };
}

function connectGoals(tiles, role, cols, rows, goals) {
  const blockedRole = (i) => role[i] === "tomb" || role[i] === "pit" || role[i] === "gate";
  for (let guard = 0; guard < goals.length + 2; guard++) {
    const seen = flood(tiles, cols, rows, goals[0]);
    const missing = goals.find((goal) => !seen[goal.row * cols + goal.col]);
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
    if (hit < 0) throw new Error("The graveyard could not join its paths.");
    let cursor = hit;
    while (cursor !== queue[0]) {
      const col = cursor % cols;
      const row = (cursor / cols) | 0;
      for (let y = row - 1; y <= row + 1; y++) {
        for (let x = col - 1; x <= col + 1; x++) {
          if (x <= 0 || y <= 0 || x >= cols - 1 || y >= rows - 1) continue;
          const i = y * cols + x;
          if (blockedRole(i)) continue;
          tiles[i] = T.PATH;
          role[i] = "";
        }
      }
      cursor = prev[cursor];
    }
  }
  throw new Error("The graveyard paths still do not meet.");
}

function flood(tiles, cols, rows, origin) {
  const seen = new Uint8Array(tiles.length);
  const start = origin.row * cols + origin.col;
  if (isSolid(tiles[start])) return seen;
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

function nearestWalkable(tiles, cols, rows, col, row) {
  if (!isSolid(tiles[row * cols + col])) return { col, row };
  for (let rad = 1; rad <= 8; rad++) {
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
        const c = col + dx;
        const r = row + dy;
        if (c < 1 || r < 1 || c >= cols - 1 || r >= rows - 1) continue;
        if (!isSolid(tiles[r * cols + c])) return { col: c, row: r };
      }
    }
  }
  return { col, row };
}

function shrineSpot(tiles, cols, rows, arrival, pockets) {
  const want = [
    { col: arrival.col + 5, row: arrival.row + 2 },
    { col: arrival.col - 5, row: arrival.row + 2 },
    { col: arrival.col + 4, row: arrival.row + 4 },
    { col: arrival.col - 3, row: arrival.row + 3 },
  ];
  for (const spot of want) {
    const col = clamp(spot.col, 3, cols - 4);
    const row = clamp(spot.row, 3, rows - 4);
    if (isSolid(tiles[row * cols + col])) continue;
    if (pockets.some((pocket) => Math.hypot(pocket.col - col, pocket.row - row) < 4)) continue;
    return { col, row };
  }
  return nearestWalkable(tiles, cols, rows, arrival.col + 4, arrival.row + 2);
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

  const order = [];
  for (let i = 0; i < tiles.length; i++) {
    if (!isSolid(tiles[i]) || taken[i]) continue;
    order.push(i);
  }
  order.sort((a, b) => {
    const grave = (role[a] === "grave" ? 0 : 1) - (role[b] === "grave" ? 0 : 1);
    if (grave) return grave;
    return dist[a] - dist[b] || (hash(a, 3) % 997) - (hash(b, 3) % 997);
  });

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
        if (taken[i] || !isSolid(tiles[i])) return false;
      }
    }
    const fit = overhang ? 0.9 + (hash(col, row) % 12) / 100 : maxScale(model, w, h, yaw);
    if (!(fit > 0.4)) return false;
    const scale = overhang ? Math.min(1.04, fit) : fit * (0.95 + (hash(col + 1, row + 2) % 5) / 100);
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
    ["yard_cliff_a", 5, 3],
    ["yard_cliff_b", 5, 3],
    ["yard_outcrop", 4, 3],
    ["yard_cliff_end", 4, 3],
  ];

  function placeBig(col, row, h, yawJ) {
    const start = h % BIG.length;
    for (let n = 0; n < BIG.length; n++) {
      const piece = BIG[(start + n) % BIG.length];
      const yaw = yawJ * 0.3;
      if (put(piece[0], col, row, piece[1], piece[2], yaw, false)) return true;
      if (put(piece[0], col, row, piece[2], piece[1], Math.PI / 2 + yaw, false)) return true;
    }
    return false;
  }

  for (const index of order) {
    if (taken[index] || role[index] !== "grave") continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const yawJ = ((h % 100) / 100 - 0.5) * 0.28;
    const graves = ["headstone_a", "headstone_b", "headstone_c", "headstone_cross", "headstone_a", "headstone_ledger"];
    const model = graves[h % graves.length];
    const south = row + 1 < rows && role[idxSafe(cols, row + 1, col)] === "grave" && !taken[(row + 1) * cols + col];
    const east = col + 1 < cols && role[index + 1] === "grave" && !taken[index + 1];
    if (h % 11 === 0 && east && put("yard_sarcophagus", col, row, 2, 1, yawJ * 0.4, false)) continue;
    if (h % 13 === 0 && south && put("yard_sarcophagus", col, row, 1, 2, Math.PI / 2 + yawJ * 0.4, false)) continue;
    if (h % 9 === 0 && east && put("yard_column", col, row, 2, 1, yawJ * 0.3, false)) continue;
    if (h % 7 === 0 && put("yard_rail", col, row, 1, 1, yawJ, false)) continue;
    if (model === "headstone_ledger" && south && put(model, col, row, 1, 2, yawJ * 0.4, false)) continue;
    if (south && h % 2 === 0 && put(model, col, row, 1, 2, yawJ * 0.65, false)) continue;
    if (east && put(model, col, row, 2, 1, Math.PI / 2 + yawJ * 0.65, false)) continue;
    if (south && put(model, col, row, 1, 2, yawJ * 0.65, false)) continue;
    if (!put(model, col, row, 1, 1, yawJ * 0.45, false)) put("yard_rock_c", col, row, 1, 1, 0, false);
  }

  for (const index of order) {
    if (taken[index] || role[index] === "grave") continue;
    if (dist[index] < 2) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const yawJ = ((h % 100) / 100 - 0.5) * 0.2;
    placeBig(col, row, h, yawJ);
  }

  for (const index of order) {
    if (taken[index]) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const yawJ = ((h % 100) / 100 - 0.5) * 0.28;
    const beside = edge(col, row);
    if (dist[index] <= 4) {
      const tree = h % 5 === 0 ? (h % 2 ? "yard_dead" : "yard_dead_b") : "yard_yew";
      const open = beside || { dc: 0, dr: 0 };
      const c = open.dc > 0 ? col - 1 : col;
      const r = open.dr > 0 ? row - 1 : row;
      if (put(tree, c, r, 2, 2, yawJ, true)) continue;
      if (put(tree, col, row, 2, 2, yawJ, true)) continue;
    }
    if (beside && h % 4 !== 0) {
      const alongX = beside.dr !== 0;
      const fenceYaw = (alongX ? 0 : Math.PI / 2) + yawJ * 0.3;
      if (alongX && put("iron_fence", col, row, 2, 1, fenceYaw, false)) continue;
      if (!alongX && put("iron_fence", col, row, 1, 2, fenceYaw, false)) continue;
    }
    if (dist[index] >= 2 && placeBig(col, row, h, yawJ)) continue;
    if (h % 11 === 0 && put("headstone_cross", col, row, 1, 1, yawJ, false)) continue;
    if (h % 17 === 0 && put("yard_rubble", col, row, 1, 1, yawJ, false)) continue;
    if (put("yard_rock_a", col, row, 2, 2, yawJ * 0.35, false)) continue;
    if (put("yard_rock_b", col, row, 2, 1, yawJ * 0.25, false)) continue;
    if (put("yard_rock_b", col, row, 1, 2, Math.PI / 2, false)) continue;
    put("yard_rock_c", col, row, 1, 1, 0, false);
  }
}

function idxSafe(cols, row, col) {
  return row * cols + col;
}

function scatterLife(tiles, keep, cols, rows, props, pockets) {
  let bushes = 0;
  let tufts = 0;
  for (let row = 2; row < rows - 2; row++) {
    for (let col = 2; col < cols - 2; col++) {
      const i = row * cols + col;
      if (isSolid(tiles[i]) || keep[i]) continue;
      if (tiles[i] === T.PATH) continue;
      const h = hash(col, row);
      if (pockets.some((pocket) => Math.hypot(pocket.col - col, pocket.row - row) < pocket.clear - 1)) continue;
      let beside = false;
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        if (isSolid(tiles[(row + dr) * cols + (col + dc)])) beside = true;
      }
      if (beside ? h % 2 !== 0 : h % 5 !== 0) continue;
      const plant = beside
        ? (h % 5 === 0 ? "yard_fern" : h % 5 === 1 ? "yard_moss" : h % 5 === 2 ? "yard_bush_a" : h % 5 === 3 ? "yard_bush_b" : "yard_grass")
        : (h % 2 ? "yard_grass" : "yard_moss");
      if (plant.startsWith("yard_bush") && bushes >= 220) continue;
      if (!plant.startsWith("yard_bush") && tufts >= 420) continue;
      props.push({
        model: plant,
        x: (col + 0.5) * TILE_SIZE,
        y: (row + 0.5) * TILE_SIZE,
        yaw: ((h % 20) - 10) * 0.08,
        scale: 1.15 + (h % 5) * 0.06,
        overhang: true,
        blocks: [],
      });
      if (plant.startsWith("yard_bush")) bushes += 1;
      else tufts += 1;
    }
  }
}

function placeLights(spots, tiles, cols, rows, props) {
  let torches = 0;
  let lanterns = 0;
  for (let i = 0; i < spots.length - 1 && torches < 18; i++) {
    const a = spots[i];
    const b = spots[i + 1];
    const col = clamp(Math.round(a.col + (b.col - a.col) * 0.45 + 3 * (i % 2 ? 1 : -1)), 3, cols - 4);
    const row = clamp(Math.round(a.row + (b.row - a.row) * 0.45), 3, rows - 4);
    if (isSolid(tiles[row * cols + col])) continue;
    const lantern = lanterns < 6 && i % 3 === 0;
    props.push({
      model: lantern ? "yard_lantern" : "yard_brazier",
      x: (col + 0.5) * TILE_SIZE,
      y: (row + 0.5) * TILE_SIZE,
      yaw: ((hash(col, row) % 8) - 4) * 0.08,
      scale: 0.96,
      light: lantern ? "lantern" : "torch",
      overhang: true,
      blocks: [],
    });
    if (lantern) lanterns += 1;
    else torches += 1;
  }
}
