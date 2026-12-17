// Builds the painted knight (the Warrior fallback), Bram, the grave rat,
// and the ground textures. Original geometry for this game, CC0.
// Run from the repo root: node tools/build-painted.mjs

import fs from "node:fs";
import path from "node:path";
import { deflateSync, crc32 } from "node:zlib";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const modelDir = path.join(root, "client/models");
const texDir = path.join(root, "client/textures");
fs.mkdirSync(modelDir, { recursive: true });
fs.mkdirSync(texDir, { recursive: true });

function png(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 4 + 1);
    raw[row] = 0;
    rgba.copy(raw, row + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc32(body) >>> 0, 0);
    return Buffer.concat([len, body, sum]);
  };
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function canvas(size, paint) {
  const data = Buffer.alloc(size * size * 4);
  const set = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    const s = a / 255;
    data[i] = data[i] * (1 - s) + r * s;
    data[i + 1] = data[i + 1] * (1 - s) + g * s;
    data[i + 2] = data[i + 2] * (1 - s) + b * s;
    data[i + 3] = 255;
  };
  const fill = (r, g, b) => {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  };
  const disc = (cx, cy, rx, ry, r, g, b, a = 255) => {
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(size - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(size - 1, Math.ceil(cy + ry));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const u = (x - cx) / rx;
        const v = (y - cy) / ry;
        const d = u * u + v * v;
        if (d <= 1) set(x, y, r, g, b, a * (1 - Math.max(0, d - 0.65) / 0.35));
      }
    }
  };
  paint({ fill, set, disc, size });
  return png(size, size, data);
}

function hash(n) {
  let x = Math.imul(n, 374761393) + 1;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return (x >>> 0) / 4294967296;
}

