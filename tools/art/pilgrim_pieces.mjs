// Pilgrim's Rest props. Y-up, origin at the base centre.
// A crumbled mossy wall, a broken gate, a collapsed wayside shrine,
// a dying ember fire, and a crooked grave marker with a shovel.
// Painted from the shared kit sheet. Run: node tools/art/pilgrim_pieces.mjs

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const outDir = path.join(root, "client", "models", "env");

const ROCK = 6;
const TIMBER = 1;
const TURF = 8;
const IRON = 11;
const BRASS = 12;
const EARTH = 15;

const STONE = [128, 122, 110];
const STONE_D = [78, 74, 66];
const MOSS = [86, 108, 68];
const MOSS_D = [58, 74, 46];
const EARTH_C = [92, 70, 48];
const EARTH_D = [58, 44, 32];
const WOOD = [92, 68, 46];
const WOOD_D = [52, 38, 28];
const IRON_C = [86, 84, 78];
const EMBER = [255, 150, 48];
const FLAME = [255, 196, 92];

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
    const ao = mat === 1 ? 1 : 0.62 + 0.38 * Math.max(0, n[1]);
    const height = mat === 1 ? 1 : 0.84 + 0.16 * Math.max(0, Math.min(1, y / 2.4));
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
    const inset = Math.min(sx, sy, sz) * 0.12;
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

  return { positions, normals, uvs, colors, indices, addFace, addBox, addBeam };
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

function ruinWall() {
  const m = mesh();
  const courses = [
    [-1.35, 0.28, 0.04, 0.72, 0.52, 0.62, STONE],
    [-0.62, 0.34, -0.02, 0.78, 0.64, 0.7, STONE_D],
    [0.12, 0.26, 0.06, 0.7, 0.48, 0.58, STONE],
    [0.82, 0.22, -0.04, 0.66, 0.4, 0.6, STONE_D],
    [-1.2, 0.78, 0.02, 0.64, 0.48, 0.52, STONE],
    [-0.5, 0.86, -0.04, 0.7, 0.42, 0.56, STONE_D],
    [0.22, 0.7, 0.05, 0.58, 0.36, 0.5, STONE],
    [-0.9, 1.22, 0.0, 0.5, 0.32, 0.42, STONE],
    [1.15, 0.16, 0.28, 0.42, 0.22, 0.36, STONE_D],
    [-1.55, 0.12, 0.22, 0.36, 0.18, 0.3, STONE],
  ];
  for (const [x, y, z, sx, sy, sz, rgb] of courses) m.addBox(x, y, z, sx, sy, sz, ROCK, rgb);
  m.addBox(-0.7, 1.02, 0.02, 0.9, 0.12, 0.48, TURF, MOSS);
  m.addBox(0.15, 0.78, 0.08, 0.5, 0.1, 0.4, TURF, MOSS_D);
  m.addBox(-1.4, 0.08, 0.16, 0.8, 0.1, 0.5, EARTH, EARTH_D);
  floorAtZero(m);
  return m;
}

function ruinGate() {
  const m = mesh();
  m.addBox(-1.85, 1.15, 0, 0.62, 2.3, 0.58, ROCK, STONE);
  m.addBox(-1.85, 2.22, 0, 0.48, 0.28, 0.42, ROCK, STONE_D);
  m.addBox(1.75, 0.78, 0.04, 0.56, 1.56, 0.52, ROCK, STONE_D);
  m.addBeam([-1.55, 2.15, 0.02], [0.35, 1.55, 0.08], 0.32, ROCK, STONE);
  m.addBox(0.55, 0.22, 0.35, 0.7, 0.28, 0.48, ROCK, STONE);
  m.addBox(-0.4, 0.14, 0.42, 0.46, 0.2, 0.36, ROCK, STONE_D);
  m.addBox(-1.85, 2.05, 0.02, 0.4, 0.1, 0.36, TURF, MOSS);
  m.addBox(1.75, 1.42, 0.04, 0.36, 0.08, 0.32, TURF, MOSS_D);
  m.addBox(0, 0.06, 0.1, 3.2, 0.1, 0.9, EARTH, EARTH_D);
  floorAtZero(m);
  return m;
}

