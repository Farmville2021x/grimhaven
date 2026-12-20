// Browser texture budget. Godot and capable desktop GPUs keep 2K PBR maps.
// Software WebGL (SwiftShader, llvmpipe) and other low-VRAM contexts cap
// dimension, skip mipmaps, and drop anisotropy so the Graveyard stays up.

import * as THREE from "three";

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i;
const LOW_VRAM = /intel.*(hd|uhd|iris)|mali-|adreno|powervr|apple gpu/i;

export const MAP_KEYS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "aoMap",
  "emissiveMap",
  "alphaMap",
  "bumpMap",
  "displacementMap",
];

export function classifyGpu(info = {}) {
  const renderer = String(info.renderer || "");
  const vendor = String(info.vendor || "");
  const label = `${renderer} ${vendor}`;
  const software = SOFTWARE.test(label);
  const maxTextureSize = Number(info.maxTextureSize) || 8192;
  const reportedUnits = Number(info.maxTextureImageUnits);
  const maxTextureImageUnits = Number.isFinite(reportedUnits) && reportedUnits > 0 ? reportedUnits : 32;
  const deviceMemory = Number(info.deviceMemory);
  const lowMemory = Number.isFinite(deviceMemory) && deviceMemory > 0 && deviceMemory <= 4;
  const lowVram = software || maxTextureSize <= 4096 || maxTextureImageUnits <= 16 || lowMemory || LOW_VRAM.test(label);
  if (software) {
    return { tier: "software", maxSize: 512, anisotropy: 1, mipmaps: false, shadowMapSize: 512, maxTextureImageUnits };
  }
  if (lowVram) {
    return { tier: "low", maxSize: 1024, anisotropy: 1, mipmaps: true, shadowMapSize: 1024, maxTextureImageUnits };
  }
  return { tier: "full", maxSize: 2048, anisotropy: 4, mipmaps: true, shadowMapSize: 2048, maxTextureImageUnits };
}

export function allowPointLightShadows(budget) {
  if (!budget || budget.tier !== "full") return false;
  return (Number(budget.maxTextureImageUnits) || 16) >= 24;
}

export function readGpuInfo(renderer) {
  const fallback = { renderer: "", vendor: "", maxTextureSize: 8192, maxTextureImageUnits: 16, deviceMemory: undefined };
  if (!renderer || typeof renderer.getContext !== "function") return fallback;
  try {
    const gl = renderer.getContext();
    if (!gl) return fallback;
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    return {
      renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      vendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE) || 8192,
      maxTextureImageUnits: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) || 16,
      deviceMemory: typeof navigator !== "undefined" ? navigator.deviceMemory : undefined,
    };
  } catch {
    return fallback;
  }
}

export function fitTextureSize(width, height, maxSize) {
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);
  const cap = Math.max(1, maxSize | 0);
  const longest = Math.max(w, h);
  if (longest <= cap) return { width: w, height: h, scaled: false };
  const scale = cap / longest;
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    scaled: true,
  };
}

function imageSize(image) {
  if (!image) return null;
  const width = image.width || image.videoWidth || 0;
  const height = image.height || image.videoHeight || 0;
  if (!width || !height) return null;
  return { width, height };
}

function drawCapped(image, width, height) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, width, height);
  return canvas;
}

export function applyTextureBudget(tex, budget, cache) {
  if (!tex || !budget) return tex;
  if (cache && cache.has(tex)) return cache.get(tex);
  tex.anisotropy = budget.anisotropy;
  tex.generateMipmaps = !!budget.mipmaps;
  if (!budget.mipmaps) {
    tex.minFilter = tex.minFilter === THREE.NearestFilter ? THREE.NearestFilter : THREE.LinearFilter;
    tex.magFilter = tex.magFilter === THREE.NearestFilter ? THREE.NearestFilter : THREE.LinearFilter;
  }
  const size = imageSize(tex.image);
  if (size) {
    const fit = fitTextureSize(size.width, size.height, budget.maxSize);
    if (fit.scaled) {
      const canvas = drawCapped(tex.image, fit.width, fit.height);
      if (canvas) tex.image = canvas;
    }
  }
  tex.needsUpdate = true;
  if (cache) cache.set(tex, tex);
  return tex;
}

export function capMaterialMaps(material, budget, cache) {
  if (!material) return;
  const list = Array.isArray(material) ? material : [material];
  for (const mat of list) {
    if (!mat) continue;
    for (const key of MAP_KEYS) {
      if (mat[key]) mat[key] = applyTextureBudget(mat[key], budget, cache);
    }
  }
}

export function capSceneMaps(root, budget, cache) {
  if (!root || !budget || budget.tier === "full") return;
  const seen = cache || new WeakMap();
  root.traverse((child) => {
    if (!child || !child.isMesh) return;
    capMaterialMaps(child.material, budget, seen);
  });
}

export function markMapsDirty(root) {
  if (!root) return;
  const seen = new Set();
  const touch = (tex) => {
    if (!tex || seen.has(tex)) return;
    seen.add(tex);
    tex.needsUpdate = true;
  };
  root.traverse((child) => {
    if (!child || !child.material) return;
    const list = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of list) {
      if (!mat) continue;
      for (const key of MAP_KEYS) touch(mat[key]);
    }
  });
}
