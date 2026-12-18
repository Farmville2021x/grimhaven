// Gallows Road props. Y-up, origin at the base centre.
// A leaning noose tree, a perched crow, dead bramble, a cracked milestone,
// and a low mossy bank. Painted from the shared kit sheet.
// Run: node tools/art/gallows_pieces.mjs

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const outDir = path.join(root, "client", "models", "env");

const TIMBER = 1;
const ROCK = 6;
const TURF = 8;
const PINE = 10;
const IRON = 11;
const CANVAS = 14;
const EARTH = 15;

const BARK = [92, 74, 58];
const BARK_D = [62, 50, 40];
const ROPE = [150, 118, 78];
const ROPE_D = [112, 86, 56];
const MOSS = [78, 96, 64];
const MOSS_D = [54, 70, 48];
const EARTH_C = [96, 74, 52];
const EARTH_D = [68, 52, 38];
const STONE = [118, 116, 108];
const STONE_D = [72, 70, 66];
const CROW = [42, 44, 52];
const CROW_D = [28, 28, 34];
const BEAK = [120, 86, 52];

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
    const len = Math.hypot(normal[0], normal[1], normal[2]) || 1;
    const n = normal.map((v) => v / len);
    const y = (quad[0][1] + quad[1][1] + quad[2][1] + quad[3][1]) / 4;
    const ao = 0.58 + 0.42 * Math.max(0, n[1]);
    const height = 0.82 + 0.18 * Math.max(0, Math.min(1, y / 4.8));
    const col = rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * ao * height))));
    for (let i = 0; i < 4; i++) {
      positions.push(quad[i][0], quad[i][1], quad[i][2]);
      normals.push(n[0], n[1], n[2]);
      const uv = cellUV(cell, i === 1 || i === 2 ? 0.82 : 0.18, i >= 2 ? 0.8 : 0.2);
      uvs.push(uv[0], uv[1]);
      colors.push(col[0], col[1], col[2], 255);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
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

  function addBeam(from, to, thickness, cell, rgb) {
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
    addFace([p[3], p[7], p[6], p[2]], [sx, sy, sz], cell, rgb);
    addFace([p[0], p[1], p[5], p[4]], [-sx, -sy, -sz], cell, rgb);
    addFace([p[1], p[2], p[6], p[5]], axis, cell, rgb);
    addFace([p[4], p[7], p[3], p[0]], axis.map((v) => -v), cell, rgb);
    addFace([p[4], p[5], p[6], p[7]], [bx, by, bz], cell, rgb);
    addFace([p[0], p[3], p[2], p[1]], [-bx, -by, -bz], cell, rgb);
  }

  function addTube(points, r0, r1, cell, rgb, sides = 6) {
    const rings = points.map((p, i) => {
      const t = points.length === 1 ? 0 : i / (points.length - 1);
      const radius = r0 + (r1 - r0) * t;
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      let tx = next[0] - prev[0];
      let ty = next[1] - prev[1];
      let tz = next[2] - prev[2];
      const len = Math.hypot(tx, ty, tz) || 1;
      tx /= len;
      ty /= len;
      tz /= len;
      const hint = Math.abs(ty) > 0.82 ? [1, 0, 0] : [0, 1, 0];
      let sx = hint[1] * tz - hint[2] * ty;
      let sy = hint[2] * tx - hint[0] * tz;
      let sz = hint[0] * ty - hint[1] * tx;
      const sl = Math.hypot(sx, sy, sz) || 1;
      sx /= sl;
      sy /= sl;
      sz /= sl;
      const bx = ty * sz - tz * sy;
      const by = tz * sx - tx * sz;
      const bz = tx * sy - ty * sx;
      const ring = [];
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2 + 0.2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        ring.push([
          p[0] + (sx * c + bx * s) * radius,
          p[1] + (sy * c + by * s) * radius,
          p[2] + (sz * c + bz * s) * radius,
        ]);
      }
      return ring;
    });
    for (let i = 0; i < rings.length - 1; i++) {
      for (let k = 0; k < sides; k++) {
        const j = (k + 1) % sides;
        const a = rings[i][k];
        const b = rings[i][j];
        const c = rings[i + 1][j];
        const d = rings[i + 1][k];
        const ux = b[0] - a[0];
        const uy = b[1] - a[1];
        const uz = b[2] - a[2];
        const vx = d[0] - a[0];
        const vy = d[1] - a[1];
        const vz = d[2] - a[2];
        addFace([a, b, c, d], [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], cell, rgb);
      }
    }
  }

  return { positions, normals, uvs, colors, indices, addFace, addBox, addBeam, addTube };
}

