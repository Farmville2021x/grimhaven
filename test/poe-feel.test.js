import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("Godot combat flashes, shakes, and plays a hit without stopping the walk", () => {
  const world = readFileSync(path.join(root, "godot/scripts/world.gd"), "utf8");
  const actor = readFileSync(path.join(root, "godot/scripts/actor.gd"), "utf8");
  const audio = readFileSync(path.join(root, "godot/scripts/audio_manager.gd"), "utf8");
  assert.match(actor, /func flash_hit/);
  assert.match(world, /_note_hit/);
  assert.match(world, /_shake/);
  assert.match(world, /play_hit/);
  assert.match(world, /play_hurt/);
  assert.match(audio, /func play_hit/);
  assert.match(audio, /func play_pickup/);
  assert.doesNotMatch(world, /stop.?on.?attack/i);
  assert.match(world, /_swing_show/);
});

test("Godot lighting covers later Act 1 zones with the same grim look", () => {
  const data = readFileSync(path.join(root, "godot/scripts/game_data.gd"), "utf8");
  const world = readFileSync(path.join(root, "godot/scripts/world.gd"), "utf8");
  assert.match(data, /func apply_zone_look/);
  assert.match(data, /drowned_mill/);
  assert.match(data, /gallows_road/);
  assert.match(data, /hanged_chapel/);
  assert.match(world, /GameData\.apply_zone_look/);
  assert.doesNotMatch(world, /glow_hdr_threshold = 1\.05/);
});

test("Godot nameplates stay single, stacked, and readable in a pack", () => {
  const actor = readFileSync(path.join(root, "godot/scripts/actor.gd"), "utf8");
  const chrome = readFileSync(path.join(root, "godot/scripts/world_chrome.gd"), "utf8");
  const data = readFileSync(path.join(root, "godot/scripts/game_data.gd"), "utf8");
  const world = readFileSync(path.join(root, "godot/scripts/world.gd"), "utf8");
  assert.match(actor, /_name_label\.visible = false/);
  assert.match(actor, /func name_label_3d_visible/);
  assert.match(chrome, /_stack_loot\(pos, slot\.size, placed\)/);
  assert.match(chrome, /apply_font\(name, font_size\)/);
  assert.match(chrome, /_quiet_name/);
  assert.match(data, /skeleton_warrior\.glb/);
  assert.match(data, /bone_golem\.glb/);
  assert.match(data, /skeleton_archer\.glb/);
  assert.match(actor, /kind == "enemy" and not _grim_tinted/);
  assert.match(world, /_land_hit/);
  assert.match(world, /swing_impact_due/);
  assert.match(world, /_held_hits/);
  assert.match(actor, /_dress_undead/);
  assert.match(actor, /_recoil/);
  assert.match(data, /"kit": "rect"/);
});

test("the browser still flashes hits and keeps walking through a swing", () => {
  const main = readFileSync(path.join(root, "client/main.js"), "utf8");
  const render = readFileSync(path.join(root, "client/render.js"), "utf8");
  assert.match(main, /ent\.flash = 0\.12/);
  assert.match(main, /state\.shake = 0\.18/);
  assert.match(render, /flashActor/);
  assert.match(main, /audio\.hit\(\)/);
  assert.match(main, /flushHeldHits/);
});
