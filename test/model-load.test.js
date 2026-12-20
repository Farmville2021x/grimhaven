import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { createLoadGate } from "../client/model-load.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("loadUrls waits for an in-flight model instead of finishing synchronously", async () => {
  const gate = createLoadGate();
  const settled = new Map();
  const pending = new Map();
  let starts = 0;
  let afterCalls = 0;
  let depth = 0;
  let maxDepth = 0;

  const hooks = {
    settled: (url) => settled.has(url),
    start: (url, finish) => {
      starts += 1;
      pending.set(url, () => {
        settled.set(url, { url });
        finish();
      });
    },
  };

  const scatter = () => {
    depth += 1;
    maxDepth = Math.max(maxDepth, depth);
    afterCalls += 1;
    if (!settled.has("/models/env/road_fern.glb")) {
      gate.loadUrls(["/models/env/road_fern.glb"], scatter, hooks);
    }
    depth -= 1;
  };

  gate.loadUrls(["/models/env/road_fern.glb"], scatter, hooks);
  assert.equal(starts, 1);
  assert.equal(afterCalls, 0, "the first load stays pending");

  gate.loadUrls(["/models/env/road_fern.glb"], scatter, hooks);
  assert.equal(starts, 1, "a second caller shares the in-flight load");
  assert.equal(afterCalls, 0, "an already-loading URL does not invoke the callback synchronously");
  assert.equal(maxDepth, 0);

  pending.get("/models/env/road_fern.glb")();
  await Promise.resolve();
  assert.equal(afterCalls, 2);
  assert.equal(maxDepth, 1, "scatter callbacks never recurse on the same stack");
  assert.equal(starts, 1);
});

test("the browser renderer keeps plant scatter from re-entering while a fern is loading", () => {
  const render = readFileSync(path.join(root, "client/render.js"), "utf8");
  assert.match(render, /createLoadGate/);
  assert.match(render, /townFernsWait/);
  assert.match(render, /yardFernsWait/);
  assert.match(render, /roadScatterWait/);
  assert.match(render, /townFernsPlaced/);
  assert.match(render, /yardFernsPlaced/);
  assert.equal(render.includes("if (!pending.length) {\n    if (after) after();"), false);
});
