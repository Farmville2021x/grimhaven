// Seamless heather for the Barrow Downs. No pebbles, no tile grid.
// Run: node tools/art/moor_ground.mjs

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = path.join(root, "client", "textures", "moor.png");
const N = 256;

function hash2(ix, iy, seed) {
  let n = Math.imul(ix + seed * 17, 374761393) ^ Math.imul(iy + 91, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function noise(x, y, seed, period) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const wrap = (v) => ((v % period) + period) % period;
  const h = (ix, iy) => hash2(wrap(ix), wrap(iy), seed);
  const a = h(x0, y0);
  const b = h(x0 + 1, y0);
  const c = h(x0, y0 + 1);
  const d = h(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(i, j, seed) {
  let acc = 0;
  let sum = 0;
  const bands = [
    [3, 0.46],
    [5, 0.28],
    [9, 0.16],
    [15, 0.07],
    [27, 0.03],
  ];
  for (const [freq, amp] of bands) {
    acc += amp * noise((i / N) * freq, (j / N) * freq, seed + freq, freq);
    sum += amp;
  }
  return acc / sum;
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function ramp(t) {
  const stops = [
    [0, [46, 52, 44]],
    [0.28, [64, 70, 54]],
    [0.5, [82, 78, 64]],
    [0.72, [78, 68, 84]],
    [0.88, [70, 76, 60]],
    [1, [104, 98, 78]],
  ];
  const x = Math.max(0, Math.min(1, t));
  for (let i = 1; i < stops.length; i++) {
    if (x > stops[i][0]) continue;
    const span = stops[i][0] - stops[i - 1][0] || 1;
    const u = (x - stops[i - 1][0]) / span;
    return stops[i - 1][1].map((c, k) => mix(c, stops[i][1][k], u));
  }
  return stops[stops.length - 1][1];
}

function png(rgb) {
  const raw = Buffer.alloc((N * 3 + 1) * N);
  for (let y = 0; y < N; y++) {
    const row = y * (N * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 3;
      const o = row + 1 + x * 3;
      raw[o] = rgb[i];
      raw[o + 1] = rgb[i + 1];
      raw[o + 2] = rgb[i + 2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(N, 0);
  ihdr.writeUInt32BE(N, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const t = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([t, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const rgb = new Uint8Array(N * N * 3);
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const broad = fbm(x, y, 4);
    const grain = fbm(x + 40, y + 18, 11);
    const heath = noise((x / N) * 7, (y / N) * 7, 21, 7);
    let t = 0.12 + broad * 0.7 + (grain - 0.5) * 0.34 + (heath - 0.5) * 0.16;
    const col = ramp(t);
    const cool = (broad - 0.5) * 10;
    const i = (y * N + x) * 3;
    rgb[i] = Math.max(36, Math.min(132, col[0] + cool * 0.15));
    rgb[i + 1] = Math.max(40, Math.min(128, col[1] - cool * 0.04));
    rgb[i + 2] = Math.max(38, Math.min(124, col[2] + cool * 0.28));
  }
}

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, png(rgb));
console.log(`moor.png ${Math.round(fs.statSync(out).size / 1024)} KB`);
