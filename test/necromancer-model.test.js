// The necromancer file uses the shared 25-bone orc skeleton with human proportions,
// swappable armor slots, baked weapons (defaulting to the Grave Charm wand), and 38 clips.

import assert from "node:assert/strict";
import fs from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { stepActor } from "../client/animate.js";
import { previewWeaponStyle } from "../client/charicons.js";
import { bodyBounds, fitIdleBody } from "../client/fit-body.js";
import { setupGear } from "../client/gear.js";
import { CLASS_LOOKS } from "../client/looks.js";
import { bindOrcSkillClips, sharesOrcRig } from "../client/necro-anim.js";
import { applyWeaponStyle, clipFor, keepClipExtras } from "../client/orc-weapons.js";
import { tracksForRig } from "../client/rig-clips.js";
import { markOrcSkeleton } from "../client/skill-clips.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function glbJson(file) {
  const data = fs.readFileSync(file);
  assert.equal(data.subarray(0, 4).toString(), "glTF");
  const jsonLength = data.readUInt32LE(12);
  return JSON.parse(data.subarray(20, 20 + jsonLength).toString("utf8"));
}

test("the necromancer model is packed and keeps the shared orc skeleton, gear slots, weapons, and 38 clips", () => {
  const file = path.join(root, "client/models/necromancer.glb");
  assert.equal(fs.statSync(file).size, 1054912);
  const doc = glbJson(file);
  assert.ok(doc.extensionsRequired.includes("EXT_meshopt_compression"));
  assert.ok(doc.extensionsRequired.includes("EXT_texture_webp"));

  const nodes = new Map(doc.nodes.map((node, index) => [node.name, { ...node, index }]));
  for (const name of [
    "root",
    "pelvis",
    "spine1",
    "spine2",
    "chest",
    "neck",
    "head",
    "clavicle_L",
    "clavicle_R",
    "upperarm_L",
    "upperarm_R",
    "forearm_L",
    "forearm_R",
    "hand_L",
    "hand_R",
    "hand_L_socket",
    "hand_R_socket",
    "thigh_L",
    "thigh_R",
    "shin_L",
    "shin_R",
    "foot_L",
    "foot_R",
    "toe_L",
    "toe_R",
  ]) {
    assert.ok(nodes.has(name), name);
  }

  const slots = {
    Armor_Helm: ["helm", "Body_Under_Helm"],
    Armor_Shoulders: ["shoulders", "Body_Under_Shoulders"],
    Armor_Chest: ["chest", "Body_Under_Chest"],
    Armor_Gloves: ["gloves", "Body_Under_Gloves"],
    Armor_Legs: ["legs", "Body_Under_Legs"],
    Armor_Boots: ["boots", "Body_Under_Boots"],
  };
  for (const [name, [slot, patch]] of Object.entries(slots)) {
    assert.equal(nodes.get(name).extras.slot, slot);
    assert.equal(nodes.get(name).extras.hidesBody, patch);
    assert.equal(nodes.get(patch).extras.bodyPart, slot);
  }
  assert.equal(nodes.get("Armor_Belt").extras.slot, "belt");
  assert.equal(nodes.get("Armor_Belt").extras.hidesBody, undefined);
  assert.equal(nodes.get("Necro_Body").extras.slot, "base");

  assert.equal(nodes.get("Weapon_Axe").extras.slot, "weapon");
  assert.equal(nodes.get("Weapon_Sword").extras.weaponStyle, "sword");
  assert.equal(nodes.get("Weapon_DaggerR").extras.weaponStyle, "dual");
  assert.equal(nodes.get("Weapon_DaggerL").extras.weaponStyle, "dual");
  assert.equal(nodes.get("Weapon_Bow").extras.weaponStyle, "bow");
  assert.equal(nodes.get("Weapon_Staff").extras.weaponStyle, "magic");
  assert.equal(nodes.get("Weapon_Wand").extras.weaponStyle, "necro");

  const bowMesh = doc.meshes[nodes.get("Weapon_Bow").mesh];
  assert.deepEqual(bowMesh.extras.targetNames, ["Draw"]);
  assert.ok(bowMesh.primitives[0].targets);

  const clips = Object.fromEntries(doc.animations.map((clip) => [clip.name, clip.extras || null]));
  const anim = JSON.parse(fs.readFileSync(path.join(root, "assets-src/orc_warrior/orc_warrior_weapons.anim.json"), "utf8"));
  assert.equal(Object.keys(clips).length, 38);
  for (const name of Object.keys(anim.clips)) assert.ok(name in clips, name);
});

function stubImages() {
  globalThis.self = globalThis;
  function fakeEl() {
    const listeners = {};
    return {
      style: {},
      width: 4,
      height: 4,
      addEventListener(type, fn) {
        (listeners[type] ||= []).push(fn);
      },
      removeEventListener() {},
      setAttribute() {},
      set src(_value) {
        queueMicrotask(() => {
          for (const fn of listeners.load || []) fn();
        });
      },
      get src() {
        return "";
      },
    };
  }
  globalThis.document = { createElementNS: () => fakeEl() };
  globalThis.Image = class {
    constructor() {
      this.height = 1;
      this.width = 1;
    }
    set src(_value) {
      queueMicrotask(() => this.onload && this.onload());
    }
  };
}

