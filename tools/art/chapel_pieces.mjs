// Hanged Chapel walls and props. Y-up, origin at the base centre.
// Faces and caps share one height so the chapel reads as a solid stone mass.
// Run: node tools/art/chapel_pieces.mjs

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const outDir = path.join(root, "client", "models", "env");

const TIMBER = 1;
const ROCK = 6;
const CRYPT = 7;
const IRON = 11;
const CLOTH = 13;

const HALF = 16 / 21;
const H = 3.58;

const STONE = [128, 124, 140];
const STONE_B = [104, 100, 118];
const SHADE = [70, 66, 82];
const CAP = [40, 38, 48];
const CAP_B = [32, 30, 40];
const WOOD = [108, 74, 48];
const WOOD_D = [72, 48, 32];
const IRON_C = [86, 88, 98];
const IRON_D = [42, 44, 52];
const CRIMSON = [196, 62, 70];
const AMBER = [214, 148, 62];
const COBALT = [72, 108, 186];
const LEAD = [28, 30, 36];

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
  const indexSets = [[], []];

  function addFace(quad, normal, cell, rgb, slot = 0, tight = false) {
    const base = positions.length / 3;
    const ny = normal[1];
    const lift = ny > 0.55 ? (tight ? 0.72 : 1.02) : ny < -0.45 ? 0.62 : 0.9;
    const ao = quad.reduce((sum, p) => sum + p[1], 0) / 4;
    const crease = ao < 0.35 ? 0.72 : ao > H - 0.25 ? 0.84 : 1;
    const col = rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * lift * crease))));
    const u0 = tight ? 0.46 : 0.18;
    const u1 = tight ? 0.54 : 0.82;
    const v0 = tight ? 0.46 : 0.2;
    const v1 = tight ? 0.54 : 0.8;
    for (let i = 0; i < 4; i++) {
      positions.push(quad[i][0], quad[i][1], quad[i][2]);
      normals.push(normal[0], normal[1], normal[2]);
      const uv = cellUV(cell, i === 1 || i === 2 ? u1 : u0, i >= 2 ? v1 : v0);
      uvs.push(uv[0], uv[1]);
      colors.push(col[0], col[1], col[2], 255);
    }
    indexSets[slot].push(base, base + 1, base + 2, base, base + 2, base + 3);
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

  function addOrientedBox(cx, cy, cz, sx, sy, sz, rx, ry, rz, cell, rgb, slot = 0) {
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
    const capTop = Math.abs(n(0, 1, 0)[1]) > 0.9 && sy > 1.2;
    addFace([corners[3], corners[7], corners[6], corners[2]], n(0, 1, 0), cell, rgb, slot, capTop);
    addFace([corners[0], corners[1], corners[5], corners[4]], n(0, -1, 0), cell, rgb, slot);
    addFace([corners[1], corners[2], corners[6], corners[5]], n(1, 0, 0), cell, rgb, slot);
    addFace([corners[4], corners[7], corners[3], corners[0]], n(-1, 0, 0), cell, rgb, slot);
    addFace([corners[4], corners[5], corners[6], corners[7]], n(0, 0, 1), cell, rgb, slot);
    addFace([corners[0], corners[3], corners[2], corners[1]], n(0, 0, -1), cell, rgb, slot);
  }

  function addBox(cx, cy, cz, sx, sy, sz, cell, rgb, slot = 0) {
    addOrientedBox(cx, cy, cz, sx, sy, sz, 0, 0, 0, cell, rgb, slot);
  }

  function liftToGround() {
    let minY = Infinity;
    for (let i = 1; i < positions.length; i += 3) minY = Math.min(minY, positions[i]);
    if (minY < 0) {
      for (let i = 1; i < positions.length; i += 3) positions[i] -= minY;
    }
  }

  return { positions, normals, uvs, colors, indexSets, addBox, addOrientedBox, liftToGround };
}

function shell(m, rgb) {
  const z0 = -HALF;
  const z1 = 0.36;
  m.addBox(0, H / 2, (z0 + z1) / 2, HALF * 2, H, z1 - z0, CRYPT, rgb);
  m.addBox(0, H - 0.11, 0.08, HALF * 2 - 0.06, 0.16, 0.42, CRYPT, STONE_B);
}

function pilasters(m) {
  for (const side of [-1, 1]) {
    m.addBox(side * 0.52, 1.62, 0.48, 0.22, 3.05, 0.28, CRYPT, STONE_B);
    m.addBox(side * 0.52, 3.22, 0.5, 0.3, 0.16, 0.36, CRYPT, STONE);
    m.addBox(side * 0.52, 0.16, 0.5, 0.3, 0.22, 0.34, CRYPT, SHADE);
  }
}

