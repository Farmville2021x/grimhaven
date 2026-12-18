// Gibbet Fields is dead farmland under a gray sky, on the way to the Hanged Chapel.
// Hedgerows, ditches, and gibbet rises occupy the blocked ground, so the
// picture and the collision are the same thing.
//
// The packs, the wayside shrine, and both gates stay on the tiles the zone
// already used. Walkable fields stay flush at y = 0.
// Model bounds are metres. 1 metre = 21 world units. One tile is 32 units.

import { T, TILE_SIZE, isSolid } from "../shared/tiles.js";

const M = 21;

export const GIBBET_MODELS = [
  "field_gibbet",
  "field_gibbet_b",
  "barn_burnt",
  "hedge_dead",
  "hedge_dead_b",
  "hedge_dead_c",
  "field_wall",
  "ditch_bank",
  "ditch_bank_b",
  "fence_wood",
  "crow",
  "hedge_clump",
  "hedge_clump_b",
  "tree_dead",
  "knoll",
  "earthen_bank",
  "cart_broken",
  "barrel",
  "ember_fire",
  "lantern_post",
  "shrine",
  "exit_arch",
  "signpost",
];

const SHRINE = { col: 27, row: 55 };
const PACKS = [
  { col: 27, row: 82, clear: 6 },
  { col: 42, row: 61, clear: 6 },
  { col: 23, row: 25, clear: 6 },
  { col: 40, row: 37, clear: 6 },
  { col: 48, row: 86, clear: 6 },
  { col: 35, row: 105, clear: 6 },
  { col: 63, row: 57, clear: 6 },
  { col: 61, row: 29, clear: 6 },
  { col: 71, row: 84, clear: 6 },
  { col: 63, row: 103, clear: 6 },
  { col: 84, row: 63, clear: 6 },
  { col: 82, row: 37, clear: 6 },
  { col: 95, row: 88, clear: 6 },
  { col: 90, row: 105, clear: 6 },
  { col: 105, row: 54, clear: 6 },
  { col: 103, row: 27, clear: 6 },
];

const FIELDS = [
  { col: 38, row: 32, r: 13 },
  { col: 55, row: 55, r: 14 },
  { col: 42, row: 86, r: 13 },
  { col: 80, row: 48, r: 14 },
  { col: 88, row: 82, r: 12 },
  { col: 70, row: 104, r: 10 },
  { col: 30, row: 68, r: 11 },
];

const TRACK = [
  { col: 6, row: 65 },
  { col: 16, row: 60 },
  { col: 27, row: 55 },
  { col: 42, row: 61 },
  { col: 63, row: 57 },
  { col: 74, row: 72 },
  { col: 71, row: 84 },
  { col: 63, row: 103 },
  { col: 65, row: 123 },
];

const BRANCHES = [
  [{ col: 27, row: 55 }, { col: 23, row: 25 }],
  [{ col: 42, row: 61 }, { col: 40, row: 37 }, { col: 61, row: 29 }, { col: 82, row: 37 }, { col: 103, row: 27 }],
  [{ col: 42, row: 61 }, { col: 27, row: 82 }, { col: 48, row: 86 }, { col: 35, row: 105 }],
  [{ col: 71, row: 84 }, { col: 84, row: 63 }, { col: 105, row: 54 }],
  [{ col: 63, row: 103 }, { col: 90, row: 105 }, { col: 95, row: 88 }],
];

const RIDGES = [
  { side: -1, points: [{ col: 32, row: 18 }, { col: 98, row: 17 }] },
  { side: 1, points: [{ col: 50, row: 46 }, { col: 102, row: 45 }] },
  { side: -1, points: [{ col: 14, row: 72 }, { col: 20, row: 98 }] },
  { side: 1, points: [{ col: 112, row: 34 }, { col: 114, row: 78 }] },
  { side: -1, points: [{ col: 46, row: 96 }, { col: 84, row: 114 }] },
];

const BARNS = [
  { col: 42, row: 22, yaw: 0.2 },
  { col: 92, row: 50, yaw: -0.4 },
  { col: 40, row: 96, yaw: 0.55 },
  { col: 96, row: 76, yaw: 1.1 },
];

