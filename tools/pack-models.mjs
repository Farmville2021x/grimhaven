// Packs the free character files down to the clips the game plays,
// and writes meshopt-compressed glbs into client/models.
// Run from the repo root: node tools/pack-models.mjs

import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression } from "@gltf-transform/extensions";
import { dedup, meshopt, prune } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const src = process.env.ASSET_SRC || "/tmp/assets";
const outDir = path.join(root, "client/models");

// ranger.glb is the finished ranger (human limb lengths, orc skeleton).
// This packer must not replace it with the KayKit rogue.
const JOBS = [
  { from: "adv_Barbarian.glb", to: "reaver.glb", clips: ["Idle", "Walking_A", "Running_A", "2H_Melee_Attack_Chop"] },
  { from: "adv_Mage.glb", to: "mage.glb", clips: ["Idle", "Walking_A", "Running_A", "2H_Melee_Attack_Chop"] },
  { from: "adv_Rogue_Hooded.glb", to: "bandit.glb", clips: ["Idle", "Walking_A", "Running_A", "Dualwield_Melee_Attack_Chop"] },
  { from: "sk_Skeleton_Mage.glb", to: "necromancer.glb", clips: ["Idle", "Walking_A", "Running_A", "1H_Melee_Attack_Chop"] },
  { from: "sk_Skeleton_Warrior.glb", to: "crypt_warden.glb", clips: ["Idle", "Walking_A", "Running_A", "1H_Melee_Attack_Chop"] },
  { from: "sk_Skeleton_Minion.glb", to: "skeleton.glb", clips: ["Idle", "Walking_A", "Running_A", "1H_Melee_Attack_Chop"] },
];

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({
  "meshopt.encoder": MeshoptEncoder,
  "meshopt.decoder": MeshoptDecoder,
});

fs.mkdirSync(outDir, { recursive: true });
for (const job of JOBS) {
  const file = path.join(src, job.from);
  const doc = await io.read(file);
  const keep = new Set(job.clips);
  for (const anim of doc.getRoot().listAnimations()) {
    if (!keep.has(anim.getName())) anim.dispose();
  }
  await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: "high" }));
  const dest = path.join(outDir, job.to);
  await io.write(dest, doc);
  const kb = Math.round(fs.statSync(dest).size / 1024);
  console.log(`${job.to} ${kb} KB`);
}
