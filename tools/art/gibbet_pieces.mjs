// Gibbet Fields props. Y-up, origin at the base centre.
// A timber gibbet with a hanging iron cage, a burnt barn with a solid roof bay,
// a dead thorny hedgerow, a tumbled field wall, and a shallow ditch bank.
// Painted from the shared kit sheet. Run: node tools/art/gibbet_pieces.mjs

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const outDir = path.join(root, "client", "models", "env");

const TIMBER = 1;
const ROCK = 6;
const TURF = 8;
const IRON = 11;
const EARTH = 15;

const WOOD = [214, 176, 138];
const WOOD_D = [168, 132, 98];
const CHAR = [120, 96, 84];
const CHAR_D = [78, 64, 56];
const ASH = [150, 140, 128];
const RUST = [232, 150, 96];
const RUST_D = [176, 108, 72];
const IRON_C = [210, 206, 198];
const STONE = [220, 214, 200];
const STONE_D = [168, 162, 150];
const EARTH_C = [196, 156, 112];
const EARTH_D = [150, 114, 80];
const THORN = [168, 124, 88];
const THORN_D = [112, 82, 60];
const OLIVE = [236, 150, 86];
const OLIVE_D = [190, 118, 68];
const MUD = [96, 72, 52];
const EMBER = [255, 140, 42];

function cellUV(cell, u, v) {
  const cx = cell % 4;
  const cy = Math.floor(cell / 4);
  const inset = 4 / 512;
  const uu = Math.min(1, Math.max(0, u));
  const vv = Math.min(1, Math.max(0, v));
  return [(cx + inset * 4 + uu * (1 - 8 * inset)) / 4, (cy + inset * 4 + vv * (1 - 8 * inset)) / 4];
}

