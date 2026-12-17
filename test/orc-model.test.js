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

test("the orc warrior model is packed and keeps gear, weapons, and clip markers", () => {
  const doc = glbJson(path.join(root, "client/models/orc_warrior.glb"));
  assert.equal(doc.asset.generator, "gltfpack 1.3");
  assert.ok(doc.extensionsRequired.includes("EXT_meshopt_compression"));
  assert.ok(doc.extensionsRequired.includes("EXT_texture_webp"));

  const nodes = new Map(doc.nodes.map((node, index) => [node.name, { ...node, index }]));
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
  assert.equal(nodes.get("Weapon_Sword").extras.weaponStyle, "sword");
  assert.equal(nodes.get("Weapon_DaggerR").extras.weaponStyle, "dual");
  assert.equal(nodes.get("Weapon_DaggerL").extras.weaponStyle, "dual");
  assert.equal(nodes.get("Weapon_Bow").extras.weaponStyle, "bow");
  assert.equal(nodes.get("Weapon_Staff").extras.weaponStyle, "magic");
  assert.equal(nodes.get("Weapon_Wand").extras.weaponStyle, "necro");
  assert.equal(nodes.get("Orc_Body").extras.slot, "base");

  const bow = nodes.get("Weapon_Bow");
  const bowChild = doc.nodes[bow.children[0]];
  assert.equal(bowChild.name, "BowString");
  const bowMesh = doc.meshes[bowChild.mesh];
  assert.deepEqual(bowMesh.extras.targetNames, ["Draw"]);
  assert.ok(bowMesh.primitives[0].targets);

  const clips = Object.fromEntries(doc.animations.map((clip) => [clip.name, clip.extras || null]));
  const anim = JSON.parse(fs.readFileSync(path.join(root, "assets-src/orc_warrior/orc_warrior_weapons.anim.json"), "utf8"));
  assert.equal(Object.keys(clips).length, 38);
  for (const name of Object.keys(anim.clips)) assert.ok(name in clips, name);
  for (const [name, meta] of Object.entries(anim.clips)) {
    if (meta.impact == null) continue;
    assert.equal(clips[name].impact, meta.impact, name);
  }
  assert.equal(clips.Death, null);
  assert.deepEqual(clips.Attack_spin.hitWindow, undefined);
  assert.deepEqual(anim.clips.Attack_spin.hitWindow, [0.44, 0.78]);
  assert.deepEqual(anim.attackTimeScaleRange, [0.6, 2.0]);

  for (const set of Object.values(anim.sets)) {
    for (const name of [set.idle, set.walk, set.run, set.hit, set.death, ...set.attacks, ...set.casts]) {
      assert.ok(clips[name] !== undefined, name);
    }
  }

  const weightClips = doc.animations.filter((clip) => clip.channels.some((channel) => channel.target.path === "weights"));
  const weightNames = weightClips.map((clip) => clip.name).sort();
  assert.deepEqual(weightNames, ["Attack_bow", "Attack_bow_multishot", "Idle_bow", "Run_bow", "Walk_bow"]);
});
