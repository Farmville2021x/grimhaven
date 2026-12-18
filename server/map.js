// Grimhaven town. Stone tiles are safe (shared/tiles.js). The south gate
// is a short run of bridge tiles: walk onto them and the server moves you
// to the Graveyard. The pictures for this town are the Act 1 kit. Wilderness
// zones are built in server/zoneMap.js.

import { T, TILE_SIZE } from "../shared/tiles.js";
import { blockedCircle } from "../shared/move.js";

const M = 21;
const S2 = Math.SQRT1_2;

// Screen metres from the approved town mockup. sx is right on screen,
// sy is up the screen. The camera looks from the south, so sy runs north.
function fromScreen(sx, sy) {
  return {
    x: S2 * M * (sx - sy),
    y: -S2 * M * (sx + sy),
  };
}

function toScreen(x, y) {
  const a = x / (S2 * M);
  const b = y / (S2 * M);
  return { sx: (a - b) / 2, sy: -(a + b) / 2 };
}

// The streets sit inside a crooked ring. The ring wobbles so the cobble
// does not end on a perfect rectangle, and the gate lane pokes south.
function insideTown(sx, sy) {
  const lane = Math.abs(sx - 0.5) < 1.55 && sy <= -11.4 && sy >= -16.8;
  if (lane) return true;
  const west = -16.8 + Math.sin(sy * 0.37) * 0.55;
  const east = 16.7 + Math.sin(sy * 0.41 + 1.2) * 0.5;
  const south = -12.15 + Math.sin(sx * 0.55) * 0.35;
  const north = 20.2 + Math.sin(sx * 0.33) * 0.45;
  return sx >= west && sx <= east && sy >= south && sy <= north;
}

function faceYaw(face) {
  return ((45 + (face || 0)) * Math.PI) / 180;
}

function localMeters(x, y, prop) {
  const dx = x - prop.x;
  const dy = y - prop.y;
  const c = Math.cos(prop.yaw);
  const s = Math.sin(prop.yaw);
  const scale = M * (prop.scale || 1);
  return {
    lx: (dx * c - dy * s) / scale,
    lz: (dx * s + dy * c) / scale,
  };
}

// Boxes are authored metres in the model's own space: minX, maxX, minZ, maxZ.
// The gate and the well have their own shapes. Roofs overhang the boxes, so
// the street can tuck under an eave, but the walls themselves stay solid.
const BLOCK = {
  house_a: [-3.55, 3.55, -2.85, 3.15],
  house_b: [-3.05, 4.85, -3.25, 3.25],
  inn: [-7.25, 4.25, -3.25, 3.55],
  chapel: [-3.75, 3.75, -5.7, 8.15],
  town_wall: [-4.35, 4.35, -1.45, 1.45],
  market_stall: [-2.15, 2.15, -1.4, 1.4],
  well: "well",
  town_gate: "gate",
};

function gateBlocks(lx, lz) {
  // The round towers read wider than the walkway between the open doors.
  // Keep the solid part inside the stone so a person can pass without
  // catching on an invisible edge.
  for (const cx of [-3.4, 3.4]) {
    if ((lx - cx) * (lx - cx) + lz * lz < 1.6 * 1.6) return true;
  }
  if (Math.abs(lx) > 2.05 && Math.abs(lx) < 2.7 && Math.abs(lz) < 1.2) return true;
  return false;
}

function blocks(prop, lx, lz) {
  const shape = prop.block;
  if (!shape) return false;
  if (shape === "well") return lx * lx + lz * lz < 1.4 * 1.4;
  if (shape === "gate") return gateBlocks(lx, lz);
  return lx >= shape[0] && lx <= shape[1] && lz >= shape[2] && lz <= shape[3];
}

function covered(blockers, x, y) {
  for (const prop of blockers) {
    const local = localMeters(x, y, prop);
    if (blocks(prop, local.lx, local.lz)) return true;
  }
  return false;
}

