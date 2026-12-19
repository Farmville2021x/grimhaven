// Unpack tevy CC0 GLBs (meshopt + KTX2) into plain GLBs Blender can import.
// Source files live in /tmp/cc0-road/tevy. Needs the `ktx` tool on PATH.
// node tools/art/unpack_cc0_road.mjs

import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const SRC = "/tmp/cc0-road/tevy";
const OUT = "/tmp/cc0-road/unpacked";
const TMP = "/tmp/cc0-road/ktx-work";

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "meshopt.decoder": MeshoptDecoder,
});

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

function extractKtx(ktxPath, pngPath) {
  const tryExtract = () => execFileSync("ktx", ["extract", "--transcode", "rgba8", ktxPath, pngPath], { stdio: "pipe" });
  try {
    tryExtract();
    return;
  } catch {
    const raw = fs.readFileSync(ktxPath);
    if (raw.length > 52) {
      const dfdOff = raw.readUInt32LE(48);
      const planes = dfdOff + 20;
      if (planes + 4 <= raw.length) {
        raw[planes] = 0;
        raw[planes + 1] = 0;
        raw[planes + 2] = 0;
        raw[planes + 3] = 0;
      }
      fs.writeFileSync(ktxPath, raw);
    }
  }
  try {
    tryExtract();
  } catch {
    throw new Error(`ktx extract failed for ${ktxPath}`);
  }
}

const files = fs.readdirSync(SRC).filter((name) => name.endsWith(".glb") && !name.startsWith("grab3d") && !name.includes("-lod2"));
for (const file of files) {
  try {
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
        extractKtx(ktxPath, pngPath);
        tex.setImage(fs.readFileSync(pngPath));
        tex.setMimeType("image/png");
      }
    }
    for (const ext of doc.getRoot().listExtensionsUsed()) {
      const name = ext.extensionName;
      if (name === "EXT_meshopt_compression" || name === "KHR_texture_basisu" || name === "KHR_mesh_quantization") {
        ext.dispose();
      }
    }
    const dest = path.join(OUT, file);
    await io.write(dest, doc);
    console.log("unpacked", file, fs.statSync(dest).size);
  } catch (err) {
    console.error("skip", file, err.message || err);
  }
}
