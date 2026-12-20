// Compact crypt props that share kit_atlas.jpg with the rest of the Act 1 kit.
// Bone niche, iron floor grate, and an iron brazier. Y-up, origin at the base centre.
// Run: node tools/art/crypt_props.mjs

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const outDir = path.join(root, "client", "models", "env");

const CRYPT = 7;
const TURF = 8;
const IRON = 11;
const BRASS = 12;
const CANVAS = 14;

function hash(n) {
  const x = Math.imul(n | 0, 374761393) >>> 0;
  return (x ^ (x >>> 13)) / 4294967295;
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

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
    const lift = ny > 0.55 ? 1.12 : ny < -0.45 ? 0.62 : 0.92;
    const col = rgb.map((v) => clampByte(v * lift));
    for (let i = 0; i < 4; i++) {
      positions.push(quad[i][0], quad[i][1], quad[i][2]);
      normals.push(normal[0], normal[1], normal[2]);
      const uv = cellUV(cell, i === 1 || i === 2 ? 0.88 : 0.12, i >= 2 ? 0.86 : 0.14);
      uvs.push(uv[0], uv[1]);
      colors.push(col[0], col[1], col[2], 255);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  function addBox(cx, cy, cz, sx, sy, sz, yaw, cell, rgb, wobble = 0, seed = 1) {
    const hx = sx / 2;
    const hy = sy / 2;
    const hz = sz / 2;
    const rot = (x, y, z) => {
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      return [c * x + s * z, y, -s * x + c * z];
    };
    const corner = (x, y, z, n) => {
      const j = wobble * (hash(seed + n) - 0.5);
      const p = rot(x + j, y, z + wobble * (hash(seed + n + 9) - 0.5));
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
      const p = rot(x, y, z);
      const len = Math.hypot(p[0], p[1], p[2]) || 1;
      return [p[0] / len, p[1] / len, p[2] / len];
    };
    addFace([c[3], c[7], c[6], c[2]], nrm(0, 1, 0), cell, rgb);
    addFace([c[0], c[1], c[5], c[4]], nrm(0, -1, 0), cell, rgb);
    addFace([c[1], c[2], c[6], c[5]], nrm(1, 0, 0), cell, rgb);
    addFace([c[4], c[7], c[3], c[0]], nrm(-1, 0, 0), cell, rgb);
    addFace([c[4], c[5], c[6], c[7]], nrm(0, 0, 1), cell, rgb);
    addFace([c[0], c[3], c[2], c[1]], nrm(0, 0, -1), cell, rgb);
  }

  function addPrism(sides, y0, y1, r0, r1, cell, rgb, yaw = 0) {
    const ring = (y, r) => {
      const pts = [];
      for (let i = 0; i < sides; i++) {
        const a = yaw + (i / sides) * Math.PI * 2;
        pts.push([Math.cos(a) * r, y, Math.sin(a) * r]);
      }
      return pts;
    };
    const a = ring(y0, r0);
    const b = ring(y1, r1);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const nx = Math.cos(yaw + ((i + 0.5) / sides) * Math.PI * 2);
      const nz = Math.sin(yaw + ((i + 0.5) / sides) * Math.PI * 2);
      addFace([a[i], a[j], b[j], b[i]], [nx, (r0 - r1) * 0.15, nz], cell, rgb);
    }
    const top = [];
    for (let i = 0; i < sides; i++) top.push(b[i]);
    // fan the cap from the centre
    const centre = [0, y1, 0];
    const base = positions.length / 3;
    positions.push(centre[0], centre[1], centre[2]);
    normals.push(0, 1, 0);
    const uv = cellUV(cell, 0.5, 0.5);
    uvs.push(uv[0], uv[1]);
    const col = rgb.map((v) => clampByte(v * 1.12));
    colors.push(col[0], col[1], col[2], 255);
    for (let i = 0; i < sides; i++) {
      positions.push(b[i][0], b[i][1], b[i][2]);
      normals.push(0, 1, 0);
      const around = cellUV(cell, 0.5 + 0.3 * Math.cos((i / sides) * Math.PI * 2), 0.5 + 0.3 * Math.sin((i / sides) * Math.PI * 2));
      uvs.push(around[0], around[1]);
      colors.push(col[0], col[1], col[2], 255);
    }
    for (let i = 0; i < sides; i++) {
      indices.push(base, base + 1 + ((i + 1) % sides), base + 1 + i);
    }
  }

  return { positions, normals, uvs, colors, indices, addBox, addPrism };
}

