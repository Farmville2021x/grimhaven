// Unpack tevy CC0 GLBs (meshopt + KTX2) into plain GLBs Blender can import.
// Source files live in /tmp/cc0-town/tevy. Needs the `ktx` tool on PATH.
// node tools/art/unpack_cc0_town.mjs

import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const SRC = "/tmp/cc0-town/tevy";
const OUT = "/tmp/cc0-town/unpacked";
const TMP = "/tmp/cc0-town/ktx-work";

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "meshopt.decoder": MeshoptDecoder,
});

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

const files = fs.readdirSync(SRC).filter((name) => name.endsWith(".glb"));
for (const file of files) {
  const doc = await io.read(path.join(SRC, file));
  let i = 0;
  for (const tex of doc.getRoot().listTextures()) {
    const mime = tex.getMimeType();
    const image = tex.getImage();
    if (!image) continue;
    if (mime === "image/ktx2") {
      const stem = `${path.basename(file, ".glb")}_${i++}`;
      const ktxPath = path.join(TMP, `${stem}.ktx2`);
      const pngPath = path.join(TMP, `${stem}.png`);
      fs.writeFileSync(ktxPath, image);
      try {
        execFileSync("ktx", ["extract", "--transcode", "rgba8", ktxPath, pngPath], { stdio: "pipe" });
      } catch (err) {
        execFileSync("ktx", ["extract", ktxPath, pngPath], { stdio: "pipe" });
      }
      tex.setImage(fs.readFileSync(pngPath));
      tex.setMimeType("image/png");
    }
  }
  // Drop GPU compression extensions now that images are ordinary PNGs.
  for (const ext of doc.getRoot().listExtensionsUsed()) {
    const name = ext.extensionName;
    if (name === "EXT_meshopt_compression" || name === "KHR_texture_basisu" || name === "KHR_mesh_quantization") {
      ext.dispose();
    }
  }
  const dest = path.join(OUT, file);
  await io.write(dest, doc);
  console.log("unpacked", file, fs.statSync(dest).size);
}