function courses(m, shift) {
  const bands = [
    [0.28, 0.46],
    [0.86, 0.42],
    [2.72, 0.34],
  ];
  bands.forEach((band, i) => {
    const span = 0.62;
    let x = -span / 2 + (shift % 2) * 0.08;
    const widths = i % 2 ? [0.28, 0.22] : [0.22, 0.3];
    for (const w of widths) {
      m.addBox(x + w / 2, band[0] + band[1] / 2, 0.5, w - 0.04, band[1] * 0.86, 0.08, CRYPT, i % 2 ? STONE : SHADE);
      x += w;
    }
  });
}

function arch(m, glass) {
  m.addBox(0, 1.55, 0.18, 0.52, 2.15, 0.16, ROCK, SHADE);
  m.addBox(-0.32, 1.45, 0.46, 0.12, 2.15, 0.16, CRYPT, STONE);
  m.addBox(0.32, 1.45, 0.46, 0.12, 2.15, 0.16, CRYPT, STONE);
  m.addOrientedBox(-0.14, 2.62, 0.46, 0.46, 0.12, 0.16, 0, 0, 0.62, CRYPT, STONE);
  m.addOrientedBox(0.14, 2.62, 0.46, 0.46, 0.12, 0.16, 0, 0, -0.62, CRYPT, STONE_B);
  m.addBox(0, 2.92, 0.48, 0.16, 0.14, 0.18, CRYPT, STONE);
  if (!glass) {
    m.addBox(0, 1.35, 0.28, 0.36, 1.15, 0.08, ROCK, CAP);
    m.addBox(-0.08, 1.9, 0.34, 0.08, 0.55, 0.06, ROCK, SHADE);
    return;
  }
  const panes = [
    [-0.14, 1.2, 0.22, 0.62, CRIMSON],
    [0.12, 1.15, 0.2, 0.5, AMBER],
    [-0.1, 1.85, 0.24, 0.55, COBALT],
    [0.02, 2.28, 0.18, 0.36, AMBER],
  ];
  panes.forEach((pane, i) => {
    if (i === 1) return;
    m.addBox(pane[0], pane[1], 0.34, pane[2], pane[3], 0.05, CLOTH, pane[4], 1);
  });
  m.addBox(0, 1.55, 0.34, 0.03, 1.7, 0.03, IRON, LEAD);
  m.addBox(0, 1.15, 0.34, 0.4, 0.03, 0.03, IRON, LEAD);
  m.addBox(0, 1.85, 0.34, 0.34, 0.03, 0.03, IRON, LEAD);
  m.addBox(0.14, 1.4, 0.36, 0.08, 0.18, 0.02, ROCK, SHADE);
}

function face(shift, glass) {
  const m = mesh();
  shell(m, shift ? STONE_B : STONE);
  pilasters(m);
  courses(m, shift);
  arch(m, glass);
  if (!glass && shift) {
    m.addBox(0.18, 0.7, 0.52, 0.22, 0.08, 0.06, ROCK, SHADE);
    m.addBox(-0.2, 2.1, 0.52, 0.16, 0.06, 0.05, ROCK, CAP);
  }
  return m;
}

function corner() {
  const m = mesh();
  m.addBox(0, H / 2, 0, HALF * 2, H, HALF * 2, CRYPT, STONE);
  m.addBox(0, H - 0.1, 0, HALF * 2 - 0.08, 0.14, HALF * 2 - 0.08, CRYPT, STONE_B);
  for (const side of [1, -1]) {
    m.addBox(side * 0.18, 1.7, HALF - 0.08, 0.22, 2.9, 0.16, CRYPT, STONE_B);
    m.addBox(HALF - 0.08, 1.55, side * 0.16, 0.16, 2.6, 0.22, CRYPT, SHADE);
  }
  m.addBox(0.28, 3.28, 0.28, 0.36, 0.18, 0.36, CRYPT, STONE);
  return m;
}

function cap(tiles, tint) {
  const m = mesh();
  const span = (tiles * 32) / 21;
  m.addBox(0, H / 2, 0, span, H, span, ROCK, tint);
  m.addBox(0, H - 0.04, 0, span * 0.96, 0.08, span * 0.96, ROCK, CAP_B);
  return m;
}

