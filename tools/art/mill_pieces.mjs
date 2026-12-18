// Drowned Mill walls and small props. Y-up, origin at the base centre.
// Faces and caps share one height so the dungeon reads as a solid mass.
// Run: node tools/art/mill_pieces.mjs

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const outDir = path.join(root, "client", "models", "env");

const TIMBER = 1;
const ROCK = 6;
const CRYPT = 7;
const IRON = 11;
const CANVAS = 14;

const HALF = 16 / 21;
const H = 3.58;

const STONE = [118, 138, 142];
const STONE_B = [96, 116, 122];
const SHADE = [72, 90, 96];
const TIMBER_C = [132, 96, 64];
const TIMBER_D = [98, 70, 48];
const MOSS = [78, 102, 68];
const CAP = [36, 48, 52];
const CAP_B = [28, 38, 42];
const SACK = [112, 104, 84];
const SACK_WET = [78, 88, 86];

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
  const indices = [];

  function addFace(quad, normal, cell, rgb) {
    const base = positions.length / 3;
    const ny = normal[1];
    const lift = ny > 0.55 ? 1.08 : ny < -0.45 ? 0.72 : 0.94;
    const col = rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * lift))));
    for (let i = 0; i < 4; i++) {
      positions.push(quad[i][0], quad[i][1], quad[i][2]);
      normals.push(normal[0], normal[1], normal[2]);
      const uv = cellUV(cell, i === 1 || i === 2 ? 0.86 : 0.14, i >= 2 ? 0.84 : 0.16);
      uvs.push(uv[0], uv[1]);
      colors.push(col[0], col[1], col[2], 255);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  function spin(p, rx, ry, rz) {
    let x = p[0];
    let y = p[1];
    let z = p[2];
    let c = Math.cos(rz);
    let s = Math.sin(rz);
    const x1 = x * c - y * s;
    const y1 = x * s + y * c;
    c = Math.cos(ry);
    s = Math.sin(ry);
    const x2 = x1 * c + z * s;
    const z2 = -x1 * s + z * c;
    c = Math.cos(rx);
    s = Math.sin(rx);
    return [x2, y1 * c - z2 * s, y1 * s + z2 * c];
  }

  function addOrientedBox(cx, cy, cz, sx, sy, sz, rx, ry, rz, cell, rgb) {
    const hx = sx / 2;
    const hy = sy / 2;
    const hz = sz / 2;
    const corners = [
      [-hx, -hy, -hz],
      [hx, -hy, -hz],
      [hx, hy, -hz],
      [-hx, hy, -hz],
      [-hx, -hy, hz],
      [hx, -hy, hz],
      [hx, hy, hz],
      [-hx, hy, hz],
    ].map((p) => {
      const r = spin(p, rx, ry, rz);
      return [r[0] + cx, r[1] + cy, r[2] + cz];
    });
    const n = (x, y, z) => spin([x, y, z], rx, ry, rz);
    addFace([corners[3], corners[7], corners[6], corners[2]], n(0, 1, 0), cell, rgb);
    addFace([corners[0], corners[1], corners[5], corners[4]], n(0, -1, 0), cell, rgb);
    addFace([corners[1], corners[2], corners[6], corners[5]], n(1, 0, 0), cell, rgb);
    addFace([corners[4], corners[7], corners[3], corners[0]], n(-1, 0, 0), cell, rgb);
    addFace([corners[4], corners[5], corners[6], corners[7]], n(0, 0, 1), cell, rgb);
    addFace([corners[0], corners[3], corners[2], corners[1]], n(0, 0, -1), cell, rgb);
  }

  function addBeam(from, to, thickness, cell, rgb) {
    const dir = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const axis = dir.map((v) => v / len);
    const hint = Math.abs(axis[1]) > 0.85 ? [1, 0, 0] : [0, 1, 0];
    const side = [
      hint[1] * axis[2] - hint[2] * axis[1],
      hint[2] * axis[0] - hint[0] * axis[2],
      hint[0] * axis[1] - hint[1] * axis[0],
    ];
    const sl = Math.hypot(side[0], side[1], side[2]) || 1;
    side[0] /= sl;
    side[1] /= sl;
    side[2] /= sl;
    const bin = [
      axis[1] * side[2] - axis[2] * side[1],
      axis[2] * side[0] - axis[0] * side[2],
      axis[0] * side[1] - axis[1] * side[0],
    ];
    const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
    const hx = len / 2;
    const hy = thickness / 2;
    const hz = thickness / 2;
    const corner = (sx, sy, sz) => [
      mid[0] + axis[0] * hx * sx + side[0] * hy * sy + bin[0] * hz * sz,
      mid[1] + axis[1] * hx * sx + side[1] * hy * sy + bin[1] * hz * sz,
      mid[2] + axis[2] * hx * sx + side[2] * hy * sy + bin[2] * hz * sz,
    ];
    const c = [0, 1].flatMap((x) => [0, 1].flatMap((y) => [0, 1].map((z) => corner(x ? 1 : -1, y ? 1 : -1, z ? 1 : -1))));
    // c index: x + 2*y + 4*z matches the box corner order used below after remap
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
    addFace([p[3], p[7], p[6], p[2]], side, cell, rgb);
    addFace([p[0], p[1], p[5], p[4]], side.map((v) => -v), cell, rgb);
    addFace([p[1], p[2], p[6], p[5]], axis, cell, rgb);
    addFace([p[4], p[7], p[3], p[0]], axis.map((v) => -v), cell, rgb);
    addFace([p[4], p[5], p[6], p[7]], bin, cell, rgb);
    addFace([p[0], p[3], p[2], p[1]], bin.map((v) => -v), cell, rgb);
    void c;
  }

  function addBox(cx, cy, cz, sx, sy, sz, cell, rgb) {
    const hx = sx / 2;
    const hy = sy / 2;
    const hz = sz / 2;
    const c = [
      [cx - hx, cy - hy, cz - hz],
      [cx + hx, cy - hy, cz - hz],
      [cx + hx, cy + hy, cz - hz],
      [cx - hx, cy + hy, cz - hz],
      [cx - hx, cy - hy, cz + hz],
      [cx + hx, cy - hy, cz + hz],
      [cx + hx, cy + hy, cz + hz],
      [cx - hx, cy + hy, cz + hz],
    ];
    addFace([c[3], c[7], c[6], c[2]], [0, 1, 0], cell, rgb);
    addFace([c[0], c[1], c[5], c[4]], [0, -1, 0], cell, rgb);
    addFace([c[1], c[2], c[6], c[5]], [1, 0, 0], cell, rgb);
    addFace([c[4], c[7], c[3], c[0]], [-1, 0, 0], cell, rgb);
    addFace([c[4], c[5], c[6], c[7]], [0, 0, 1], cell, rgb);
    addFace([c[0], c[3], c[2], c[1]], [0, 0, -1], cell, rgb);
  }

  function addDisk(rx, rz, y0, y1, cell, rgb, segs = 18) {
    const ring = (y, scale) => {
      const pts = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push([Math.cos(a) * rx * scale, y, Math.sin(a) * rz * scale]);
      }
      return pts;
    };
    const bot = ring(y0, 1);
    const top = ring(y1, 0.9);
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const a = ((i + 0.5) / segs) * Math.PI * 2;
      addFace([bot[i], bot[j], top[j], top[i]], [Math.cos(a), 0.15, Math.sin(a)], cell, rgb);
    }
    const base = positions.length / 3;
    const col = rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * 1.06))));
    positions.push(0, y1, 0);
    normals.push(0, 1, 0);
    const mid = cellUV(cell, 0.5, 0.5);
    uvs.push(mid[0], mid[1]);
    colors.push(col[0], col[1], col[2], 255);
    for (let i = 0; i < segs; i++) {
      positions.push(top[i][0], top[i][1], top[i][2]);
      normals.push(0, 1, 0);
      const uv = cellUV(cell, 0.5 + 0.32 * Math.cos((i / segs) * Math.PI * 2), 0.5 + 0.32 * Math.sin((i / segs) * Math.PI * 2));
      uvs.push(uv[0], uv[1]);
      colors.push(col[0], col[1], col[2], 255);
    }
    for (let i = 0; i < segs; i++) indices.push(base, base + 1 + ((i + 1) % segs), base + 1 + i);
  }

  return { positions, normals, uvs, colors, indices, addBox, addOrientedBox, addBeam, addDisk };
}