function mesh() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const indices = [[], []];

  function addFace(quad, normal, cell, rgb, mat = 0) {
    const base = positions.length / 3;
    const len = Math.hypot(normal[0], normal[1], normal[2]) || 1;
    const n = normal.map((v) => v / len);
    const y = (quad[0][1] + quad[1][1] + quad[2][1] + quad[3][1]) / 4;
    const ao = mat === 1 ? 1 : 0.84 + 0.16 * Math.max(0, n[1]);
    const height = mat === 1 ? 1 : 0.94 + 0.06 * Math.max(0, Math.min(1, y / 3.2));
    const col = rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * ao * height))));
    for (let i = 0; i < 4; i++) {
      positions.push(quad[i][0], quad[i][1], quad[i][2]);
      normals.push(n[0], n[1], n[2]);
      const uv = cellUV(cell, i === 1 || i === 2 ? 0.84 : 0.16, i >= 2 ? 0.82 : 0.18);
      uvs.push(uv[0], uv[1]);
      colors.push(col[0], col[1], col[2], 255);
    }
    indices[mat].push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  function addBox(cx, cy, cz, sx, sy, sz, cell, rgb, mat = 0) {
    const hx = sx / 2;
    const hy = sy / 2;
    const hz = sz / 2;
    const y0 = cy - hy;
    const y1 = cy + hy;
    const c = [
      [cx - hx, y0, cz - hz],
      [cx + hx, y0, cz - hz],
      [cx + hx, y1, cz - hz],
      [cx - hx, y1, cz - hz],
      [cx - hx, y0, cz + hz],
      [cx + hx, y0, cz + hz],
      [cx + hx, y1, cz + hz],
      [cx - hx, y1, cz + hz],
    ];
    const inset = Math.min(sx, sy, sz) * 0.14;
    const top = [
      [cx - hx + inset, y1, cz - hz + inset],
      [cx + hx - inset, y1, cz - hz + inset],
      [cx + hx - inset, y1, cz + hz - inset],
      [cx - hx + inset, y1, cz + hz - inset],
    ];
    addFace([c[3], c[7], top[3], top[0]], [0, 1, 0], cell, rgb, mat);
    addFace([top[0], top[3], top[2], top[1]], [0, 1, 0], cell, rgb, mat);
    addFace([top[1], top[2], c[6], c[2]], [0, 1, 0], cell, rgb, mat);
    addFace([c[0], c[1], c[5], c[4]], [0, -1, 0], cell, rgb, mat);
    addFace([c[1], c[2], c[6], c[5]], [1, 0, 0], cell, rgb, mat);
    addFace([c[4], c[7], c[3], c[0]], [-1, 0, 0], cell, rgb, mat);
    addFace([c[4], c[5], c[6], c[7]], [0, 0, 1], cell, rgb, mat);
    addFace([c[0], c[3], c[2], c[1]], [0, 0, -1], cell, rgb, mat);
  }

  function addBeam(from, to, thickness, cell, rgb, mat = 0) {
    const dir = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const axis = dir.map((v) => v / len);
    const hint = Math.abs(axis[1]) > 0.85 ? [1, 0, 0] : [0, 1, 0];
    let sx = hint[1] * axis[2] - hint[2] * axis[1];
    let sy = hint[2] * axis[0] - hint[0] * axis[2];
    let sz = hint[0] * axis[1] - hint[1] * axis[0];
    const sl = Math.hypot(sx, sy, sz) || 1;
    sx /= sl;
    sy /= sl;
    sz /= sl;
    const bx = axis[1] * sz - axis[2] * sy;
    const by = axis[2] * sx - axis[0] * sz;
    const bz = axis[0] * sy - axis[1] * sx;
    const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
    const corner = (fx, fy, fz) => [
      mid[0] + axis[0] * (len / 2) * fx + sx * (thickness / 2) * fy + bx * (thickness / 2) * fz,
      mid[1] + axis[1] * (len / 2) * fx + sy * (thickness / 2) * fy + by * (thickness / 2) * fz,
      mid[2] + axis[2] * (len / 2) * fx + sz * (thickness / 2) * fy + bz * (thickness / 2) * fz,
    ];
    const p = [
      corner(-1, -1, -1),
      corner(1, -1, -1),
      corner(1, 1, -1),
      corner(-1, 1, -1),
      corner(-1, -1, 1),
      corner(1, -1, 1),
      corner(1, 1, 1),
      corner(-1, 1, 1),
    ];
    addFace([p[3], p[7], p[6], p[2]], [sx, sy, sz], cell, rgb, mat);
    addFace([p[0], p[1], p[5], p[4]], [-sx, -sy, -sz], cell, rgb, mat);
    addFace([p[1], p[2], p[6], p[5]], axis, cell, rgb, mat);
    addFace([p[4], p[7], p[3], p[0]], axis.map((v) => -v), cell, rgb, mat);
    addFace([p[4], p[5], p[6], p[7]], [bx, by, bz], cell, rgb, mat);
    addFace([p[0], p[3], p[2], p[1]], [-bx, -by, -bz], cell, rgb, mat);
  }

  // A soft dome. The base is wide and sits on the ground, so the edge feathers
  // instead of ending in a vertical box face.
  function addMound(cx, cz, rx, height, rz, cell, rgb, seed, baseY = 0) {
    const segs = 8;
    const rings = 5;
    const rand = (i, j) => {
      const n = Math.sin(i * 12.9898 + j * 78.233 + seed * 19.17) * 43758.5453;
      return n - Math.floor(n);
    };
    const loops = [];
    for (let ring = 0; ring <= rings; ring++) {
      const t = ring / rings;
      const y = baseY + Math.sin(t * Math.PI * 0.5) * height;
      // Narrow at the ground, fat through the middle, small at the crown.
      const profile = Math.sin(t * Math.PI) * 0.62 + Math.cos(t * Math.PI * 0.5) * 0.38;
      const bulge = 0.86 + 0.22 * Math.sin(t * Math.PI);
      const pts = [];
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2 + seed * 0.17;
        const wobble = 0.78 + rand(ring, s) * 0.44;
        const rr = profile * bulge * wobble;
        pts.push([
          cx + Math.cos(a) * rx * rr,
          Math.max(0.02, y + (rand(s, ring + 4) - 0.5) * height * 0.07),
          cz + Math.sin(a) * rz * rr,
        ]);
      }
      loops.push(pts);
    }
    for (let ring = 0; ring < rings; ring++) {
      for (let s = 0; s < segs; s++) {
        const s2 = (s + 1) % segs;
        const a = loops[ring][s];
        const b = loops[ring][s2];
        const c = loops[ring + 1][s2];
        const d = loops[ring + 1][s];
        const ux = b[0] - a[0];
        const uy = b[1] - a[1];
        const uz = b[2] - a[2];
        const vx = d[0] - a[0];
        const vy = d[1] - a[1];
        const vz = d[2] - a[2];
        addFace([a, b, c, d], [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], cell, rgb);
      }
    }
    const crown = [cx, baseY + height * 0.98, cz];
    const top = loops[rings];
    for (let s = 0; s < segs; s++) {
      const a = top[s];
      const b = top[(s + 1) % segs];
      addFace([a, b, crown, crown], [0, 1, 0], cell, rgb);
    }
  }

  function addVine(points, thickness, cell, rgb) {
    for (let i = 0; i < points.length - 1; i++) {
      const taper = thickness * (1 - i * 0.18);
      addBeam(points[i], points[i + 1], Math.max(0.03, taper), cell, rgb);
    }
  }

  return { positions, normals, uvs, colors, indices, addFace, addBox, addBeam, addMound, addVine };
}

