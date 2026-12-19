// Copies the live Grimhaven art, music, and data into godot/assets.
// Those copies are gitignored. The files in client/ and data/ stay the source of truth.
//
// From the repository root:
//   node godot/sync-assets.mjs

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");
const assets = path.join(here, "assets");

function copyTree(fromRel, toRel) {
  const from = path.join(repo, fromRel);
  const to = path.join(assets, toRel);
  if (!existsSync(from)) {
    console.log(`  skip ${fromRel} (not in this checkout)`);
    return 0;
  }
  mkdirSync(path.dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true, dereference: true });
  return countFiles(to);
}

function countFiles(dir) {
  let n = 0;
  for (const name of readdirSync(dir)) {
    const abs = path.join(dir, name);
    const info = statSync(abs);
    if (info.isDirectory()) n += countFiles(abs);
    else n += 1;
  }
  return n;
}

function countMatching(dir, suffix) {
  if (!existsSync(dir)) return 0;
  let n = 0;
  for (const name of readdirSync(dir)) {
    const abs = path.join(dir, name);
    if (statSync(abs).isDirectory()) n += countMatching(abs, suffix);
    else if (name.endsWith(suffix)) n += 1;
  }
  return n;
}

if (existsSync(assets)) rmSync(assets, { recursive: true, force: true });
mkdirSync(assets, { recursive: true });

console.log("Syncing Grimhaven assets into godot/assets");
const models = copyTree("client/models", "models");
const uniqueModels = copyTree("client/models/uniques", "models/uniques");
const textures = copyTree("client/textures", "textures");
const icons = copyTree("client/icons", "icons");
const uniqueIcons = copyTree("client/icons/uniques", "icons/uniques");
const music = copyTree("client/assets/music", "music");
const data = copyTree("data", "data");

const fontFrom = path.join(repo, "client/fonts");
const fontTo = path.join(assets, "fonts");
let fonts = 0;
if (existsSync(fontFrom)) {
  mkdirSync(fontTo, { recursive: true });
  for (const name of readdirSync(fontFrom)) {
    if (!/\.(ttf|otf)$/i.test(name)) continue;
    cpSync(path.join(fontFrom, name), path.join(fontTo, name));
    fonts += 1;
  }
}

const unpacked = await unpackModels(path.join(assets, "models"));
console.log(`  unpacked ${unpacked} compressed models so Godot can import them`);

const uniqueGlb = countMatching(path.join(assets, "models", "uniques"), ".glb");
const uniquePng = countMatching(path.join(assets, "icons", "uniques"), ".png");
if (uniqueGlb < 48) {
  console.error(`Expected 48 unique .glb models in the synced copy, found ${uniqueGlb}.`);
  process.exit(1);
}
if (uniquePng < 23) {
  console.error(`Expected 23 unique .png icons in the synced copy, found ${uniquePng}.`);
  process.exit(1);
}

console.log(`  models:   ${models} files`);
console.log(`  uniques:  ${uniqueModels} model files, ${uniqueGlb} .glb`);
console.log(`  textures: ${textures} files`);
console.log(`  icons:    ${icons} files, ${uniqueIcons} unique pictures, ${uniquePng} .png`);
console.log(`  music:    ${music} files`);
console.log(`  data:     ${data} files`);
console.log(`  fonts:    ${fonts} files`);

const musicDir = path.join(assets, "music");
if (existsSync(musicDir)) {
  const tracks = readdirSync(musicDir).filter((name) => name.endsWith(".ogg")).sort();
  if (tracks.length) console.log(`  ogg tracks: ${tracks.join(", ")}`);
  else console.log("  no .ogg tracks were found under client/assets/music");
}

console.log("Done. Open godot/ in Godot 4.4, or run the desktop export workflow.");

function gltfNeedsUnpack(file) {
  const buf = readFileSync(file);
  if (buf.length < 20 || buf.toString("utf8", 0, 4) !== "glTF") return false;
  const jsonLen = buf.readUInt32LE(12);
  const json = buf.subarray(20, 20 + jsonLen).toString("utf8");
  return json.includes("EXT_meshopt_compression") || json.includes("KHR_mesh_quantization") || json.includes("EXT_texture_webp");
}

function walkGlb(dir, out) {
  for (const name of readdirSync(dir)) {
    const abs = path.join(dir, name);
    if (statSync(abs).isDirectory()) walkGlb(abs, out);
    else if (name.endsWith(".glb")) out.push(abs);
  }
}

// The browser loads Meshopt-compressed glTF. Godot 4.4 does not. The copies
// under godot/assets are rewritten as ordinary glTF. The files in client/ stay packed.
async function unpackModels(modelsDir) {
  if (!existsSync(modelsDir)) return 0;
  const files = [];
  walkGlb(modelsDir, files);
  const todo = files.filter(gltfNeedsUnpack);
  if (!todo.length) return 0;
  let NodeIO;
  let ALL_EXTENSIONS;
  let dequantize;
  let MeshoptDecoder;
  let sharp;
  try {
    ({ NodeIO } = await import("@gltf-transform/core"));
    ({ ALL_EXTENSIONS } = await import("@gltf-transform/extensions"));
    ({ dequantize } = await import("@gltf-transform/functions"));
    ({ MeshoptDecoder } = await import("meshoptimizer"));
    sharp = (await import("sharp")).default;
  } catch {
    console.error("These models are Meshopt-compressed. From the repository folder, run npm install, then run this command again.");
    process.exit(1);
  }
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder });
  let n = 0;
  for (const file of todo) {
    const document = await io.read(file);
    await document.transform(dequantize());
    for (const texture of document.getRoot().listTextures()) {
      if (texture.getMimeType() === "image/webp") {
        const png = await sharp(Buffer.from(texture.getImage())).png().toBuffer();
        texture.setImage(png);
        texture.setMimeType("image/png");
      }
    }
    for (const ext of [...document.getRoot().listExtensionsUsed()]) {
      const name = ext.extensionName;
      if (name === "EXT_meshopt_compression" || name === "KHR_mesh_quantization" || name === "EXT_texture_webp") ext.dispose();
    }
    const bin = await io.writeBinary(document);
    writeFileSync(file, bin);
    n += 1;
  }
  return n;
}