function hash(col, row) {
  return (Math.imul(col | 0, 374761393) ^ Math.imul(row | 0, 668265263)) >>> 0;
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

export function propMeshFits(prop) {
  if (prop.overhang || !prop.blocks || !prop.blocks.length) return true;
  return false;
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

export function buildGibbet(spec) {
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
    const r = Math.ceil(radius + (noisy ? 2.4 : 0));
    for (let y = row - r; y <= row + r; y++) {
      for (let x = col - r; x <= col + r; x++) {
        const n = noisy ? Math.sin(x * 0.31 + y * 0.17) * 1.35 + Math.sin(x * 0.11 - y * 0.23) * 0.9 : 0;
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

  for (const field of FIELDS) disk(field.col, field.row, field.r, T.GRASS, "", false, true);
  for (const pack of PACKS) disk(pack.col, pack.row, pack.clear + 2.4, T.GRASS, "", false, true);
  ribbon(TRACK, 4.8, T.GRASS, false, true);
  for (const branch of BRANCHES) ribbon(branch, 4.1, T.GRASS, false, true);
  disk(SHRINE.col, SHRINE.row, 4.2, T.GRASS, "", false, false);
  disk(6, 65, 4.2, T.GRASS, "", false, false);
  disk(65, 123, 4.2, T.GRASS, "", false, false);

  ribbon(TRACK, 2.15, T.PATH, true, false);
  for (const branch of BRANCHES) ribbon(branch, 1.75, T.PATH, true, false);
  for (const pack of PACKS) disk(pack.col, pack.row, pack.clear, T.GRASS, "", true, false);
  disk(SHRINE.col, SHRINE.row, 2.8, T.PATH, "", true, false);
  disk(6, 65, 2.6, T.PATH, "", true, false);
  disk(65, 123, 2.6, T.PATH, "", true, false);

  const gates = (spec.gates || []).map((gate) => placeGate(gate, cols, rows));
  const entry = gates.find((gate) => !gate.forward) || gates[0];
  const exitGate = gates.find((gate) => gate.forward) || gates[gates.length - 1];

  function stampGate(gate, arch) {
    for (let row = gate.row; row < gate.row + gate.h; row++) {
      for (let col = gate.col; col < gate.col + gate.w; col++) {
        if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
        const i = idx(col, row);
        tiles[i] = T.BRIDGE;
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
      scale: 1.22,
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
    SHRINE,
    ...PACKS.map((pack) => ({ col: pack.col, row: pack.row })),
    exitGate.arrival,
  ];
  connectGoals(tiles, role, cols, rows, goals);
  ribbon(TRACK, 2.05, T.PATH, true, false);
  for (const branch of BRANCHES) ribbon(branch, 1.65, T.PATH, true, false);
  for (const pack of PACKS) disk(pack.col, pack.row, pack.clear, T.GRASS, "", true, false);
  disk(SHRINE.col, SHRINE.row, 2.6, T.PATH, "", true, false);
  disk(entry.arrival.col, entry.arrival.row, 2.8, T.PATH, "", true, false);
  disk(exitGate.arrival.col, exitGate.arrival.row, 2.8, T.PATH, "", true, false);
  for (const gate of gates) stampGate(gate, false);

  for (let row = 2; row < rows - 2; row++) {
    for (let col = 2; col < cols - 2; col++) {
      const i = idx(col, row);
      if (keep[i] || tiles[i] !== T.GRASS) continue;
      if (PACKS.some((pack) => Math.hypot(pack.col - col, pack.row - row) < pack.clear + 1)) continue;
      const along = col * 0.16 + row * 0.07;
      const warp = Math.sin(col * 0.05) * 1.4;
      const furrow = Math.sin(along + warp);
      if (furrow > 0.35 && hash(col, row) % 3 !== 0) tiles[i] = T.GRAVE;
    }
  }

  function clears(col, row, w, h) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = col + x + 0.5;
        const r = row + y + 0.5;
        if (Math.hypot(c - (SHRINE.col + 0.5), r - (SHRINE.row + 0.5)) < 3.1) return false;
        if (Math.hypot(c - (entry.arrival.col + 0.5), r - (entry.arrival.row + 0.5)) < 3.6) return false;
        if (Math.hypot(c - (exitGate.arrival.col + 0.5), r - (exitGate.arrival.row + 0.5)) < 3.6) return false;
        if (PACKS.some((pack) => Math.hypot(c - (pack.col + 0.5), r - (pack.row + 0.5)) < pack.clear - 0.05)) return false;
      }
    }
    return true;
  }

  function stamp(model, col, row, w, h, yaw, roleName, overhang, allow, extra) {
    if (col < 1 || row < 1 || col + w >= cols - 1 || row + h >= rows - 1) return false;
    if (!clears(col, row, w, h)) return false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(col + x, row + y);
        if (keep[i] || taken[i] || role[i] === "gate") return false;
        if (!allow.has(tiles[i])) return false;
      }
    }
    const scale = 0.94 + (hash(col, row) % 8) / 100;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(col + x, row + y);
        tiles[i] = T.WALL;
        role[i] = roleName;
        taken[i] = 1;
      }
    }
    props.push({
      model,
      x: (col + w / 2) * TILE_SIZE,
      y: (row + h / 2) * TILE_SIZE,
      yaw,
      scale,
      overhang: !!overhang,
      blocks: [{ col, row, w, h }],
      ...(extra || {}),
    });
    return true;
  }

  function seek(model, originCol, originRow, w, h, yaw, roleName, reach, overhang, allow, extra) {
    for (let rad = 0; rad <= reach; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (rad && Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          if (stamp(model, originCol + dx, originRow + dy, w, h, yaw, roleName, overhang, allow, extra)) return true;
        }
      }
    }
    return false;
  }

  const fieldTiles = new Set([T.GRASS, T.GRAVE, T.CRYPT]);
  let gibbetCount = 0;
  for (const ridge of RIDGES) {
    for (let i = 0; i < ridge.points.length - 1; i++) {
      const a = ridge.points[i];
      const b = ridge.points[i + 1];
      const len = Math.hypot(b.col - a.col, b.row - a.row) || 1;
      const steps = Math.max(1, Math.round(len / 6));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const col = Math.round(a.col + (b.col - a.col) * t);
        const row = Math.round(a.row + (b.row - a.row) * t);
        const yaw = Math.atan2(-(b.row - a.row), b.col - a.col) + (ridge.side * Math.PI) / 2;
        const flip = hash(col, row) % 2 === 0;
        const model = flip ? "field_gibbet_b" : "field_gibbet";
        const arm = flip ? -0.72 : 0.72;
        if (seek(model, col - 1, row - 1, 2, 2, yaw, "gibbet", 3, true, fieldTiles, { arm, perch: 5.28 })) gibbetCount += 1;
      }
    }
  }
  if (gibbetCount < 10) throw new Error(`Only ${gibbetCount} gibbets found a rise.`);

  let barns = 0;
  for (const barn of BARNS) {
    if (seek("barn_burnt", barn.col, barn.row, 4, 3, barn.yaw, "barn", 6, true, fieldTiles)) barns += 1;
  }
  if (barns < 3) throw new Error(`Only ${barns} burnt barns found the fields.`);

  for (const prop of props) {
    if (prop.model !== "barn_burnt") continue;
    const col = Math.round(prop.x / TILE_SIZE);
    const row = Math.round(prop.y / TILE_SIZE);
    for (let y = row - 4; y <= row + 4; y++) {
      for (let x = col - 5; x <= col + 5; x++) {
        if (x < 2 || y < 2 || x >= cols - 2 || y >= rows - 2) continue;
        if (Math.hypot(x - col, y - row) > 4.2) continue;
        const i = idx(x, y);
        if (keep[i] || isSolid(tiles[i])) continue;
        if (tiles[i] === T.GRASS || tiles[i] === T.GRAVE) tiles[i] = T.CRYPT;
      }
    }
  }

  dress(tiles, role, taken, cols, rows, props, clears);

  function stand(col, row) {
    let best = null;
    let bestD = 99;
    for (let rad = 0; rad <= 5; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const c = col + dx;
          const r = row + dy;
          if (c < 2 || r < 2 || c >= cols - 2 || r >= rows - 2) continue;
          if (isSolid(tiles[idx(c, r)])) continue;
          if (Math.hypot(c - SHRINE.col, r - SHRINE.row) < 3) continue;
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

  const shrinePos = { x: (SHRINE.col + 0.5) * TILE_SIZE, y: (SHRINE.row + 0.5) * TILE_SIZE };
  props.push({
    model: "shrine",
    kind: "shrine",
    x: shrinePos.x,
    y: shrinePos.y,
    yaw: -0.35,
    scale: 1.05,
    light: "shrine",
    overhang: true,
    blocks: [],
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: shrinePos.x + 46,
    y: shrinePos.y + 18,
    yaw: 0.35,
    scale: 0.9,
    overhang: true,
    blocks: [],
    text: "A wayside shrine.\nWalk up to it and it remembers you.\nIf you fall, you wake here.",
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (entry.arrival.col + 2.2) * TILE_SIZE,
    y: (entry.arrival.row - 2.2) * TILE_SIZE,
    yaw: 0.15,
    scale: 0.9,
    overhang: true,
    blocks: [],
    text: spec.blurb || spec.name,
  });
  props.push({
    model: "signpost",
    kind: "sign",
    x: (exitGate.arrival.col + 2.4) * TILE_SIZE,
    y: (exitGate.arrival.row - 1.8) * TILE_SIZE,
    yaw: -0.45,
    scale: 0.88,
    overhang: true,
    blocks: [],
    text: "Hanged Chapel.\nThe south arch leaves the fields.",
  });

  const lanterns = [
    [12, 62],
    [20, 56],
    [34, 58],
    [50, 60],
    [68, 64],
    [76, 78],
    [66, 96],
    [60, 114],
    [88, 58],
    [96, 40],
  ];
  let lamps = 0;
  for (const [col, row] of lanterns) {
    if (decor("lantern_post", col, row, ((hash(col, row) % 6) - 3) * 0.08, 0.98, { light: "lantern" })) lamps += 1;
  }
  if (lamps < 6) throw new Error("The lanterns had nowhere to stand.");

  const fires = [
    [46, 26],
    [88, 54],
    [44, 92],
    [92, 80],
  ];
  for (const [col, row] of fires) decor("ember_fire", col, row, 0.2, 1.15, { kind: "fire", light: "fire" });

  decor("cart_broken", 48, 24, 0.6, 0.95, {});
  decor("cart_broken", 90, 80, 1.2, 0.9, {});
  decor("barrel", 47, 27, 0.4, 1, {});
  decor("barrel", 93, 78, -0.2, 1, {});
  decor("barrel", 42, 94, 0.8, 0.9, {});

  perchCrows(props);

  const bare = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== T.WALL || taken[i]) continue;
    bare.push(i);
  }
  if (bare.length) {
    const i = bare[0];
    throw new Error(`Gibbet Fields left ${bare.length} bare walls, first at ${i % cols},${(i / cols) | 0}.`);
  }

  for (const pack of PACKS) {
    const room = openRadius(tiles, cols, rows, pack.col, pack.row);
    if (room < pack.clear) throw new Error(`Pocket ${pack.col},${pack.row} only has open radius ${room}.`);
  }

  let walk = 0;
  for (let i = 0; i < tiles.length; i++) if (!isSolid(tiles[i])) walk += 1;
  const ratio = walk / tiles.length;
  if (ratio < 0.28 || ratio > 0.42) throw new Error(`Gibbet Fields walk ratio ${ratio.toFixed(3)} is out of the field.`);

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
    art: "gibbet",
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
      col: SHRINE.col,
      row: SHRINE.row,
      x: shrinePos.x,
      y: shrinePos.y,
    },
    shape: "Wide dead farmland of gibbet cages, burnt barns, and hedgerows",
  };
}