function floorAtZero(built) {
  let minY = Infinity;
  for (let i = 1; i < built.positions.length; i += 3) minY = Math.min(minY, built.positions[i]);
  if (!Number.isFinite(minY) || minY >= -0.001) return;
  for (let i = 1; i < built.positions.length; i += 3) built.positions[i] -= minY;
}

function boundsOf(positions) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], positions[i + k]);
      max[k] = Math.max(max[k], positions[i + k]);
    }
  }
  return { min, max };
}

function addCage(m, x, y, z, w, h, d) {
  const posts = [
    [x - w / 2, z - d / 2],
    [x + w / 2, z - d / 2],
    [x - w / 2, z + d / 2],
    [x + w / 2, z + d / 2],
  ];
  for (const [px, pz] of posts) m.addBox(px, y, pz, 0.14, h, 0.14, IRON, RUST_D);
  for (const band of [-0.36, 0, 0.36]) {
    const by = y + h * band;
    m.addBox(x, by, z - d / 2, w, 0.12, 0.12, IRON, RUST);
    m.addBox(x, by, z + d / 2, w, 0.12, 0.12, IRON, RUST_D);
    m.addBox(x - w / 2, by, z, 0.12, 0.12, d, IRON, RUST);
    m.addBox(x + w / 2, by, z, 0.12, 0.12, d, IRON, RUST_D);
  }
  m.addBox(x, y + h / 2, z, w + 0.06, 0.16, d + 0.06, IRON, IRON_C);
  m.addBox(x, y - h / 2, z, w * 0.86, 0.1, d * 0.86, IRON, RUST_D);
}

function fieldGibbet(flip) {
  const s = flip ? -1 : 1;
  const m = mesh();
  m.addBox(0, 0.22, 0.02, 1.7, 0.4, 1.35, EARTH, EARTH_D);
  m.addBox(0.05 * s, 0.38, -0.05, 0.7, 0.16, 0.55, EARTH, EARTH_C);
  m.addBox(0, 2.7, 0, 0.46, 5.15, 0.42, TIMBER, WOOD);
  m.addBox(0.02 * s, 4.95, 0, 0.32, 0.7, 0.3, TIMBER, WOOD_D);
  m.addBeam([0.05 * s, 5.15, 0], [1.42 * s, 5.02, 0.02], 0.24, TIMBER, WOOD);
  m.addBeam([0.16 * s, 4.15, 0], [0.95 * s, 4.95, 0.02], 0.14, TIMBER, WOOD_D);
  m.addBox(1.38 * s, 4.78, 0.02, 0.16, 0.16, 0.16, IRON, IRON_C);
  for (let i = 0; i < 7; i++) {
    const y = 4.9 - i * 0.2;
    const sway = (i % 2 === 0 ? 0.04 : -0.03) * s;
    m.addBox(1.38 * s + sway, y, (i % 2 === 0 ? 0.03 : -0.02), 0.08, 0.22, 0.08, IRON, i % 2 ? RUST : IRON_C);
  }
  addCage(m, 1.38 * s, 2.9, 0.02, 0.92, 1.55, 0.92);
  m.addBox(0.72 * s, 5.28, 0.04, 0.22, 0.1, 0.16, TIMBER, WOOD_D);
  floorAtZero(m);
  return m;
}

