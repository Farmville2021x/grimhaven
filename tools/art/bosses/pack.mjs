// Meshopt-compress a boss glb. The game's loader refuses a skinned mesh that
// is not meshopt-compressed the same way as the other characters.
// Needs @gltf-transform and meshoptimizer on NODE_PATH (see build.py).

import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMaterialsEmissiveStrength } from "@gltf-transform/extensions";
import { dedup, meshopt, prune } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import fs from "node:fs";

const [src, dst] = process.argv.slice(2);
if (!src || !dst) {
  console.error("usage: node pack.mjs <in.glb> <out.glb>");
  process.exit(1);
}

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMaterialsEmissiveStrength]).registerDependencies({
  "meshopt.encoder": MeshoptEncoder,
  "meshopt.decoder": MeshoptDecoder,
});

const doc = await io.read(src);
const names = doc.getRoot().listAnimations().map((anim) => anim.getName());
const nodes = doc.getRoot().listNodes().map((node) => node.getName());
await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: "high" }));
await io.write(dst, doc);

const kb = Math.round(fs.statSync(dst).size / 1024);
const clips = names.join(", ");
const feet = nodes.includes("foot_L") && nodes.includes("foot_R");
console.log(`${dst} ${kb} KB`);
console.log(`  clips: ${clips}`);
console.log(`  feet: ${feet ? "foot_L foot_R" : "MISSING"}`);
if (!feet) process.exit(2);