const textures = {
  steel: canvas(128, ({ fill, disc, size }) => {
    fill(118, 128, 138);
    for (let i = 0; i < 18; i++) {
      const x = hash(i * 3) * size;
      const y = hash(i * 3 + 1) * size;
      const rad = 10 + hash(i * 3 + 2) * 22;
      const lift = hash(i * 7) > 0.5 ? 28 : -18;
      disc(x, y, rad, rad * 0.7, 118 + lift, 128 + lift, 140 + lift, 90);
    }
    disc(size * 0.35, size * 0.28, 40, 26, 196, 206, 214, 70);
  }),
  gold: canvas(64, ({ fill, disc, size }) => {
    fill(196, 148, 64);
    disc(size * 0.4, size * 0.3, 24, 16, 240, 210, 130, 120);
    disc(size * 0.7, size * 0.75, 18, 12, 140, 90, 30, 80);
  }),
  cloth: canvas(128, ({ fill, disc, size }) => {
    fill(36, 62, 112);
    for (let i = 0; i < 6; i++) {
      disc(size * (0.15 + i * 0.14), size * 0.55, 10, size * 0.42, 22, 40, 78, 140);
    }
    disc(size * 0.5, size * 0.18, 40, 16, 78, 112, 168, 90);
  }),
  skin: canvas(64, ({ fill, disc, size }) => {
    fill(214, 156, 118);
    disc(size * 0.5, size * 0.35, 20, 14, 236, 186, 150, 100);
    disc(size * 0.5, size * 0.8, 22, 10, 176, 110, 86, 70);
  }),
  hair: canvas(64, ({ fill, disc, size }) => {
    fill(36, 44, 58);
    disc(size * 0.3, size * 0.25, 16, 10, 186, 192, 198, 140);
    disc(size * 0.7, size * 0.4, 14, 18, 70, 82, 104, 100);
  }),
  leather: canvas(64, ({ fill, disc, size }) => {
    fill(92, 62, 40);
    disc(size * 0.4, size * 0.3, 20, 12, 140, 96, 62, 90);
    disc(size * 0.6, size * 0.7, 16, 10, 60, 38, 24, 80);
  }),
  tunic: canvas(64, ({ fill, disc, size }) => {
    fill(112, 78, 52);
    disc(size * 0.45, size * 0.3, 22, 14, 156, 116, 78, 100);
    disc(size * 0.5, size * 0.75, 18, 12, 74, 48, 32, 90);
  }),
  apron: canvas(64, ({ fill, disc, size }) => {
    fill(86, 96, 78);
    disc(size * 0.5, size * 0.25, 20, 12, 140, 148, 120, 90);
  }),
  eye: canvas(16, ({ fill }) => fill(120, 196, 198)),
  rat: canvas(64, ({ fill, disc, size }) => {
    fill(92, 78, 64);
    disc(size * 0.4, size * 0.35, 18, 12, 140, 120, 100, 110);
    disc(size * 0.7, size * 0.6, 12, 10, 60, 48, 40, 90);
  }),
  hound: canvas(64, ({ fill, disc, size }) => {
    fill(92, 64, 42);
    disc(size * 0.35, size * 0.3, 20, 14, 150, 104, 70, 100);
    disc(size * 0.65, size * 0.7, 16, 10, 54, 34, 24, 90);
  }),
  cobble: canvas(256, ({ fill, set }) => {
    fill(78, 72, 64);
    const stones = 9;
    for (let i = 0; i < stones; i++) {
      const cx = 28 + (i % 3) * 84 + (hash(i) - 0.5) * 16;
      const cy = 30 + Math.floor(i / 3) * 84 + (hash(i + 3) - 0.5) * 14;
      const tone = 118 + Math.floor(hash(i + 8) * 42);
      const warm = Math.floor(hash(i + 2) * 22);
      const rad = 30 + hash(i + 5) * 10;
      for (let y = Math.floor(cy - rad); y <= cy + rad; y++) {
        for (let x = Math.floor(cx - rad * 1.15); x <= cx + rad * 1.15; x++) {
          const u = (x - cx) / (rad * 1.15);
          const v = (y - cy) / rad;
          const wobble = 0.08 * Math.sin(u * 6 + i) + 0.06 * Math.cos(v * 5 + i);
          if (u * u + v * v > 1 + wobble) continue;
          const edge = Math.min(1, (1 - Math.hypot(u, v)) * 3);
          const light = 0.82 + (1 - y / 256) * 0.28 + edge * 0.08;
          set(x, y, Math.min(255, (tone + warm) * light), Math.min(255, (tone - 4) * light), Math.min(255, (tone - 16) * light), 255);
        }
      }
    }
  }),
  grass: canvas(256, ({ fill, disc }) => {
    fill(86, 104, 68);
    disc(70, 80, 90, 50, 112, 132, 78, 160);
    disc(180, 60, 80, 46, 64, 88, 52, 140);
    disc(120, 170, 100, 54, 98, 118, 62, 150);
    disc(200, 190, 70, 40, 54, 74, 44, 130);
    disc(40, 200, 60, 36, 120, 138, 80, 100);
  }),
  dirt: canvas(256, ({ fill, disc }) => {
    fill(122, 96, 64);
    for (let i = 0; i < 8; i++) {
      disc(20 + i * 30, 40 + hash(i) * 160, 18, 70, 96 + hash(i + 2) * 20, 74, 46, 80);
    }
    disc(128, 80, 60, 30, 156, 124, 82, 70);
  }),
  mud: canvas(256, ({ fill, disc }) => {
    fill(86, 70, 52);
    disc(90, 100, 50, 30, 110, 88, 64, 80);
    disc(170, 160, 40, 24, 62, 48, 36, 90);
  }),
  crypt: canvas(256, ({ fill, disc }) => {
    fill(58, 52, 64);
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 4; col++) {
        const cx = 34 + col * 60 + (row % 2) * 20;
        const cy = 24 + row * 40;
        disc(cx, cy, 26, 14, 78 + (row % 2) * 8, 70, 84, 210);
        disc(cx - 4, cy - 3, 10, 5, 110, 102, 120, 60);
      }
    }
  }),
  wood: canvas(128, ({ fill, disc, size }) => {
    fill(112, 78, 46);
    for (let i = 0; i < 5; i++) {
      disc(size * 0.5, 16 + i * 24, size * 0.48, 8, 86 + i * 4, 58, 34, 100);
    }
    disc(size * 0.3, size * 0.2, 20, 10, 160, 120, 74, 70);
  }),
  moss: canvas(128, ({ fill, disc, size }) => {
    fill(70, 86, 58);
    disc(size * 0.4, size * 0.4, 30, 20, 96, 114, 74, 100);
    disc(size * 0.7, size * 0.7, 24, 16, 48, 62, 40, 90);
  }),
};

const groundTextures = ["cobble", "grass", "dirt", "mud", "crypt", "wood", "moss"];
for (const name of groundTextures) {
  fs.writeFileSync(path.join(texDir, `${name}.png`), textures[name]);
}