function shrineRuin() {
  const m = mesh();
  m.addBox(0, 0.32, 0.05, 1.55, 0.58, 0.92, ROCK, STONE);
  m.addBox(-0.15, 0.72, -0.28, 1.15, 0.28, 0.28, ROCK, STONE_D);
  m.addBox(-0.55, 1.05, -0.32, 0.42, 0.48, 0.26, ROCK, STONE);
  m.addBeam([-0.15, 0.95, -0.15], [0.85, 0.28, 0.35], 0.22, ROCK, STONE_D);
  m.addBox(0.15, 0.66, 0.08, 0.7, 0.08, 0.4, TURF, MOSS);
  m.addBox(-0.7, 0.08, 0.55, 0.4, 0.14, 0.28, EARTH, EARTH_D);
  const candles = [-0.28, 0.05, 0.32];
  for (const x of candles) {
    m.addBox(x, 0.78, 0.12, 0.08, 0.22, 0.08, BRASS, [196, 160, 90]);
    m.addBox(x, 0.96, 0.12, 0.07, 0.12, 0.07, BRASS, FLAME, 1);
  }
  m.addBox(0.62, 0.95, -0.05, 0.16, 0.22, 0.16, IRON, IRON_C);
  m.addBox(0.62, 1.12, -0.05, 0.1, 0.1, 0.1, BRASS, FLAME, 1);
  floorAtZero(m);
  return m;
}

function emberFire() {
  const m = mesh();
  const ring = 6;
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2 + 0.2;
    const x = Math.cos(a) * 0.62;
    const z = Math.sin(a) * 0.55;
    const tall = i % 2 === 0 ? 0.22 : 0.16;
    m.addBox(x, tall / 2, z, 0.28, tall, 0.24, ROCK, i % 2 ? STONE : STONE_D);
  }
  m.addBeam([-0.38, 0.12, 0.05], [0.42, 0.16, -0.08], 0.12, TIMBER, WOOD_D);
  m.addBeam([-0.15, 0.18, -0.22], [0.28, 0.14, 0.24], 0.1, TIMBER, WOOD);
  m.addBox(0.02, 0.1, 0.02, 0.46, 0.12, 0.38, EARTH, EARTH_D);
  m.addBox(0.02, 0.18, 0.0, 0.28, 0.1, 0.22, BRASS, EMBER, 1);
  m.addBox(-0.06, 0.28, 0.04, 0.1, 0.16, 0.08, BRASS, FLAME, 1);
  m.addBox(0.1, 0.24, -0.04, 0.08, 0.12, 0.07, BRASS, [255, 120, 36], 1);
  floorAtZero(m);
  return m;
}

function graveMark() {
  const m = mesh();
  m.addBox(0.02, 0.52, 0, 0.42, 0.92, 0.16, ROCK, STONE);
  m.addBox(0.08, 0.95, 0.02, 0.28, 0.16, 0.12, ROCK, STONE_D);
  m.addBox(0, 0.08, 0.05, 0.55, 0.12, 0.36, EARTH, EARTH_D);
  m.addBox(-0.04, 0.86, 0.02, 0.22, 0.08, 0.12, TURF, MOSS);
  m.addBeam([0.38, 0.08, 0.18], [0.55, 1.15, 0.22], 0.06, TIMBER, WOOD);
  m.addBox(0.58, 0.12, 0.2, 0.16, 0.08, 0.22, IRON, IRON_C);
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
    {
      bufferView: 4,
      componentType: 5123,
      count: indices[0].length,
      type: "SCALAR",
      byteOffset: 0,
    },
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
    asset: { version: "2.0", generator: "grimhaven-pilgrim" },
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
        emissiveFactor: [1, 0.45, 0.08],
        pbrMetallicRoughness: {
          baseColorFactor: [1, 0.9, 0.7, 1],
          metallicFactor: 0,
          roughnessFactor: 0.4,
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
  ["ruin_wall", ruinWall()],
  ["ruin_gate", ruinGate()],
  ["shrine_ruin", shrineRuin()],
  ["ember_fire", emberFire()],
  ["grave_mark", graveMark()],
];

for (const [name, built] of pieces) {
  const packed = glb(name, built);
  fs.writeFileSync(path.join(outDir, `${name}.glb`), packed.file);
  const b = packed.box;
  console.log(
    `${name}.glb verts ${packed.verts} bytes ${packed.file.length} x ${b.min[0].toFixed(2)}..${b.max[0].toFixed(2)} y ${b.min[1].toFixed(2)}..${b.max[1].toFixed(2)} z ${b.min[2].toFixed(2)}..${b.max[2].toFixed(2)}`,
  );
}