function perchCrows(props) {
  const posts = props.filter((prop) => prop.model === "field_gibbet" || prop.model === "field_gibbet_b");
  let count = 0;
  posts.forEach((post, index) => {
    if (index % 5 !== 0) return;
    const scale = 21 * (post.scale || 1);
    const yaw = post.yaw || 0;
    const lx = post.arm || 0.72;
    const lz = 0.04;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    props.push({
      model: "crow",
      x: post.x + (lx * cos + lz * sin) * scale,
      y: post.y + (-lx * sin + lz * cos) * scale,
      lift: (post.perch || 5.28) * scale,
      yaw: yaw + (index % 8 === 0 ? 0.4 : -0.3),
      scale: 1.8,
      overhang: true,
      blocks: [],
    });
    count += 1;
  });
  if (count < 3) throw new Error(`Only ${count} crows found a gibbet.`);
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
    if (hit < 0) throw new Error("Gibbet Fields could not join its tracks.");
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
  throw new Error("Gibbet Fields tracks still do not meet.");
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

  function put(model, col, row, w, h, yaw) {
    if (col < 0 || row < 0 || col + w > cols || row + h > rows) return false;
    if (!clears(col, row, w, h)) return false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (row + y) * cols + (col + x);
        if (taken[i] || tiles[i] !== T.WALL || role[i] === "gate") return false;
      }
    }
    const organic = model.startsWith("hedge_") || model.startsWith("ditch_bank");
    const scale = organic ? 0.78 + (hash(col, row) % 30) / 100 : 0.92 + (hash(col, row) % 10) / 100;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) taken[(row + y) * cols + (col + x)] = 1;
    }
    props.push({
      model,
      x: (col + w / 2) * TILE_SIZE,
      y: (row + h / 2) * TILE_SIZE,
      yaw,
      scale,
      overhang: true,
      blocks: [{ col, row, w, h }],
    });
    return true;
  }

  const order = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== T.WALL || taken[i]) continue;
    order.push(i);
  }
  order.sort((a, b) => dist[a] - dist[b] || (hash(a, 3) % 997) - (hash(b, 3) % 997));

  function anchor(col, row, w, h, open) {
    let c = col;
    let r = row;
    if (open && open.dc > 0) c = col - (w - 1);
    if (open && open.dr > 0) r = row - (h - 1);
    return [c, r];
  }

  function lay(model, col, row, w, h, yaw, open) {
    const [c, r] = anchor(col, row, w, h, open);
    return put(model, c, r, w, h, yaw) || put(model, col, row, w, h, yaw);
  }

  for (const index of order) {
    if (taken[index]) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const h = hash(col, row);
    const beside = edge(col, row);
    const alongX = beside ? beside.dr !== 0 : h % 2 === 0;
    const face = beside ? Math.atan2(-beside.dc, -beside.dr) : (h % 8) * 0.45;
    const choice = h % 6;
    const yaw = face + ((h % 11) - 5) * (choice <= 2 ? 0.11 : 0.05);
    const wide = alongX ? 4 : 2;
    const deep = alongX ? 2 : 4;
    const hedge = ["hedge_dead", "hedge_dead_b", "hedge_dead_c"][h % 3];
    const ditch = h % 2 ? "ditch_bank_b" : "ditch_bank";
    if (choice <= 1 && lay(hedge, col, row, wide, deep, yaw, beside)) continue;
    if (choice === 2 && lay(ditch, col, row, wide, deep, yaw, beside)) continue;
    if (choice === 3 && lay("field_wall", col, row, alongX ? 3 : 2, alongX ? 2 : 3, yaw, beside)) continue;
    if (choice === 4 && lay("fence_wood", col, row, alongX ? 3 : 1, alongX ? 1 : 3, yaw, beside)) continue;
    if (choice === 5 && put("tree_dead", col, row, 2, 2, yaw)) continue;
    if (lay(hedge, col, row, wide, deep, yaw, beside)) continue;
    if (lay(ditch, col, row, alongX ? 3 : 2, alongX ? 2 : 3, yaw, beside)) continue;
    if (lay("field_wall", col, row, alongX ? 3 : 2, alongX ? 2 : 3, yaw, beside)) continue;
    if (put("tree_dead", col, row, 2, 2, yaw)) continue;
    if (put("earthen_bank", col, row, alongX ? 3 : 2, alongX ? 2 : 3, yaw)) continue;
    const clump = h % 2 ? "hedge_clump_b" : "hedge_clump";
    if (put(clump, col, row, 2, 2, yaw)) continue;
    if (put("knoll", col, row, 2, 2, yaw)) continue;
  }
  for (const index of order) {
    if (taken[index]) continue;
    const col = index % cols;
    const row = (index / cols) | 0;
    const yaw = ((hash(col, row) % 8) - 4) * 0.2;
    const clump = hash(col, row + 1) % 2 ? "hedge_clump_b" : "hedge_clump";
    if (put(clump, col, row, 1, 1, yaw)) continue;
    put("knoll", col, row, 1, 1, yaw);
  }
}