function glbWriter() {
  const bins = [];
  let byteLength = 0;
  const views = [];
  const accessors = [];
  const align = (n) => {
    while (byteLength % n) {
      bins.push(Buffer.alloc(1));
      byteLength += 1;
    }
  };
  const push = (buf, target) => {
    align(4);
    const offset = byteLength;
    bins.push(buf);
    byteLength += buf.length;
    views.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, target });
    return views.length - 1;
  };
  const f32 = (arr) => Buffer.from(new Float32Array(arr).buffer);
  const u16 = (arr) => Buffer.from(new Uint16Array(arr).buffer);
  const addVec = (arr, type, min, max) => {
    const view = push(f32(arr), undefined);
    const count = arr.length / (type === "VEC3" ? 3 : type === "VEC4" ? 4 : type === "VEC2" ? 2 : 1);
    const acc = { bufferView: view, componentType: 5126, count, type };
    if (min) acc.min = min;
    if (max) acc.max = max;
    accessors.push(acc);
    return accessors.length - 1;
  };
  const addIdx = (arr) => {
    const view = push(u16(arr), 34963);
    accessors.push({ bufferView: view, componentType: 5123, count: arr.length, type: "SCALAR" });
    return accessors.length - 1;
  };
  return { bins, views, accessors, addVec, addIdx, byteLength: () => byteLength, blob: () => Buffer.concat(bins) };
}

function bounds(arr, stride) {
  const min = Array(stride).fill(Infinity);
  const max = Array(stride).fill(-Infinity);
  for (let i = 0; i < arr.length; i += stride) {
    for (let k = 0; k < stride; k++) {
      min[k] = Math.min(min[k], arr[i + k]);
      max[k] = Math.max(max[k], arr[i + k]);
    }
  }
  return [min, max];
}

