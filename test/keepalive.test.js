import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("browser and Godot clients ping /healthz while connected and stop on disconnect", () => {
  const main = readFileSync(path.join(root, "client/main.js"), "utf8");
  const net = readFileSync(path.join(root, "godot/scripts/network.gd"), "utf8");
  const actor = readFileSync(path.join(root, "godot/scripts/actor.gd"), "utf8");

  assert.match(main, /HEALTHZ_EVERY_MS = 150000/);
  assert.match(main, /fetch\("\/healthz"/);
  assert.match(main, /startHealthz\(\)/);
  assert.match(main, /stopHealthz\(\)/);
  assert.match(main, /setInterval\(pingHealthz, HEALTHZ_EVERY_MS\)/);

  assert.match(net, /PING_EVERY := 150\.0/);
  assert.match(net, /\/healthz/);
  assert.match(net, /_stop_healthz/);
  assert.match(net, /cancel_request/);

  assert.match(actor, /remap_shared_clip/);
  assert.match(actor, /Ranger_Rig|skel_path/);
  assert.match(actor, /Weapon_Bow/);
  assert.match(actor, /BowString/);
});
