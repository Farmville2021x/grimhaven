// Headless: a Knight loads orc_warrior.glb, shows the sword, and swings
// Attack_sword on the server's swing clock.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { stepActor } from "../client/animate.js";
import { fitIdleBody } from "../client/fit-body.js";
import { setupGear } from "../client/gear.js";
import { CLASS_LOOKS, MODEL_SIZE, ORC_URL, PLATE_URL } from "../client/looks.js";
import { ATTACK_SHOW } from "../client/motion.js";
import { applyWeaponStyle, clipFor, keepClipExtras } from "../client/orc-weapons.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function stubImages() {
  globalThis.self = globalThis;
  function fakeEl() {
    const listeners = {};
    const el = {
      style: {},
      width: 4,
      height: 4,
      addEventListener(type, fn) {
        (listeners[type] ||= []).push(fn);
      },
      removeEventListener(type, fn) {
        listeners[type] = (listeners[type] || []).filter((item) => item !== fn);
      },
      setAttribute() {},
      set src(value) {
        this._src = value;
        queueMicrotask(() => {
          for (const fn of listeners.load || []) fn.call(el);
        });
      },
      get src() {
        return this._src || "";
      },
    };
    return el;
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
    const tracks = clip.tracks.filter((track) => !track.name.startsWith("Pivot") && !track.name.startsWith("rig."));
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

function visibleWeapons(root) {
  const names = [];
  root.traverse((obj) => {
    if (obj.name && obj.name.startsWith("Weapon_") && obj.visible) names.push(obj.name);
  });
  return names.sort();
}

test("a Knight orc loads with a sword and swings on the server clock", async () => {
  assert.equal(ORC_URL, "/models/orc_warrior.glb");
  assert.equal(MODEL_SIZE.orc, 0.9);
  assert.equal(CLASS_LOOKS.knight.url, ORC_URL);
  assert.equal(CLASS_LOOKS.knight.fallback, PLATE_URL);
  assert.equal(CLASS_LOOKS.knight.height, 42 * MODEL_SIZE.orc);

  stubImages();
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const buf = await readFile(path.join(root, "client/models/orc_warrior.glb"));
  const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await new Promise((resolve, reject) => loader.parse(arrayBuffer, "", resolve, reject));
  keepClipExtras(gltf);

  const model = gltf.scene;
  const actions = bindClips(model, gltf.animations);
  assert.equal(actions.Attack_sword.getClip().userData.impact, 0.51);
  assert.equal(applyWeaponStyle(model, "sword"), "sword");
  assert.deepEqual(visibleWeapons(model), ["Weapon_Sword"]);

  const setSlot = setupGear(model);
  const chest = model.getObjectByName("Armor_Chest");
  const patch = model.getObjectByName("Body_Under_Chest");
  assert.equal(setSlot("chest", false), true);
  assert.equal(chest.visible, false);
  assert.equal(patch.visible, true);
  assert.equal(setSlot("chest", true), true);

  const height = CLASS_LOOKS.knight.height;
  fitIdleBody(model, height, clipFor("sword", "idle"));
  model.updateMatrixWorld(true);
  const fitted = new THREE.Box3();
  const v = new THREE.Vector3();
  model.traverse((obj) => {
    if (!obj.isMesh || (obj.name && obj.name.startsWith("Weapon_")) || (obj.parent && obj.parent.name && obj.parent.name.startsWith("Weapon_"))) return;
    const pos = obj.geometry && obj.geometry.getAttribute("position");
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      obj.getVertexPosition(i, v);
      v.applyMatrix4(obj.matrixWorld);
      fitted.expandByPoint(v);
    }
  });
  const bodyHeight = fitted.max.y - fitted.min.y;
  assert.ok(Math.abs(bodyHeight - height) < 0.05, `body height ${bodyHeight} should be ${height}`);

  const bow = model.getObjectByName("BowString");
  assert.equal(bow.morphTargetInfluences[bow.morphTargetDictionary.Draw], 0);

  const wrap = new THREE.Group();
  wrap.add(model);
  wrap.userData.mixer = model.userData.mixer;
  wrap.userData.actions = actions;
  wrap.userData.rig = "orc";
  wrap.userData.weaponStyle = "sword";
  wrap.userData.attackCursor = 0;
  wrap.userData.bob = model;
  wrap.userData.modelScale = model.scale.x;
  wrap.userData.modelYaw = 0;
  wrap.userData.clip = model.userData.clip;

  const hand = model.getObjectByName("hand_R");
  const idleHand = hand.quaternion.clone();
  stepActor(
    wrap,
    {
      time: 1,
      speed: 0,
      aim: 0.6,
      attacking: true,
      attackLeft: ATTACK_SHOW,
      attackShow: ATTACK_SHOW,
      attackRestart: true,
      dead: false,
    },
    0.32,
  );
  assert.equal(wrap.userData.clip, "Attack_sword");
  assert.equal(wrap.userData.gait, "attack");
  const swing = actions.Attack_sword;
  assert.ok(swing.isRunning());
  assert.ok(swing.time > 0.15 && swing.time < 0.7, `swing time ${swing.time}`);
  assert.ok(hand.quaternion.angleTo(idleHand) > 0.02, "the sword swing should move the hand");

  const mid = swing.time;
  stepActor(
    wrap,
    {
      time: 1.02,
      speed: 0,
      aim: 0.6,
      attacking: true,
      attackLeft: ATTACK_SHOW - 0.32,
      attackShow: ATTACK_SHOW,
      attackRestart: false,
      dead: false,
    },
    1 / 60,
  );
  assert.equal(wrap.userData.clip, "Attack_sword");
  assert.ok(swing.time > mid);

  stepActor(
    wrap,
    {
      time: 2,
      speed: 180,
      moveAngle: 0.2,
      aim: 0.2,
      attacking: false,
      attackLeft: 0,
      attackRestart: false,
      dead: false,
    },
    1 / 60,
  );
  assert.equal(wrap.userData.clip, "Run_sword");
  assert.equal(bow.morphTargetInfluences[bow.morphTargetDictionary.Draw], 0);
});
