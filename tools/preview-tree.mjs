// Draws data/passives.json to docs/passive-tree-branches.png.
// Run: node tools/preview-tree.mjs

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { loadDefs } from "../server/defs.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { passives } = loadDefs(root);
const nodes = passives.nodes;
let minX = Infinity;
let maxX = -Infinity;
let minY = Infinity;
let maxY = -Infinity;
for (const node of nodes) {
  minX = Math.min(minX, node.x);
  maxX = Math.max(maxX, node.x);
  minY = Math.min(minY, node.y);
  maxY = Math.max(maxY, node.y);
}
const W = 1600;
const H = 1600;
const pad = 48;
const scale = Math.min((W - pad * 2) / (maxX - minX), (H - pad * 2) / (maxY - minY));
const px = (x) => Math.round(pad + (x - minX) * scale);
const py = (y) => Math.round(pad + (y - minY) * scale);
const img = Buffer.alloc(W * H * 4, 0);
for (let i = 0; i < W * H; i++) {
  img[i * 4] = 13;
  img[i * 4 + 1] = 11;
  img[i * 4 + 2] = 10;
  img[i * 4 + 3] = 255;
}
const plot = (x, y, r, g, b) => {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  img[i] = r;
  img[i + 1] = g;
  img[i + 2] = b;
};
const disc = (cx, cy, rad, r, g, b) => {
  const R = Math.ceil(rad);
  for (let y = -R; y <= R; y++) {
    for (let x = -R; x <= R; x++) {
      if (x * x + y * y <= rad * rad) plot(cx + x, cy + y, r, g, b);
    }
  }
};
const line = (x0, y0, x1, y1) => {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    plot(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), 90, 74, 52);
  }
};
const seen = new Set();
for (const node of nodes) {
  for (const otherId of node.edges) {
    const key = node.id < otherId ? `${node.id}|${otherId}` : `${otherId}|${node.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const other = nodes.find((entry) => entry.id === otherId);
    if (!other) continue;
    line(px(node.x), py(node.y), px(other.x), py(other.y));
  }
}
const color = {
  small: [138, 127, 112],
  notable: [176, 141, 87],
  keystone: [139, 30, 30],
  start: [106, 61, 143],
};
const ring = {
  notable: [230, 215, 195],
  keystone: [176, 141, 87],
  start: [106, 61, 143],
};
const radius = { small: 2.4, notable: 4.6, keystone: 6.2, start: 7.5 };
for (const node of nodes) {
  const [r, g, b] = color[node.type] || color.small;
  const halo = ring[node.type];
  if (halo) disc(px(node.x), py(node.y), (radius[node.type] || 2.4) + 1.6, halo[0], halo[1], halo[2]);
  disc(px(node.x), py(node.y), radius[node.type] || 2.4, r, g, b);
}
function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const raw = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y++) {
  raw[y * (W * 4 + 1)] = 0;
  img.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8;
ihdr[9] = 6;
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
const out = path.join(root, "docs", "passive-tree-branches.png");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, png);
console.log("wrote", out, png.length);
