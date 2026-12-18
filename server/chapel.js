// Hanged Chapel keeps the nave, the side chapels, the packs, and the
// Gallows Knight's arena exactly where the layout carved them.
// This pass only dresses that stone: one continuous gothic mass, then
// pews, ropes, glass, and the hanging cage on open floor.
//
// Model bounds are metres from the glb files. 1 metre = 21 world units.
// One tile is 32 units. Wall pieces sit on solid tiles and do not open them.
// Floor dressing stands on open ground and does not take a step away.

import { T, TILE_SIZE, isSolid } from "../shared/tiles.js";

const M = 21;

export const CHAPEL_MODELS = [
  "chapel_face",
  "chapel_face_b",
  "chapel_face_glass",
  "chapel_corner",
  "chapel_cap",
  "chapel_cap_b",
  "chapel_cap_c",
  "chapel_pew",
  "chapel_pew_b",
  "chapel_altar",
  "chapel_candelabra",
  "chapel_cage",
  "chapel_noose",
  "chapel_urn",
  "chapel_debris",
  "crypt_brazier",
  "shrine",
  "signpost",
  "exit_arch",
];

const BOUNDS = {
  chapel_face: { minX: -0.77, maxX: 0.77, minZ: -0.77, maxZ: 0.68 },
  chapel_face_b: { minX: -0.77, maxX: 0.77, minZ: -0.77, maxZ: 0.68 },
  chapel_face_glass: { minX: -0.77, maxX: 0.77, minZ: -0.77, maxZ: 0.68 },
  chapel_corner: { minX: -0.77, maxX: 0.77, minZ: -0.77, maxZ: 0.77 },
  chapel_cap: { minX: -3.05, maxX: 3.05, minZ: -3.05, maxZ: 3.05 },
  chapel_cap_b: { minX: -1.53, maxX: 1.53, minZ: -1.53, maxZ: 1.53 },
  chapel_cap_c: { minX: -0.77, maxX: 0.77, minZ: -0.77, maxZ: 0.77 },
  chapel_pew: { minX: -0.6, maxX: 0.77, minZ: -0.24, maxZ: 0.26 },
  chapel_pew_b: { minX: -0.6, maxX: 0.77, minZ: -0.24, maxZ: 0.26 },
  chapel_altar: { minX: -0.65, maxX: 0.65, minZ: -0.35, maxZ: 0.43 },
  chapel_candelabra: { minX: -0.26, maxX: 0.26, minZ: -0.19, maxZ: 0.19 },
  chapel_cage: { minX: -1.31, maxX: 1.31, minZ: -0.58, maxZ: 0.58 },
  chapel_noose: { minX: -0.13, maxX: 0.13, minZ: -0.51, maxZ: 0.21 },
  chapel_urn: { minX: -0.26, maxX: 0.26, minZ: -0.26, maxZ: 0.28 },
  chapel_debris: { minX: -0.36, maxX: 0.38, minZ: -0.21, maxZ: 0.26 },
  crypt_brazier: { minX: -0.36, maxX: 0.36, minZ: -0.36, maxZ: 0.36 },
};