function shell(m, rgb) {
  const z0 = -HALF;
  const z1 = 0.46;
  m.addBox(0, H / 2, (z0 + z1) / 2, HALF * 2, H, z1 - z0, ROCK, rgb);
}

function courses(m, shift, rgb) {
  const bands = [
    [0.08, 0.7],
    [0.86, 0.62],
    [1.56, 0.7],
    [2.34, 0.58],
  ];
  const span = HALF * 2 - 0.16;
  bands.forEach((band, i) => {
    const y = band[0] + band[1] / 2;
    let x = -span / 2 + ((i + shift) % 2) * 0.16;
    const widths = i % 2 ? [0.58, 0.46, 0.4] : [0.48, 0.66, 0.36];
    for (const w of widths) {
      if (x + w > span / 2 - 0.02) break;
      m.addBox(x + w / 2, y, 0.52, w - 0.045, band[1] * 0.9, 0.12, CRYPT, i % 2 ? rgb : SHADE);
      x += w;
    }
  });
}

function timberFrame(m, sag) {
  m.addBox(-0.58, H * 0.48, 0.6, 0.16, H * 0.92, 0.14, TIMBER, TIMBER_D);
  m.addBox(0.56, H * 0.46, 0.6, 0.15, H * 0.88, 0.13, TIMBER, TIMBER_C);
  m.addBox(0.02, 2.55 + sag, 0.62, 1.28, 0.14, 0.12, TIMBER, TIMBER_C);
  m.addBox(-0.02, 0.22, 0.58, 1.35, 0.16, 0.16, TIMBER, TIMBER_D);
}