function bindClips(model, srcClips) {
  const clips = srcClips.map((clip) => {
    const shared = !!(clip.userData && clip.userData.shared);
    const tracks = tracksForRig(clip, { shared });
    const next = new THREE.AnimationClip(clip.name, clip.duration, tracks);
    if (clip.userData) next.userData = { ...clip.userData };
    return next;
  });
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clip of clips) actions[clip.name] = mixer.clipAction(clip);
  model.userData.mixer = mixer;
  model.userData.actions = actions;
  return actions;
}

function visibleWeapons(rootNode) {
  const names = [];
  rootNode.traverse((obj) => {
    if (obj.name && obj.name.startsWith("Weapon_") && obj.visible) names.push(obj.name);
  });
  return names.sort();
}

test("a necromancer loads at the orc's height, holds the Grave Charm wand, swaps armor, and binds necro/spell skill clips", async () => {
  assert.equal(previewWeaponStyle("necromancer"), "necro");
  assert.equal(CLASS_LOOKS.necromancer.rig, "orc");
  assert.equal(CLASS_LOOKS.necromancer.height, CLASS_LOOKS.knight.height);

  stubImages();
  const loader = new GLTFLoader();
  await MeshoptDecoder.ready;
  loader.setMeshoptDecoder(MeshoptDecoder);

  async function loadGlb(relPath) {
    const buf = await readFile(path.join(root, relPath));
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    return new Promise((resolve, reject) => loader.parse(ab, "", resolve, reject));
  }

  const [gltf, necroClipsGltf] = await Promise.all([
    loadGlb("client/models/necromancer.glb"),
    loadGlb("client/models/necro_skill_clips.glb"),
  ]);
  keepClipExtras(gltf);
  const model = gltf.scene;
  const actions = bindClips(model, gltf.animations);

  const style = previewWeaponStyle("necromancer");
  assert.equal(applyWeaponStyle(model, style), "necro");
  assert.deepEqual(visibleWeapons(model), ["Weapon_Wand"]);
  assert.equal(applyWeaponStyle(model, "bow"), "bow");
  assert.deepEqual(visibleWeapons(model), ["Weapon_Bow"]);
  assert.equal(applyWeaponStyle(model, "necro"), "necro");

  const setSlot = setupGear(model);
  const helm = model.getObjectByName("Armor_Helm");
  const helmPatch = model.getObjectByName("Body_Under_Helm");
  const chest = model.getObjectByName("Armor_Chest");
  const chestPatch = model.getObjectByName("Body_Under_Chest");
  const belt = model.getObjectByName("Armor_Belt");
  assert.equal(helm.visible, true);
  assert.equal(helmPatch.visible, false);
  assert.equal(setSlot("helm", false), true);
  assert.equal(helm.visible, false);
  assert.equal(helmPatch.visible, true);
  assert.equal(setSlot("helm", true), true);
  assert.equal(chest.visible, true);
  assert.equal(chestPatch.visible, false);
  assert.equal(setSlot("chest", false), true);
  assert.equal(chest.visible, false);
  assert.equal(chestPatch.visible, true);
  assert.equal(setSlot("chest", true), true);
  assert.equal(belt.visible, true);
  assert.equal(setSlot("belt", false), true);
  assert.equal(belt.visible, false);
  assert.equal(setSlot("belt", true), true);

  const height = CLASS_LOOKS.necromancer.height;
  fitIdleBody(model, height, clipFor(style, "idle"));
  const fitted = bodyBounds(model);
  const bodyHeight = fitted.max.y - fitted.min.y;
  assert.ok(Math.abs(bodyHeight - height) < 0.05, `body height ${bodyHeight} should be ${height}`);

  const wrap = new THREE.Group();
  wrap.add(model);
  wrap.userData.mixer = model.userData.mixer;
  wrap.userData.actions = actions;
  wrap.userData.rig = CLASS_LOOKS.necromancer.rig;
  wrap.userData.weaponStyle = style;
  wrap.userData.attackCursor = 0;
  wrap.userData.bob = model;
  wrap.userData.modelScale = model.scale.x;
  wrap.userData.modelYaw = 0;
  wrap.userData.clip = model.userData.clip;

  assert.equal(sharesOrcRig(wrap), true);
  assert.equal(markOrcSkeleton(wrap), true);
  assert.equal(bindOrcSkillClips(wrap, necroClipsGltf.animations), 9);
  assert.ok(actions.Skill_necro_call_skeleton);
  assert.ok(actions.Skill_necro_bone_volley);
  assert.ok(actions.Skill_necro_raise_archer);
  assert.ok(actions.Skill_necro_charnel_detonation);
  assert.ok(actions.Skill_necro_bone_cage);
  assert.ok(actions.Skill_necro_soul_drain);
  assert.ok(actions.Skill_necro_curse_of_rot);
  assert.ok(actions.Skill_necro_grave_command);
  assert.ok(actions.Skill_necro_bone_golem);

  stepActor(wrap, { time: 0, speed: 0, aim: 0, attacking: false, dead: false }, 1 / 60);
  assert.equal(wrap.userData.clip, "Idle_necro");
});