function floorAtZero(built) {
  let minY = Infinity;
  for (let i = 1; i < built.positions.length; i += 3) minY = Math.min(minY, built.positions[i]);
  if (!Number.isFinite(minY) || Math.abs(minY) < 1e-4) return;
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

function gallowsTree(flip) {
  const m = mesh();
  const x = (n) => (flip ? -n : n);
  const trunk = [
    [0, 0.05, 0],
    [x(0.18), 1.7, -0.06],
    [x(0.48), 3.35, 0.1],
    [x(0.95), 5.15, -0.04],
  ];
  m.addTube(trunk, 0.46, 0.18, TIMBER, BARK, 6);
  m.addTube(
    [
      [x(0.55), 3.45, 0.02],
      [x(1.55), 4.05, 0.08],
      [x(2.55), 4.28, 0.02],
    ],
    0.22,
    0.1,
    TIMBER,
    BARK_D,
    6,
  );
  m.addTube(
    [
      [x(0.35), 2.5, 0.05],
      [x(-0.85), 3.35, 0.35],
      [x(-1.35), 3.7, 0.15],
    ],
    0.14,
    0.05,
    TIMBER,
    BARK,
    5,
  );
  m.addTube(
    [
      [x(0.7), 4.55, -0.02],
      [x(1.15), 5.55, -0.35],
      [x(0.85), 6.15, -0.15],
    ],
    0.12,
    0.04,
    TIMBER,
    BARK_D,
    5,
  );
  const roots = [
    [0.7, 0.15],
    [-0.55, 0.45],
    [0.2, -0.7],
    [-0.4, -0.35],
  ];
  for (const [rx, rz] of roots) {
    m.addTube(
      [
        [x(rx) * 0.15, 0.12, rz * 0.15],
        [x(rx), 0.08, rz],
      ],
      0.16,
      0.07,
      TIMBER,
      BARK_D,
      5,
    );
  }
  m.addBox(x(0.15), 0.16, 0.05, 0.7, 0.18, 0.55, EARTH, MOSS);
  const ropeTop = [x(2.35), 4.18, 0.04];
  const ropeLow = [x(2.15), 1.85, 0.02];
  m.addTube([ropeTop, [x(2.22), 3.05, 0.08], ropeLow], 0.07, 0.05, CANVAS, ROPE, 5);
  const loopY = 1.62;
  const loopR = 0.34;
  const steps = 8;
  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * Math.PI * 2;
    const a1 = ((i + 1) / steps) * Math.PI * 2;
    m.addBeam(
      [x(2.15) + Math.cos(a0) * loopR, loopY + Math.sin(a0) * loopR * 0.85, 0.02],
      [x(2.15) + Math.cos(a1) * loopR, loopY + Math.sin(a1) * loopR * 0.85, 0.02],
      0.045,
      CANVAS,
      i % 2 ? ROPE_D : ROPE,
    );
  }
  m.addBox(x(2.2), 1.42, 0.02, 0.12, 0.16, 0.1, CANVAS, ROPE_D);
  floorAtZero(m);
  return m;
}

function crow() {
  const m = mesh();
  const body = [86, 90, 102];
  const wing = [58, 62, 74];
  m.addBox(0, 0.22, 0, 0.62, 0.26, 0.32, IRON, body);
  m.addBox(0.32, 0.3, 0, 0.26, 0.2, 0.22, IRON, wing);
  m.addBox(0.5, 0.3, 0, 0.2, 0.08, 0.08, CANVAS, BEAK);
  m.addBox(-0.36, 0.26, 0, 0.28, 0.1, 0.16, IRON, body);
  m.addBox(0.02, 0.32, 0.2, 0.38, 0.06, 0.26, IRON, wing);
  m.addBox(0.02, 0.32, -0.2, 0.38, 0.06, 0.26, IRON, wing);
  m.addBox(0.08, 0.08, 0.08, 0.06, 0.14, 0.05, CANVAS, BEAK);
  m.addBox(0.08, 0.08, -0.08, 0.06, 0.14, 0.05, CANVAS, BEAK);
  m.addBox(0.36, 0.38, 0.06, 0.06, 0.06, 0.05, CANVAS, [176, 64, 48]);
  floorAtZero(m);
  return m;
}

