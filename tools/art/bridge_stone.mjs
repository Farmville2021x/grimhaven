// Builds the North Road stone bridge. The other kit pieces come from Blender.
// This one is written here so it can be rebuilt without Blender, and it uses
// the same painted sheet (kit_atlas.jpg) as the rest of client/models/env/.
// Run: node tools/art/bridge_stone.mjs

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const outPath = path.join(root, "client", "models", "env", "bridge_stone.glb");

// Metres. 1 tile is 32 world units and 1 metre is 21 world units.
// Length covers 8 tiles. The parapets sit on the tiles beside a 2-tile deck.
const LENGTH = (8 * 32) / 21;
const HALF = LENGTH / 2;

const positions = [];
const normals = [];
const uvs = [];
const colors = [];
const indices = [];

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function rotY(x, y, z, yaw) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [c * x + s * z, y, -s * x + c * z];
}

function cellUV(cell, u, v) {
  // glTF puts V = 0 at the top of the sheet. Cell 0 is the top-left plank.
  const cx = cell % 4;
  const cy = Math.floor(cell / 4);
  const inset = 4 / 512;
  const uu = Math.min(1, Math.max(0, u));
  const vv = Math.min(1, Math.max(0, v));
  return [(cx + inset * 4 + uu * (1 - 8 * inset)) / 4, (cy + inset * 4 + vv * (1 - 8 * inset)) / 4];
}

// stone 5, rock 6, turf 8, slate 4 — same cells as tools/art/kitlib.py
const STONE = 5;
const ROCK = 6;
const TURF = 8;

