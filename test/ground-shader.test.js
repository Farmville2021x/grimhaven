import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  GROUND_SAMPLER_BUDGET,
  GROUND_SAMPLERS,
  groundColorFragment,
  groundSamplerCount,
  groundSamplerDeclarations,
  groundSamplerNames,
} from "../client/ground-shader.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("each ground shader stays inside the texture-unit budget", () => {
  for (const mode of Object.keys(GROUND_SAMPLERS)) {
    const names = groundSamplerNames(mode);
    assert.equal(new Set(names).size, names.length, `${mode || "wild"} repeats a sampler`);
    assert.ok(names.length <= 12, `${mode || "wild"} declares ${names.length} custom samplers`);
    assert.ok(
      groundSamplerCount(mode) <= GROUND_SAMPLER_BUDGET,
      `${mode || "wild"} needs ${groundSamplerCount(mode)} texture units`,
    );
    assert.ok(groundSamplerCount(mode) <= 32, `${mode || "wild"} exceeds MAX_TEXTURE_IMAGE_UNITS`);
    const declared = groundSamplerDeclarations(mode);
    const fragment = groundColorFragment(mode);
    for (const name of names) {
      assert.match(declared, new RegExp(`uniform sampler2D ${name};`));
      assert.match(fragment, new RegExp(`texture2D\\(${name},`));
    }
    const used = [...fragment.matchAll(/texture2D\((u[A-Za-z0-9]+),/g)].map((match) => match[1]);
    for (const name of used) {
      assert.ok(names.includes(name), `${mode || "wild"} samples undeclared ${name}`);
    }
  }
});

test("the browser ground material compiles one sampler set per zone", () => {
  const render = readFileSync(path.join(root, "client/render.js"), "utf8");
  assert.match(render, /groundSamplerDeclarations\(mode\)/);
  assert.match(render, /groundColorFragment\(mode\)/);
  assert.match(render, /customProgramCacheKey/);
  assert.match(render, /allowPointLightShadows/);
  assert.doesNotMatch(render, /uniform sampler2D uCryptFlagN;\nuniform sampler2D uCryptMortar;/);
});