function bramble() {
  const m = mesh();
  const twigs = [
    [[-1.05, 0.15, -0.2], [0.9, 0.55, 0.25]],
    [[-0.8, 0.45, 0.4], [1.0, 0.2, -0.35]],
    [[-0.3, 0.1, 0.7], [0.4, 0.85, -0.55]],
    [[0.2, 0.15, -0.8], [-0.7, 0.7, 0.4]],
    [[-1.1, 0.25, 0.15], [0.2, 0.95, 0.05]],
    [[0.85, 0.2, 0.5], [-0.4, 0.6, -0.2]],
  ];
  twigs.forEach((pair, i) => {
    m.addBeam(pair[0], pair[1], 0.07 + (i % 3) * 0.015, TIMBER, i % 2 ? BARK_D : BARK);
  });
  const clumps = [
    [-0.45, 0.32, 0.1, 0.7, 0.42, 0.55],
    [0.4, 0.28, -0.15, 0.62, 0.36, 0.5],
    [0.05, 0.48, 0.25, 0.48, 0.3, 0.4],
    [-0.1, 0.18, -0.4, 0.55, 0.22, 0.4],
  ];
  for (const [x, y, z, sx, sy, sz] of clumps) {
    m.addBox(x, y, z, sx, sy, sz, PINE, iTone(x, MOSS_D));
  }
  m.addBox(0, 0.08, 0, 1.6, 0.1, 1.1, EARTH, EARTH_D);
  floorAtZero(m);
  return m;
}

function iTone(x, rgb) {
  const k = x > 0 ? 1.08 : 0.9;
  return rgb.map((v) => Math.round(v * k));
}

function milestone() {
  const m = mesh();
  m.addBox(0.04, 0.52, 0, 0.46, 0.92, 0.32, ROCK, STONE);
  m.addBox(0.08, 0.96, 0.02, 0.34, 0.16, 0.26, ROCK, STONE_D);
  m.addBox(-0.02, 0.12, 0, 0.7, 0.16, 0.5, ROCK, STONE_D);
  m.addBox(0.12, 0.58, 0.12, 0.08, 0.55, 0.06, ROCK, [48, 46, 44]);
  m.addBox(-0.02, 0.86, -0.02, 0.28, 0.1, 0.22, TURF, MOSS);
  m.addBox(0.16, 0.34, -0.08, 0.18, 0.12, 0.14, ROCK, STONE);
  floorAtZero(m);
  return m;
}

function earthenBank() {
  const m = mesh();
  m.addBox(0, 0.28, 0, 3.3, 0.42, 1.55, EARTH, EARTH_C);
  m.addBox(-0.25, 0.58, 0.04, 2.15, 0.46, 1.15, EARTH, EARTH_D);
  m.addBox(0.2, 0.86, 0, 1.15, 0.36, 0.78, EARTH, EARTH_C);
  m.addBox(-0.05, 1.05, 0.04, 0.55, 0.16, 0.4, TURF, MOSS);
  m.addBox(0.85, 0.7, -0.12, 0.7, 0.28, 0.55, EARTH, EARTH_D);
  m.addBox(-1.15, 0.42, 0.12, 0.85, 0.32, 0.62, ROCK, STONE_D);
  m.addBox(1.25, 0.36, -0.18, 0.72, 0.3, 0.5, ROCK, STONE);
  m.addBox(-0.55, 0.78, 0.18, 0.36, 0.14, 0.28, TURF, MOSS_D);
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
    asset: { version: "2.0", generator: "grimhaven-gallows" },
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
  ["gallows_tree", gallowsTree(false)],
  ["gallows_tree_b", gallowsTree(true)],
  ["crow", crow()],
  ["bramble", bramble()],
  ["milestone", milestone()],
  ["earthen_bank", earthenBank()],
];

for (const [name, built] of pieces) {
  const packed = glb(name, built);
  fs.writeFileSync(path.join(outDir, `${name}.glb`), packed.file);
  const b = packed.box;
  console.log(
    `${name}.glb verts ${packed.verts} bytes ${packed.file.length} x ${b.min[0].toFixed(2)}..${b.max[0].toFixed(2)} y ${b.min[1].toFixed(2)}..${b.max[1].toFixed(2)} z ${b.min[2].toFixed(2)}..${b.max[2].toFixed(2)}`,
  );
}