function gateLocal(gate, x, y) {
  return gate ? localMeters(x, y, gate) : null;
}

export function buildTown(spec = {}) {
  const pieces = [];
  const add = (model, sx, sy, face, extra) => {
    const spot = fromScreen(sx, sy);
    pieces.push({
      model,
      sx,
      sy,
      x: spot.x,
      y: spot.y,
      yaw: faceYaw(face),
      scale: extra?.scale || 1,
      light: extra?.light || "",
      smoke: extra?.smoke || 0,
      text: extra?.text || "",
      kind: extra?.kind || "",
      block: extra?.block === null ? null : BLOCK[model] || null,
    });
  };

  // The square from the approved mockup, turned a few degrees so the
  // streets are crooked instead of a grid. Faces are degrees off the camera.
  add("well", 0.5, 0.5, 10);
  add("chapel", -9.5, 11.5, 12);
  add("inn", 11.5, 7.5, -22, { smoke: 1, scale: 1 });
  add("house_a", -14.5, -1.0, 68, { scale: 1.03 });
  add("house_b", 14.5, -4.0, -72, { scale: 0.96 });
  add("house_a", 3.0, 17.0, -6, { scale: 0.95 });
  add("house_b", -2.5, 19.0, 15, { scale: 1.04 });
  add("market_stall", -5.0, -2.5, 18);
  add("market_stall", 5.5, -1.2, -25, { scale: 0.94 });
  add("town_gate", 0.5, -13.0, 0);

  add("town_wall", -9.6, -13.6, -4);
  add("town_wall", 10.6, -13.2, 6);
  add("town_wall", -16.0, -12.6, -14, { scale: 1.04 });
  add("town_wall", 17.0, -11.8, 18, { scale: 0.98 });
  // The other sides of the wall, tucked behind the houses. Each run is a
  // little off the last so the ring is not a rectangle.
  for (let i = 0; i < 6; i++) {
    add("town_wall", -17.5 + (i % 2) * 0.45, -12.4 + i * 6.15, 92 + (i % 2 ? 6 : -5), {
      scale: 1.02,
    });
    add("town_wall", 17.45 - (i % 2) * 0.4, -10.6 + i * 6.15, 86 + (i % 2 ? -6 : 5), {
      scale: 1.02,
    });
  }
  for (let i = 0; i < 6; i++) {
    add("town_wall", -15.4 + i * 6.05, 20.8 + (i % 2) * 0.35, i % 2 ? 6 : -5, {
      scale: 1.03,
    });
  }

  for (const [sx, sy, face] of [
    [-3.2, 4.0, 30],
    [4.6, 3.6, -30],
    [-7.2, -8.0, 24],
    [7.6, -8.0, -18],
    [-11.0, 5.5, 36],
  ]) {
    add("lantern_post", sx, sy, face, { light: "lantern", block: null });
  }
  add("torch_post", -3.3, -10.4, 4, { light: "torch", block: null });
  add("torch_post", 4.3, -10.4, -6, { light: "torch", block: null });
  add("banner", -1.8, 7.2, 20, { block: null });
  add("signpost", 2.4, -8.0, -10, {
    block: null,
    kind: "sign",
    text: spec.blurb || "South gate: the Graveyard.\nA golden arch is a way through.",
  });

  const clutter = [
    [8.2, 3.8, "barrel", 12],
    [8.9, 4.4, "barrel", 40],
    [9.1, 3.2, "crate", 8],
    [-7.6, -3.8, "crate", 28],
    [-7.0, -4.6, "barrel", 55],
    [6.9, -3.2, "crate", -12],
    [-12.0, 2.8, "barrel", 18],
    [12.5, -0.5, "chest", 33],
    [1.6, -4.4, "crate", 20],
    [-2.2, -5.1, "barrel", -15],
  ];
  clutter.forEach(([sx, sy, model, face], i) => {
    add(model, sx, sy, face, { block: null, scale: 0.92 + (i % 4) * 0.06 });
  });

  add("tree_oak", -21.5, 9.5, 20, { block: null });
  add("tree_oak", 21.2, 14.0, -40, { block: null, scale: 0.9 });
  add("tree_pine", -22.0, 16.5, 8, { block: null });
  add("tree_oak", 20.5, -2.0, 15, { block: null, scale: 0.86 });
  add("bush_a", -11.0, 8.0, 6, { block: null });
  add("bush_b", 8.5, 10.5, 30, { block: null });
  add("bush_a", 13.2, -8.6, 60, { block: null, scale: 1.08 });
  add("bush_b", -13.0, -8.4, 10, { block: null });
  add("bush_a", -6.4, 14.2, -20, { block: null, scale: 0.9 });
  add("rock_c", -16.2, -8.2, 12, { block: null });
  add("rock_a", 16.8, 6.2, 40, { block: null });
  for (const [sx, sy] of [
    [-6.5, 9.0],
    [6.2, 11.5],
    [-13.5, -6.5],
    [15.5, -7.5],
    [-4.0, -11.0],
    [5.5, -11.5],
    [2.2, 8.4],
    [-1.2, -6.2],
  ]) {
    add("grass_tufts", sx, sy, sx * 9, { block: null, scale: 0.48 + (Math.abs(Math.round(sx)) % 3) * 0.08 });
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const piece of pieces) {
    const pad = 9 * M * (piece.scale || 1);
    minX = Math.min(minX, piece.x - pad);
    minY = Math.min(minY, piece.y - pad);
    maxX = Math.max(maxX, piece.x + pad);
    maxY = Math.max(maxY, piece.y + pad);
  }
  const shiftX = 3 * TILE_SIZE - minX;
  const shiftY = 3 * TILE_SIZE - minY;
  for (const piece of pieces) {
    piece.x += shiftX;
    piece.y += shiftY;
  }
  const cols = Math.ceil((maxX + shiftX + 3 * TILE_SIZE) / TILE_SIZE);
  const rows = Math.ceil((maxY + shiftY + 3 * TILE_SIZE) / TILE_SIZE);
  const tiles = new Array(cols * rows).fill(T.WALL);
  const blockers = pieces.filter((piece) => piece.block);
  const gate = pieces.find((piece) => piece.model === "town_gate");

  const map = { tiles, cols, rows, tileSize: TILE_SIZE };
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = (col + 0.5) * TILE_SIZE;
      const y = (row + 0.5) * TILE_SIZE;
      const screen = toScreen(x - shiftX, y - shiftY);
      const local = gateLocal(gate, x, y);
      const inLane = local && Math.abs(local.lx) < 1.55 && local.lz > -2.6 && local.lz < 5.2 && !gateBlocks(local.lx, local.lz);
      const mouth = inLane && local.lz >= 2.35;
      const hit = covered(blockers, x, y);
      if (mouth) tiles[row * cols + col] = T.BRIDGE;
      else if (hit && !inLane) tiles[row * cols + col] = T.WALL;
      else if (insideTown(screen.sx, screen.sy) || inLane) tiles[row * cols + col] = T.STONE;
      else tiles[row * cols + col] = T.WALL;
    }
  }

  // The exit has to be a rectangle. Keep the mouth rows that actually connect
  // to the street, and paint that whole rectangle as the way out.
  let exit = { col: 0, row: 0, w: 0, h: 0 };
  const byRow = new Map();
  for (let row = 0; row < rows; row++) {
    const colsIn = [];
    for (let col = 0; col < cols; col++) {
      if (tiles[row * cols + col] === T.BRIDGE) colsIn.push(col);
    }
    if (colsIn.length) byRow.set(row, colsIn);
  }
  const rowsUsed = [...byRow.keys()].sort((a, b) => a - b);
  if (rowsUsed.length) {
    const best = rowsUsed
      .map((row) => ({ row, cols: byRow.get(row) }))
      .sort((a, b) => b.cols.length - a.cols.length)[0];
    const run = [best];
    if (byRow.has(best.row + 1)) run.push({ row: best.row + 1, cols: byRow.get(best.row + 1) });
    else if (byRow.has(best.row - 1)) run.unshift({ row: best.row - 1, cols: byRow.get(best.row - 1) });
    const col0 = Math.min(...run.map((line) => Math.min(...line.cols)));
    const col1 = Math.max(...run.map((line) => Math.max(...line.cols)));
    const row0 = run[0].row;
    const row1 = run[run.length - 1].row;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (tiles[row * cols + col] === T.BRIDGE) tiles[row * cols + col] = T.STONE;
      }
    }
    for (let row = row0; row <= row1; row++) {
      for (let col = col0; col <= col1; col++) {
        const x = (col + 0.5) * TILE_SIZE;
        const y = (row + 0.5) * TILE_SIZE;
        const local = gateLocal(gate, x, y);
        if (local && gateBlocks(local.lx, local.lz)) continue;
        tiles[row * cols + col] = T.BRIDGE;
      }
    }
    exit = { col: col0, row: row0, w: col1 - col0 + 1, h: row1 - row0 + 1 };
  }

  const link = (spec.gates && spec.gates[0]) || { id: "south", to: "graveyard", entrance: "north" };
  const exits = [
    {
      id: link.id || "south",
      edge: "south",
      col: exit.col,
      row: exit.row,
      w: exit.w,
      h: exit.h,
      to: link.to || "graveyard",
      entrance: link.entrance || "north",
    },
  ];

  const stand = (x, y, avoid) => {
    const originCol = Math.floor(x / TILE_SIZE);
    const originRow = Math.floor(y / TILE_SIZE);
    const ok = (col, row) => {
      if (col < 2 || row < 2 || col >= cols - 2 || row >= rows - 2) return false;
      if (tiles[row * cols + col] !== T.STONE) return false;
      const px = (col + 0.5) * TILE_SIZE;
      const py = (row + 0.5) * TILE_SIZE;
      if (blockedCircle(map, px, py, 12)) return false;
      if ((avoid || []).some((other) => Math.hypot(other.x - px, other.y - py) < 46)) return false;
      return true;
    };
    if (ok(originCol, originRow)) {
      return { x: (originCol + 0.5) * TILE_SIZE, y: (originRow + 0.5) * TILE_SIZE };
    }
    for (let rad = 1; rad <= 14; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          if (!ok(originCol + dx, originRow + dy)) continue;
          return { x: (originCol + dx + 0.5) * TILE_SIZE, y: (originRow + dy + 0.5) * TILE_SIZE };
        }
      }
    }
    return { x, y };
  };

  const screenPoint = (sx, sy) => {
    const spot = fromScreen(sx, sy);
    return { x: spot.x + shiftX, y: spot.y + shiftY };
  };
  const chapel = pieces.find((piece) => piece.model === "chapel");
  const chapelDoor = (() => {
    const lz = 8.4 * M * (chapel.scale || 1);
    const s = Math.sin(chapel.yaw);
    const c = Math.cos(chapel.yaw);
    return { x: chapel.x + lz * s, y: chapel.y + lz * c };
  })();

  const taken = [];
  const placeNpc = (id, name, title, spot, role) => {
    const stood = stand(spot.x, spot.y, taken);
    const npc = { id, name, title, x: stood.x, y: stood.y };
    if (role) {
      npc.role = role;
      npc.act = 1;
    }
    taken.push(npc);
    return npc;
  };

  const npcs = [
    placeNpc("bram", "Bram", "Quartermaster", screenPoint(0.2, 4.8)),
    placeNpc("sister_maud", "Sister Maud", "Chapel Sister", chapelDoor),
    placeNpc("reeve_hollin", "Reeve Hollin", "Magistrate", screenPoint(2.5, -1.1)),
    placeNpc("mira", "Mira", "Provisioner", screenPoint(3.6, -3.8), "vendor"),
  ];

  let spawn = stand(screenPoint(-0.4, 1.6).x, screenPoint(-0.4, 1.6).y, []);
  const spawnClear = (x, y) => {
    for (let slot = 0; slot < 8; slot++) {
      const px = x + (slot % 4) * 20 - 30;
      const py = y + Math.floor(slot / 4) * 18;
      const col = Math.floor(px / TILE_SIZE);
      const row = Math.floor(py / TILE_SIZE);
      if (col < 0 || row < 0 || col >= cols || row >= rows) return false;
      if (tiles[row * cols + col] !== T.STONE) return false;
      if (blockedCircle(map, px, py, 10)) return false;
    }
    return true;
  };
  if (!spawnClear(spawn.x, spawn.y)) {
    const home = screenPoint(-0.4, 1.6);
    const originCol = Math.floor(home.x / TILE_SIZE);
    const originRow = Math.floor(home.y / TILE_SIZE);
    let found = null;
    for (let rad = 1; rad <= 18 && !found; rad++) {
      for (let dy = -rad; dy <= rad && !found; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const x = (originCol + dx + 0.5) * TILE_SIZE;
          const y = (originRow + dy + 0.5) * TILE_SIZE;
          if (spawnClear(x, y)) {
            found = { x, y };
            break;
          }
        }
      }
    }
    if (found) spawn = found;
  }

  // Wake just inside the gate, on stone, not on the exit itself.
  let entrance = null;
  const gateTileCol = Math.floor(gate.x / TILE_SIZE);
  const gateTileRow = Math.floor(gate.y / TILE_SIZE);
  for (let rad = 0; rad <= 10 && !entrance; rad++) {
    for (let dy = -rad; dy <= rad && !entrance; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const col = gateTileCol + dx;
        const row = gateTileRow + dy;
        if (col < 2 || row < 2 || col >= cols - 2 || row >= rows - 2) continue;
        if (tiles[row * cols + col] !== T.STONE) continue;
        const onExit = col >= exit.col && col < exit.col + exit.w && row >= exit.row && row < exit.row + exit.h;
        if (onExit) continue;
        const px = (col + 0.5) * TILE_SIZE;
        const py = (row + 0.5) * TILE_SIZE;
        if (py >= exit.row * TILE_SIZE) continue;
        if (blockedCircle(map, px, py, 10)) continue;
        entrance = { col, row };
      }
    }
  }
  if (!entrance) entrance = { col: Math.floor(spawn.x / TILE_SIZE), row: Math.floor(spawn.y / TILE_SIZE) };

  const props = pieces.map((piece) => {
    const prop = {
      kind: piece.kind || (piece.model === "well" ? "well" : "kit"),
      model: piece.model,
      x: Math.round(piece.x * 100) / 100,
      y: Math.round(piece.y * 100) / 100,
      yaw: Math.round(piece.yaw * 10000) / 10000,
    };
    if (piece.scale && Math.abs(piece.scale - 1) > 0.001) prop.scale = Math.round(piece.scale * 1000) / 1000;
    if (piece.light) prop.light = piece.light;
    if (piece.smoke) prop.smoke = 1;
    if (piece.text) prop.text = piece.text;
    return prop;
  });
  const exitCenter = {
    x: (exit.col + exit.w / 2) * TILE_SIZE,
    y: (exit.row + exit.h / 2) * TILE_SIZE,
  };
  props.push({
    kind: "exit",
    x: exitCenter.x,
    y: exitCenter.y,
    to: exits[0].to,
    name: "The Graveyard",
  });

  return {
    art: "kit",
    cols,
    rows,
    tileSize: TILE_SIZE,
    tiles,
    spawn,
    npcs,
    props,
    exits,
    entrances: { south: entrance },
    boss: null,
    packSpots: [],
  };
}

export function buildMap() {
  return buildTown();
}