function planks(m, count, drop) {
  for (let i = 0; i < count; i++) {
    const x = -0.42 + (i / Math.max(1, count - 1)) * 0.84;
    const h = 1.55 - (i % 2) * 0.28 - drop;
    if (i === 2 && count > 3) continue;
    m.addBox(x, 0.85 + h * 0.15, 0.66, 0.16, h, 0.05, TIMBER, i % 2 ? TIMBER_C : TIMBER_D);
  }
}

function face(shift, moss) {
  const m = mesh();
  shell(m, shift ? STONE_B : STONE);
  courses(m, shift, STONE);
  timberFrame(m, shift ? -0.08 : 0.04);
  planks(m, shift ? 4 : 3, shift ? 0.18 : 0);
  if (moss) {
    m.addBox(-0.22, 0.28, 0.64, 0.46, 0.18, 0.1, ROCK, MOSS);
    m.addBox(0.34, 0.72, 0.63, 0.22, 0.12, 0.08, ROCK, MOSS);
  }
  return m;
}

function corner() {
  const m = mesh();
  m.addBox(0, H / 2, 0, HALF * 2, H, HALF * 2, ROCK, STONE);
  m.addBox(-0.42, H * 0.48, HALF - 0.08, 0.16, H * 0.86, 0.14, TIMBER, TIMBER_D);
  m.addBox(HALF - 0.08, H * 0.46, -0.38, 0.14, H * 0.82, 0.16, TIMBER, TIMBER_C);
  m.addBox(0.05, 2.48, HALF - 0.1, 0.9, 0.13, 0.12, TIMBER, TIMBER_C);
  m.addBox(HALF - 0.1, 2.42, 0.02, 0.12, 0.13, 0.86, TIMBER, TIMBER_D);
  m.addBox(-0.2, 0.2, 0.42, 0.55, 0.16, 0.2, ROCK, MOSS);
  return m;
}

function cap(tiles, tint) {
  const m = mesh();
  const span = (tiles * 32) / 21;
  m.addBox(0, H / 2, 0, span, H, span, ROCK, tint);
  return m;
}

function post() {
  const m = mesh();
  m.addBox(0.04, 1.35, 0, 0.28, 2.55, 0.26, TIMBER, TIMBER_D);
  m.addBox(-0.02, 2.55, 0.02, 0.36, 0.16, 0.22, TIMBER, TIMBER_C);
  m.addBox(0.02, 0.16, 0.04, 0.42, 0.22, 0.36, ROCK, MOSS);
  m.addBox(0.16, 1.1, 0.12, 0.08, 0.7, 0.06, TIMBER, SHADE);
  return m;
}

function gear() {
  const m = mesh();
  m.addDisk(0.62, 0.62, 0.02, 0.16, TIMBER, TIMBER_C, 14);
  m.addDisk(0.22, 0.22, 0.0, 0.22, IRON, SHADE, 8);
  for (let i = 0; i < 8; i++) {
    if (i === 3 || i === 6) continue;
    const a = (i / 8) * Math.PI * 2;
    m.addBox(Math.cos(a) * 0.72, 0.1, Math.sin(a) * 0.72, 0.2, 0.12, 0.16, TIMBER, i % 2 ? TIMBER_D : TIMBER_C);
  }
  m.addBox(0.35, 0.08, -0.15, 0.28, 0.06, 0.12, TIMBER, TIMBER_D);
  return m;
}