function pew(broken) {
  const m = mesh();
  const tilt = broken ? -0.42 : 0.22;
  m.addOrientedBox(0, 0.42, 0, 1.15, 0.1, 0.36, tilt, 0.08, 0.04, TIMBER, WOOD);
  m.addOrientedBox(-0.48, 0.28, 0.02, 0.08, 0.42, 0.08, tilt, 0, 0, TIMBER, WOOD_D);
  m.addOrientedBox(0.42, 0.22, -0.04, 0.08, 0.28, 0.08, tilt + 0.4, 0, 0.2, TIMBER, WOOD_D);
  m.addOrientedBox(0.05, 0.62, -0.02, 1.05, 0.34, 0.06, tilt, 0.05, 0, TIMBER, broken ? WOOD_D : WOOD);
  m.addBox(0.62, 0.08, 0.16, 0.28, 0.06, 0.08, TIMBER, WOOD_D);
  m.addBox(-0.2, 0.06, 0.22, 0.16, 0.05, 0.06, TIMBER, SHADE);
  if (broken) m.addOrientedBox(0.34, 0.16, 0.2, 0.42, 0.05, 0.06, 0.3, 0.4, 0.8, TIMBER, WOOD);
  m.liftToGround();
  return m;
}

function altar() {
  const m = mesh();
  m.addBox(0, 0.28, 0, 1.15, 0.42, 0.62, CRYPT, STONE);
  m.addBox(0, 0.54, 0.02, 1.28, 0.12, 0.72, CRYPT, STONE_B);
  m.addOrientedBox(0.34, 0.62, 0.08, 0.46, 0.1, 0.38, 0.15, 0.2, 0.35, CRYPT, SHADE);
  m.addBox(-0.42, 0.16, 0.28, 0.22, 0.1, 0.16, ROCK, CAP);
  m.addBox(0.1, 0.08, 0.36, 0.16, 0.06, 0.12, ROCK, SHADE);
  m.addBox(0, 0.72, -0.06, 0.28, 0.34, 0.08, CRYPT, STONE);
  m.addBox(0.08, 0.95, -0.06, 0.1, 0.16, 0.06, CRYPT, SHADE);
  m.liftToGround();
  return m;
}

function candelabra() {
  const m = mesh();
  m.addBox(0, 0.06, 0, 0.36, 0.08, 0.36, IRON, IRON_D);
  m.addBox(0, 0.72, 0, 0.06, 1.28, 0.06, IRON, IRON_C);
  for (const side of [-1, 0, 1]) {
    const x = side * 0.16;
    m.addBox(x, 1.28, 0, Math.abs(side) ? 0.18 : 0.06, 0.04, 0.04, IRON, IRON_C);
    m.addBox(x, 1.4, 0, 0.04, 0.16, 0.04, IRON, IRON_D);
    m.addBox(x, 1.52, 0, 0.05, 0.08, 0.05, CLOTH, AMBER, 1);
  }
  return m;
}

function cage() {
  const m = mesh();
  m.addBox(0, 4.55, 0, 2.4, 0.14, 0.16, TIMBER, WOOD_D);
  m.addBox(-0.62, 4.48, 0, 0.12, 0.24, 0.2, TIMBER, WOOD);
  m.addBox(0.62, 4.48, 0, 0.12, 0.24, 0.2, TIMBER, WOOD);
  for (const x of [-0.42, 0.42]) {
    m.addBox(x, 3.7, 0, 0.045, 1.55, 0.045, IRON, IRON_D);
  }
  const y0 = 2.35;
  const y1 = 3.85;
  m.addBox(0, y0, 0, 1.35, 0.08, 1.15, IRON, IRON_D);
  m.addBox(0, y1, 0, 1.35, 0.08, 1.15, IRON, IRON_C);
  for (const x of [-0.58, -0.2, 0.2, 0.58]) {
    m.addBox(x, (y0 + y1) / 2, 0.52, 0.05, y1 - y0, 0.05, IRON, IRON_C);
    m.addBox(x, (y0 + y1) / 2, -0.52, 0.05, y1 - y0, 0.05, IRON, IRON_D);
  }
  for (const z of [-0.48, 0, 0.48]) {
    m.addBox(0.62, (y0 + y1) / 2, z, 0.05, y1 - y0, 0.05, IRON, IRON_C);
    m.addBox(-0.62, (y0 + y1) / 2, z, 0.05, y1 - y0, 0.05, IRON, IRON_D);
  }
  m.addBox(0, y0 + 0.55, 0.52, 1.2, 0.04, 0.04, IRON, IRON_D);
  m.addBox(0, y0 + 1.05, -0.52, 1.2, 0.04, 0.04, IRON, IRON_C);
  m.addBox(0, y0 + 0.7, 0, 0.7, 0.85, 0.5, ROCK, SHADE);
  return m;
}

