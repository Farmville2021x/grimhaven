// Darken the bright stall canvas so the town awnings read as rain-soaked cloth.
// node tools/art/weather_stalls.mjs

import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { meshopt } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const files = ["market_stall.glb", "market_stall_b.glb"];

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "meshopt.decoder": MeshoptDecoder,
  "meshopt.encoder": MeshoptEncoder,
});

function weather(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max < 28) return [r, g, b];
  const sat = max === 0 ? 0 : (max - min) / max;
  const pale = r > 150 && g > 140 && b > 125 && sat < 0.35;
  const red = r > 90 && r > g * 1.25 && r > b * 1.25;
  if (!pale && !red) return [r, g, b];
  // Rain-soaked charcoal, brown, and olive canvas. The old stripe stays only as a dull weave.
  const weave = ((r * 3 + g * 5 + b) % 23) / 23;
  const base = pale ? [58, 56, 48] : [46, 40, 32];
  const olive = pale ? [52, 56, 44] : [42, 44, 34];
  return [
    Math.round(base[0] * (1 - weave) + olive[0] * weave),
    Math.round(base[1] * (1 - weave) + olive[1] * weave),
    Math.round(base[2] * (1 - weave) + olive[2] * weave),
  ];
}

for (const file of files) {
  const full = path.join(root, "client/models/env", file);
  const doc = await io.read(full);
  for (const tex of doc.getRoot().listTextures()) {
    const name = tex.getName() || "";
    if (!/color/i.test(name)) continue;
    const image = tex.getImage();
    if (!image) continue;
    const { data, info } = await sharp(Buffer.from(image)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 3) {
      const next = weather(data[i], data[i + 1], data[i + 2]);
      data[i] = next[0];
      data[i + 1] = next[1];
      data[i + 2] = next[2];
    }
    const jpg = await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).jpeg({ quality: 82 }).toBuffer();
    tex.setImage(jpg);
    tex.setMimeType("image/jpeg");
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "high" }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  await io.write(full, doc);
  console.log("weathered", file, fs.statSync(full).size);
}