function boneNiche() {
  const m = mesh();
  const stone = [168, 156, 184];
  const shade = [132, 122, 150];
  const bone = [214, 204, 186];
  const moss = [92, 112, 74];
  m.addBox(0, 1.15, -0.22, 1.62, 2.3, 0.34, 0, CRYPT, stone, 0.03, 3);
  m.addBox(-0.72, 1.05, 0.02, 0.28, 2.05, 0.42, 0.04, CRYPT, shade, 0.02, 5);
  m.addBox(0.72, 1.05, 0.02, 0.28, 2.05, 0.42, -0.03, CRYPT, shade, 0.02, 6);
  m.addBox(0, 2.15, 0.02, 1.35, 0.28, 0.46, 0, CRYPT, stone, 0.02, 7);
  m.addBox(0, 0.72, 0.08, 1.15, 0.12, 0.36, 0, CRYPT, shade, 0.015, 8);
  m.addBox(0, 0.16, 0.02, 1.7, 0.28, 0.55, 0, TURF, moss, 0.04, 9);
  const skulls = [
    [-0.38, 0.98, 0.16],
    [0.05, 1.08, 0.2],
    [0.4, 0.92, 0.14],
  ];
  skulls.forEach((p, i) => {
    m.addBox(p[0], p[1], p[2], 0.28, 0.32, 0.26, (i - 1) * 0.2, CRYPT, bone, 0.02, 20 + i);
    m.addBox(p[0], p[1] - 0.16, p[2] + 0.02, 0.16, 0.1, 0.14, 0, CRYPT, [186, 176, 160], 0.01, 30 + i);
  });
  m.addBox(-0.22, 0.48, 0.18, 0.46, 0.07, 0.08, 0.5, CRYPT, bone, 0.01, 40);
  m.addBox(0.18, 0.46, 0.16, 0.42, 0.07, 0.08, -0.6, CRYPT, bone, 0.01, 41);
  return m;
}

function ironGrate() {
  const m = mesh();
  const iron = [42, 40, 38];
  const rust = [58, 46, 38];
  const pit = [18, 16, 16];
  m.addBox(0, 0.012, 0, 1.62, 0.02, 1.12, 0.01, CRYPT, pit, 0.002, 1);
  m.addBox(0, 0.028, 0, 1.55, 0.03, 1.05, 0.02, IRON, iron, 0.003, 2);
  for (let i = 0; i < 5; i++) {
    const z = -0.38 + i * 0.19;
    m.addBox(0, 0.05, z, 1.4, 0.028, 0.045, 0, IRON, i % 2 ? rust : iron, 0.002, 10 + i);
  }
  for (let i = 0; i < 6; i++) {
    const x = -0.55 + i * 0.22;
    m.addBox(x, 0.058, 0, 0.04, 0.028, 0.95, 0, IRON, iron, 0.002, 20 + i);
  }
  return m;
}

function cryptBrazier() {
  const m = mesh();
  const iron = [70, 72, 80];
  const brass = [196, 150, 78];
  const coal = [48, 32, 28];
  const flame = [255, 150, 64];
  const core = [255, 214, 140];
  m.addBox(0, 0.08, 0, 0.55, 0.1, 0.55, 0.2, IRON, iron, 0.02, 1);
  for (const [x, z] of [
    [-0.22, -0.22],
    [0.22, -0.22],
    [0.22, 0.22],
    [-0.22, 0.22],
  ]) {
    m.addBox(x * 0.7, 0.28, z * 0.7, 0.06, 0.42, 0.06, 0.1, IRON, iron, 0.01, x * 10 + z);
  }
  m.addPrism(8, 0.46, 0.62, 0.28, 0.34, IRON, iron, 0.2);
  m.addPrism(8, 0.62, 0.78, 0.36, 0.3, BRASS, brass, 0.15);
  m.addBox(0, 0.7, 0, 0.28, 0.08, 0.28, 0.4, IRON, coal, 0.02, 4);
  m.addPrism(6, 0.78, 1.35, 0.16, 0.02, CANVAS, flame, 0.3);
  m.addPrism(5, 0.84, 1.15, 0.08, 0.015, CANVAS, core, 0.8);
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
    asset: { version: "2.0", generator: "grimhaven-crypt-props" },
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
          roughnessFactor: 0.9,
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
  ["bone_niche", boneNiche()],
  ["iron_grate", ironGrate()],
];

for (const [name, built] of pieces) {
  const packed = glb(name, built);
  const file = path.join(outDir, `${name}.glb`);
  fs.writeFileSync(file, packed.file);
  const b = packed.box;
  console.log(
    `${name}.glb  verts ${packed.verts}  bytes ${packed.file.length}  ` +
      `x ${b.min[0].toFixed(3)}..${b.max[0].toFixed(3)}  y ${b.min[1].toFixed(3)}..${b.max[1].toFixed(3)}  z ${b.min[2].toFixed(3)}..${b.max[2].toFixed(3)}`,
  );
}