function add(a, b, s = 1) {
  return [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
}

function ellipsoid(rx, ry, rz, seg = 10) {
  const pos = [];
  const nrm = [];
  const uv = [];
  const col = [];
  const idx = [];
  const ring = seg + 1;
  for (let y = 0; y <= seg; y++) {
    const v = y / seg;
    const phi = v * Math.PI;
    for (let x = 0; x <= seg; x++) {
      const u = x / seg;
      const theta = u * Math.PI * 2;
      const nx = Math.sin(phi) * Math.cos(theta);
      const ny = Math.cos(phi);
      const nz = Math.sin(phi) * Math.sin(theta);
      pos.push(nx * rx, ny * ry, nz * rz);
      const len = Math.hypot(nx / rx, ny / ry, nz / rz) || 1;
      nrm.push(nx / rx / len, ny / ry / len, nz / rz / len);
      uv.push(u, v);
      const lift = 0.76 + ny * 0.24 + Math.max(0, nz) * 0.08;
      col.push(lift, lift, lift, 1);
    }
  }
  for (let y = 0; y < seg; y++) {
    for (let x = 0; x < seg; x++) {
      const a = y * ring + x;
      idx.push(a, a + 1, a + ring + 1, a, a + ring + 1, a + ring);
    }
  }
  return { pos, nrm, uv, col, idx };
}

function boxMesh(w, h, d) {
  const faces = [
    { n: [0, 1, 0], c: [0, h / 2, 0], r: [w, 0, 0], u: [0, 0, d] },
    { n: [0, -1, 0], c: [0, -h / 2, 0], r: [w, 0, 0], u: [0, 0, -d] },
    { n: [0, 0, 1], c: [0, 0, d / 2], r: [w, 0, 0], u: [0, h, 0] },
    { n: [0, 0, -1], c: [0, 0, -d / 2], r: [-w, 0, 0], u: [0, h, 0] },
    { n: [1, 0, 0], c: [w / 2, 0, 0], r: [0, 0, -d], u: [0, h, 0] },
    { n: [-1, 0, 0], c: [-w / 2, 0, 0], r: [0, 0, d], u: [0, h, 0] },
  ];
  const pos = [];
  const nrm = [];
  const uv = [];
  const col = [];
  const idx = [];
  for (const face of faces) {
    const base = pos.length / 3;
    const lift = 0.78 + face.n[1] * 0.2 + Math.max(0, face.n[2]) * 0.08;
    const corners = [
      add(add(face.c, face.r, -0.5), face.u, -0.5),
      add(add(face.c, face.r, 0.5), face.u, -0.5),
      add(add(face.c, face.r, 0.5), face.u, 0.5),
      add(add(face.c, face.r, -0.5), face.u, 0.5),
    ];
    const uvs = [[0, 1], [1, 1], [1, 0], [0, 0]];
    corners.forEach((p, i) => {
      pos.push(...p);
      nrm.push(...face.n);
      uv.push(...uvs[i]);
      col.push(lift, lift, lift, 1);
    });
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { pos, nrm, uv, col, idx };
}

function quatFromEuler(x, y, z) {
  const hx = x / 2;
  const hy = y / 2;
  const hz = z / 2;
  const cx = Math.cos(hx);
  const sx = Math.sin(hx);
  const cy = Math.cos(hy);
  const sy = Math.sin(hy);
  const cz = Math.cos(hz);
  const sz = Math.sin(hz);
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  ];
}

function writeGlb(file, bin, json) {
  const jsonBuf = Buffer.from(JSON.stringify(json));
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  const binPad = (4 - (bin.length % 4)) % 4;
  const jsonChunk = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);
  const binChunk = Buffer.concat([bin, Buffer.alloc(binPad)]);
  const total = 12 + 8 + jsonChunk.length + 8 + binChunk.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jsonChunk.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(binChunk.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(file, Buffer.concat([header, jh, jsonChunk, bh, binChunk]));
}

function buildCharacterClean(file, spec) {
  const bins = [];
  let cursor = 0;
  const views = [];
  const accessors = [];
  const align = (n) => {
    const pad = (n - (cursor % n)) % n;
    if (pad) {
      bins.push(Buffer.alloc(pad));
      cursor += pad;
    }
  };
  const push = (buf, extra) => {
    align(4);
    const offset = cursor;
    bins.push(buf);
    cursor += buf.length;
    const view = { buffer: 0, byteOffset: offset, byteLength: buf.length };
    if (extra) Object.assign(view, extra);
    views.push(view);
    return views.length - 1;
  };
  const accVec = (arr, type) => {
    const [min, max] = bounds(arr, type === "SCALAR" ? 1 : type === "VEC2" ? 2 : type === "VEC4" ? 4 : 3);
    const view = push(Buffer.from(new Float32Array(arr).buffer));
    accessors.push({ bufferView: view, componentType: 5126, count: arr.length / (type === "VEC2" ? 2 : type === "VEC4" ? 4 : type === "SCALAR" ? 1 : 3), type, min, max });
    return accessors.length - 1;
  };
  const accIdx = (arr) => {
    const view = push(Buffer.from(new Uint16Array(arr).buffer), { target: 34963 });
    accessors.push({ bufferView: view, componentType: 5123, count: arr.length, type: "SCALAR" });
    return accessors.length - 1;
  };

  const matNames = [...new Set(spec.parts.map((p) => p.mat))];
  const imageViews = matNames.map((name) => push(textures[name]));
  const nodes = [];
  const boneIndex = {};
  const addNode = (node) => {
    nodes.push(node);
    return nodes.length - 1;
  };

  for (const bone of spec.bones) {
    const node = { name: bone.name, translation: bone.pos };
    if (bone.rot) node.rotation = bone.rot;
    boneIndex[bone.name] = addNode(node);
  }
  for (const bone of spec.bones) {
    const kids = (bone.children || []).map((name) => boneIndex[name]);
    if (kids.length) nodes[boneIndex[bone.name]].children = kids;
  }

  const meshes = [];
  for (const part of spec.parts) {
    const geo = part.geo;
    const meshIndex = meshes.length;
    meshes.push({
      name: part.name,
      primitives: [{
        attributes: {
          POSITION: accVec(geo.pos, "VEC3"),
          NORMAL: accVec(geo.nrm, "VEC3"),
          TEXCOORD_0: accVec(geo.uv, "VEC2"),
          COLOR_0: accVec(geo.col, "VEC4"),
        },
        indices: accIdx(geo.idx),
        material: matNames.indexOf(part.mat),
      }],
    });
    const node = addNode({
      name: part.name,
      mesh: meshIndex,
      translation: part.pos || [0, 0, 0],
    });
    const parent = nodes[boneIndex[part.bone]];
    parent.children = parent.children || [];
    parent.children.push(node);
  }

  const materials = matNames.map((name, i) => ({
    name,
    pbrMetallicRoughness: {
      baseColorTexture: { index: i },
      metallicFactor: 0,
      roughnessFactor: name === "gold" || name === "steel" ? 0.72 : 0.86,
    },
    doubleSided: true,
  }));
  const gltfTextures = matNames.map((_, i) => ({ source: i }));
  const images = imageViews.map((view, i) => ({ bufferView: view, mimeType: "image/png", name: matNames[i] }));

  const anims = spec.clips.map((clip) => {
    const channels = [];
    const samplers = [];
    const times = clip.keys.map((k) => k.t);
    const timeAcc = accVec(times, "SCALAR");
    for (const track of clip.tracks) {
      const values = [];
      for (const key of clip.keys) {
        const q = track.sample(key.pose);
        values.push(q[0], q[1], q[2], q[3]);
      }
      const out = accVec(values, "VEC4");
      const sampler = samplers.length;
      samplers.push({ input: timeAcc, output: out, interpolation: "LINEAR" });
      channels.push({ sampler, target: { node: boneIndex[track.bone], path: "rotation" } });
    }
    return { name: clip.name, channels, samplers };
  });

  const json = {
    asset: { version: "2.0", generator: "grimhaven painted" },
    scene: 0,
    scenes: [{ nodes: [boneIndex.root] }],
    nodes,
    meshes,
    materials,
    textures: gltfTextures,
    images,
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: cursor }],
    animations: anims,
  };
  writeGlb(file, Buffer.concat(bins), json);
  console.log(path.basename(file), Math.round(fs.statSync(file).size / 1024), "KB");
}