function barnBurnt() {
  const m = mesh();
  m.addBox(0, 0.22, 0, 5.5, 0.44, 3.9, ROCK, STONE_D);
  m.addBox(-1.6, 0.42, 0.1, 2.2, 0.16, 1.6, EARTH, ASH);
  const posts = [
    [-2.35, -1.55, 4.15],
    [-2.35, 1.55, 3.55],
    [2.25, -1.5, 1.7],
    [2.2, 1.45, 2.45],
    [-0.15, -1.55, 2.15],
    [0.1, 1.5, 3.05],
  ];
  for (const [x, z, h] of posts) {
    m.addBox(x, 0.44 + h / 2, z, 0.32, h, 0.3, TIMBER, h > 3 ? CHAR : CHAR_D);
  }
  // One bay still stands. The roof is a thick closed box, opaque from every side.
  m.addBox(-1.25, 4.05, 0.02, 2.55, 0.48, 3.35, TIMBER, CHAR);
  m.addBox(-1.25, 4.32, 0.02, 2.7, 0.16, 3.5, TIMBER, CHAR_D);
  m.addBeam([-2.35, 3.7, -1.55], [-0.1, 4.15, -1.55], 0.18, TIMBER, CHAR);
  m.addBeam([-2.35, 3.4, 1.55], [0.05, 3.85, 1.55], 0.16, TIMBER, CHAR_D);
  m.addBeam([-2.2, 2.4, -1.4], [1.6, 0.45, 0.4], 0.2, TIMBER, CHAR);
  m.addBeam([1.8, 1.55, 1.2], [-0.4, 0.4, -0.8], 0.16, TIMBER, CHAR_D);
  m.addBeam([2.1, 0.85, -1.3], [0.2, 0.38, -0.2], 0.14, TIMBER, WOOD_D);
  m.addBox(1.35, 0.48, 0.55, 1.4, 0.18, 0.36, TIMBER, CHAR);
  m.addBox(0.7, 0.42, -0.85, 0.9, 0.14, 0.28, TIMBER, CHAR_D);
  m.addBox(-0.2, 0.4, 0.7, 1.5, 0.22, 1.15, EARTH, ASH);
  m.addBox(0.15, 0.55, 0.62, 0.28, 0.12, 0.22, IRON, EMBER, 1);
  m.addBox(-0.45, 0.52, 0.85, 0.16, 0.1, 0.14, IRON, EMBER, 1);
  m.addBox(2.15, 0.36, 1.35, 0.7, 0.22, 0.45, ROCK, STONE);
  m.addBox(-2.55, 0.32, 0.2, 0.4, 0.2, 0.7, ROCK, STONE_D);
  floorAtZero(m);
  return m;
}

function randOf(seed, i) {
  const n = Math.sin(seed * 17.13 + i * 91.73) * 43758.5453;
  return n - Math.floor(n);
}