function hash(col, row) {
  return (Math.imul(col | 0, 374761393) ^ Math.imul(row | 0, 668265263)) >>> 0;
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

export function dressChapel(built, spec) {
  const { tiles, cols, rows } = built;
  const props = [];
  const taken = new Uint8Array(cols * rows);
  const idx = (col, row) => row * cols + col;
  const at = (col, row) => {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return null;
    return tiles[idx(col, row)];
  };
  const walkable = (col, row) => {
    const tile = at(col, row);
    return tile != null && !isSolid(tile);
  };
  const boss = built.boss;
  const shrine = built.checkpoint;
  const packs = built.packSpots || [];

  function openDirs(col, row) {
    const dirs = [];
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      if (walkable(col + dc, row + dr)) dirs.push({ dc, dr });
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

  for (const gate of built.exits || []) {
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
        for (let x = 0; x < wing.w; x++) taken[idx(wing.col + x, wing.row + y)] = 1;
      }
      blocks.push(wing);
    }
    const yaw = gate.edge === "east" ? -Math.PI / 2 : gate.edge === "west" ? Math.PI / 2 : gate.edge === "south" ? Math.PI : 0;
    props.push({
      model: "exit_arch",
      kind: "exit",
      x: (gate.col + gate.w / 2) * TILE_SIZE,
      y: (gate.row + gate.h / 2) * TILE_SIZE,
      yaw,
      scale: 0.94,
      overhang: true,
      blocks,
      to: gate.to,
      name: gate.to,
      text: "Gibbet Fields.\nThe north arch leaves the chapel.",
    });
  }

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (taken[idx(col, row)] || tiles[idx(col, row)] !== T.WALL) continue;
      const dirs = openDirs(col, row);
      if (dirs.length < 2) continue;
      const perpendicular = dirs.some((a) => dirs.some((b) => a.dc * b.dc + a.dr * b.dr === 0));
      if (!perpendicular) continue;
      stampMass("chapel_corner", col, row, 1, 1, cornerYaw(dirs));
    }
  }

  let glass = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (taken[idx(col, row)] || tiles[idx(col, row)] !== T.WALL) continue;
      const dirs = openDirs(col, row);
      if (!dirs.length) continue;
      const h = hash(col, row);
      const face = dirs[0];
      const towardNave = face.dc !== 0 && Math.abs(col - 50) <= 14 && row > 16 && row < 92;
      const windowBay = towardNave && h % 4 === 1;
      const model = windowBay ? "chapel_face_glass" : h % 5 === 0 ? "chapel_face_b" : "chapel_face";
      if (windowBay) glass += 1;
      stampMass(model, col, row, 1, 1, Math.atan2(face.dc, face.dr));
    }
  }
  if (glass < 8) throw new Error(`The chapel only opened ${glass} stained-glass bays.`);
  let seenGlass = 0;
  for (const prop of props) {
    if (prop.model !== "chapel_face_glass") continue;
    if (seenGlass % 3 === 0) {
      prop.light = "glass";
      prop.tint = Math.floor(seenGlass / 3) % 3;
    }
    seenGlass += 1;
  }

  for (let row = 0; row < rows; row += 4) {
    for (let col = 0; col < cols; col += 4) stampMass("chapel_cap", col, row, 4, 4, 0);
  }
  for (let row = 0; row < rows; row += 2) {
    for (let col = 0; col < cols; col += 2) stampMass("chapel_cap_b", col, row, 2, 2, 0);
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (taken[idx(col, row)] || tiles[idx(col, row)] !== T.WALL) continue;
      if (!stampMass("chapel_cap_c", col, row, 1, 1, 0)) throw new Error(`The chapel left a bare wall at ${col},${row}.`);
    }
  }

  function crowded(col, row, bossPad = 5.6) {
    if (boss && Math.hypot(col + 0.5 - boss.col, row + 0.5 - boss.row) < bossPad) return true;
    for (const spot of packs) {
      if (Math.hypot(col + 0.5 - spot.col, row + 0.5 - spot.row) < 4.15) return true;
    }
    if (shrine && Math.hypot(col - shrine.col, row - shrine.row) < 2.7) return true;
    const entrance = built.entrances && built.entrances.north;
    if (entrance && Math.hypot(col - entrance.col, row - entrance.row) < 2.2) return true;
    return false;
  }

  function dress(model, col, row, yaw, scale, extra) {
    if (!walkable(col, row)) return false;
    if (crowded(col, row, extra && extra.bossPad != null ? extra.bossPad : 5.6)) return false;
    const spot = { ...(extra || {}) };
    delete spot.bossPad;
    props.push({
      model,
      x: (col + 0.5) * TILE_SIZE,
      y: (row + 0.5) * TILE_SIZE,
      yaw,
      scale,
      overhang: true,
      blocks: [],
      ...spot,
    });
    return true;
  }

  let pews = 0;
  let ropes = 0;
  let urns = 0;
  let rubble = 0;
  let lights = 0;
  for (let row = 4; row < rows - 4; row++) {
    for (let col = 4; col < cols - 4; col++) {
      if (!walkable(col, row) || crowded(col, row)) continue;
      const beside = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].filter(([dc, dr]) => at(col + dc, row + dr) === T.WALL);
      if (!beside.length) continue;
      const h = hash(col, row);
      const yaw = Math.atan2(beside[0][0], beside[0][1]);
      const naveSide = Math.abs(col - 50) >= 3 && Math.abs(col - 50) <= 8 && row > 22 && row < 74 && beside.some(([dc]) => dc !== 0);
      if (pews < 16 && naveSide && h % 2 === 0) {
        if (dress(pews % 2 ? "chapel_pew_b" : "chapel_pew", col, row, yaw + (pews % 2 ? -0.4 : 0.15), 1)) pews += 1;
      } else if (ropes < 12 && naveSide && h % 4 === 1) {
        if (dress("chapel_noose", col, row, yaw, 1)) ropes += 1;
      } else if (lights < 12 && h % 11 === 2) {
        const fire = h % 2 === 0;
        if (dress(fire ? "crypt_brazier" : "chapel_candelabra", col, row, yaw, fire ? 1 : 0.96, { light: fire ? "fire" : "lantern" })) {
          lights += 1;
        }
      } else if (urns < 6 && Math.abs(col - 50) > 10 && h % 13 === 4) {
        if (dress("chapel_urn", col, row, yaw, 1)) urns += 1;
      } else if (rubble < 6 && h % 17 === 6) {
        if (dress("chapel_debris", col, row, yaw, 1)) rubble += 1;
      }
    }
  }

  function findSpot(fromCol, fromRow, preferRow, bossPad) {
    let best = null;
    let bestScore = Infinity;
    for (let row = 3; row < rows - 3; row++) {
      for (let col = 3; col < cols - 3; col++) {
        if (!walkable(col, row) || crowded(col, row, bossPad)) continue;
        const score = Math.abs(col - fromCol) * 1.4 + Math.abs(row - preferRow) + Math.abs(row - fromRow) * 0.15;
        if (score < bestScore) {
          bestScore = score;
          best = { col, row };
        }
      }
    }
    return best;
  }

  if (boss) {
    const altar = findSpot(boss.col + 3, boss.row, boss.row - 5, 4.4);
    if (!altar || !dress("chapel_altar", altar.col, altar.row, Math.PI, 1.05, { bossPad: 4.4 })) {
      throw new Error("The chapel altar has nowhere to stand.");
    }
    const cage = findSpot(boss.col - 2, boss.row, boss.row - 4, 3.6);
    if (!cage || !dress("chapel_cage", cage.col, cage.row, 0.2, 1.2, { bossPad: 3.6 })) {
      throw new Error("The hanging cage has nowhere to hang.");
    }
    const rimLights = [
      [boss.col - 6, boss.row - 2],
      [boss.col + 6, boss.row - 2],
      [boss.col - 6, boss.row + 3],
      [boss.col + 6, boss.row + 3],
    ];
    for (const [col, row] of rimLights) {
      if (dress("crypt_brazier", col, row, 0.2, 1, { light: "fire", bossPad: 4.2 })) lights += 1;
    }
  }

  if (pews < 6) throw new Error(`The nave only set ${pews} pews.`);
  if (ropes < 4) throw new Error(`The nave only hung ${ropes} ropes.`);
  if (lights < 8) throw new Error(`The chapel only lit ${lights} flames.`);
  if (urns < 3) throw new Error(`The side chapels only kept ${urns} urns.`);

  if (shrine) {
    props.push({
      model: "shrine",
      kind: "shrine",
      x: shrine.x,
      y: shrine.y,
      yaw: 0.2,
      scale: 0.96,
      light: "shrine",
      overhang: true,
      blocks: [],
    });
    props.push({
      model: "signpost",
      kind: "sign",
      x: shrine.x + 40,
      y: shrine.y + 18,
      yaw: -0.35,
      scale: 0.88,
      overhang: true,
      blocks: [],
      text: "A wayside shrine.\nWalk up to it and it remembers you.\nIf you fall, you wake here.",
    });
  }
  const entrance = built.entrances && built.entrances.north;
  if (entrance) {
    props.push({
      model: "signpost",
      kind: "sign",
      x: (entrance.col + 2.2) * TILE_SIZE,
      y: (entrance.row + 1.4) * TILE_SIZE,
      yaw: 0.25,
      scale: 0.88,
      overhang: true,
      blocks: [],
      text: (spec && spec.blurb) || "Hanged Chapel",
    });
  }
  if (boss) {
    props.push({
      model: "signpost",
      kind: "sign",
      x: boss.col * TILE_SIZE,
      y: Math.max(2, boss.row - 6) * TILE_SIZE,
      yaw: 0.4,
      scale: 0.86,
      overhang: true,
      blocks: [],
      text: "The Gallows Knight.\nCircles mark falling cages.\nA line on the floor is the noose. Step off it.",
    });
  }

  built.art = "chapel";
  built.props = props;
  built.shape = "A gothic nave of side chapels, with the knight under a hanging cage";
  return built;
}
