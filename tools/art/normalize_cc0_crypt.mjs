// Ground and scale unpacked tevy crypt props, then write plain GLBs for packing.
// node tools/art/normalize_cc0_crypt.mjs

import { NodeIO, getBounds } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import fs from "node:fs";
import path from "node:path";

const SRC = "/tmp/cc0-crypt/unpacked";
const OUT = "/tmp/cc0-crypt/export";
fs.mkdirSync(OUT, { recursive: true });

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const jobs = [
  { src: "carved-limestone-sarcophagus.glb", dest: "sarcophagus.glb", targetHeight: 1.15 },
  { src: "dungeon-stone-pillar.glb", dest: "crypt_pillar.glb", targetHeight: 3.35 },
  { src: "standing-iron-brazier.glb", dest: "crypt_brazier.glb", targetHeight: 1.15 },
  { src: "brass-wall-sconce.glb", dest: "crypt_sconce.glb", targetHeight: 0.72 },
];

function sceneBounds(doc) {
  const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
  return getBounds(scene);
}

for (const job of jobs) {
  const doc = await io.read(path.join(SRC, job.src));
  const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
  let bounds = sceneBounds(doc);
  const height = Math.max(0.01, bounds.max[1] - bounds.min[1]);
  const scale = job.targetHeight / height;
  for (const node of scene.listChildren()) {
    const t = node.getTranslation();
    const s = node.getScale();
    node.setScale([s[0] * scale, s[1] * scale, s[2] * scale]);
    node.setTranslation([t[0] * scale, t[1] * scale, t[2] * scale]);
  }
  bounds = sceneBounds(doc);
  const cx = (bounds.min[0] + bounds.max[0]) / 2;
  const cz = (bounds.min[2] + bounds.max[2]) / 2;
  const minY = bounds.min[1];
  for (const node of scene.listChildren()) {
    const t = node.getTranslation();
    node.setTranslation([t[0] - cx, t[1] - minY, t[2] - cz]);
  }
  const dest = path.join(OUT, job.dest);
  await io.write(dest, doc);
  const after = sceneBounds(doc);
  console.log(job.dest, "y", after.min[1].toFixed(3), after.max[1].toFixed(3), "xz", (after.max[0] - after.min[0]).toFixed(3), (after.max[2] - after.min[2]).toFixed(3));
}