function hedgeThicket(seed) {
  const m = mesh();
  const mounds = 4 + (seed % 2);
  for (let i = 0; i < mounds; i++) {
    const along = -1.65 + (i / (mounds - 1)) * 3.35;
    const x = along + (randOf(seed, i) - 0.5) * 0.55;
    const z = (randOf(seed, i + 3) - 0.5) * 0.85;
    const height = 0.95 + randOf(seed, i + 5) * 1.15;
    const rx = 0.48 + randOf(seed, i + 7) * 0.42;
    const rz = 0.4 + randOf(seed, i + 9) * 0.38;
    const leaf = randOf(seed, i) > 0.45 ? OLIVE : OLIVE_D;
    m.addMound(x, z, rx, height, rz, TURF, leaf, seed * 11 + i);
    m.addMound(x, z, rx * 0.72, height * 0.78, rz * 0.7, TIMBER, i % 2 ? THORN : THORN_D, seed * 3 + i, height * 0.18);
  }
  for (let i = 0; i < 8; i++) {
    const x0 = -1.7 + randOf(seed, i + 20) * 3.4;
    const z0 = (randOf(seed, i + 30) - 0.5) * 0.9;
    const y0 = 0.18 + randOf(seed, i + 40) * 0.45;
    const x1 = x0 + (randOf(seed, i + 50) - 0.5) * 1.35;
    const y1 = y0 + 0.28 + randOf(seed, i + 60) * 0.75;
    const z1 = z0 + (randOf(seed, i + 70) - 0.5) * 0.75;
    const x2 = x1 + (randOf(seed, i + 80) - 0.45) * 0.85;
    const y2 = Math.max(0.08, y1 + (randOf(seed, i + 90) - 0.35) * 0.6);
    const z2 = z1 + (randOf(seed, i + 15) - 0.5) * 0.55;
    m.addVine(
      [
        [x0, y0, z0],
        [x1, y1, z1],
        [x2, y2, z2],
      ],
      0.04 + randOf(seed, i + 12) * 0.035,
      TIMBER,
      THORN_D,
    );
  }
  floorAtZero(m);
  return m;
}

function hedgeClump(seed) {
  const m = mesh();
  const height = 0.9 + randOf(seed, 1) * 0.6;
  m.addMound(0, 0.02, 0.58, height, 0.5, TURF, OLIVE, seed);
  m.addMound(0.16, -0.08, 0.34, height * 0.72, 0.32, TIMBER, THORN, seed + 2, height * 0.22);
  m.addMound(-0.2, 0.1, 0.3, height * 0.48, 0.26, TURF, OLIVE_D, seed + 4, height * 0.38);
  m.addVine(
    [
      [-0.35, 0.22, 0.05],
      [0.05, 0.6, -0.08],
      [0.42, 0.95, 0.12],
    ],
    0.045,
    TIMBER,
    THORN_D,
  );
  m.addVine(
    [
      [0.22, 0.16, 0.18],
      [-0.12, 0.55, 0.02],
      [-0.32, 0.95, -0.16],
    ],
    0.035,
    TIMBER,
    THORN,
  );
  floorAtZero(m);
  return m;
}

function fieldWall() {
  const m = mesh();
  const stones = [
    [-1.55, 0.32, 0.05, 0.85, 0.55, 0.62],
    [-0.75, 0.48, -0.04, 0.78, 0.82, 0.58],
    [0.05, 0.28, 0.12, 0.7, 0.42, 0.5],
    [0.7, 0.55, -0.08, 0.72, 0.95, 0.55],
    [1.4, 0.34, 0.06, 0.8, 0.52, 0.6],
    [-1.15, 0.16, 0.55, 0.55, 0.22, 0.4],
    [0.95, 0.14, 0.48, 0.62, 0.2, 0.38],
    [1.7, 0.18, -0.35, 0.48, 0.24, 0.36],
  ];
  for (let i = 0; i < stones.length; i++) {
    const [x, y, z, sx, sy, sz] = stones[i];
    m.addBox(x, y, z, sx, sy, sz, ROCK, i % 2 ? STONE_D : STONE);
  }
  m.addBox(0, 0.08, 0.02, 4.1, 0.12, 1.15, EARTH, EARTH_D);
  floorAtZero(m);
  return m;
}

