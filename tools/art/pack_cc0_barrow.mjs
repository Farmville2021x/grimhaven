// Meshopt-pack the normalized barrow GLBs into client/models/env.
// node tools/art/pack_cc0_barrow.mjs

import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, textureCompress } from "@gltf-transform/functions";
import sharp from "sharp";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const srcDir = "/tmp/cc0-barrow/export";
const outDir = path.join(root, "client/models/env");

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "meshopt.encoder": MeshoptEncoder,
  "meshopt.decoder": MeshoptDecoder,
});

const files = fs.readdirSync(srcDir).filter((name) => name.endsWith(".glb"));
for (const file of files) {
  const doc = await io.read(path.join(srcDir, file));
  for (const material of doc.getRoot().listMaterials()) {
    const factor = material.getBaseColorFactor();
    const texture = material.getBaseColorTexture();
    if (!texture || !factor || (factor[0] > 0.98 && factor[1] > 0.98 && factor[2] > 0.98)) continue;
    const image = texture.getImage();
    if (!image) continue;
    const tinted = await sharp(Buffer.from(image))
      .modulate({ brightness: 1 })
      .linear([factor[0], factor[1], factor[2]], [0, 0, 0])
      .jpeg({ quality: 90 })
      .toBuffer();
    texture.setImage(tinted);
    texture.setMimeType("image/jpeg");
    material.setBaseColorFactor([1, 1, 1, factor[3] ?? 1]);
  }
  await doc.transform(
    prune(),
    dedup(),
    textureCompress({ encoder: sharp, targetFormat: "jpeg", resize: [1024, 1024], quality: 82 }),
    meshopt({ encoder: MeshoptEncoder, level: "high" }),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  const dest = path.join(outDir, file);
  await io.write(dest, doc);
  console.log(file, Math.round(fs.statSync(dest).size / 1024), "KB");
}
