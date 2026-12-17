import assert from "node:assert/strict";
import fs from "node:fs";
import path from "path";
import { test } from "node:test";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function glbJson(file) {
  const data = fs.readFileSync(file);
  assert.equal(data.subarray(0, 4).toString(), "glTF");
  const jsonLength = data.readUInt32LE(12);
  return JSON.parse(data.subarray(20, 20 + jsonLength).toString("utf8"));
}

test("the orc warrior model is packed and keeps gear and clip markers", () => {
  const doc = glbJson(path.join(root, "client/models/orc_warrior.glb"));
  assert.ok(doc.extensionsRequired.includes("EXT_meshopt_compression"));
  assert.ok(doc.extensionsRequired.includes("EXT_texture_webp"));

  const nodes = new Map(doc.nodes.map((node) => [node.name, node]));
  for (const name of ["pelvis", "spine1", "spine2", "chest", "neck", "head", "root", "hand_R_socket", "hand_L_socket"]) {
    assert.ok(nodes.has(name), name);
  }
  const slots = {
    Armor_Helm: ["helm", "Body_Under_Helm"],
    Armor_Shoulders: ["shoulders", "Body_Under_Shoulders"],
    Armor_Chest: ["chest", "Body_Under_Chest"],
    Armor_Gloves: ["gloves", "Body_Under_Gloves"],
    Armor_Belt: ["belt", "Body_Under_Belt"],
    Armor_Legs: ["legs", "Body_Under_Legs"],
    Armor_Boots: ["boots", "Body_Under_Boots"],
  };
  for (const [name, [slot, patch]] of Object.entries(slots)) {
    assert.equal(nodes.get(name).extras.slot, slot);
    assert.equal(nodes.get(name).extras.hidesBody, patch);
    assert.equal(nodes.get(patch).extras.bodyPart, slot);
  }
  assert.equal(nodes.get("Weapon_Axe").extras.slot, "weapon");
  assert.equal(nodes.get("Orc_Body").extras.slot, "base");

  const clips = Object.fromEntries(doc.animations.map((clip) => [clip.name, clip.extras || null]));
  for (const name of ["Idle", "Walk", "Run", "Attack", "Hit", "Death"]) assert.ok(name in clips, name);
  assert.equal(clips.Attack.impact, 0.58);
  assert.equal(clips.Attack_heavy.impact, 0.5);
  assert.equal(clips.Attack_sweep.impact, 0.5);
  assert.equal(clips.Attack_slam.impact, 0.45);
  assert.equal(clips.Attack_spin.impact, 0.5);
  assert.equal(clips.Attack_leap.impact, 0.62);
  assert.equal(clips.Death, null);

  const anim = JSON.parse(fs.readFileSync(path.join(root, "assets-src/orc_warrior/orc_warrior.anim.json"), "utf8"));
  assert.deepEqual(anim.attackTimeScaleRange, [0.6, 2.0]);
  assert.equal(anim.clips.Attack.impact, 0.58);
  assert.ok(anim.clips.Attack_spin.hitWindow);
});