function soilBerm(seed) {
  const m = mesh();
  for (let i = 0; i < 6; i++) {
    const x = -1.85 + i * 0.74 + (randOf(seed, i) - 0.5) * 0.28;
    const z = -0.12 + (randOf(seed, i + 2) - 0.5) * 0.35;
    const height = 0.32 + randOf(seed, i + 4) * 0.48;
    const rx = 0.62 + randOf(seed, i + 6) * 0.28;
    const rz = 0.48 + randOf(seed, i + 8) * 0.22;
    m.addMound(x, z, rx, height, rz, EARTH, i % 2 ? EARTH_C : EARTH_D, seed * 13 + i);
  }
  for (let i = 0; i < 5; i++) {
    const x = -1.55 + i * 0.78 + (randOf(seed, i + 11) - 0.5) * 0.2;
    m.addMound(x, 0.58, 0.58 + randOf(seed, i + 14) * 0.16, 0.14 + randOf(seed, i + 16) * 0.08, 0.36, EARTH, MUD, seed * 7 + i);
  }
  const postX = -0.85 + (seed % 3) * 0.7;
  m.addMound(postX, -0.05, 0.07, 0.78, 0.06, TIMBER, WOOD, seed + 3);
  m.addMound(postX + 0.08, 0.02, 0.05, 0.95, 0.045, TIMBER, WOOD_D, seed + 4);
  m.addMound(postX + 0.36, 0.06, 0.28, 0.06, 0.05, TIMBER, WOOD, seed + 6, 0.46);
  if (seed % 2 === 0) m.addMound(1.15, 0.1, 0.26, 0.2, 0.2, ROCK, STONE, seed + 8);
  else m.addMound(-1.35, -0.2, 0.22, 0.16, 0.18, ROCK, STONE_D, seed + 8);
  m.addMound(-1.05, -0.15, 0.1, 0.26, 0.08, TURF, OLIVE_D, seed + 10, 0.2);
  m.addMound(0.55, 0.05, 0.08, 0.2, 0.07, TURF, OLIVE, seed + 11, 0.16);
  floorAtZero(m);
  return m;
}

function pad4(buf) {
  const extra = (4 - (buf.length % 4)) % 4;
  if (!extra) return buf;
  return Buffer.concat([buf, Buffer.alloc(extra)]);
}