function humanBones() {
  const P = (x, y, z) => [x, y, z];
  return [
    { name: "root", pos: P(0, 0, 0), children: ["pelvis"] },
    { name: "pelvis", pos: P(0, 0.96, 0), children: ["spine", "thigh_L", "thigh_R"] },
    { name: "spine", pos: P(0, 0.16, 0), children: ["chest"] },
    { name: "chest", pos: P(0, 0.18, 0), children: ["neck", "clav_L", "clav_R"] },
    { name: "neck", pos: P(0, 0.16, 0), children: ["head"] },
    { name: "head", pos: P(0, 0.1, 0), children: [] },
    { name: "clav_L", pos: P(0.16, 0.1, 0), children: ["upper_L"] },
    { name: "upper_L", pos: P(0.14, -0.02, 0), children: ["lower_L"] },
    { name: "lower_L", pos: P(0, -0.28, 0), children: ["hand_L"] },
    { name: "hand_L", pos: P(0, -0.26, 0), children: [] },
    { name: "clav_R", pos: P(-0.16, 0.1, 0), children: ["upper_R"] },
    { name: "upper_R", pos: P(-0.14, -0.02, 0), children: ["lower_R"] },
    { name: "lower_R", pos: P(0, -0.28, 0), children: ["hand_R"] },
    { name: "hand_R", pos: P(0, -0.26, 0), children: [] },
    { name: "thigh_L", pos: P(0.12, -0.04, 0), children: ["shin_L"] },
    { name: "shin_L", pos: P(0, -0.4, 0), children: ["foot_L"] },
    { name: "foot_L", pos: P(0, -0.38, 0.02), children: [] },
    { name: "thigh_R", pos: P(-0.12, -0.04, 0), children: ["shin_R"] },
    { name: "shin_R", pos: P(0, -0.4, 0), children: ["foot_R"] },
    { name: "foot_R", pos: P(0, -0.38, 0.02), children: [] },
  ];
}

function poseQuat(pose, bone, restX = 0) {
  const v = (pose && pose[bone]) || 0;
  return quatFromEuler(restX + v, 0, 0);
}

function locomotionClips(style) {
  const amp = style === "run" ? 0.85 : 0.55;
  const arm = style === "run" ? 0.7 : 0.4;
  const samples = style === "idle" ? 5 : 9;
  const dur = style === "run" ? 0.5 : style === "walk" ? 0.8 : 1.6;
  const keys = [];
  for (let i = 0; i < samples; i++) {
    const u = i / (samples - 1);
    const s = Math.sin(u * Math.PI * 2);
    const bendL = Math.max(0, -s);
    const bendR = Math.max(0, s);
    const pose = {};
    if (style === "idle") {
      pose.chest = Math.sin(u * Math.PI * 2) * 0.04;
      pose.upper_L = 0.15;
      pose.upper_R = 0.15;
      pose.lower_L = 0.35;
      pose.lower_R = 0.35;
    } else {
      pose.chest = style === "run" ? 0.18 : 0.06;
      pose.thigh_L = s * amp;
      pose.thigh_R = -s * amp;
      pose.shin_L = bendL * 0.9;
      pose.shin_R = bendR * 0.9;
      pose.upper_L = -s * arm + 0.15;
      pose.upper_R = s * arm + 0.15;
      pose.lower_L = 0.25 + bendL * 0.35;
      pose.lower_R = 0.25 + bendR * 0.35;
      pose.clav_L = s * 0.08;
      pose.clav_R = -s * 0.08;
    }
    keys.push({ t: u * dur, pose });
  }
  const bones = ["chest", "thigh_L", "thigh_R", "shin_L", "shin_R", "upper_L", "upper_R", "lower_L", "lower_R", "clav_L", "clav_R"];
  return {
    name: style === "idle" ? "Idle" : style === "walk" ? "Walk" : "Run",
    keys,
    tracks: bones.map((bone) => ({
      bone,
      sample: (pose) => poseQuat(pose, bone),
    })),
  };
}

