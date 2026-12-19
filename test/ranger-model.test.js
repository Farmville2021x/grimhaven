// The ranger file is the orc skeleton with human limb lengths, baked weapons,
// and no helm. Character select holds the bow.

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
import { ATTACK_SHOW } from "../client/motion.js";
import { BOW_MESH_NAME, BOW_NODE_NAME, applyWeaponStyle, clipFor, keepClipExtras } from "../client/orc-weapons.js";
import { bindSkillClips, markOrcSkeleton, remapBowTrack } from "../client/skill-clips.js";
import { tracksForRig } from "../client/rig-clips.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function glbJson(file) {
  const data = fs.readFileSync(file);
  assert.equal(data.subarray(0, 4).toString(), "glTF");
  const jsonLength = data.readUInt32LE(12);
  return JSON.parse(data.subarray(20, 20 + jsonLength).toString("utf8"));
}

test("the ranger model is packed, unhooded, and keeps the orc clips and weapons", () => {
  const file = path.join(root, "client/models/ranger.glb");
  assert.equal(fs.statSync(file).size, 1200852);
  const doc = glbJson(file);
  assert.match(doc.asset.generator, /glTF-Transform/);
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
  assert.equal(nodes.has("Armor_Helm"), false);
  assert.equal(nodes.has("Body_Under_Helm"), false);
  assert.equal(nodes.has("Body_Under_Belt"), false);

  const slots = {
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
  assert.equal(nodes.get("Body_Cloak").extras.slot, "base");
  assert.equal(nodes.get("Body_Quiver").extras.slot, "base");
  assert.equal(nodes.get("Ranger_Body").extras.slot, "base");

  assert.equal(nodes.get("Weapon_Axe").extras.slot, "weapon");
  assert.equal(nodes.get("Weapon_Sword").extras.weaponStyle, "sword");
  assert.equal(nodes.get("Weapon_DaggerR").extras.weaponStyle, "dual");
  assert.equal(nodes.get("Weapon_DaggerL").extras.weaponStyle, "dual");
  assert.equal(nodes.get("Weapon_Bow").extras.weaponStyle, "bow");
  assert.equal(nodes.get("Weapon_Staff").extras.weaponStyle, "magic");
  assert.equal(nodes.get("Weapon_Wand").extras.weaponStyle, "necro");

  const bowMesh = doc.meshes[nodes.get("Weapon_Bow").mesh];
  assert.equal(bowMesh.name, "BowString");
  assert.deepEqual(bowMesh.extras.targetNames, ["Draw"]);
  assert.ok(bowMesh.primitives[0].targets);

  const clips = Object.fromEntries(doc.animations.map((clip) => [clip.name, clip.extras || null]));
  const anim = JSON.parse(fs.readFileSync(path.join(root, "assets-src/orc_warrior/orc_warrior_weapons.anim.json"), "utf8"));
  assert.equal(Object.keys(clips).length, 38);
  for (const name of Object.keys(anim.clips)) assert.ok(name in clips, name);
  const impacts = Object.entries(clips).filter(([, extras]) => extras && extras.impact != null);
  assert.deepEqual(
    impacts.map(([name]) => name).sort(),
    ["Attack", "Attack_heavy", "Attack_leap", "Attack_slam", "Attack_spin", "Attack_sweep"],
  );
  for (const [name, meta] of Object.entries(anim.clips)) {
    if (!clips[name] || clips[name].impact == null) continue;
    assert.equal(clips[name].impact, meta.impact, name);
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

test("a ranger loads at the orc's height, holds a bow, and ignores a missing helm", async () => {
  assert.equal(previewWeaponStyle("ranger"), "bow");
  assert.equal(CLASS_LOOKS.ranger.rig, "orc");
  assert.equal(CLASS_LOOKS.ranger.height, CLASS_LOOKS.knight.height);

  stubImages();
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const buf = await readFile(path.join(root, "client/models/ranger.glb"));
  const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await new Promise((resolve, reject) => loader.parse(arrayBuffer, "", resolve, reject));
  keepClipExtras(gltf);

  const model = gltf.scene;
  const actions = bindClips(model, gltf.animations);
  assert.equal(actions.Attack.getClip().userData.impact, 0.58);
  assert.equal(actions.Attack_bow.getClip().userData && actions.Attack_bow.getClip().userData.shared, undefined);
  assert.equal(model.getObjectByName("Armor_Helm"), undefined);
  assert.equal(model.getObjectByName("Body_Under_Helm"), undefined);

  const style = previewWeaponStyle("ranger");
  assert.equal(applyWeaponStyle(model, style), "bow");
  assert.deepEqual(visibleWeapons(model), ["Weapon_Bow"]);
  const bow = model.getObjectByName("Weapon_Bow");
  assert.equal(bow.morphTargetInfluences[bow.morphTargetDictionary.Draw], 0);

  const setSlot = setupGear(model);
  const chest = model.getObjectByName("Armor_Chest");
  const patch = model.getObjectByName("Body_Under_Chest");
  const belt = model.getObjectByName("Armor_Belt");
  assert.equal(setSlot("helm", false), false);
  assert.equal(setSlot("helm", true), false);
  assert.equal(chest.visible, true);
  assert.equal(patch.visible, false);
  assert.equal(setSlot("chest", false), true);
  assert.equal(chest.visible, false);
  assert.equal(patch.visible, true);
  assert.equal(setSlot("chest", true), true);
  assert.equal(belt.visible, true);
  assert.equal(setSlot("belt", false), true);
  assert.equal(belt.visible, false);
  assert.equal(setSlot("belt", true), true);

  const height = CLASS_LOOKS.ranger.height;
  fitIdleBody(model, height, clipFor(style, "idle"));
  const fitted = bodyBounds(model);
  const bodyHeight = fitted.max.y - fitted.min.y;
  assert.ok(Math.abs(bodyHeight - height) < 0.05, `body height ${bodyHeight} should be ${height}`);

  const wrap = new THREE.Group();
  wrap.add(model);
  wrap.userData.mixer = model.userData.mixer;
  wrap.userData.actions = actions;
  wrap.userData.rig = CLASS_LOOKS.ranger.rig;
  wrap.userData.weaponStyle = style;
  wrap.userData.attackCursor = 0;
  wrap.userData.bob = model;
  wrap.userData.modelScale = model.scale.x;
  wrap.userData.modelYaw = 0;
  wrap.userData.clip = model.userData.clip;

  stepActor(wrap, { time: 0, speed: 0, aim: 0, attacking: false, dead: false }, 1 / 60);
  assert.equal(wrap.userData.clip, "Idle_bow");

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
  assert.equal(wrap.userData.clip, "Attack_bow");
  assert.equal(wrap.userData.gait, "attack");
});

test("the ranger bow mesh name is the node the client shows for a bow", () => {
  const doc = glbJson(path.join(root, "client/models/ranger.glb"));
  const nodes = new Map(doc.nodes.map((node) => [node.name, node]));
  const bowNode = nodes.get(BOW_NODE_NAME);
  assert.ok(bowNode, "ranger.glb needs a Weapon_Bow node");
  assert.equal(nodes.has("BowString"), false, "the ranger bakes the string onto Weapon_Bow");
  const meshName = doc.meshes[bowNode.mesh].name;
  assert.equal(meshName, BOW_MESH_NAME);
  assert.equal(bowNode.extras.weaponStyle, "bow");
  assert.equal(bowNode.extras.slot, "weapon_bow");
  const names = new Set(doc.nodes.map((node) => node.name));
  assert.equal(remapBowTrack("BowString.morphTargetInfluences", names), "Weapon_Bow.morphTargetInfluences");
  assert.equal(remapBowTrack("BowString.morphTargetInfluences", new Set(["BowString", "Weapon_Bow"])), "BowString.morphTargetInfluences");
});

test("equipping a bow shows the ranger bow, and another weapon hides it", async () => {
  stubImages();
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const buf = await readFile(path.join(root, "client/models/ranger.glb"));
  const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await new Promise((resolve, reject) => loader.parse(arrayBuffer, "", resolve, reject));
  const model = gltf.scene;
  assert.equal(applyWeaponStyle(model, "bow"), "bow");
  const bow = model.getObjectByName(BOW_NODE_NAME);
  assert.equal(bow.visible, true);
  assert.equal(bow.frustumCulled, false);
  bow.geometry.computeBoundingSphere();
  assert.ok(bow.geometry.boundingSphere.radius > 0.4, "the bow mesh should have a real size in the hand");
  assert.equal(model.getObjectByName("Weapon_Sword").visible, false);
  assert.equal(applyWeaponStyle(model, "sword"), "sword");
  assert.equal(bow.visible, false);
  assert.equal(model.getObjectByName("Weapon_Sword").visible, true);
  assert.equal(applyWeaponStyle(model, "bow"), "bow");
  assert.equal(bow.visible, true);

  bindClips(model, gltf.animations);
  assert.equal(markOrcSkeleton(model), true);
  const clips = await loadGlb(path.join(root, "client/models/skill_clips_bowspell.meshopt.glb"));
  assert.equal(bindSkillClips(model, clips.animations) >= 1, true);
  const shot = model.userData.actions.Skill_bow_basic_shot;
  assert.ok(shot, "the shared bow clip should bind onto Weapon_Bow");
  const draw = shot.getClip().tracks.some((track) => track.name.startsWith("Weapon_Bow.morph"));
  assert.equal(draw, true);
  shot.play();
  model.userData.mixer.setTime(shot.getClip().duration * 0.5);
  assert.ok(bow.morphTargetInfluences[bow.morphTargetDictionary.Draw] > 0.05, "the string should draw");
});

async function loadGlb(file) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const buf = await readFile(file);
  const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return new Promise((resolve, reject) => loader.parse(arrayBuffer, "", resolve, reject));
}
