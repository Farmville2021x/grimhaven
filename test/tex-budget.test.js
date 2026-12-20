import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { allowPointLightShadows, classifyGpu, fitTextureSize } from "../client/tex-budget.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("software and low-VRAM WebGL cap Graveyard textures while desktop keeps 2K", () => {
  const desktop = classifyGpu({
    renderer: "ANGLE (NVIDIA GeForce RTX 4070)",
    vendor: "Google Inc. (NVIDIA)",
    maxTextureSize: 16384,
    maxTextureImageUnits: 32,
    deviceMemory: 8,
  });
  assert.equal(desktop.tier, "full");
  assert.equal(desktop.maxSize, 2048);
  assert.equal(desktop.anisotropy, 4);
  assert.equal(desktop.mipmaps, true);
  assert.equal(allowPointLightShadows(desktop), true);

  const software = classifyGpu({
    renderer: "Google SwiftShader",
    vendor: "Google Inc. (Google)",
    maxTextureSize: 8192,
    maxTextureImageUnits: 32,
  });
  assert.equal(software.tier, "software");
  assert.equal(software.maxSize, 512);
  assert.equal(software.anisotropy, 1);
  assert.equal(software.mipmaps, false);
  assert.equal(allowPointLightShadows(software), false);

  const llvmpipe = classifyGpu({ renderer: "llvmpipe (LLVM 15.0.7, 256 bits)", vendor: "Mesa" });
  assert.equal(llvmpipe.maxSize, 512);

  const low = classifyGpu({
    renderer: "Mali-G78",
    vendor: "ARM",
    maxTextureSize: 8192,
    maxTextureImageUnits: 16,
    deviceMemory: 4,
  });
  assert.equal(low.tier, "low");
  assert.equal(low.maxSize, 1024);
  assert.equal(allowPointLightShadows(low), false);
});

test("texture caps shrink 2K maps and leave smaller maps alone", () => {
  assert.deepEqual(fitTextureSize(2048, 2048, 512), { width: 512, height: 512, scaled: true });
  assert.deepEqual(fitTextureSize(2048, 1024, 1024), { width: 1024, height: 512, scaled: true });
  assert.deepEqual(fitTextureSize(512, 512, 1024), { width: 512, height: 512, scaled: false });
});

test("the browser client budgets textures and handles context loss", () => {
  const render = readFileSync(path.join(root, "client/render.js"), "utf8");
  assert.match(render, /classifyGpu/);
  assert.match(render, /applyTextureBudget/);
  assert.match(render, /capSceneMaps/);
  assert.match(render, /webglcontextlost/);
  assert.match(render, /webglcontextrestored/);
  assert.match(render, /restoreGpuResources/);
});