function attackClip() {
  const keys = [0, 0.12, 0.28, 0.42, 0.62].map((t) => {
    const pose = {
      chest: t < 0.2 ? -0.15 : 0.25,
      upper_R: t < 0.2 ? -1.1 : t < 0.4 ? 0.9 : 0.2,
      lower_R: 0.3,
      upper_L: 0.2,
      lower_L: 0.4,
      thigh_L: 0.1,
      thigh_R: -0.05,
    };
    return { t, pose };
  });
  const bones = ["chest", "upper_R", "lower_R", "upper_L", "lower_L", "thigh_L", "thigh_R"];
  return {
    name: "Attack",
    keys,
    tracks: bones.map((bone) => ({ bone, sample: (pose) => poseQuat(pose, bone) })),
  };
}

function part(bone, name, w, h, d, mat, pos, round = false) {
  return { bone, name, mat, pos, geo: round ? ellipsoid(w / 2, h / 2, d / 2) : boxMesh(w, h, d) };
}

function knightParts() {
  const R = true;
  return [
    part("pelvis", "hips", 0.48, 0.26, 0.32, "steel", [0, -0.02, 0], R),
    part("pelvis", "tabard", 0.34, 0.7, 0.04, "cloth", [0, -0.36, 0.16]),
    part("spine", "belly", 0.44, 0.24, 0.3, "steel", [0, 0.02, 0], R),
    part("chest", "breast", 0.56, 0.4, 0.36, "steel", [0, 0.04, 0.02], R),
    part("chest", "plate", 0.4, 0.28, 0.06, "steel", [0, 0.02, 0.18]),
    part("chest", "gold_band", 0.46, 0.06, 0.08, "gold", [0, -0.1, 0.18]),
    part("chest", "gold_center", 0.08, 0.26, 0.05, "gold", [0, 0.02, 0.2]),
    part("clav_L", "pauldron_L", 0.46, 0.28, 0.42, "steel", [0.14, 0.08, 0], R),
    part("clav_L", "pauldron_gold_L", 0.5, 0.08, 0.46, "gold", [0.14, 0.18, 0], R),
    part("clav_R", "pauldron_R", 0.46, 0.28, 0.42, "steel", [-0.14, 0.08, 0], R),
    part("clav_R", "pauldron_gold_R", 0.5, 0.08, 0.46, "gold", [-0.14, 0.18, 0], R),
    part("neck", "neck", 0.16, 0.14, 0.16, "skin", [0, 0, 0], R),
    part("head", "skull", 0.4, 0.42, 0.38, "skin", [0, 0.1, 0], R),
    part("head", "hair", 0.44, 0.22, 0.4, "hair", [0, 0.28, -0.02], R),
    part("head", "hair_sweep", 0.36, 0.16, 0.2, "hair", [0.04, 0.3, 0.08], R),
    part("head", "brow", 0.22, 0.035, 0.06, "hair", [0, 0.15, 0.15]),
    part("head", "nose", 0.09, 0.12, 0.1, "skin", [0, 0.0, 0.2], R),
    part("head", "mustache", 0.26, 0.055, 0.1, "hair", [0, -0.1, 0.18], R),
    part("head", "beard", 0.34, 0.26, 0.22, "hair", [0, -0.2, 0.06], R),
    part("head", "ear_L", 0.08, 0.12, 0.06, "skin", [0.2, 0.04, 0], R),
    part("head", "ear_R", 0.08, 0.12, 0.06, "skin", [-0.2, 0.04, 0], R),
    part("head", "eye_L", 0.08, 0.05, 0.04, "eye", [0.08, 0.07, 0.2], R),
    part("head", "eye_R", 0.08, 0.05, 0.04, "eye", [-0.08, 0.07, 0.2], R),
    part("upper_L", "arm_L", 0.18, 0.32, 0.18, "steel", [0, -0.12, 0], R),
    part("lower_L", "bracer_L", 0.16, 0.28, 0.16, "steel", [0, -0.1, 0], R),
    part("lower_L", "gold_bracer_L", 0.18, 0.05, 0.18, "gold", [0, -0.02, 0], R),
    part("hand_L", "fist_L", 0.18, 0.14, 0.16, "steel", [0, -0.06, 0.02], R),
    part("upper_R", "arm_R", 0.18, 0.32, 0.18, "steel", [0, -0.12, 0], R),
    part("lower_R", "bracer_R", 0.16, 0.28, 0.16, "steel", [0, -0.1, 0], R),
    part("lower_R", "gold_bracer_R", 0.18, 0.05, 0.18, "gold", [0, -0.02, 0], R),
    part("hand_R", "fist_R", 0.18, 0.14, 0.16, "steel", [0, -0.06, 0.02], R),
    part("hand_R", "grip", 0.055, 0.14, 0.055, "leather", [0, -0.08, 0.06], R),
    part("hand_R", "guard", 0.26, 0.045, 0.07, "gold", [0, -0.16, 0.06]),
    part("hand_R", "blade", 0.07, 0.7, 0.028, "steel", [0, -0.52, 0.06]),
    part("thigh_L", "thigh_L", 0.22, 0.4, 0.22, "steel", [0, -0.16, 0], R),
    part("shin_L", "greave_L", 0.18, 0.36, 0.2, "steel", [0, -0.14, 0.02], R),
    part("foot_L", "boot_L", 0.18, 0.12, 0.3, "leather", [0, 0.02, 0.06], R),
    part("thigh_R", "thigh_R", 0.22, 0.4, 0.22, "steel", [0, -0.16, 0], R),
    part("shin_R", "greave_R", 0.18, 0.36, 0.2, "steel", [0, -0.14, 0.02], R),
    part("foot_R", "boot_R", 0.18, 0.12, 0.3, "leather", [0, 0.02, 0.06], R),
  ];
}