function noose() {
  const m = mesh();
  m.addBox(0, 4.55, -0.15, 0.12, 0.1, 0.7, TIMBER, WOOD_D);
  m.addBox(0, 3.55, 0.12, 0.035, 1.9, 0.035, CLOTH, WOOD);
  m.addBox(0, 2.55, 0.12, 0.16, 0.035, 0.16, CLOTH, WOOD_D);
  m.addBox(0.1, 2.42, 0.12, 0.035, 0.28, 0.035, CLOTH, WOOD);
  m.addBox(-0.1, 2.42, 0.12, 0.035, 0.28, 0.035, CLOTH, WOOD_D);
  m.addBox(0, 2.28, 0.12, 0.2, 0.035, 0.035, CLOTH, SHADE);
  return m;
}

function urn() {
  const m = mesh();
  m.addBox(0, 0.16, 0, 0.42, 0.28, 0.42, CRYPT, STONE);
  m.addBox(0, 0.34, 0, 0.5, 0.08, 0.5, CRYPT, STONE_B);
  m.addBox(0, 0.62, 0, 0.28, 0.42, 0.28, CRYPT, SHADE);
  m.addBox(0, 0.88, 0, 0.34, 0.12, 0.34, CRYPT, STONE);
  m.addBox(0.16, 0.08, 0.22, 0.12, 0.08, 0.1, ROCK, CAP);
  return m;
}

function debris() {
  const m = mesh();
  m.addOrientedBox(-0.1, 0.1, 0, 0.42, 0.14, 0.28, 0.1, 0.3, 0.2, CRYPT, STONE);
  m.addOrientedBox(0.22, 0.08, 0.12, 0.26, 0.1, 0.18, 0.4, 0.2, -0.3, ROCK, SHADE);
  m.addBox(-0.22, 0.05, 0.16, 0.14, 0.06, 0.12, CRYPT, STONE_B);
  m.liftToGround();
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
  const { positions, normals, uvs, colors, indexSets } = built;
  const indices = indexSets[0].concat(indexSets[1]);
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
  const primitives = [
    {
      attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, COLOR_0: 3 },
      indices: 4,
      material: 0,
    },
  ];
  const accessors = [
    { bufferView: 0, componentType: 5126, count: vertCount, type: "VEC3", min: box.min, max: box.max },
    { bufferView: 1, componentType: 5126, count: vertCount, type: "VEC3" },
    { bufferView: 2, componentType: 5126, count: vertCount, type: "VEC2" },
    { bufferView: 3, componentType: 5121, count: vertCount, type: "VEC4", normalized: true },
    { bufferView: 4, componentType: 5123, count: indexSets[0].length, type: "SCALAR" },
  ];
  if (indexSets[1].length) {
    primitives.push({
      attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, COLOR_0: 3 },
      indices: 5,
      material: 1,
    });
    accessors.push({
      bufferView: 4,
      byteOffset: indexSets[0].length * 2,
      componentType: 5123,
      count: indexSets[1].length,
      type: "SCALAR",
    });
  }
  const materials = [
    {
      name: "kit_atlas",
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorTexture: { index: 0 },
        metallicFactor: 0,
        roughnessFactor: 0.92,
      },
    },
  ];
  if (indexSets[1].length) {
    materials.push({
      name: "chapel_glass",
      doubleSided: true,
      emissiveFactor: [0.55, 0.32, 0.24],
      pbrMetallicRoughness: {
        baseColorTexture: { index: 0 },
        metallicFactor: 0,
        roughnessFactor: 0.72,
      },
    });
  }
  const json = {
    asset: { version: "2.0", generator: "grimhaven-chapel" },
    scene: 0,
    scenes: [{ name: "Scene", nodes: [0] }],
    nodes: [{ name, mesh: 0 }],
    meshes: [{ name, primitives }],
    materials,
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
  ["chapel_face", face(0, false)],
  ["chapel_face_b", face(1, false)],
  ["chapel_face_glass", face(2, true)],
  ["chapel_corner", corner()],
  ["chapel_cap", cap(4, CAP)],
  ["chapel_cap_b", cap(2, CAP_B)],
  ["chapel_cap_c", cap(1, CAP)],
  ["chapel_pew", pew(false)],
  ["chapel_pew_b", pew(true)],
  ["chapel_altar", altar()],
  ["chapel_candelabra", candelabra()],
  ["chapel_cage", cage()],
  ["chapel_noose", noose()],
  ["chapel_urn", urn()],
  ["chapel_debris", debris()],
];

fs.mkdirSync(outDir, { recursive: true });
for (const [name, built] of pieces) {
  const packed = glb(name, built);
  fs.writeFileSync(path.join(outDir, `${name}.glb`), packed.file);
  const b = packed.box;
  console.log(
    `${name}.glb verts ${packed.verts} bytes ${packed.file.length} x ${b.min[0].toFixed(3)}..${b.max[0].toFixed(3)} y ${b.min[1].toFixed(3)}..${b.max[1].toFixed(3)} z ${b.min[2].toFixed(3)}..${b.max[2].toFixed(3)}`,
  );
}