function addFace(quad, normal, cell, rgb) {
  const base = positions.length / 3;
  const ny = normal[1];
  const lift = ny > 0.55 ? 1.16 : ny < -0.55 ? 0.58 : 0.9;
  const col = rgb.map((v) => clampByte(v * lift));
  for (let i = 0; i < 4; i++) {
    positions.push(quad[i][0], quad[i][1], quad[i][2]);
    normals.push(normal[0], normal[1], normal[2]);
    const uv = cellUV(cell, i === 1 || i === 2 ? 0.92 : 0.08, i >= 2 ? 0.9 : 0.1);
    uvs.push(uv[0], uv[1]);
    colors.push(col[0], col[1], col[2], 255);
  }
  indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function addBox(cx, cy, cz, sx, sy, sz, yaw, cell, rgb, wobble = 0) {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const corner = (x, y, z, n) => {
    const j = wobble * (hash(n + 17) - 0.5);
    const p = rotY(x + j, y + j * 0.35, z + wobble * (hash(n + 3) - 0.5), yaw);
    return [p[0] + cx, p[1] + cy, p[2] + cz];
  };
  const c = [
    corner(-hx, -hy, -hz, 1),
    corner(hx, -hy, -hz, 2),
    corner(hx, hy, -hz, 3),
    corner(-hx, hy, -hz, 4),
    corner(-hx, -hy, hz, 5),
    corner(hx, -hy, hz, 6),
    corner(hx, hy, hz, 7),
    corner(-hx, hy, hz, 8),
  ];
  const nrm = (x, y, z) => {
    const p = rotY(x, y, z, yaw);
    const len = Math.hypot(p[0], p[1], p[2]) || 1;
    return [p[0] / len, p[1] / len, p[2] / len];
  };
  // Winding is counter-clockwise when looking at the face, so the tops catch the moon.
  addFace([c[3], c[7], c[6], c[2]], nrm(0, 1, 0), cell, rgb);
  addFace([c[0], c[1], c[5], c[4]], nrm(0, -1, 0), cell, rgb);
  addFace([c[1], c[2], c[6], c[5]], nrm(1, 0, 0), cell, rgb);
  addFace([c[4], c[7], c[3], c[0]], nrm(-1, 0, 0), cell, rgb);
  addFace([c[4], c[5], c[6], c[7]], nrm(0, 0, 1), cell, rgb);
  addFace([c[0], c[3], c[2], c[1]], nrm(0, 0, -1), cell, rgb);
}

function hash(n) {
  const x = Math.imul(n | 0, 374761393) >>> 0;
  return (x ^ (x >>> 13)) / 4294967295;
}

const stone = [232, 236, 244];
const shade = [206, 214, 226];
const moss = [146, 168, 112];
const rock = [214, 220, 230];

function arch(x) {
  const u = x / HALF;
  return 0.95 * (1 - u * u);
}

// A handful of wide, crooked flagstones. They are not the same width, and the
// middle of the bridge rises, so the deck does not read as a tiled floor.
const flags = [1.55, 2.35, 1.15, 2.7, 1.45, 1.85, 1.2];
const span = flags.reduce((sum, w) => sum + w, 0);
let cursor = -HALF + 0.2;
flags.forEach((w, i) => {
  const width = (w / span) * (LENGTH - 0.45);
  const x = cursor + width / 2;
  const tilt = (hash(i + 9) - 0.5) * 0.16;
  const rgb = i % 3 === 0 ? shade : stone;
  addBox(x, arch(x) + 0.2, (hash(i + 4) - 0.5) * 0.16, width * 0.98, 0.42, 2.72 + (hash(i) - 0.5) * 0.18, tilt, STONE, rgb, 0.05);
  cursor += width;
});

// Parapets: a few fat stones of different heights, leaned and mossy, not a wall of matching blocks.
const parapet = [
  { w: 1.7, h: 0.72 },
  { w: 2.2, h: 1.25 },
  { w: 1.35, h: 0.9 },
  { w: 2.5, h: 1.4 },
  { w: 1.6, h: 0.8 },
  { w: 1.9, h: 1.15 },
];
for (const side of [-1, 1]) {
  const total = parapet.reduce((sum, stone) => sum + stone.w, 0);
  let x = -HALF + 0.55;
  parapet.forEach((piece, i) => {
    const width = (piece.w / total) * (LENGTH - 1.3);
    const cx = x + width / 2 + side * 0.05;
    const lean = side * (0.06 + hash(i + 20) * 0.05);
    const z = side * (2.15 + (hash(i + side * 8) - 0.4) * 0.12);
    const y = arch(cx) + 0.28 + piece.h / 2;
    addBox(cx, y, z, width * 0.92, piece.h, 0.78, lean + (hash(i + 11) - 0.5) * 0.12, i % 2 ? ROCK : STONE, i % 2 ? shade : stone, 0.07);
    if (i % 2 === 0) addBox(cx, y + piece.h / 2 + 0.04, z, width * 0.7, 0.1, 0.6, lean, TURF, moss, 0.03);
    x += width;
  });
}

// Big arch stones under the edges, turned to follow the curve.
for (const side of [-1, 1]) {
  for (let i = 0; i < 5; i++) {
    const t = (i + 0.5) / 5;
    const x = -HALF + 1.1 + t * (LENGTH - 2.2);
    const slope = -2 * 0.95 * x / (HALF * HALF);
    const tilt = Math.atan(slope) * 0.5;
    addBox(x, Math.max(0.28, arch(x) - 0.22), side * 1.38, 1.5, 0.55, 0.5, tilt, ROCK, shade, 0.04);
  }
}

for (const end of [-1, 1]) {
  for (const side of [-1, 1]) {
    const x = end * (HALF - 0.85);
    const z = side * 2.05;
    addBox(x, 0.85, z, 1.7, 1.7, 1.25, end * side * 0.22, ROCK, rock, 0.08);
    addBox(x + end * 0.15, 1.75, z, 1.2, 0.14, 0.9, end * 0.1, TURF, moss, 0.02);
  }
}

function boundsOf(list, stride) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < list.length; i += stride) {
    for (let k = 0; k < 3 && k < stride; k++) {
      min[k] = Math.min(min[k], list[i + k]);
      max[k] = Math.max(max[k], list[i + k]);
    }
  }
  return { min, max };
}

function pad4(buf) {
  const extra = (4 - (buf.length % 4)) % 4;
  if (!extra) return buf;
  return Buffer.concat([buf, Buffer.alloc(extra)]);
}

function glb() {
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
  const box = boundsOf(positions, 3);
  let offset = 0;
  const views = bins.map((chunk) => {
    const view = { buffer: 0, byteOffset: offset, byteLength: chunk.length - ((4 - (chunk.length % 4)) % 4) };
    // byteLength must be the real data length, not the padding.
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
    asset: { version: "2.0", generator: "grimhaven-bridge-stone" },
    scene: 0,
    scenes: [{ name: "Scene", nodes: [0] }],
    nodes: [{ name: "bridge_stone", mesh: 0 }],
    meshes: [
      {
        name: "bridge_stone",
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
          roughnessFactor: 0.88,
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

const built = glb();
fs.writeFileSync(outPath, built.file);
console.log(
  `bridge_stone.glb  verts ${built.verts}  bytes ${built.file.length}  bounds ${built.box.min.map((n) => n.toFixed(2))} .. ${built.box.max.map((n) => n.toFixed(2))}`,
);
