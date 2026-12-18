// Continuous crypt wall: one carved face per edge tile, and solid caps for the rock behind it.
// Faces butt on the tile edge. Caps are the same height, so the mass reads as one stone.
// No bright moss oval. Run: node tools/art/crypt_mass.mjs

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const outDir = path.join(root, "client", "models", "env");

const CRYPT = 7;
const ROCK = 6;
const HALF = 16 / 21;
const H = 3.58;

const STONE = [168, 158, 182];
const STONE_B = [146, 136, 160];
const SHADE = [124, 116, 138];
const CAP = [58, 54, 68];
const CAP_B = [46, 42, 54];
const MOSS = [62, 74, 50];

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

  return { positions, normals, uvs, colors, indices, addBox };
}

function shell(m, rgb) {
  const z0 = -HALF;
  const z1 = 0.5;
  const sz = z1 - z0;
  m.addBox(0, H / 2, (z0 + z1) / 2, HALF * 2, H, sz, CRYPT, rgb);
}

function courses(m, shift, rgb) {
  const bands = [
    [0.0, 0.82],
    [0.82, 0.78],
    [1.6, 0.86],
    [2.46, 0.7],
    [3.16, 0.42],
  ];
  const span = HALF * 2 - 0.08;
  bands.forEach((band, i) => {
    const y = band[0] + band[1] / 2;
    const x0 = -span / 2 + ((i + shift) % 2) * 0.18;
    let x = x0;
    const widths = i % 2 ? [0.62, 0.48, 0.42] : [0.5, 0.7, 0.38];
    for (const w of widths) {
      if (x + w > span / 2 - 0.02) break;
      m.addBox(x + w / 2, y, 0.56, w - 0.04, band[1] * 0.92, 0.16, CRYPT, i % 2 ? rgb : SHADE);
      x += w;
    }
  });
}

function face(shift, moss) {
  const m = mesh();
  shell(m, STONE);
  courses(m, shift, STONE_B);
  if (moss) {
    m.addBox(-0.28, 0.42, 0.6, 0.34, 0.16, 0.1, ROCK, MOSS);
    m.addBox(0.22, 1.15, 0.58, 0.22, 0.1, 0.08, ROCK, MOSS);
  }
  return m;
}

function corner() {
  const m = mesh();
  m.addBox(0, H / 2, 0, HALF * 2, H, HALF * 2, CRYPT, STONE);
  for (const side of [1, -1]) {
    m.addBox(side * 0.18, 1.7, HALF - 0.06, 0.7, 2.4, 0.1, CRYPT, STONE_B);
    m.addBox(HALF - 0.06, 1.55, side * 0.16, 0.1, 2.2, 0.62, CRYPT, SHADE);
  }
  return m;
}

function cap(tiles, tint) {
  const m = mesh();
  const span = (tiles * 32) / 21;
  m.addBox(0, H / 2, 0, span, H, span, ROCK, tint);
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
    asset: { version: "2.0", generator: "grimhaven-crypt-mass" },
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
  ["crypt_face", face(0, false)],
  ["crypt_face_b", face(1, false)],
  ["crypt_face_moss", face(2, true)],
  ["crypt_corner", corner()],
  ["crypt_cap", cap(4, CAP)],
  ["crypt_cap_b", cap(2, CAP_B)],
  ["crypt_cap_c", cap(1, CAP)],
];

for (const [name, built] of pieces) {
  const packed = glb(name, built);
  fs.writeFileSync(path.join(outDir, `${name}.glb`), packed.file);
  const b = packed.box;
  console.log(
    `${name}.glb verts ${packed.verts} bytes ${packed.file.length} x ${b.min[0].toFixed(3)}..${b.max[0].toFixed(3)} y ${b.min[1].toFixed(3)}..${b.max[1].toFixed(3)} z ${b.min[2].toFixed(3)}..${b.max[2].toFixed(3)}`,
  );
}