function bramParts() {
  return [
    part("pelvis", "hips", 0.44, 0.24, 0.3, "tunic", [0, 0, 0], true),
    part("spine", "belly", 0.5, 0.28, 0.36, "tunic", [0, 0.02, 0.02], true),
    part("chest", "chest", 0.52, 0.34, 0.34, "tunic", [0, 0.02, 0], true),
    part("chest", "apron", 0.28, 0.7, 0.03, "apron", [0, -0.2, 0.18]),
    part("neck", "neck", 0.14, 0.1, 0.14, "skin", [0, 0, 0]),
    part("head", "skull", 0.36, 0.38, 0.34, "skin", [0, 0.08, 0], true),
    part("head", "hair", 0.34, 0.12, 0.32, "apron", [0, 0.22, -0.02]),
    part("head", "beard", 0.28, 0.24, 0.16, "apron", [0, -0.16, 0.06]),
    part("head", "brow", 0.26, 0.05, 0.08, "hair", [0, 0.1, 0.14]),
    part("head", "nose", 0.08, 0.09, 0.09, "skin", [0, 0, 0.16]),
    part("head", "eye_L", 0.06, 0.04, 0.03, "eye", [0.07, 0.05, 0.15]),
    part("head", "eye_R", 0.06, 0.04, 0.03, "eye", [-0.07, 0.05, 0.15]),
    part("upper_L", "arm_L", 0.14, 0.28, 0.14, "tunic", [0, -0.12, 0]),
    part("lower_L", "arm2_L", 0.12, 0.24, 0.12, "skin", [0, -0.1, 0]),
    part("hand_L", "hand_L", 0.12, 0.08, 0.1, "skin", [0, -0.04, 0.02]),
    part("upper_R", "arm_R", 0.14, 0.28, 0.14, "tunic", [0, -0.12, 0]),
    part("lower_R", "arm2_R", 0.12, 0.24, 0.12, "skin", [0, -0.1, 0]),
    part("hand_R", "hand_R", 0.12, 0.08, 0.1, "skin", [0, -0.04, 0.02]),
    part("thigh_L", "thigh_L", 0.16, 0.34, 0.16, "leather", [0, -0.14, 0]),
    part("shin_L", "shin_L", 0.14, 0.32, 0.14, "leather", [0, -0.14, 0]),
    part("foot_L", "boot_L", 0.14, 0.1, 0.24, "leather", [0, 0.02, 0.05]),
    part("thigh_R", "thigh_R", 0.16, 0.34, 0.16, "leather", [0, -0.14, 0]),
    part("shin_R", "shin_R", 0.14, 0.32, 0.14, "leather", [0, -0.14, 0]),
    part("foot_R", "boot_R", 0.14, 0.1, 0.24, "leather", [0, 0.02, 0.05]),
  ];
}

