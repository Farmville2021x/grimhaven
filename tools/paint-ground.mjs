// Tileable painted ground. A cobble is about a quarter of a person's height
// once the picture is repeated every 42 world units (four stones across).

import fs from "node:fs";
import path from "node:path";
import { crc32, deflateSync } from "node:zlib";

const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../client/textures");
fs.mkdirSync(dir, { recursive: true });

function png(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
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

function hash(n) {
  let x = Math.imul(n, 374761393) + 1;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return (x >>> 0) / 4294967296;
}

function wrapDist(x, y, cx, cy, size) {
  let dx = Math.abs(x - cx);
  let dy = Math.abs(y - cy);
  dx = Math.min(dx, size - dx);
  dy = Math.min(dy, size - dy);
  return Math.hypot(dx, dy);
}

function fill(data, size, r, g, b) {
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  }
}

function blob(data, size, cx, cy, rx, ry, r, g, b, a) {
  const x0 = Math.floor(cx - rx - 2);
  const x1 = Math.ceil(cx + rx + 2);
  const y0 = Math.floor(cy - ry - 2);
  const y1 = Math.ceil(cy + ry + 2);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const xx = ((x % size) + size) % size;
      const yy = ((y % size) + size) % size;
      const d = wrapDist(xx, yy, ((cx % size) + size) % size, ((cy % size) + size) % size, size);
      const u = (xx - ((cx % size) + size) % size);
      const dx = Math.min(Math.abs(u), size - Math.abs(u)) / rx;
      const v = (yy - ((cy % size) + size) % size);
      const dy = Math.min(Math.abs(v), size - Math.abs(v)) / ry;
      const e = dx * dx + dy * dy;
      if (e > 1 || d > Math.max(rx, ry) * 1.2) continue;
      const s = a * (1 - e);
      const i = (yy * size + xx) * 4;
      data[i] = data[i] * (1 - s) + r * s;
      data[i + 1] = data[i + 1] * (1 - s) + g * s;
      data[i + 2] = data[i + 2] * (1 - s) + b * s;
    }
  }
}

function cobble(size) {
  const data = Buffer.alloc(size * size * 4);
  fill(data, size, 62, 58, 52);
  const cols = 4;
  const rows = 4;
  const cw = size / cols;
  const ch = size / rows;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const n = row * cols + col + 1;
      const stagger = (row % 2) * (cw * 0.5);
      let cx = col * cw + cw * 0.5 + stagger;
      let cy = row * ch + ch * 0.5;
      cx = (cx + (hash(n) - 0.5) * 6 + size) % size;
      cy = (cy + (hash(n + 3) - 0.5) * 4 + size) % size;
      const tone = 96 + Math.floor(hash(n + 9) * 28);
      const warm = Math.floor((hash(n + 2) - 0.4) * 16);
      const rx = cw * (0.46 + hash(n + 11) * 0.04);
      const ry = ch * (0.44 + hash(n + 12) * 0.05);
      for (let y = Math.floor(cy - ry - 4); y <= cy + ry + 4; y++) {
        for (let x = Math.floor(cx - rx - 4); x <= cx + rx + 4; x++) {
          const xx = ((x % size) + size) % size;
          const yy = ((y % size) + size) % size;
          const ccx = ((cx % size) + size) % size;
          const ccy = ((cy % size) + size) % size;
          const dx = Math.min(Math.abs(xx - ccx), size - Math.abs(xx - ccx));
          const dy = Math.min(Math.abs(yy - ccy), size - Math.abs(yy - ccy));
          const e = (dx / rx) ** 4 + (dy / ry) ** 4;
          if (e > 1) continue;
          const edge = Math.min(1, (1 - e) * 4);
          const light = 0.72 + (1 - dy / ry) * 0.34 * edge;
          const i = (yy * size + xx) * 4;
          data[i] = Math.min(255, (tone + warm) * light);
          data[i + 1] = Math.min(255, (tone - 2) * light);
          data[i + 2] = Math.min(255, (tone - 10) * light);
          data[i + 3] = 255;
        }
      }
    }
  }
  return png(size, data);
}

function soft(size, base, spots) {
  const data = Buffer.alloc(size * size * 4);
  fill(data, size, base[0], base[1], base[2]);
  spots.forEach((spot, i) => {
    blob(data, size, spot[0], spot[1], spot[2], spot[3], spot[4], spot[5], spot[6], spot[7]);
  });
  return png(size, data);
}

const grassSpots = [];
for (let i = 0; i < 14; i++) {
  const g = 70 + hash(i + 20) * 36;
  grassSpots.push([
    hash(i) * 256,
    hash(i + 4) * 256,
    28 + hash(i + 8) * 36,
    18 + hash(i + 9) * 22,
    48 + hash(i + 1) * 18,
    g,
    36 + hash(i + 2) * 14,
    0.55,
  ]);
}
const dirtSpots = [];
for (let i = 0; i < 10; i++) {
  dirtSpots.push([
    hash(i + 30) * 256,
    hash(i + 31) * 256,
    24 + hash(i + 32) * 30,
    16 + hash(i + 33) * 18,
    110 + hash(i) * 28,
    78 + hash(i + 1) * 18,
    46 + hash(i + 2) * 12,
    0.5,
  ]);
}

fs.writeFileSync(path.join(dir, "cobble.png"), cobble(256));
fs.writeFileSync(path.join(dir, "grass.png"), soft(256, [52, 64, 40], grassSpots));
fs.writeFileSync(path.join(dir, "dirt.png"), soft(256, [92, 70, 46], dirtSpots));
fs.writeFileSync(path.join(dir, "crypt.png"), soft(256, [48, 44, 56], [
  [40, 40, 50, 28, 70, 64, 80, 0.45],
  [160, 90, 60, 30, 36, 32, 44, 0.4],
  [100, 180, 46, 24, 62, 56, 72, 0.4],
  [200, 200, 40, 22, 40, 36, 50, 0.35],
]));
fs.writeFileSync(path.join(dir, "wood.png"), soft(128, [92, 64, 38], [
  [20, 30, 60, 10, 70, 48, 28, 0.55],
  [20, 64, 60, 10, 120, 84, 50, 0.4],
  [20, 98, 60, 10, 74, 50, 30, 0.5],
]));
fs.writeFileSync(path.join(dir, "moss.png"), soft(128, [48, 62, 40], [
  [40, 40, 30, 20, 70, 90, 52, 0.5],
  [90, 80, 24, 16, 36, 48, 30, 0.45],
]));
console.log("ground textures written");
