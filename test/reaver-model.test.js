// The hooded reaver is the orc skeleton with twin daggers in an empty hand.
// Old Tom still wears the KayKit barbarian.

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
import { CLASS_LOOKS, REAVER_URL, lookForEnemy } from "../client/looks.js";
import { ATTACK_SHOW, RIGS } from "../client/motion.js";
import { applyWeaponStyle, clipFor, equippedWeaponStyle, keepClipExtras } from "../client/orc-weapons.js";
import { tracksForRig } from "../client/rig-clips.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function glbJson(file) {
  const data = fs.readFileSync(file);
  assert.equal(data.subarray(0, 4).toString(), "glTF");
  const jsonLength = data.readUInt32LE(12);
  return JSON.parse(data.subarray(20, 20 + jsonLength).toString("utf8"));
}

function triangleCount(doc) {
  let tris = 0;
  for (const mesh of doc.meshes) {
    for (const prim of mesh.primitives) {
      if (prim.indices == null) continue;
      tris += doc.accessors[prim.indices].count / 3;
    }
  }
  return tris;
}

test("the hooded reaver is packed on Orc_Rig, with armor, weapons, and clip markers", () => {
  const file = path.join(root, "client/models/reaver_hooded.glb");
  assert.equal(fs.statSync(file).size, 1028172);
  assert.equal(fs.existsSync(path.join(root, "client/models/reaver.glb")), true);
  const doc = glbJson(file);
  assert.match(doc.asset.generator, /glTF-Transform/);
  assert.ok(doc.extensionsRequired.includes("EXT_meshopt_compression"));
  assert.ok(doc.extensionsRequired.includes("EXT_texture_webp"));
  assert.equal(triangleCount(doc), 19391);

  const skin = doc.skins[0];
  assert.equal(skin.name, "Orc_Rig");
  assert.equal(skin.joints.length, 25);
  const nodes = new Map(doc.nodes.map((node, index) => [node.name, { ...node, index }]));
  for (const index of skin.joints) {
    assert.ok(doc.nodes[index].name, "unnamed joint");
  }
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
    Armor_Cloak: ["cloak", "Body_Under_Cloak"],
    Armor_Chest: ["chest", "Body_Under_Chest"],
    Armor_Shoulders: ["shoulders", "Body_Under_Shoulders"],
    Armor_Gloves: ["gloves", "Body_Under_Gloves"],
    Armor_Belt: ["belt", "Body_Under_Belt"],
    Armor_Legs: ["legs", "Body_Under_Legs"],
    Armor_Boots: ["boots", "Body_Under_Boots"],
  };
  for (const [name, [slot, patch]] of Object.entries(slots)) {
    assert.equal(nodes.get(name).extras.slot, slot, name);
    assert.equal(nodes.get(name).extras.hidesBody, patch, name);
    assert.equal(nodes.get(patch).extras.bodyPart, slot, patch);
  }
  assert.equal(nodes.get("Body").extras.slot, "base");

  assert.equal(nodes.get("Weapon_Axe").extras.slot, "weapon");
  assert.equal(nodes.get("Weapon_Sword").extras.weaponStyle, "sword");
  assert.equal(nodes.get("Weapon_DaggerR").extras.weaponStyle, "dual");
  assert.equal(nodes.get("Weapon_DaggerL").extras.weaponStyle, "dual");
  assert.equal(nodes.get("Weapon_Bow").extras.weaponStyle, "bow");
  assert.equal(nodes.get("Weapon_Staff").extras.weaponStyle, "magic");
  assert.equal(nodes.get("Weapon_Wand").extras.weaponStyle, "necro");

  const bow = nodes.get("Weapon_Bow");
  const bowChild = doc.nodes[bow.children[0]];
  assert.equal(bowChild.name, "BowString");
  const bowMesh = doc.meshes[bowChild.mesh];
  assert.equal(bowMesh.name, "BowString");
  assert.deepEqual(bowMesh.extras.targetNames, ["Draw"]);
  assert.ok(bowMesh.primitives[0].targets);

  const clips = Object.fromEntries(doc.animations.map((clip) => [clip.name, clip.extras || null]));
  const anim = JSON.parse(fs.readFileSync(path.join(root, "assets-src/orc_warrior/orc_warrior_weapons.anim.json"), "utf8"));
  assert.equal(Object.keys(clips).length, 38);
  for (const name of Object.keys(anim.clips)) assert.ok(name in clips, name);
  const impacts = Object.entries(clips).filter(([, extras]) => extras && (extras.impact != null || extras.impacts));
  assert.equal(impacts.length, 17);
  for (const [name, meta] of Object.entries(anim.clips)) {
    if (meta.impact == null) continue;
    assert.equal(clips[name].impact, meta.impact, name);
    if (meta.impacts) assert.deepEqual(clips[name].impacts, meta.impacts, name);
  }

  const weightNames = doc.animations
    .filter((clip) => clip.channels.some((channel) => channel.target.path === "weights"))
    .map((clip) => clip.name)
    .sort();
  assert.deepEqual(weightNames, ["Attack_bow", "Attack_bow_multishot", "Idle_bow", "Run_bow", "Walk_bow"]);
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

test("a reaver loads at the orc's height, holds twin daggers, and toggles every armor slot", async () => {
  assert.equal(REAVER_URL, "/models/reaver_hooded.glb");
  assert.equal(previewWeaponStyle("reaver"), "dual");
  assert.equal(CLASS_LOOKS.reaver.weapon, "dual");
  assert.equal(CLASS_LOOKS.reaver.rig, "orc");
  assert.equal(RIGS[CLASS_LOOKS.reaver.rig], RIGS.orc);
  assert.equal(CLASS_LOOKS.reaver.height, CLASS_LOOKS.knight.height);
  assert.equal(RIGS.reaver.walkClip, "Walking_A");
  assert.equal(lookForEnemy("old_tom").url, "/models/reaver.glb");
  assert.equal(equippedWeaponStyle("sword", { armed: false, unarmed: CLASS_LOOKS.reaver.weapon }), "dual");

  stubImages();
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const buf = await readFile(path.join(root, "client/models/reaver_hooded.glb"));
  const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await new Promise((resolve, reject) => loader.parse(arrayBuffer, "", resolve, reject));
  keepClipExtras(gltf);

  const model = gltf.scene;
  const actions = bindClips(model, gltf.animations);
  assert.equal(actions.Attack.getClip().userData.impact, 0.58);
  assert.deepEqual(actions.Attack_dual.getClip().userData.impacts, [0.3, 0.67]);
  assert.equal(actions.Attack_bow.getClip().userData.impact, 0.5);

  const style = equippedWeaponStyle("sword", { armed: false, unarmed: "dual" });
  assert.equal(applyWeaponStyle(model, style), "dual");
  assert.deepEqual(visibleWeapons(model), ["Weapon_DaggerL", "Weapon_DaggerR"]);

  const shown = {
    sword: ["Weapon_Sword"],
    axe: ["Weapon_Axe"],
    bow: ["Weapon_Bow"],
    magic: ["Weapon_Staff"],
    necro: ["Weapon_Wand"],
    dual: ["Weapon_DaggerL", "Weapon_DaggerR"],
  };
  for (const [next, names] of Object.entries(shown)) {
    assert.equal(applyWeaponStyle(model, next), next);
    assert.deepEqual(visibleWeapons(model), names, next);
  }
  const bow = model.getObjectByName("Weapon_Bow");
  const string = bow.getObjectByName("BowString");
  assert.equal(string.morphTargetInfluences[string.morphTargetDictionary.Draw], 0);
  string.morphTargetInfluences[string.morphTargetDictionary.Draw] = 1;
  applyWeaponStyle(model, "dual");
  assert.equal(string.morphTargetInfluences[string.morphTargetDictionary.Draw], 0);

  const setSlot = setupGear(model);
  assert.deepEqual(Object.keys(model.userData.gearSlots).sort(), [
    "belt",
    "boots",
    "chest",
    "cloak",
    "gloves",
    "helm",
    "legs",
    "shoulders",
  ]);
  for (const slot of Object.keys(model.userData.gearSlots)) {
    const entry = model.userData.gearSlots[slot];
    assert.equal(entry.armor.visible, true, slot);
    assert.equal(setSlot(slot, false), true, slot);
    assert.equal(entry.armor.visible, false, slot);
    if (entry.patch) assert.equal(entry.patch.visible, true, slot);
    assert.equal(setSlot(slot, true), true, slot);
    assert.equal(entry.armor.visible, true, slot);
    if (entry.patch) assert.equal(entry.patch.visible, false, slot);
  }
  assert.equal(model.userData.gearSlots.cloak.patch.name, "Body_Under_Cloak");
  assert.equal(setSlot("cape", false), false);

  const height = CLASS_LOOKS.reaver.height;
  fitIdleBody(model, height, clipFor("dual", "idle"));
  const fitted = bodyBounds(model);
  const bodyHeight = fitted.max.y - fitted.min.y;
  assert.ok(Math.abs(bodyHeight - height) < 0.05, `body height ${bodyHeight} should be ${height}`);

  const wrap = new THREE.Group();
  wrap.add(model);
  wrap.userData.mixer = model.userData.mixer;
  wrap.userData.actions = actions;
  wrap.userData.rig = CLASS_LOOKS.reaver.rig;
  wrap.userData.weaponStyle = "dual";
  wrap.userData.attackCursor = 0;
  wrap.userData.bob = model;
  wrap.userData.modelScale = model.scale.x;
  wrap.userData.modelYaw = 0;
  wrap.userData.clip = model.userData.clip;

  stepActor(wrap, { time: 0, speed: 0, aim: 0, attacking: false, dead: false }, 1 / 60);
  assert.equal(wrap.userData.clip, "Idle_dual");

  stepActor(wrap, { time: 1, speed: 200, aim: 0, attacking: false, dead: false }, 1 / 60);
  assert.equal(wrap.userData.clip, "Run_dual");

  stepActor(
    wrap,
    {
      time: 2,
      speed: 0,
      aim: 0.4,
      attacking: true,
      attackLeft: ATTACK_SHOW,
      attackRestart: true,
      dead: false,
    },
    1 / 60,
  );
  assert.equal(wrap.userData.clip, "Attack_dual");
  assert.equal(wrap.userData.gait, "attack");
});