function beast(file, mat, body, snout) {
  const bones = [
    { name: "root", pos: [0, 0, 0], children: ["pelvis"] },
    { name: "pelvis", pos: [0, 0.28, 0], children: ["spine", "thigh_L", "thigh_R"] },
    { name: "spine", pos: [0, 0.06, 0.22], children: ["head", "upper_L", "upper_R"] },
    { name: "head", pos: [0, 0.08, 0.16], children: [] },
    { name: "upper_L", pos: [0.1, -0.02, 0.08], children: ["foot_L"] },
    { name: "foot_L", pos: [0, -0.16, 0.02], children: [] },
    { name: "upper_R", pos: [-0.1, -0.02, 0.08], children: ["foot_R"] },
    { name: "foot_R", pos: [0, -0.16, 0.02], children: [] },
    { name: "thigh_L", pos: [0.1, -0.02, -0.12], children: ["shin_L"] },
    { name: "shin_L", pos: [0, -0.16, 0], children: [] },
    { name: "thigh_R", pos: [-0.1, -0.02, -0.12], children: ["shin_R"] },
    { name: "shin_R", pos: [0, -0.16, 0], children: [] },
  ];
  const parts = [
    part("pelvis", "haunch", body[0], body[1], body[2] * 0.45, mat, [0, 0, -0.08]),
    part("spine", "body", body[0], body[1], body[2], mat, [0, 0.02, 0]),
    part("spine", "tail", 0.06, 0.06, 0.28, mat, [0, 0.02, -0.28]),
    part("head", "head", snout[0], snout[1], snout[2], mat, [0, 0.02, 0.06]),
    part("head", "snout", snout[0] * 0.7, snout[1] * 0.55, snout[2] * 0.7, mat, [0, -0.02, 0.16]),
    part("head", "ear_L", 0.04, 0.1, 0.04, mat, [0.06, 0.12, 0]),
    part("head", "ear_R", 0.04, 0.1, 0.04, mat, [-0.06, 0.12, 0]),
    part("head", "eye_L", 0.035, 0.03, 0.02, "eye", [0.05, 0.04, 0.1]),
    part("head", "eye_R", 0.035, 0.03, 0.02, "eye", [-0.05, 0.04, 0.1]),
    part("upper_L", "leg_FL", 0.06, 0.16, 0.06, mat, [0, -0.06, 0]),
    part("foot_L", "paw_FL", 0.07, 0.05, 0.1, mat, [0, 0, 0.02]),
    part("upper_R", "leg_FR", 0.06, 0.16, 0.06, mat, [0, -0.06, 0]),
    part("foot_R", "paw_FR", 0.07, 0.05, 0.1, mat, [0, 0, 0.02]),
    part("thigh_L", "leg_BL", 0.07, 0.16, 0.07, mat, [0, -0.06, 0]),
    part("shin_L", "paw_BL", 0.07, 0.05, 0.1, mat, [0, -0.02, 0.02]),
    part("thigh_R", "leg_BR", 0.07, 0.16, 0.07, mat, [0, -0.06, 0]),
    part("shin_R", "paw_BR", 0.07, 0.05, 0.1, mat, [0, -0.02, 0.02]),
  ];
  const leg = (style) => {
    const samples = style === "idle" ? 5 : 7;
    const dur = style === "run" ? 0.36 : style === "walk" ? 0.55 : 1.2;
    const amp = style === "run" ? 0.7 : style === "walk" ? 0.45 : 0.05;
    const keys = [];
    for (let i = 0; i < samples; i++) {
      const u = i / (samples - 1);
      const s = Math.sin(u * Math.PI * 2);
      keys.push({
        t: u * dur,
        pose: {
          upper_L: s * amp,
          thigh_R: s * amp,
          upper_R: -s * amp,
          thigh_L: -s * amp,
          spine: style === "idle" ? Math.sin(u * Math.PI * 2) * 0.04 : 0.08,
        },
      });
    }
    const names = ["upper_L", "upper_R", "thigh_L", "thigh_R", "spine"];
    return {
      name: style === "idle" ? "Idle" : style === "walk" ? "Walk" : "Run",
      keys,
      tracks: names.map((bone) => ({ bone, sample: (pose) => poseQuat(pose, bone) })),
    };
  };
  const bite = {
    name: "Attack",
    keys: [0, 0.12, 0.28].map((t, i) => ({ t, pose: { spine: i === 1 ? -0.35 : 0.05, head: i === 1 ? 0.4 : 0 } })),
    tracks: ["spine", "head"].map((bone) => ({ bone, sample: (pose) => poseQuat(pose, bone) })),
  };
  // head isn't in poseQuat bones used — poseQuat reads pose[bone]. head works.
  buildCharacterClean(file, { bones, parts, clips: [leg("idle"), leg("walk"), leg("run"), bite] });
}

const human = {
  bones: humanBones(),
  clips: [locomotionClips("idle"), locomotionClips("walk"), locomotionClips("run"), attackClip()],
};

buildCharacterClean(path.join(modelDir, "plate_knight.glb"), { ...human, parts: knightParts() });
buildCharacterClean(path.join(modelDir, "bram.glb"), { ...human, parts: bramParts() });
beast(path.join(modelDir, "grave_rat.glb"), "rat", [0.22, 0.16, 0.36], [0.16, 0.12, 0.16]);
beast(path.join(modelDir, "hound.glb"), "hound", [0.28, 0.2, 0.46], [0.18, 0.14, 0.22]);

console.log("painted textures and figures written");
