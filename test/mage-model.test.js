// The mage file is the orc skeleton with the mage's own mesh, baked weapons,
// and a staff as the default weapon. The hood, robe, and other armor toggle.
// Only the boots have a skin patch in the file.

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
import { CLASS_LOOKS, styleForLook } from "../client/looks.js";
import { ATTACK_SHOW } from "../client/motion.js";
import { applyWeaponStyle, clipFor, keepClipExtras } from "../client/orc-weapons.js";
import { tracksForRig } from "../client/rig-clips.js";
import { markOrcSkeleton } from "../client/skill-clips.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const BONES = [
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
];

function glbJson(file) {
  const data = fs.readFileSync(file);
  assert.equal(data.subarray(0, 4).toString(), "glTF");
  const jsonLength = data.readUInt32LE(12);
  return JSON.parse(data.subarray(20, 20 + jsonLength).toString("utf8"));
}

function parentName(doc, name) {
  const index = doc.nodes.findIndex((node) => node.name === name);
  const parent = doc.nodes.find((node) => (node.children || []).includes(index));
  return parent ? parent.name : null;
}

test("the mage model is packed, rigged like the orc, and keeps the staff, gear, and clips", () => {
  const file = path.join(root, "client/models/mage.glb");
  assert.equal(fs.statSync(file).size, 1162768);
  const doc = glbJson(file);
  assert.match(doc.asset.generator, /glTF-Transform/);
  assert.ok(doc.extensionsRequired.includes("EXT_meshopt_compression"));
  assert.ok(doc.extensionsRequired.includes("EXT_texture_webp"));
  assert.ok(doc.extensionsUsed.includes("KHR_materials_emissive_strength"));

  const nodes = new Map(doc.nodes.map((node, index) => [node.name, { ...node, index }]));
  for (const name of BONES) assert.ok(nodes.has(name), name);
  assert.equal(nodes.get("Mage_Rig").extras.source.includes("orc_warrior.glb"), true);
  for (const name of ["Spellbook", "Spellbook_open", "1H_Wand"]) {
    assert.equal(nodes.has(name), false, name);
  }

  const orc = glbJson(path.join(root, "client/models/orc_warrior.glb"));
  for (const name of BONES) {
    const orcParent = parentName(orc, name);
    const expected = orcParent === "Orc_Rig" ? "Mage_Rig" : orcParent;
    assert.equal(parentName(doc, name), expected, name);
  }
  for (const skin of doc.skins) {
    assert.equal(skin.name, "Mage_Rig");
    assert.equal(skin.joints.length, 25);
  }

  const slots = {
    Armor_Helm: ["helm", "Body_Under_Helm"],
    Armor_Chest: ["chest", "Body_Under_Chest"],
    Armor_Shoulders: ["shoulders", "Body_Under_Shoulders"],
    Armor_Gloves: ["gloves", "Body_Under_Gloves"],
    Armor_Belt: ["belt", "Body_Under_Belt"],
    Armor_Boots: ["boots", "Body_Under_Boots"],
  };
  for (const [name, [slot, patch]] of Object.entries(slots)) {
    assert.equal(nodes.get(name).extras.slot, slot);
    assert.equal(nodes.get(name).extras.hidesBody, patch);
  }
  assert.equal(nodes.has("Body_Under_Boots"), true);
  assert.equal(nodes.get("Body_Under_Boots").extras.bodyPart, "boots");
  for (const missing of ["Body_Under_Helm", "Body_Under_Chest", "Body_Under_Shoulders", "Body_Under_Gloves", "Body_Under_Belt"]) {
    assert.equal(nodes.has(missing), false, missing);
  }
  assert.equal(nodes.get("Mage_Body").extras.slot, "base");

  const rightHand = ["Weapon_Staff", "Weapon_Wand", "Weapon_Sword", "Weapon_DaggerR", "Weapon_Axe"];
  const leftHand = ["Weapon_DaggerL", "Weapon_Bow"];
  for (const name of rightHand) assert.equal(parentName(doc, name), "hand_R_socket", name);
  for (const name of leftHand) assert.equal(parentName(doc, name), "hand_L_socket", name);
  assert.equal(nodes.get("Weapon_Axe").extras.slot, "weapon");
  assert.equal(nodes.get("Weapon_Axe").extras.weaponStyle, "axe");
  assert.equal(nodes.get("Weapon_Sword").extras.weaponStyle, "sword");
  assert.equal(nodes.get("Weapon_DaggerR").extras.weaponStyle, "dual");
  assert.equal(nodes.get("Weapon_DaggerL").extras.weaponStyle, "dual");
  assert.equal(nodes.get("Weapon_Bow").extras.weaponStyle, "bow");
  assert.equal(nodes.get("Weapon_Staff").extras.weaponStyle, "magic");
  assert.equal(nodes.get("Weapon_Wand").extras.weaponStyle, "necro");

  const bowMesh = doc.meshes[nodes.get("Weapon_Bow").mesh];
  assert.equal(bowMesh.name, "Weapon_Bow");
  assert.deepEqual(bowMesh.extras.targetNames, ["Draw"]);
  assert.ok(bowMesh.primitives[0].targets);

  const clips = Object.fromEntries(doc.animations.map((clip) => [clip.name, clip.extras || null]));
  const anim = JSON.parse(fs.readFileSync(path.join(root, "assets-src/orc_warrior/orc_warrior_weapons.anim.json"), "utf8"));
  assert.equal(Object.keys(clips).length, 38);
  for (const name of Object.keys(anim.clips)) assert.ok(name in clips, name);
  const marked = Object.entries(clips).filter(([, extras]) => extras && (extras.impact != null || extras.impacts));
  assert.equal(marked.length, 17);
  for (const [name, meta] of Object.entries(anim.clips)) {
    if (!clips[name]) continue;
    if (meta.impact == null && meta.impacts == null) continue;
    assert.equal(clips[name].impact, meta.impact, name);
    if (meta.impacts) assert.deepEqual(clips[name].impacts, meta.impacts, name);
  }

  const weightNames = doc.animations
    .filter((clip) => clip.channels.some((channel) => channel.target.path === "weights"))
    .map((clip) => clip.name)
    .sort();
  assert.deepEqual(weightNames, ["Attack_bow", "Attack_bow_multishot", "Idle_bow", "Run_bow", "Walk_bow"]);

  const painted = new Set((doc.materials || []).map((material) => material.name));
  for (const name of ["M_T_Mage_Gear", "M_Mage_Weapons", "M_T_Mage_Staff", "M_Mage_CrystalGlow", "M_T_Mage_Body"]) {
    assert.equal(painted.has(name), true, name);
  }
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

test("a mage loads at the orc's height, holds a staff, and toggles the armor it has", async () => {
  assert.equal(previewWeaponStyle("mage"), "magic");
  assert.equal(CLASS_LOOKS.mage.rig, "orc");
  assert.equal(CLASS_LOOKS.mage.height, CLASS_LOOKS.knight.height);
  assert.equal(styleForLook(CLASS_LOOKS.mage, null), "magic");
  assert.equal(styleForLook(CLASS_LOOKS.mage, "bow"), "bow");

  stubImages();
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const buf = await readFile(path.join(root, "client/models/mage.glb"));
  const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await new Promise((resolve, reject) => loader.parse(arrayBuffer, "", resolve, reject));
  keepClipExtras(gltf);

  const model = gltf.scene;
  const actions = bindClips(model, gltf.animations);
  assert.equal(markOrcSkeleton(model), true);
  assert.equal(actions.Cast_magic.getClip().userData.impact, 0.47);
  assert.equal(actions.Attack.getClip().userData.impact, 0.58);
  assert.deepEqual(actions.Attack_dual_flurry.getClip().userData.impacts, [0.19, 0.37, 0.58, 0.79]);

  const style = previewWeaponStyle("mage");
  assert.equal(applyWeaponStyle(model, style), "magic");
  assert.deepEqual(visibleWeapons(model), ["Weapon_Staff"]);
  assert.equal(applyWeaponStyle(model, "sword"), "sword");
  assert.deepEqual(visibleWeapons(model), ["Weapon_Sword"]);
  assert.equal(applyWeaponStyle(model, "bow"), "bow");
  assert.deepEqual(visibleWeapons(model), ["Weapon_Bow"]);
  const bow = model.getObjectByName("Weapon_Bow");
  assert.equal(bow.morphTargetInfluences[bow.morphTargetDictionary.Draw], 0);
  assert.equal(applyWeaponStyle(model, "magic"), "magic");
  assert.deepEqual(visibleWeapons(model), ["Weapon_Staff"]);

  const setSlot = setupGear(model);
  const helm = model.getObjectByName("Armor_Helm");
  const boots = model.getObjectByName("Armor_Boots");
  const patch = model.getObjectByName("Body_Under_Boots");
  const body = model.getObjectByName("Mage_Body");
  assert.equal(helm.visible, true);
  assert.equal(boots.visible, true);
  assert.equal(patch.visible, false);
  assert.equal(body.visible, true);
  assert.equal(setSlot("helm", false), true);
  assert.equal(helm.visible, false);
  assert.equal(model.getObjectByName("Body_Under_Helm"), undefined);
  assert.equal(setSlot("helm", true), true);
  assert.equal(helm.visible, true);
  assert.equal(setSlot("boots", false), true);
  assert.equal(boots.visible, false);
  assert.equal(patch.visible, true);
  assert.equal(setSlot("boots", true), true);
  assert.equal(boots.visible, true);
  assert.equal(patch.visible, false);
  assert.equal(setSlot("belt", false), true);
  assert.equal(model.getObjectByName("Armor_Belt").visible, false);
  assert.equal(body.visible, true);

  const height = CLASS_LOOKS.mage.height;
  fitIdleBody(model, height, clipFor(style, "idle"));
  const fitted = bodyBounds(model);
  const bodyHeight = fitted.max.y - fitted.min.y;
  assert.ok(Math.abs(bodyHeight - height) < 0.05, `body height ${bodyHeight} should be ${height}`);

  const wrap = new THREE.Group();
  wrap.add(model);
  wrap.userData.mixer = model.userData.mixer;
  wrap.userData.actions = actions;
  wrap.userData.rig = CLASS_LOOKS.mage.rig;
  wrap.userData.weaponStyle = style;
  wrap.userData.attackCursor = 0;
  wrap.userData.bob = model;
  wrap.userData.modelScale = model.scale.x;
  wrap.userData.modelYaw = 0;
  wrap.userData.clip = model.userData.clip;

  stepActor(wrap, { time: 0, speed: 0, aim: 0, attacking: false, dead: false }, 1 / 60);
  assert.equal(wrap.userData.clip, "Idle_magic");

  stepActor(
    wrap,
    {
      time: 1,
      speed: 0,
      aim: 0.4,
      attacking: true,
      attackLeft: ATTACK_SHOW,
      attackRestart: true,
      dead: false,
    },
    1 / 60,
  );
  assert.equal(wrap.userData.clip, "Cast_magic");
  assert.equal(wrap.userData.gait, "attack");
});