function glb(name, built) {
  const { positions, normals, uvs, colors, indices } = built;
  const pos = Buffer.alloc(positions.length * 4);
  const nrm = Buffer.alloc(normals.length * 4);
  const uv = Buffer.alloc(uvs.length * 4);
  for (let i = 0; i < positions.length; i++) pos.writeFloatLE(positions[i], i * 4);
  for (let i = 0; i < normals.length; i++) nrm.writeFloatLE(normals[i], i * 4);
  for (let i = 0; i < uvs.length; i++) uv.writeFloatLE(uvs[i], i * 4);
  const col = Buffer.from(colors);
  const idx = Buffer.alloc((indices[0].length + indices[1].length) * 2);
  let cursor = 0;
  for (const list of indices) {
    for (let i = 0; i < list.length; i++) idx.writeUInt16LE(list[i], (cursor + i) * 2);
    cursor += list.length;
  }
  const bins = [pad4(pos), pad4(nrm), pad4(uv), pad4(col), pad4(idx)];
  const bin = Buffer.concat(bins);
  const box = boundsOf(positions);
  let offset = 0;
  const views = bins.map((chunk) => {
    const view = { buffer: 0, byteOffset: offset, byteLength: chunk.length };
    offset += chunk.length;
    return view;
  });
  views[0].byteLength = positions.length * 4;
  views[1].byteLength = normals.length * 4;
  views[2].byteLength = uvs.length * 4;
  views[3].byteLength = colors.length;
  views[4].byteLength = (indices[0].length + indices[1].length) * 2;
  const vertCount = positions.length / 3;
  const primitives = [];
  let indexStart = 0;
  if (indices[0].length) {
    primitives.push({
      attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, COLOR_0: 3 },
      indices: 4,
      material: 0,
    });
    indexStart = indices[0].length;
  }
  if (indices[1].length) {
    primitives.push({
      attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, COLOR_0: 3 },
      indices: primitives.length ? 5 : 4,
      material: 1,
    });
  }
  const accessors = [
    { bufferView: 0, componentType: 5126, count: vertCount, type: "VEC3", min: box.min, max: box.max },
    { bufferView: 1, componentType: 5126, count: vertCount, type: "VEC3" },
    { bufferView: 2, componentType: 5126, count: vertCount, type: "VEC2" },
    { bufferView: 3, componentType: 5121, count: vertCount, type: "VEC4", normalized: true },
    { bufferView: 4, componentType: 5123, count: indices[0].length, type: "SCALAR" },
  ];
  if (indices[1].length) {
    accessors.push({
      bufferView: 4,
      byteOffset: indexStart * 2,
      componentType: 5123,
      count: indices[1].length,
      type: "SCALAR",
    });
  }
  const json = {
    asset: { version: "2.0", generator: "grimhaven-gibbet" },
    scene: 0,
    scenes: [{ name: "Scene", nodes: [0] }],
    nodes: [{ name, mesh: 0 }],
    meshes: [{ name, primitives }],
    materials: [
      {
        name: "kit_atlas",
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorTexture: { index: 0 },
          metallicFactor: 0,
          roughnessFactor: 0.92,
        },
      },
      {
        name: "ember",
        doubleSided: true,
        emissiveFactor: [1, 0.42, 0.08],
        pbrMetallicRoughness: {
          baseColorFactor: [1, 0.85, 0.55, 1],
          metallicFactor: 0,
          roughnessFactor: 0.45,
        },
      },
    ],
    textures: [{ sampler: 0, source: 0 }],
    samplers: [{ magFilter: 9729, minFilter: 9986, wrapS: 10497, wrapT: 10497 }],
    images: [{ name: "kit_atlas.jpg", uri: "kit_atlas.jpg", mimeType: "image/jpeg" }],
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: bin.length }],
  };
  const rawJson = Buffer.from(JSON.stringify(json));
  const jsonPad = (4 - (rawJson.length % 4)) % 4;
  const jsonBuf = Buffer.concat([rawJson, Buffer.alloc(jsonPad, 0x20)]);
  const total = 12 + 8 + jsonBuf.length + 8 + bin.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jHead = Buffer.alloc(8);
  jHead.writeUInt32LE(jsonBuf.length, 0);
  jHead.writeUInt32LE(0x4e4f534a, 4);
  const bHead = Buffer.alloc(8);
  bHead.writeUInt32LE(bin.length, 0);
  bHead.writeUInt32LE(0x004e4942, 4);
  return { file: Buffer.concat([header, jHead, jsonBuf, bHead, bin]), verts: vertCount, box };
}

const pieces = [
  ["field_gibbet", fieldGibbet(false)],
  ["field_gibbet_b", fieldGibbet(true)],
  ["barn_burnt", barnBurnt()],
  ["hedge_dead", hedgeThicket(1)],
  ["hedge_dead_b", hedgeThicket(2)],
  ["hedge_dead_c", hedgeThicket(5)],
  ["hedge_clump", hedgeClump(4)],
  ["hedge_clump_b", hedgeClump(9)],
  ["field_wall", fieldWall()],
  ["ditch_bank", soilBerm(3)],
  ["ditch_bank_b", soilBerm(8)],
];

for (const [name, built] of pieces) {
  const packed = glb(name, built);
  fs.writeFileSync(path.join(outDir, `${name}.glb`), packed.file);
  const b = packed.box;
  console.log(
    `${name}.glb verts ${packed.verts} bytes ${packed.file.length} x ${b.min[0].toFixed(2)}..${b.max[0].toFixed(2)} y ${b.min[1].toFixed(2)}..${b.max[1].toFixed(2)} z ${b.min[2].toFixed(2)}..${b.max[2].toFixed(2)}`,
  );
}
