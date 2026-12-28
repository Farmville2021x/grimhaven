// Copies the live Grimhaven art, music, and data into godot/assets.
// Those copies are gitignored. The files in client/ and data/ stay the source of truth.
//
// From the repository root:
//   node godot/sync-assets.mjs

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gemArtMarkup, iconMarkup } from "../client/inventory-icons.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");
const assets = path.join(here, "assets");

// PR #33 and PR #38 painted the dragon HUD, inventory frame, and login card.
// Those pictures are copied into godot/ui so the desktop client can use them
// even while client/ stays on main. client/ itself is not changed.
function overlayUiArt() {
  const from = path.join(here, "ui");
  const to = path.join(assets, "textures");
  if (!existsSync(from)) return 0;
  mkdirSync(to, { recursive: true });
  let n = 0;
  for (const name of readdirSync(from)) {
    const abs = path.join(from, name);
    if (!statSync(abs).isFile()) continue;
    // godot/ui already owns these pictures and their .import UIDs. Copying the
    // sidecar files into assets/textures made Godot warn about duplicate UIDs.
    if (name.endsWith(".import")) continue;
    cpSync(abs, path.join(to, name));
    n += 1;
  }
  return n;
}

function copyTree(fromRel, toRel) {
  const from = path.join(repo, fromRel);
  const to = path.join(assets, toRel);
  if (!existsSync(from)) {
    console.log(`  skip ${fromRel} (not in this checkout)`);
    return 0;
  }
  mkdirSync(path.dirname(to), { recursive: true });
  cpSync(from, to, {
    recursive: true,
    dereference: true,
    filter: (src) => !src.endsWith(".import"),
  });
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
const uiArt = overlayUiArt();
const icons = copyTree("client/icons", "icons");
const uniqueIcons = copyTree("client/icons/uniques", "icons/uniques");
const keptUniques = copyUniquesIntoProject();
const paintedIcons = await exportItemIcons();
const music = copyTree("client/assets/music", "music");
const sfx = copyTree("client/assets/sfx", "sfx");
const data = copyTree("data", "data");
await dumpNorthRoadMap();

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
if (keptUniques < 23) {
  console.error(`Expected 23 unique .png icons in godot/icons/uniques, found ${keptUniques}.`);
  process.exit(1);
}
if (paintedIcons < 16) {
  console.error(`Expected painted item icons in godot/icons/items, found ${paintedIcons}.`);
  process.exit(1);
}
for (const name of ["dragon-orb-frame.png", "hud-tray-frame.png", "inventory-frame.png", "ui-dark-iron.png", "login-frame.png", "login-backdrop.jpg"]) {
  if (!existsSync(path.join(assets, "textures", name))) {
    console.error(`Missing UI art ${name} after the sync.`);
    process.exit(1);
  }
}

console.log(`  models:   ${models} files`);
console.log(`  uniques:  ${uniqueModels} model files, ${uniqueGlb} .glb`);
console.log(`  textures: ${textures} files`);
console.log(`  ui art:   ${uiArt} files from the dragon HUD and login branches`);
console.log(`  icons:    ${icons} files, ${uniqueIcons} unique pictures, ${uniquePng} .png`);
console.log(`  painted:  ${paintedIcons} item icons, ${keptUniques} unique pictures kept in godot/icons`);
console.log(`  music:    ${music} files`);
console.log(`  sfx:      ${sfx} files`);
console.log(`  data:     ${data} files`);
console.log(`  fonts:    ${fonts} files`);

const musicDir = path.join(assets, "music");
if (existsSync(musicDir)) {
  const tracks = readdirSync(musicDir).filter((name) => name.endsWith(".ogg")).sort();
  if (tracks.length) console.log(`  ogg tracks: ${tracks.join(", ")}`);
  else console.log("  no .ogg tracks were found under client/assets/music");
}

console.log("Done. Open godot/ in Godot 4.4, or run the desktop export workflow.");

async function dumpNorthRoadMap() {
  const { loadDefs } = await import("../server/defs.js");
  const { buildZoneMap } = await import("../server/zoneMap.js");
  const defs = loadDefs(repo);
  const spec = defs.zones.find((zone) => zone.id === "north_road");
  if (!spec) {
    console.error("North Road zone is missing from the defs.");
    process.exit(1);
  }
  const map = buildZoneMap(spec);
  writeFileSync(path.join(assets, "north_road_map.json"), JSON.stringify(map));
  console.log("  north road map dumped for the Godot MultiMesh budget check");
}

function copyUniquesIntoProject() {
  const from = path.join(repo, "client/icons/uniques");
  const to = path.join(here, "icons", "uniques");
  if (!existsSync(from)) return 0;
  mkdirSync(to, { recursive: true });
  let n = 0;
  for (const name of readdirSync(from)) {
    if (!name.endsWith(".png")) continue;
    cpSync(path.join(from, name), path.join(to, name));
    n += 1;
  }
  return n;
}

async function exportItemIcons() {
  const sharp = (await import("sharp")).default;
  const names = [
    "sword", "daggers", "bow", "staff", "charm", "lantern", "shield",
    "helmet", "body", "gloves", "boots", "belt", "amulet", "ring",
    "flask", "coin", "stack", "gem",
  ];
  const projectDir = path.join(here, "icons", "items");
  const assetDir = path.join(assets, "icons", "items");
  mkdirSync(projectDir, { recursive: true });
  mkdirSync(assetDir, { recursive: true });
  let n = 0;
  for (const name of names) {
    const svg = name === "belt" ? beltSvg() : paintSvg(iconMarkup(name));
    await writeIconPair(sharp, projectDir, assetDir, name, svg);
    n += 1;
  }
  await writeIconPair(sharp, projectDir, assetDir, "gem-skill", paintSvg(gemArtMarkup("skill", "#e0b45a")));
  await writeIconPair(sharp, projectDir, assetDir, "gem-support", paintSvg(gemArtMarkup("support", "#b7c4d0")));
  n += 2;
  return n;
}

function paintSvg(markup) {
  return markup
    .replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" ')
    .replaceAll("currentColor", "#e8dcc6");
}

function beltSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
    <rect x="8" y="54" width="112" height="20" rx="3" fill="#e8dcc6"/>
    <rect x="46" y="40" width="36" height="48" rx="4" fill="#e8dcc6"/>
    <rect x="54" y="50" width="20" height="28" rx="2" fill="#1a120c"/>
    <rect x="60" y="36" width="8" height="56" fill="#e8dcc6"/>
    <circle cx="24" cy="64" r="4" fill="#1a120c"/>
    <circle cx="104" cy="64" r="4" fill="#1a120c"/>
  </svg>`;
}

async function writeIconPair(sharp, projectDir, assetDir, name, svg) {
  const svgPath = path.join(projectDir, `${name}.svg`);
  writeFileSync(svgPath, svg);
  const png = await sharp(Buffer.from(svg), { density: 144 })
    .resize(128, 128, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  writeFileSync(path.join(projectDir, `${name}.png`), png);
  writeFileSync(path.join(assetDir, `${name}.png`), png);
}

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
//
// dequantize() only widens integer attributes to float. The orc still stores
// positions in 0..16383 with a 0.000144 mesh-node scale. Godot drops that
// scale, so the skinned body collapses and the warrior vanishes. Bake every
// leftover mesh-node transform into the vertices, then reset those nodes.
async function unpackModels(modelsDir) {
  if (!existsSync(modelsDir)) return 0;
  const files = [];
  walkGlb(modelsDir, files);
  if (!files.length) return 0;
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
  for (const file of files) {
    const needsUnpack = gltfNeedsUnpack(file);
    const document = await io.read(file);
    if (needsUnpack) {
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
    }
    const baked = bakeMeshNodeTransforms(document);
    const named = restoreMeshNames(document);
    if (!needsUnpack && !baked && !named) continue;
    const bin = await io.writeBinary(document);
    writeFileSync(file, bin);
    if (needsUnpack) n += 1;
  }
  return n;
}

function restoreMeshNames(document) {
  let changed = false;
  for (const node of document.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const parent = node.getParentNode();
    const wanted = node.getName() || (parent && parent.getName()) || mesh.getName() || materialHint(mesh);
    if (!wanted) continue;
    if (node.getName() !== wanted) {
      node.setName(wanted);
      changed = true;
    }
    if (!mesh.getName() || mesh.getName() !== wanted) {
      mesh.setName(wanted);
      changed = true;
    }
  }
  return changed;
}

function materialHint(mesh) {
  for (const prim of mesh.listPrimitives()) {
    const mat = prim.getMaterial();
    const name = mat && mat.getName();
    if (!name) continue;
    if (name.startsWith("M_")) return name.slice(2);
  }
  return "";
}

function bakeMeshNodeTransforms(document) {
  const root = document.getRoot();
  const meshUsers = new Map();
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    if (!meshUsers.has(mesh)) meshUsers.set(mesh, []);
    meshUsers.get(mesh).push(node);
  }
  const bakedMeshes = new Set();
  const bakedSkins = new Set();
  let baked = false;
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    if (!needsBake(node, mesh)) continue;
    const matrix = node.getMatrix();
    const users = meshUsers.get(mesh) || [node];
    let target = mesh;
    if (bakedMeshes.has(mesh) || users.length > 1) {
      target = cloneMeshDeep(mesh);
      node.setMesh(target);
    } else {
      isolateMeshAccessors(target);
    }
    bakeMesh(target, matrix);
    bakedMeshes.add(mesh);
    bakedMeshes.add(target);
    node.setTranslation([0, 0, 0]);
    node.setRotation([0, 0, 0, 1]);
    node.setScale([1, 1, 1]);
    const skin = node.getSkin();
    if (skin && !bakedSkins.has(skin)) {
      const inverse = invert4(matrix);
      if (inverse) bakeSkin(skin, inverse);
      bakedSkins.add(skin);
    }
    baked = true;
  }
  return baked;
}

function needsBake(node, mesh) {
  return !isIdentityNode(node) || meshLooksQuantized(mesh);
}

function isIdentityNode(node) {
  const scale = node.getScale();
  const translation = node.getTranslation();
  const rotation = node.getRotation();
  return Math.abs(scale[0] - 1) < 1e-6 && Math.abs(scale[1] - 1) < 1e-6 && Math.abs(scale[2] - 1) < 1e-6
    && Math.abs(translation[0]) < 1e-6 && Math.abs(translation[1]) < 1e-6 && Math.abs(translation[2]) < 1e-6
    && Math.abs(rotation[0]) < 1e-6 && Math.abs(rotation[1]) < 1e-6 && Math.abs(rotation[2]) < 1e-6
    && Math.abs(rotation[3] - 1) < 1e-6;
}

function meshLooksQuantized(mesh) {
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION");
    if (!pos) continue;
    const array = pos.getArray();
    for (let i = 0; i < array.length; i += 1) {
      if (Math.abs(array[i]) > 32) return true;
    }
  }
  return false;
}

function cloneMeshDeep(mesh) {
  const copy = mesh.clone();
  isolateMeshAccessors(copy);
  return copy;
}

function isolateMeshAccessors(mesh) {
  for (const prim of mesh.listPrimitives()) {
    for (const semantic of prim.listSemantics()) {
      const accessor = prim.getAttribute(semantic);
      if (accessor) prim.setAttribute(semantic, accessor.clone());
    }
    for (const target of prim.listTargets()) {
      for (const semantic of target.listSemantics()) {
        const accessor = target.getAttribute(semantic);
        if (accessor) target.setAttribute(semantic, accessor.clone());
      }
    }
    const indices = prim.getIndices();
    if (indices) prim.setIndices(indices.clone());
  }
}

function bakeMesh(mesh, matrix) {
  for (const prim of mesh.listPrimitives()) {
    transformAccessor(prim.getAttribute("POSITION"), matrix, true);
    transformAccessor(prim.getAttribute("NORMAL"), matrix, false, true);
    transformTangent(prim.getAttribute("TANGENT"), matrix);
    for (const target of prim.listTargets()) {
      transformAccessor(target.getAttribute("POSITION"), matrix, false);
      transformAccessor(target.getAttribute("NORMAL"), matrix, false, true);
      transformTangent(target.getAttribute("TANGENT"), matrix);
    }
  }
}

function transformAccessor(accessor, matrix, translate, renormalize = false) {
  if (!accessor) return;
  const array = accessor.getArray().slice();
  const stride = accessor.getElementSize();
  if (stride < 3) return;
  for (let i = 0; i < array.length; i += stride) {
    const x = array[i];
    const y = array[i + 1];
    const z = array[i + 2];
    let ox = matrix[0] * x + matrix[4] * y + matrix[8] * z;
    let oy = matrix[1] * x + matrix[5] * y + matrix[9] * z;
    let oz = matrix[2] * x + matrix[6] * y + matrix[10] * z;
    if (translate) {
      ox += matrix[12];
      oy += matrix[13];
      oz += matrix[14];
    }
    if (renormalize) {
      const length = Math.hypot(ox, oy, oz) || 1;
      ox /= length;
      oy /= length;
      oz /= length;
    }
    array[i] = ox;
    array[i + 1] = oy;
    array[i + 2] = oz;
  }
  accessor.setArray(array);
}

function transformTangent(accessor, matrix) {
  if (!accessor) return;
  const array = accessor.getArray().slice();
  for (let i = 0; i < array.length; i += 4) {
    const x = array[i];
    const y = array[i + 1];
    const z = array[i + 2];
    let ox = matrix[0] * x + matrix[4] * y + matrix[8] * z;
    let oy = matrix[1] * x + matrix[5] * y + matrix[9] * z;
    let oz = matrix[2] * x + matrix[6] * y + matrix[10] * z;
    const length = Math.hypot(ox, oy, oz) || 1;
    array[i] = ox / length;
    array[i + 1] = oy / length;
    array[i + 2] = oz / length;
  }
  accessor.setArray(array);
}

function bakeSkin(skin, inverse) {
  const ibm = skin.getInverseBindMatrices();
  if (!ibm) return;
  const array = ibm.getArray().slice();
  for (let i = 0; i < array.length; i += 16) {
    const current = Array.from(array.slice(i, i + 16));
    const next = mul4(current, inverse);
    for (let k = 0; k < 16; k += 1) array[i + k] = next[k];
  }
  ibm.setArray(array);
}

function mul4(a, b) {
  const out = new Array(16);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function invert4(m) {
  const inv = new Array(16);
  const a00 = m[0]; const a01 = m[1]; const a02 = m[2]; const a03 = m[3];
  const a10 = m[4]; const a11 = m[5]; const a12 = m[6]; const a13 = m[7];
  const a20 = m[8]; const a21 = m[9]; const a22 = m[10]; const a23 = m[11];
  const a30 = m[12]; const a31 = m[13]; const a32 = m[14]; const a33 = m[15];
  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return null;
  det = 1 / det;
  inv[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  inv[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  inv[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  inv[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  inv[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  inv[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  inv[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  inv[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  inv[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  inv[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  inv[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  inv[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  inv[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  inv[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  inv[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  inv[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return inv;
}
