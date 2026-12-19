// Unpack tevy CC0 GLBs (meshopt + KTX2) into plain GLBs Blender can import.
// Source files live in /tmp/cc0-grave/tevy. Needs the `ktx` tool on PATH.
// node tools/art/unpack_cc0_grave.mjs

import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const SRC = "/tmp/cc0-grave/tevy";
const OUT = "/tmp/cc0-grave/unpacked";
const TMP = "/tmp/cc0-grave/ktx-work";

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "meshopt.decoder": MeshoptDecoder,
});

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

function decodeKtx2(ktxPath, pngPath, stem) {
  const raw = fs.readFileSync(ktxPath);
  if (raw.length > 64) {
    const dfdOff = raw.readUInt32LE(48);
    if (dfdOff + 28 < raw.length) {
      for (let p = 0; p < 8; p++) raw[dfdOff + 20 + p] = 0;
      fs.writeFileSync(ktxPath, raw);
    }
  }
  try {
    execFileSync("ktx", ["extract", "--transcode", "rgba8", ktxPath, pngPath], { stdio: "pipe" });
    if (fs.existsSync(pngPath)) return;
  } catch (err) {
    // Tevy files are often non-conformant KTX2. Fall through to basisu.
  }
  const work = path.join(TMP, `${stem}-basisu`);
  fs.mkdirSync(work, { recursive: true });
  execFileSync("basisu", [ktxPath, "-unpack"], { cwd: work, stdio: "pipe" });
  const rgba = fs.readdirSync(work).find((name) => name.includes("_unpacked_rgba_") && name.includes("_0_0000.png"));
  if (!rgba) throw new Error(`basisu did not unpack ${stem}`);
  fs.copyFileSync(path.join(work, rgba), pngPath);
}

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
      decodeKtx2(ktxPath, pngPath, stem);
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
}