function sack() {
  const m = mesh();
  m.addBox(0, 0.28, 0.02, 0.72, 0.42, 0.5, CANVAS, SACK);
  m.addBox(0.08, 0.46, -0.02, 0.48, 0.18, 0.36, CANVAS, SACK_WET);
  m.addBox(-0.18, 0.18, 0.12, 0.28, 0.16, 0.22, CANVAS, SACK_WET);
  m.addBox(0, 0.5, 0, 0.16, 0.08, 0.16, TIMBER, TIMBER_D);
  return m;
}

function seatOnGround(m) {
  let minY = Infinity;
  for (let i = 1; i < m.positions.length; i += 3) minY = Math.min(minY, m.positions[i]);
  if (!Number.isFinite(minY)) return;
  for (let i = 1; i < m.positions.length; i += 3) m.positions[i] -= minY;
}

function collapsedWheel() {
  const m = mesh();
  const tilt = 1.05;
  const R = 2.55;
  const lift = 1.15;
  const rim = (a) => {
    const x = Math.cos(a) * R;
    const y = Math.sin(a) * R;
    const c = Math.cos(tilt);
    const s = Math.sin(tilt);
    return [x, y * c + lift, y * s];
  };
  const hub = [0.05, lift * 0.55, 0.1];
  m.addOrientedBox(hub[0], hub[1], hub[2], 0.7, 0.55, 0.7, 0.5, 0.3, 0.2, TIMBER, TIMBER_D);
  for (let i = 0; i < 12; i++) {
    if (i === 1 || i === 2) continue;
    const a0 = (i / 12) * Math.PI * 2 + 0.12;
    const a1 = ((i + 0.72) / 12) * Math.PI * 2 + 0.12;
    const broken = i === 7;
    const p0 = rim(a0);
    const p1 = rim(broken ? a0 + (a1 - a0) * 0.45 : a1);
    m.addBeam(p0, p1, broken ? 0.22 : 0.36, TIMBER, i % 2 ? TIMBER_D : TIMBER_C);
    if (!broken && i % 2 === 0) {
      const mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2];
      const out = [Math.cos(a0), Math.sin(a0) * Math.cos(tilt), Math.sin(a0) * Math.sin(tilt)];
      m.addBeam(mid, [mid[0] + out[0] * 0.55, mid[1] + out[1] * 0.55, mid[2] + out[2] * 0.55], 0.16, TIMBER, TIMBER_C);
    }
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const p = rim(a);
    const snapped = i === 2;
    const t = snapped ? 0.42 : 0.92;
    m.addBeam(hub, [hub[0] + (p[0] - hub[0]) * t, hub[1] + (p[1] - hub[1]) * t, hub[2] + (p[2] - hub[2]) * t], snapped ? 0.12 : 0.16, TIMBER, SHADE);
  }
  m.addOrientedBox(-1.55, 0.32, -0.55, 1.05, 0.58, 0.78, 0.18, 0.4, 0.35, ROCK, STONE);
  m.addOrientedBox(-1.35, 0.62, -0.35, 0.42, 0.16, 0.36, 0.1, 0.2, 0, ROCK, MOSS);
  m.addOrientedBox(1.45, 0.4, 0.35, 0.82, 0.7, 0.95, -0.25, -0.3, 0.5, ROCK, STONE_B);
  m.addOrientedBox(1.2, 0.78, 0.2, 0.36, 0.14, 0.4, 0, 0.4, 0.2, ROCK, MOSS);
  m.addOrientedBox(0.15, 0.28, 1.55, 0.7, 0.42, 0.62, 0.4, 0.8, -0.2, ROCK, SHADE);
  m.addOrientedBox(-0.35, 0.14, -1.35, 1.15, 0.2, 1.15, 0.04, 0.15, 0.2, ROCK, STONE);
  m.addOrientedBox(0.15, 0.26, -1.15, 0.55, 0.12, 0.7, 0.2, 0.5, -0.4, ROCK, STONE_B);
  m.addOrientedBox(-2.05, 0.16, 0.85, 1.6, 0.18, 0.22, 0.05, 0.3, 0.15, TIMBER, TIMBER_D);
  m.addOrientedBox(0.85, 0.14, -1.9, 1.35, 0.16, 0.2, 0.1, -0.5, 0.4, TIMBER, TIMBER_C);
  m.addOrientedBox(2.1, 0.18, -0.7, 0.9, 0.16, 0.18, 0.3, 0.8, -0.2, TIMBER, TIMBER_D);
  for (let i = 0; i < 7; i++) {
    const a = i * 1.17;
    const rad = 0.7 + (i % 3) * 0.35;
    m.addOrientedBox(
      Math.cos(a) * rad + 0.2,
      0.12 + (i % 2) * 0.08,
      Math.sin(a) * rad * 0.75 - 0.2,
      0.28 + (i % 3) * 0.08,
      0.16,
      0.22 + (i % 2) * 0.06,
      0.2 * i,
      a,
      0.15 * i,
      ROCK,
      i % 2 ? STONE_B : SHADE,
    );
  }
  seatOnGround(m);
  return m;
}

