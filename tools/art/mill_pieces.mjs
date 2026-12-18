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

  return { positions, normals, uvs, colors, indices, addBox, addDisk };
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

function beam() {
  const m = mesh();
  m.addBox(0, 0.16, 0.04, 2.15, 0.22, 0.28, TIMBER, TIMBER_D);
  m.addBox(0.7, 0.2, 0.02, 0.35, 0.1, 0.16, TIMBER, TIMBER_C);
  m.addBox(-0.55, 0.08, 0.08, 0.4, 0.08, 0.22, ROCK, MOSS);
  return m;
}

function base() {
  const m = mesh();
  m.addDisk(4.55, 3.85, 0.0, 0.1, ROCK, [42, 58, 62], 22);
  m.addDisk(3.1, 2.45, 0.08, 0.2, CRYPT, [54, 72, 76], 16);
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
  ["mill_base", base()],
];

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
