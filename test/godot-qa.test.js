import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("sync-assets does not copy Godot .import sidecars into assets", () => {
  const sync = readFileSync(path.join(root, "godot/sync-assets.mjs"), "utf8");
  assert.match(sync, /name\.endsWith\("\.import"\)/);
  assert.match(sync, /src\.endsWith\("\.import"\)/);
});

test("Godot audio releases looping streams before quit", () => {
  const audio = readFileSync(path.join(root, "godot/scripts/audio_manager.gd"), "utf8");
  assert.match(audio, /func _exit_tree/);
  assert.match(audio, /_release_audio/);
  assert.match(audio, /player\.stop\(\)/);
  assert.match(audio, /player\.stream = null/);
  assert.match(audio, /_streams\.clear\(\)/);
  assert.match(audio, /DisplayServer\.get_name\(\) == "headless"/);
});
