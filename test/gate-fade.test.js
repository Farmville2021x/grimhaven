import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { isSouthYardGate, SOUTH_GATE_MIN_OPACITY, southGateOpacity } from "../client/gate-fade.js";
import { loadDefs } from "../server/defs.js";
import { buildZoneMap } from "../server/zoneMap.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("the Graveyard south gate fades when the player stands in its shadow", () => {
  const defs = loadDefs(root);
  const spec = defs.zones.find((zone) => zone.id === "graveyard");
  const map = buildZoneMap(spec);
  const south = map.props.find((prop) => isSouthYardGate(prop));
  const north = map.props.find((prop) => prop.model === "yard_gate" && prop.to === "grimhaven");
  assert.ok(south, "south yard gate is placed");
  assert.ok(north, "north yard gate stays a separate piece");
  assert.equal(isSouthYardGate(north), false);

  const near = southGateOpacity(south.x, south.y - 20, south.x, south.y);
  const mid = southGateOpacity(south.x, south.y - 160, south.x, south.y);
  const far = southGateOpacity(south.x, south.y - 400, south.x, south.y);
  assert.equal(near, SOUTH_GATE_MIN_OPACITY);
  assert.ok(mid > near && mid < 1, `mid fade ${mid}`);
  assert.equal(far, 1);
  assert.equal(southGateOpacity(south.x, south.y + 80, south.x, south.y), 1);
});

test("both clients fade the south gatehouse", () => {
  const render = readFileSync(path.join(root, "client/render.js"), "utf8");
  const world = readFileSync(path.join(root, "godot/scripts/world.gd"), "utf8");
  const builder = readFileSync(path.join(root, "godot/scripts/map_builder.gd"), "utf8");
  assert.match(render, /fadeSouthGate/);
  assert.match(render, /placeSouthGate/);
  assert.match(world, /_fade_south_gate/);
  assert.match(builder, /south_gate/);
});