function beam() {
  const m = mesh();
  m.addBox(0, 0.16, 0.04, 2.15, 0.22, 0.28, TIMBER, TIMBER_D);
  m.addBox(0.7, 0.2, 0.02, 0.35, 0.1, 0.16, TIMBER, TIMBER_C);
  m.addBox(-0.55, 0.08, 0.08, 0.4, 0.08, 0.22, ROCK, MOSS);
  return m;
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
  const idx = Buffer.alloc(indices.length * 2);
  for (let i = 0; i < indices.length; i++) idx.writeUInt16LE(indices[i], i * 2);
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
  views[4].byteLength = indices.length * 2;
  const vertCount = positions.length / 3;
  const json = {
    asset: { version: "2.0", generator: "grimhaven-mill" },
    scene: 0,
    scenes: [{ name: "Scene", nodes: [0] }],
    nodes: [{ name, mesh: 0 }],
    meshes: [
      {
        name,
        primitives: [
          {
            attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, COLOR_0: 3 },
            indices: 4,
            material: 0,
          },
        ],
      },
    ],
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
    ],
    textures: [{ sampler: 0, source: 0 }],
    samplers: [{ magFilter: 9729, minFilter: 9986, wrapS: 10497, wrapT: 10497 }],
    images: [{ name: "kit_atlas.jpg", uri: "kit_atlas.jpg", mimeType: "image/jpeg" }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: vertCount, type: "VEC3", min: box.min, max: box.max },
      { bufferView: 1, componentType: 5126, count: vertCount, type: "VEC3" },
      { bufferView: 2, componentType: 5126, count: vertCount, type: "VEC2" },
      { bufferView: 3, componentType: 5121, count: vertCount, type: "VEC4", normalized: true },
      { bufferView: 4, componentType: 5123, count: indices.length, type: "SCALAR" },
    ],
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
  ["mill_face", face(0, false)],
  ["mill_face_b", face(1, false)],
  ["mill_face_moss", face(2, true)],
  ["mill_corner", corner()],
  ["mill_cap", cap(4, CAP)],
  ["mill_cap_b", cap(2, CAP_B)],
  ["mill_cap_c", cap(1, CAP)],
  ["mill_post", post()],
  ["mill_gear", gear()],
  ["mill_sack", sack()],
  ["mill_beam", beam()],
];

const ruin = glb("mill_wheel_broken", collapsedWheel());
fs.writeFileSync(path.join(outDir, "mill_wheel_broken.glb"), ruin.file);
console.log(
  `mill_wheel_broken.glb verts ${ruin.verts} bytes ${ruin.file.length} y ${ruin.box.min[1].toFixed(2)}..${ruin.box.max[1].toFixed(2)} x ${ruin.box.min[0].toFixed(2)}..${ruin.box.max[0].toFixed(2)} z ${ruin.box.min[2].toFixed(2)}..${ruin.box.max[2].toFixed(2)}`,
);

let total = 0;
for (const [name, built] of pieces) {
  const packed = glb(name, built);
  fs.writeFileSync(path.join(outDir, `${name}.glb`), packed.file);
  total += packed.file.length;
  const b = packed.box;
  console.log(
    `${name}.glb verts ${packed.verts} bytes ${packed.file.length} x ${b.min[0].toFixed(3)}..${b.max[0].toFixed(3)} y ${b.min[1].toFixed(3)}..${b.max[1].toFixed(3)} z ${b.min[2].toFixed(3)}..${b.max[2].toFixed(3)}`,
  );
}
console.log(`total ${total} bytes`);
