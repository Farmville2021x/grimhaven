// Blade skills: the server names the caster, the orc plays the whole clip,
// and the painted swings replace the white sparks.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { stepActor } from "../client/animate.js";
import {
  attachBladeClips,
  bladeClipFor,
  bladeClipName,
  bladeClipTable,
  isBladeCast,
  resolveBladeClip,
} from "../client/blade-skills.js";
import { bladeFxActive, clearBladeFx, initBladeFx, knifeShotCount, spawnBladeFx, syncKnifeShots, updateBladeFx } from "../client/bladefx.js";
import { playSkill } from "../client/gemfx.js";
import { keepClipExtras } from "../client/orc-weapons.js";
import { createGemItem } from "../server/gems.js";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";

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
      removeEventListener() {},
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

function glbJson(file) {
  const data = fs.readFileSync(file);
  assert.equal(data.subarray(0, 4).toString(), "glTF");
  const jsonLength = data.readUInt32LE(12);
  return JSON.parse(data.subarray(20, 20 + jsonLength).toString("utf8"));
}

async function loadGltf(file) {
  const buf = fs.readFileSync(file);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await new Promise((resolve, reject) => {
    loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "", resolve, reject);
  });
  keepClipExtras(gltf);
  return gltf;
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

function wrapModel(model, actions, rig, style) {
  const wrap = new THREE.Group();
  wrap.add(model);
  wrap.userData.mixer = model.userData.mixer;
  wrap.userData.actions = actions;
  wrap.userData.rig = rig;
  wrap.userData.weaponStyle = style;
  wrap.userData.attackCursor = 0;
  wrap.userData.bob = model;
  wrap.userData.modelScale = model.scale.x || 1;
  wrap.userData.modelYaw = 0;
  wrap.userData.clip = model.userData.clip || null;
  return wrap;
}

function quatOf(clip, trackName, time) {
  const track = clip.tracks.find((row) => row.name === trackName);
  assert.ok(track, trackName);
  let index = 0;
  while (index < track.times.length - 1 && track.times[index + 1] <= time + 1e-4) index += 1;
  return new THREE.Quaternion().fromArray(track.values, index * 4);
}

test("the blade clip table matches the anim file and the glb", async () => {
  const anim = JSON.parse(fs.readFileSync(path.join(root, "client/models/blade_skills.anim.json"), "utf8"));
  const table = bladeClipTable();
  assert.deepEqual(Object.keys(table).sort(), Object.keys(anim.clips).sort());
  for (const [name, meta] of Object.entries(anim.clips)) {
    assert.equal(table[name].duration, meta.duration, name);
    assert.equal(table[name].impactTime, meta.impactTime, name);
    assert.deepEqual(table[name].hitWindow, meta.hitWindow, name);
    assert.equal(table[name].gem, meta.gem, name);
    assert.equal(table[name].style, meta.style, name);
  }

  const doc = glbJson(path.join(root, "client/models/blade_skills_orc.glb"));
  assert.equal(doc.skins.length, 1);
  assert.equal(doc.skins[0].name, "Orc_Rig");
  assert.equal(doc.skins[0].joints.length, 25);
  const clips = Object.fromEntries(doc.animations.map((clip) => [clip.name, clip]));
  assert.equal(Object.keys(clips).length, 22);
  for (const [name, meta] of Object.entries(anim.clips)) {
    assert.equal(clips[name].extras.impactTime, meta.impactTime, name);
    assert.deepEqual(clips[name].extras.hitWindow, meta.hitWindow, name);
  }

  stubImages();
  const gltf = await loadGltf(path.join(root, "client/models/blade_skills_orc.glb"));
  for (const clip of gltf.animations) {
    const meta = anim.clips[clip.name];
    assert.ok(Math.abs(clip.duration - meta.duration) < 0.02, `${clip.name} duration ${clip.duration}`);
    assert.equal(clip.userData.impactTime, meta.impactTime);
  }

  for (const name of ["fx_slash_trail.png", "fx_spark.png", "fx_dust_puff.png", "fx_ground_ring.png", "fx_impact_crack.png", "fx_charge_gust.png", "fx_bleed_splatter.png", "fx_parry_flash.png", "fx_shout_wave.png", "fx_fire_flame.png", "fx_leap_shockwave.png", "fx_shadow_mist.png", "fx_thrown_dagger.png", "fx_poison_drop.png", "fx_wind_ribbon.png", "fx_flurry_slash.png"]) {
    assert.equal(fs.existsSync(path.join(root, "client/textures", name)), true, name);
  }
});

test("clip choice follows the weapon, with a sword fallback", () => {
  assert.equal(bladeClipName("basic_swing", "sword"), "Skill_sword_basic_swing");
  assert.equal(bladeClipName("basic_swing", "dual"), "Skill_dual_basic_swing");
  assert.equal(bladeClipName("basic_swing", "axe"), "Skill_sword_basic_swing");
  assert.equal(bladeClipName("heavy_cleave", "dual"), "Skill_sword_heavy_cleave");
  assert.equal(bladeClipName("whirling_reap", "dual"), "Skill_dual_whirling_reap");
  assert.equal(bladeClipName("ram_charge", "sword"), "Skill_sword_ram_charge");
  assert.equal(bladeClipName("ram_charge", "dual"), "Skill_sword_ram_charge");
  assert.equal(bladeClipName("rending_strike", "sword"), "Skill_sword_rending_strike");
  assert.equal(bladeClipName("rending_strike", "dual"), "Skill_dual_rending_strike");
  assert.equal(bladeClipName("riposte", "sword"), "Skill_sword_riposte");
  assert.equal(bladeClipName("riposte", "dual"), "Skill_sword_riposte");
  assert.equal(bladeClipName("dread_shout", "sword"), "Skill_sword_dread_shout");
  assert.equal(bladeClipName("dread_shout", "dual"), "Skill_dual_dread_shout");
  assert.equal(bladeClipName("dread_shout", "axe"), "Skill_sword_dread_shout");
  assert.equal(bladeClipName("pyre_brand", "sword"), "Skill_sword_pyre_brand");
  assert.equal(bladeClipName("pyre_brand", "dual"), "Skill_sword_pyre_brand");
  assert.equal(bladeClipName("judgment_leap", "sword"), "Skill_sword_judgment_leap");
  assert.equal(bladeClipName("judgment_leap", "dual"), "Skill_sword_judgment_leap");
  assert.equal(bladeClipName("shadow_step", "dual"), "Skill_dual_shadow_step");
  assert.equal(bladeClipName("shadow_step", "sword"), "Skill_dual_shadow_step");
  assert.equal(bladeClipName("fan_of_knives", "dual"), "Skill_dual_fan_of_knives");
  assert.equal(bladeClipName("fan_of_knives", "axe"), "Skill_dual_fan_of_knives");
  assert.equal(bladeClipName("serrated_dance", "sword"), "Skill_sword_serrated_dance");
  assert.equal(bladeClipName("serrated_dance", "dual"), "Skill_dual_serrated_dance");
  assert.equal(bladeClipName("serrated_dance", "axe"), "Skill_sword_serrated_dance");
  assert.equal(bladeClipName("venom_edge", "dual"), "Skill_dual_venom_edge");
  assert.equal(bladeClipName("venom_edge", "bow"), null);
  assert.equal(bladeClipName("razor_gale", "dual"), "Skill_dual_razor_gale");
  assert.equal(bladeClipName("razor_gale", "sword"), "Skill_dual_razor_gale");
  assert.equal(bladeClipName("throat_cut", "dual"), "Skill_dual_throat_cut");
  assert.equal(bladeClipName("throat_cut", "axe"), "Skill_dual_throat_cut");
  assert.equal(bladeClipName("tumble", "dual"), "Skill_dual_tumble");
  assert.equal(bladeClipName("tumble", "bow"), null);
  assert.equal(bladeClipName("thousand_cuts", "dual"), "Skill_dual_thousand_cuts");
  assert.equal(bladeClipName("thousand_cuts", "sword"), "Skill_dual_thousand_cuts");
  assert.equal(isBladeCast({ kind: "skill", gemId: "basic_swing", fx: "swing" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "heavy_cleave", fx: "fire" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "basic_swing", fx: "chain" }), false);
  assert.equal(isBladeCast({ kind: "skill", gemId: "ram_charge", fx: "dash" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "rending_strike", fx: "cut" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "rending_strike", fx: "fire" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "riposte", fx: "guard" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "dread_shout", fx: "shout" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "pyre_brand", fx: "brand" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "judgment_leap", fx: "leap" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "judgment_leap", fx: "chain" }), false);
  assert.equal(isBladeCast({ kind: "skill", gemId: "shadow_step", fx: "step" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "fan_of_knives", fx: "knives" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "serrated_dance", fx: "spin" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "serrated_dance", fx: "fire" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "shadow_step", fx: "chain" }), false);
  assert.equal(isBladeCast({ kind: "skill", gemId: "venom_edge", fx: "buff" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "razor_gale", fx: "spin" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "razor_gale", fx: "spin", radius: 44 }), false);
  assert.equal(isBladeCast({ kind: "skill", gemId: "throat_cut", fx: "cut" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "throat_cut", fx: "fire" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "tumble", fx: "dash" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "thousand_cuts", fx: "cut" }), true);
  assert.equal(isBladeCast({ kind: "skill", gemId: "thousand_cuts", fx: "cut", radius: 46 }), false);
  assert.equal(isBladeCast({ kind: "skill", gemId: "pyre_brand", fx: "buff" }), false);
  assert.equal(isBladeCast({ kind: "skill", gemId: "bone_cage", fx: "guard" }), false);

  const actions = {
    Skill_sword_basic_swing: {},
    Skill_sword_heavy_cleave: {},
    Skill_sword_whirling_reap: {},
  };
  assert.equal(resolveBladeClip(actions, "basic_swing", "dual"), "Skill_sword_basic_swing");
  assert.equal(resolveBladeClip(actions, "heavy_cleave", "sword"), "Skill_sword_heavy_cleave");
  assert.equal(resolveBladeClip(actions, "whirling_reap", "dual"), "Skill_sword_whirling_reap");
  actions.Skill_dual_whirling_reap = {};
  assert.equal(resolveBladeClip(actions, "whirling_reap", "dual"), "Skill_dual_whirling_reap");
  assert.equal(bladeClipFor("basic_swing", "sword").impactTime, 0.3);
  actions.Skill_sword_ram_charge = {};
  actions.Skill_sword_rending_strike = {};
  actions.Skill_sword_riposte = {};
  assert.equal(resolveBladeClip(actions, "ram_charge", "dual"), "Skill_sword_ram_charge");
  assert.equal(resolveBladeClip(actions, "rending_strike", "dual"), "Skill_sword_rending_strike");
  assert.equal(resolveBladeClip(actions, "riposte", "axe"), "Skill_sword_riposte");
  actions.Skill_dual_rending_strike = {};
  assert.equal(resolveBladeClip(actions, "rending_strike", "dual"), "Skill_dual_rending_strike");
  assert.equal(bladeClipFor("ram_charge", "sword").impactTime, 0.567);
  assert.equal(bladeClipFor("rending_strike", "dual").impactTime, 0.333);
  assert.equal(bladeClipFor("riposte", "dual").duration, 1.267);
  actions.Skill_sword_dread_shout = {};
  actions.Skill_sword_pyre_brand = {};
  actions.Skill_sword_judgment_leap = {};
  assert.equal(resolveBladeClip(actions, "dread_shout", "dual"), "Skill_sword_dread_shout");
  assert.equal(resolveBladeClip(actions, "pyre_brand", "axe"), "Skill_sword_pyre_brand");
  assert.equal(resolveBladeClip(actions, "judgment_leap", "dual"), "Skill_sword_judgment_leap");
  actions.Skill_dual_dread_shout = {};
  assert.equal(resolveBladeClip(actions, "dread_shout", "dual"), "Skill_dual_dread_shout");
  assert.equal(bladeClipFor("dread_shout", "sword").impactTime, 0.4);
  assert.equal(bladeClipFor("dread_shout", "dual").duration, 1.133);
  assert.equal(bladeClipFor("pyre_brand", "dual").impactTime, 0.467);
  assert.equal(bladeClipFor("judgment_leap", "axe").impactTime, 0.7);
  assert.equal(bladeClipFor("judgment_leap", "sword").duration, 1.4);
  actions.Skill_dual_shadow_step = {};
  actions.Skill_dual_fan_of_knives = {};
  actions.Skill_sword_serrated_dance = {};
  assert.equal(resolveBladeClip(actions, "shadow_step", "dual"), "Skill_dual_shadow_step");
  assert.equal(resolveBladeClip(actions, "fan_of_knives", "sword"), "Skill_dual_fan_of_knives");
  assert.equal(resolveBladeClip(actions, "serrated_dance", "dual"), "Skill_sword_serrated_dance");
  actions.Skill_dual_serrated_dance = {};
  assert.equal(resolveBladeClip(actions, "serrated_dance", "dual"), "Skill_dual_serrated_dance");
  assert.equal(bladeClipFor("shadow_step", "dual").impactTime, 0.433);
  assert.equal(bladeClipFor("fan_of_knives", "dual").duration, 1.0);
  assert.equal(bladeClipFor("serrated_dance", "sword").impactTime, 0.4);
  assert.equal(bladeClipFor("serrated_dance", "dual").duration, 1.333);
  actions.Skill_dual_venom_edge = {};
  actions.Skill_dual_razor_gale = {};
  actions.Skill_dual_throat_cut = {};
  assert.equal(resolveBladeClip(actions, "venom_edge", "dual"), "Skill_dual_venom_edge");
  assert.equal(resolveBladeClip(actions, "venom_edge", "bow"), null);
  assert.equal(resolveBladeClip(actions, "razor_gale", "dual"), "Skill_dual_razor_gale");
  assert.equal(resolveBladeClip(actions, "throat_cut", "sword"), "Skill_dual_throat_cut");
  assert.equal(bladeClipFor("venom_edge", "dual").impactTime, 0.5);
  assert.equal(bladeClipFor("razor_gale", "dual").duration, 1.333);
  assert.equal(bladeClipFor("throat_cut", "dual").impactTime, 0.4);
  actions.Skill_dual_tumble = {};
  actions.Skill_dual_thousand_cuts = {};
  assert.equal(resolveBladeClip(actions, "tumble", "dual"), "Skill_dual_tumble");
  assert.equal(resolveBladeClip(actions, "tumble", "bow"), null);
  assert.equal(resolveBladeClip(actions, "thousand_cuts", "dual"), "Skill_dual_thousand_cuts");
  assert.equal(resolveBladeClip(actions, "thousand_cuts", "sword"), "Skill_dual_thousand_cuts");
  assert.equal(bladeClipFor("tumble", "dual").impactTime, 0.367);
  assert.equal(bladeClipFor("tumble", "dual").duration, 0.967);
  assert.equal(bladeClipFor("thousand_cuts", "dual").duration, 1.4);
  assert.equal(bladeClipFor("thousand_cuts", "dual").impactTime, 0.267);
});

test("an orc plays the whole skill clip and blends back to idle", async () => {
  stubImages();
  const orc = await loadGltf(path.join(root, "client/models/orc_warrior.glb"));
  const skills = await loadGltf(path.join(root, "client/models/blade_skills_orc.glb"));
  const model = orc.scene;
  const actions = bindClips(model, orc.animations);
  const wrap = wrapModel(model, actions, "orc", "sword");
  assert.equal(attachBladeClips(wrap, skills.animations), true);
  assert.ok(actions.Skill_sword_basic_swing);
  assert.ok(actions.Skill_dual_basic_swing);
  assert.ok(actions.Skill_sword_heavy_cleave);
  assert.ok(actions.Skill_sword_whirling_reap);
  assert.ok(actions.Skill_dual_whirling_reap);
  assert.ok(actions.Skill_dual_shadow_step);
  assert.ok(actions.Skill_dual_fan_of_knives);
  assert.ok(actions.Skill_dual_serrated_dance);
  assert.ok(actions.Skill_sword_serrated_dance);
  assert.ok(actions.Skill_dual_venom_edge);
  assert.ok(actions.Skill_dual_razor_gale);
  assert.ok(actions.Skill_dual_throat_cut);
  assert.ok(actions.Skill_dual_tumble);
  assert.ok(actions.Skill_dual_thousand_cuts);

  const idle = actions.Idle_sword.getClip();
  const skill = actions.Skill_sword_basic_swing.getClip();
  for (const bone of ["hand_R", "upperarm_R", "spine1", "root"]) {
    const endPose = quatOf(skill, `${bone}.quaternion`, skill.duration);
    const idlePose = quatOf(idle, `${bone}.quaternion`, 0);
    const gap = endPose.angleTo(idlePose);
    assert.ok(gap < 0.2, `${bone} end pose is ${gap.toFixed(3)} rad from idle`);
  }

  const dt = 1 / 60;
  const pose = { time: 1, speed: 0, aim: 0.4, attacking: false, dead: false };
  for (let i = 0; i < 8; i++) stepActor(wrap, pose, dt);
  assert.equal(wrap.userData.clip, "Idle_sword");

  let elapsed = 0;
  stepActor(wrap, { ...pose, skill: { gemId: "basic_swing", style: "sword", elapsed, gen: 1 } }, dt);
  const swing = actions.Skill_sword_basic_swing;
  assert.equal(wrap.userData.clip, "Skill_sword_basic_swing");
  assert.equal(wrap.userData.gait, "attack");
  assert.equal(swing.timeScale, 1);
  assert.equal(swing.loop, THREE.LoopOnce);
  assert.equal(swing.clampWhenFinished, true);
  assert.ok(swing.time < 0.08, `opened at ${swing.time}, not in the middle of the clip`);

  while (elapsed < skill.duration - dt) {
    elapsed += dt;
    stepActor(wrap, { ...pose, skill: { gemId: "basic_swing", style: "sword", elapsed, gen: 1 } }, dt);
  }
  assert.equal(wrap.userData.clip, "Skill_sword_basic_swing");
  assert.ok(swing.time > skill.duration - 0.08, `stopped early at ${swing.time} of ${skill.duration}`);
  assert.ok(swing.getEffectiveWeight() > 0.9);
  const hand = model.getObjectByName("hand_R");
  const played = hand.quaternion.clone();
  assert.ok(played.angleTo(quatOf(skill, "hand_R.quaternion", skill.duration)) < 0.08);

  stepActor(wrap, { ...pose, skill: { gemId: "basic_swing", style: "sword", elapsed: skill.duration + 0.2, gen: 1 } }, dt);
  assert.equal(wrap.userData.clip, "Idle_sword");
  for (let i = 0; i < 18; i++) stepActor(wrap, pose, dt);
  assert.equal(wrap.userData.clip, "Idle_sword");
  assert.equal(wrap.userData.gait, "idle");
  const idleNow = actions.Idle_sword;
  assert.ok(hand.quaternion.angleTo(quatOf(idle, "hand_R.quaternion", idleNow.time)) < 0.2);
  assert.equal(Number.isFinite(hand.quaternion.x), true);

  wrap.userData.weaponStyle = "dual";
  wrap.userData.seenSkill = 0;
  stepActor(wrap, { ...pose, skill: { gemId: "basic_swing", style: "dual", elapsed: 0, gen: 2 } }, dt);
  assert.equal(wrap.userData.clip, "Skill_dual_basic_swing");

  wrap.userData.seenSkill = 0;
  stepActor(wrap, { ...pose, skill: { gemId: "heavy_cleave", style: "dual", elapsed: 0, gen: 3 } }, dt);
  assert.equal(wrap.userData.clip, "Skill_sword_heavy_cleave");

  const whirl = actions.Skill_sword_whirling_reap;
  const whirlClip = whirl.getClip();
  wrap.userData.weaponStyle = "sword";
  wrap.userData.seenSkill = 0;
  const rootBone = model.getObjectByName("root");
  stepActor(wrap, { ...pose, skill: { gemId: "whirling_reap", style: "sword", elapsed: 0, gen: 4 } }, dt);
  const startYaw = rootBone.quaternion.clone();
  let spun = 0;
  elapsed = dt;
  while (elapsed < 0.7) {
    elapsed += dt;
    stepActor(wrap, { ...pose, skill: { gemId: "whirling_reap", style: "sword", elapsed, gen: 4 } }, dt);
    spun = Math.max(spun, startYaw.angleTo(rootBone.quaternion));
  }
  assert.ok(spun > 1.2, `whirl only turned ${spun.toFixed(2)} rad`);
  while (elapsed < whirlClip.duration - dt) {
    elapsed += dt;
    stepActor(wrap, { ...pose, skill: { gemId: "whirling_reap", style: "sword", elapsed, gen: 4 } }, dt);
  }
  assert.ok(whirl.time > whirlClip.duration - 0.08);
  assert.ok(startYaw.angleTo(rootBone.quaternion) < 0.35, "whirl should finish where it began");
});

test("a KayKit stand-in ignores the orc clips and keeps its pose", async () => {
  const hips = new THREE.Bone();
  hips.name = "hips";
  const idleClip = new THREE.AnimationClip("Idle", 1, [
    new THREE.QuaternionKeyframeTrack("hips.quaternion", [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
  ]);
  const model = new THREE.Group();
  model.add(hips);
  const actions = bindClips(model, [idleClip]);
  const wrap = wrapModel(model, actions, "kaykitKnight", null);
  assert.equal(attachBladeClips(wrap, [{ name: "Skill_sword_basic_swing", tracks: [] }]), false);
  assert.equal(actions.Skill_sword_basic_swing, undefined);

  const dt = 1 / 60;
  assert.doesNotThrow(() => {
    stepActor(wrap, {
      time: 1,
      speed: 0,
      aim: 0.2,
      attacking: false,
      dead: false,
      skill: { gemId: "heavy_cleave", style: "sword", elapsed: 0.2, gen: 1 },
    }, dt);
  });
  assert.equal(wrap.userData.clip, "Idle");
  assert.equal(wrap.userData.gait, "idle");
  assert.ok(hips.quaternion.angleTo(new THREE.Quaternion()) < 0.05);

  assert.doesNotThrow(() => {
    stepActor(wrap, {
      time: 1,
      speed: 120,
      aim: 0.2,
      moveAngle: 0.2,
      attacking: true,
      attackRestart: true,
      attackLeft: 0.4,
      dead: false,
      skill: { gemId: "whirling_reap", style: "dual", elapsed: 0, gen: 2 },
    }, dt);
  });
  for (const gemId of ["ram_charge", "rending_strike", "riposte", "dread_shout", "pyre_brand", "judgment_leap", "shadow_step", "fan_of_knives", "serrated_dance", "venom_edge", "razor_gale", "throat_cut", "tumble", "thousand_cuts"]) {
    assert.doesNotThrow(() => {
      stepActor(wrap, {
        time: 1,
        speed: 0,
        aim: 0.3,
        moveAngle: 0.3,
        attacking: false,
        dead: false,
        skill: { gemId, style: gemId === "rending_strike" ? "dual" : "sword", elapsed: 0.4, gen: 3 },
      }, dt);
    }, gemId);
    assert.equal(wrap.userData.clip, "Idle", gemId);
    assert.equal(wrap.userData.gait, "idle", gemId);
  }
  assert.equal(Number.isFinite(hips.quaternion.x), true);
  assert.ok(hips.quaternion.angleTo(new THREE.Quaternion()) < 0.05);
});

test("blade casts name the caster and still hit", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  player.level = 8;
  player.mana = 80;
  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  rat.maxHp = 100000;
  rat.hp = rat.maxHp;
  world.debug.place(player.id, rat.x - 28, rat.y);

  const host = player.equipment.mainHand;
  const casts = [
    ["basic_swing", "swing"],
    ["heavy_cleave", "cleave"],
    ["whirling_reap", "spin"],
    ["ram_charge", "dash"],
  ];
  casts.forEach(([gemId, fx], index) => {
    const gem = createGemItem(gemId, { uid: gemId });
    const packX = index;
    const packY = 4;
    gem.x = packX;
    gem.y = packY;
    player.inventory.push(gem);
    const socket = host.sockets.findIndex((row) => row && !row.gem);
    assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: socket }).ok, true, gemId);
    world.debug.place(player.id, rat.x - 28, rat.y);
    player.facing = 0;
    const before = rat.hp;
    world.consumeEvents();
    const cast = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
    assert.equal(cast.ok, true, gemId);
    const events = world.consumeEvents();
    const skill = events.find((event) => event.kind === "skill" && event.gemId === gemId);
    assert.ok(skill, gemId);
    assert.equal(skill.id, player.id);
    assert.equal(skill.fx, fx, gemId);
    if (gemId !== "ram_charge") {
      const slash = events.find((event) => event.kind === "slash");
      assert.equal(slash.gemId, gemId);
      assert.equal(slash.id, player.id);
      assert.equal(slash.style, "sword");
      assert.ok(rat.hp < before, `${gemId} should still deal damage`);
    } else {
      assert.ok(rat.hp < before, "ram charge should hit a nearby rat");
      assert.ok(player.x < rat.x, "ram charge should stop on the nearby rat");
    }
    rat.hp = rat.maxHp;
    assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: socket, x: packX, y: packY }).ok, true, gemId);
  });
});

test("ember touch keeps the cleave gem id and still burns", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  player.mana = 40;
  const cleave = createGemItem("heavy_cleave", { uid: "cleave" });
  const touch = createGemItem("ember_touch", { uid: "touch" });
  cleave.x = 0;
  cleave.y = 4;
  touch.x = 1;
  touch.y = 4;
  player.inventory.push(cleave, touch);
  const host = player.equipment.mainHand;
  host.links = [[0, 1]];
  assert.equal(world.socketGem(player.id, { from: "cleave", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(world.socketGem(player.id, { from: "touch", item: host.uid, socketIndex: 1 }).ok, true);
  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  rat.maxHp = 100000;
  rat.hp = rat.maxHp;
  world.debug.place(player.id, rat.x - 28, rat.y);
  player.facing = 0;
  world.consumeEvents();
  const cast = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
  assert.equal(cast.ok, true);
  const skill = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "heavy_cleave");
  assert.equal(skill.id, player.id);
  assert.equal(skill.fx, "fire");
  assert.ok(rat.hp < rat.maxHp || rat.burnUntil > 0);
});

test("the client remembers the caster and skips the white sparks", () => {
  const ada = { style: "dual" };
  const state = { particles: [], players: new Map([["ada", ada]]) };
  const handled = playSkill(state, {
    kind: "skill",
    fx: "swing",
    gemId: "basic_swing",
    id: "ada",
    x: 10,
    y: 20,
    angle: 0.5,
    color: "#fff",
  });
  assert.equal(handled, true);
  assert.equal(state.particles.length, 0);
  assert.equal(state.bladeFx.length, 1);
  assert.equal(state.bladeFx[0].style, "dual");
  assert.equal(state.bladeFx[0].gemId, "basic_swing");
  assert.equal(ada.skillCast.gemId, "basic_swing");
  assert.equal(ada.skillCast.gen, 1);

  playSkill(state, { kind: "skill", fx: "chain", gemId: "basic_swing", id: "ada", x: 1, y: 2, x2: 3, y2: 4, color: "#fff" });
  assert.equal(state.bladeFx.length, 1);
  assert.equal(ada.skillCast.gen, 1);
  assert.ok(state.particles.length > 0);

  const before = state.particles.length;
  playSkill(state, { kind: "skill", fx: "dash", gemId: "ram_charge", id: "ada", x: 1, y: 2, angle: 0.2, color: "#e0a050" });
  assert.equal(state.particles.length, before);
  assert.equal(state.bladeFx.length, 2);
  assert.equal(state.bladeFx[1].gemId, "ram_charge");
  assert.equal(state.bladeFx[1].style, "dual");
  assert.equal(ada.skillCast.gemId, "ram_charge");
  assert.equal(ada.skillCast.gen, 2);

  playSkill(state, { kind: "skill", fx: "cut", gemId: "rending_strike", id: "ada", x: 4, y: 5, angle: 1, color: "#a82828" });
  assert.equal(state.particles.length, before);
  assert.equal(state.bladeFx[2].style, "dual");
  assert.equal(ada.skillCast.gemId, "rending_strike");

  playSkill(state, { kind: "skill", fx: "guard", gemId: "riposte", id: "ada", x: 4, y: 5, angle: 0.4, color: "#d8c48a" });
  assert.equal(state.particles.length, before);
  assert.equal(ada.skillCast.gemId, "riposte");
  assert.equal(ada.skillCast.gen, 4);

  playSkill(state, { kind: "skill", fx: "shout", gemId: "dread_shout", id: "ada", x: 2, y: 3, angle: 0.3, color: "#c8a060" });
  assert.equal(state.particles.length, before);
  assert.equal(state.bladeFx.at(-1).gemId, "dread_shout");
  assert.equal(state.bladeFx.at(-1).style, "dual");
  assert.equal(ada.skillCast.gemId, "dread_shout");
  assert.equal(ada.skillCast.gen, 5);

  const bea = { style: "sword" };
  state.players.set("bea", bea);
  playSkill(state, { kind: "skill", fx: "brand", gemId: "pyre_brand", id: "bea", x: 4, y: 5, angle: 1.1, color: "#ff6a28" });
  assert.equal(state.particles.length, before);
  assert.equal(state.bladeFx.at(-1).gemId, "pyre_brand");
  assert.equal(state.bladeFx.at(-1).style, "sword");
  assert.equal(bea.skillCast.gemId, "pyre_brand");

  playSkill(state, { kind: "skill", fx: "leap", gemId: "judgment_leap", id: "bea", x: 8, y: 1, angle: 0.2, color: "#f0d080" });
  assert.equal(state.particles.length, before);
  assert.equal(state.bladeFx.at(-1).gemId, "judgment_leap");
  assert.equal(bea.skillCast.gemId, "judgment_leap");
  assert.equal(bea.skillCast.gen, 2);

  playSkill(state, { kind: "skill", fx: "chain", gemId: "judgment_leap", id: "bea", x: 1, y: 2, x2: 3, y2: 4, color: "#f0d080" });
  assert.ok(state.particles.length > before);
  assert.equal(bea.skillCast.gen, 2);

  const afterChain = state.particles.length;
  playSkill(state, { kind: "skill", fx: "step", gemId: "shadow_step", id: "ada", x: 12, y: 8, x2: 2, y2: 3, angle: 0.4, color: "#8a9a88" });
  assert.equal(state.particles.length, afterChain);
  assert.equal(state.bladeFx.at(-1).gemId, "shadow_step");
  assert.equal(state.bladeFx.at(-1).x2, 2);
  assert.equal(state.bladeFx.at(-1).y2, 3);
  assert.equal(ada.skillCast.gemId, "shadow_step");
  assert.equal(ada.skillCast.gen, 6);

  playSkill(state, { kind: "skill", fx: "knives", gemId: "fan_of_knives", id: "ada", x: 4, y: 5, angle: 0.2, color: "#c0c8b0", count: 5 });
  assert.equal(state.particles.length, afterChain);
  assert.equal(state.bladeFx.at(-1).gemId, "fan_of_knives");
  assert.equal(state.bladeFx.at(-1).count, 5);
  assert.equal(ada.skillCast.gemId, "fan_of_knives");

  playSkill(state, { kind: "skill", fx: "spin", gemId: "serrated_dance", id: "bea", x: 6, y: 2, angle: 1, color: "#b04040" });
  assert.equal(state.particles.length, afterChain);
  assert.equal(state.bladeFx.at(-1).gemId, "serrated_dance");
  assert.equal(state.bladeFx.at(-1).style, "sword");
  assert.equal(bea.skillCast.gemId, "serrated_dance");

  ada.style = "dual";
  playSkill(state, { kind: "skill", fx: "buff", gemId: "venom_edge", id: "ada", x: 3, y: 4, angle: 0.2, radius: 32, color: "#7dcc4a" });
  assert.equal(state.particles.length, afterChain);
  assert.equal(state.bladeFx.at(-1).gemId, "venom_edge");
  assert.equal(ada.skillCast.gemId, "venom_edge");

  playSkill(state, { kind: "skill", fx: "spin", gemId: "razor_gale", id: "ada", x: 3, y: 4, angle: 0.4, color: "#d0d8e0" });
  assert.equal(state.bladeFx.at(-1).gemId, "razor_gale");
  const galeGen = ada.skillCast.gen;
  const galeFx = state.bladeFx.length;
  playSkill(state, { kind: "skill", fx: "spin", gemId: "razor_gale", id: "ada", x: 3, y: 4, angle: 0.4, radius: 44, arc: 6.3, color: "#d0d8e0" });
  assert.equal(ada.skillCast.gen, galeGen);
  assert.equal(state.bladeFx.length, galeFx);
  assert.equal(state.particles.length, afterChain);

  playSkill(state, { kind: "skill", fx: "cut", gemId: "throat_cut", id: "ada", x: 5, y: 5, angle: 0.1, color: "#e05050" });
  assert.equal(state.bladeFx.at(-1).gemId, "throat_cut");
  assert.equal(ada.skillCast.gemId, "throat_cut");

  const bowman = { style: "bow" };
  state.players.set("bowman", bowman);
  const beforeBow = state.particles.length;
  playSkill(state, { kind: "skill", fx: "buff", gemId: "venom_edge", id: "bowman", x: 2, y: 2, radius: 32, color: "#7dcc4a" });
  assert.ok(state.particles.length > beforeBow);
  assert.equal(bowman.skillCast, undefined);

  const beforeTumble = state.particles.length;
  playSkill(state, { kind: "skill", fx: "dash", gemId: "tumble", id: "ada", x: 1, y: 2, x2: 8, y2: 2, color: "#b8c8a0" });
  assert.equal(state.particles.length, beforeTumble);
  assert.equal(state.bladeFx.at(-1).gemId, "tumble");
  assert.equal(state.bladeFx.at(-1).x2, 8);
  assert.equal(ada.skillCast.gemId, "tumble");
  assert.equal(ada.skillCast.gen, 11);

  playSkill(state, { kind: "skill", fx: "cut", gemId: "thousand_cuts", id: "ada", x: 3, y: 4, angle: 0.2, color: "#f0e0c0" });
  assert.equal(state.bladeFx.at(-1).gemId, "thousand_cuts");
  const cutsGen = ada.skillCast.gen;
  const cutsFx = state.bladeFx.length;
  playSkill(state, { kind: "skill", fx: "cut", gemId: "thousand_cuts", id: "ada", x: 3, y: 4, angle: 0.2, radius: 46, arc: 0.7, color: "#f0e0c0" });
  assert.equal(ada.skillCast.gen, cutsGen);
  assert.equal(state.bladeFx.length, cutsFx);
  assert.equal(state.particles.length, beforeTumble);

  const bowRoll = { style: "bow" };
  state.players.set("bowRoll", bowRoll);
  const beforeBowRoll = state.particles.length;
  playSkill(state, { kind: "skill", fx: "dash", gemId: "tumble", id: "bowRoll", x: 2, y: 2, color: "#b8c8a0" });
  assert.ok(state.particles.length > beforeBowRoll);
  assert.equal(bowRoll.skillCast, undefined);
});

test("painted swings appear on the impact and reuse their meshes", () => {
  const group = new THREE.Group();
  const textures = {};
  for (const name of ["slash", "spark", "dust", "ring", "crack", "gust", "bleed", "parry", "shout", "flame", "shock", "mist", "dagger", "poison", "wind", "flurry"]) textures[name] = new THREE.Texture();
  initBladeFx(group, { textures });
  assert.equal(group.children.length, 22);

  const basic = spawnBladeFx({ gemId: "basic_swing", style: "sword", x: 4, y: 8, angle: 0.2, id: "ada", fx: "swing" });
  assert.equal(basic.arc.visible, false);
  assert.equal(basic.sparks.visible, false);
  updateBladeFx(0.05, () => null);
  assert.equal(basic.arc.visible, false);
  updateBladeFx(0.27, () => null);
  assert.equal(basic.arc.visible, true);
  assert.equal(basic.sparks.visible, true);
  assert.ok(basic.arc.material.opacity > 0.2);
  const arcMaterial = basic.arc.material;
  const sparkMaterial = basic.sparks.material;
  const arcGeo = basic.arc.geometry;

  clearBladeFx();
  assert.equal(bladeFxActive(), 0);
  assert.equal(basic.group.visible, false);

  const again = spawnBladeFx({ gemId: "basic_swing", style: "dual", x: 1, y: 1, angle: 1, id: "ada", fx: "swing" });
  assert.equal(again.group.uuid, basic.group.uuid);
  assert.equal(again.arc.material, arcMaterial);
  assert.equal(again.sparks.material, sparkMaterial);
  assert.equal(again.arc.geometry, arcGeo);

  const cleave = spawnBladeFx({ gemId: "heavy_cleave", style: "sword", x: 3, y: 3, angle: 0, id: "bea", fx: "cleave" });
  assert.notEqual(cleave.group.uuid, basic.group.uuid);
  assert.equal(cleave.crack.visible, false);
  assert.equal(cleave.arc.geometry === arcGeo, false);
  updateBladeFx(0.41, () => ({ position: { x: 12, z: 9 }, rotation: { y: 0.4 } }));
  assert.equal(cleave.crack.visible, true);
  assert.equal(cleave.sparks.visible, true);
  assert.ok(cleave.dust.some((puff) => puff.visible));
  assert.equal(cleave.group.position.x, 12);
  assert.equal(cleave.group.position.z, 9);
  assert.equal(cleave.group.rotation.y, 0.4);

  const whirl = spawnBladeFx({ gemId: "whirling_reap", style: "dual", x: 0, y: 0, angle: 0, id: "cara", fx: "spin" });
  assert.equal(whirl.ring.visible, false);
  updateBladeFx(0.3, () => null);
  assert.equal(whirl.ring.visible, true);
  assert.equal(whirl.ground.visible, true);
  assert.equal(whirl.sparks.visible, true);
  const spun = whirl.ring.rotation.y;
  updateBladeFx(0.05, () => null);
  assert.ok(whirl.ring.rotation.y > spun);

  clearBladeFx();
  const ram = spawnBladeFx({ gemId: "ram_charge", style: "dual", x: 2, y: 2, angle: 0.4, id: "ada", fx: "dash", color: "#e0a050" });
  assert.equal(ram.gust.material.map, textures.gust);
  assert.equal(ram.arc.visible, false);
  assert.equal(ram.gust.visible, false);
  updateBladeFx(0.25, () => null);
  assert.equal(ram.gust.visible, true);
  assert.equal(ram.ground.visible, false);
  assert.ok(ram.dust.some((puff) => puff.visible));
  assert.equal(ram.gust.material.color.getHex(), 0xe0a050);
  const gustMaterial = ram.gust.material;
  const ramSparkMaterial = ram.sparks.material;
  updateBladeFx(0.32, () => ({ position: { x: 6, z: 4 }, rotation: { y: 1.1 } }));
  assert.equal(ram.ground.visible, true);
  assert.equal(ram.sparks.visible, true);
  assert.equal(ram.group.position.x, 2);
  assert.equal(ram.group.position.z, 2);
  assert.equal(ram.group.rotation.y, 1.1);

  clearBladeFx();
  const againRam = spawnBladeFx({ gemId: "ram_charge", style: "sword", x: 0, y: 0, angle: 0, id: "ada", fx: "dash", color: "#e0a050" });
  assert.equal(againRam.group.uuid, ram.group.uuid);
  assert.equal(againRam.gust.material, gustMaterial);
  assert.equal(againRam.sparks.material, ramSparkMaterial);

  clearBladeFx();
  const swordCut = spawnBladeFx({ gemId: "rending_strike", style: "sword", x: 0, y: 0, angle: 0, id: "bea", fx: "cut", color: "#a82828" });
  assert.equal(swordCut.bleed.material.map, textures.bleed);
  assert.equal(swordCut.arc.material.color.getHex(), 0xa82828);
  updateBladeFx(0.1, () => null);
  assert.equal(swordCut.arc.visible, false);
  assert.equal(swordCut.bleed.visible, false);
  updateBladeFx(0.26, () => null);
  assert.equal(swordCut.arc.visible, true);
  assert.equal(swordCut.arcB.visible, false);
  assert.equal(swordCut.bleed.visible, true);
  updateBladeFx(0.04, () => null);
  assert.equal(swordCut.sparks.visible, true);
  const swordGeo = swordCut.arc.geometry;
  const cutMaterial = swordCut.arc.material;

  clearBladeFx();
  const dualCut = spawnBladeFx({ gemId: "rending_strike", style: "dual", x: 0, y: 0, angle: 0, id: "cara", fx: "cut", color: "#a82828" });
  updateBladeFx(0.34, () => null);
  assert.equal(dualCut.arc.visible, true);
  assert.equal(dualCut.arcB.visible, true);
  assert.equal(dualCut.bleed.visible, true);
  assert.equal(dualCut.sparks.visible, true);
  assert.notEqual(dualCut.arc.geometry, swordGeo);
  assert.equal(dualCut.arc.geometry, dualCut.arcB.geometry);

  clearBladeFx();
  const fired = spawnBladeFx({ gemId: "rending_strike", style: "sword", x: 0, y: 0, angle: 0, id: "bea", fx: "fire", color: "#ff6a28" });
  assert.equal(fired.arc.material, cutMaterial);
  assert.equal(fired.arc.material.color.getHex(), 0xff6a28);
  assert.equal(fired.bleed.material.color.getHex(), 0xff6a28);
  assert.equal(fired.sparksUser[0].color.getHex(), 0xff6a28);

  clearBladeFx();
  const riposte = spawnBladeFx({ gemId: "riposte", style: "sword", x: 1, y: 1, angle: 0.2, id: "ada", fx: "guard", color: "#d8c48a" });
  assert.equal(riposte.parry.material.map, textures.parry);
  updateBladeFx(0.4, () => null);
  assert.equal(riposte.parry.visible, true);
  assert.equal(riposte.ground.visible, true);
  assert.equal(riposte.arc.visible, false);
  assert.equal(riposte.sparks.visible, false);
  assert.equal(riposte.parry.material.color.getHex(), 0xd8c48a);
  updateBladeFx(0.333, () => null);
  assert.equal(riposte.parry.visible, false);
  assert.equal(riposte.arc.visible, true);
  assert.equal(riposte.sparks.visible, true);
  const riposteMaterial = riposte.arc.material;

  clearBladeFx();
  const chilled = spawnBladeFx({ gemId: "riposte", style: "dual", x: 0, y: 0, angle: 0, id: "ada", fx: "guard", color: "#9fd4ff" });
  assert.equal(chilled.arc.material, riposteMaterial);
  assert.equal(chilled.arc.material.color.getHex(), 0x9fd4ff);
  assert.equal(chilled.parry.material.color.getHex(), 0x9fd4ff);
  updateBladeFx(0.4, () => null);
  assert.equal(chilled.parry.visible, true);

  clearBladeFx();
  const shout = spawnBladeFx({ gemId: "dread_shout", style: "dual", x: 1, y: 1, angle: 0.2, id: "ada", fx: "shout", color: "#c8a060" });
  assert.equal(shout.wave.material.map, textures.shout);
  assert.equal(shout.waveB.material.map, textures.shout);
  assert.equal(shout.ground.material.map, textures.ring);
  assert.equal(shout.wave.visible, false);
  assert.equal(shout.ground.visible, false);
  updateBladeFx(0.1, () => null);
  assert.equal(shout.wave.visible, false);
  assert.equal(shout.sparks.visible, false);
  updateBladeFx(0.3, () => ({ position: { x: 5, z: 7 }, rotation: { y: 0.6 } }));
  assert.equal(shout.wave.visible, true);
  assert.equal(shout.ground.visible, true);
  assert.equal(shout.sparks.visible, true);
  assert.ok(shout.dust.some((puff) => puff.visible));
  assert.equal(shout.wave.material.color.getHex(), 0xc8a060);
  assert.equal(shout.group.position.x, 5);
  assert.equal(shout.group.position.z, 7);
  const waveMaterial = shout.wave.material;
  const shoutSpark = shout.sparks.material;
  updateBladeFx(0.16, () => null);
  assert.equal(shout.waveB.visible, true);
  assert.ok(shout.waveB.scale.x > shout.wave.scale.x * 0.4);

  clearBladeFx();
  const shoutAgain = spawnBladeFx({ gemId: "dread_shout", style: "sword", x: 0, y: 0, angle: 0, id: "ada", fx: "shout", color: "#c8a060" });
  assert.equal(shoutAgain.group.uuid, shout.group.uuid);
  assert.equal(shoutAgain.wave.material, waveMaterial);
  assert.equal(shoutAgain.sparks.material, shoutSpark);

  clearBladeFx();
  const chilledShout = spawnBladeFx({ gemId: "dread_shout", style: "sword", x: 0, y: 0, angle: 0, id: "ada", fx: "shout", color: "#9fd4ff" });
  assert.equal(chilledShout.wave.material, waveMaterial);
  assert.equal(chilledShout.wave.material.color.getHex(), 0x9fd4ff);
  assert.equal(chilledShout.ground.material.color.getHex(), 0x9fd4ff);
  updateBladeFx(0.42, () => null);
  assert.equal(chilledShout.sparksUser[0].color.getHex(), 0x9fd4ff);

  clearBladeFx();
  const pyre = spawnBladeFx({ gemId: "pyre_brand", style: "dual", x: 0, y: 0, angle: 0.4, id: "bea", fx: "brand", color: "#ff6a28" });
  assert.equal(pyre.arc.material.map, textures.slash);
  assert.equal(pyre.flames[0].material.map, textures.flame);
  assert.equal(pyre.arc.material.color.getHex(), 0xff6a28);
  assert.equal(pyre.arcB.material.color.getHex(), 0xffaa33);
  updateBladeFx(0.2, () => null);
  assert.equal(pyre.arc.visible, false);
  assert.equal(pyre.ground.visible, false);
  assert.equal(pyre.flames.every((flame) => !flame.visible), true);
  updateBladeFx(0.2, () => null);
  assert.equal(pyre.arc.visible, true);
  assert.equal(pyre.arcB.visible, true);
  assert.ok(pyre.flames.some((flame) => flame.visible));
  assert.equal(pyre.ground.visible, false);
  const pyreMaterial = pyre.arc.material;
  const flameMaterial = pyre.flames[0].material;
  updateBladeFx(0.1, () => null);
  assert.equal(pyre.ground.visible, true);
  assert.equal(pyre.sparks.visible, true);
  assert.equal(pyre.ground.material.color.getHex(), 0xff3a1c);
  assert.ok(pyre.sparksUser.some((seed) => seed.vy > 10));

  clearBladeFx();
  const pyreAgain = spawnBladeFx({ gemId: "pyre_brand", style: "sword", x: 0, y: 0, angle: 0, id: "bea", fx: "brand", color: "#ff6a28" });
  assert.equal(pyreAgain.group.uuid, pyre.group.uuid);
  assert.equal(pyreAgain.arc.material, pyreMaterial);
  assert.equal(pyreAgain.flames[0].material, flameMaterial);
  assert.equal(pyreAgain.arc.geometry, pyre.arc.geometry);

  clearBladeFx();
  const coldPyre = spawnBladeFx({ gemId: "pyre_brand", style: "sword", x: 0, y: 0, angle: 0, id: "bea", fx: "brand", color: "#9fd4ff" });
  assert.equal(coldPyre.arc.material, pyreMaterial);
  assert.equal(coldPyre.arc.material.color.getHex(), 0x9fd4ff);
  assert.equal(coldPyre.arcB.material.color.getHex(), 0x9fd4ff);
  assert.equal(coldPyre.flames[0].material.color.getHex(), 0x9fd4ff);
  updateBladeFx(0.48, () => null);
  assert.equal(coldPyre.sparksUser[0].color.getHex(), 0x9fd4ff);

  clearBladeFx();
  const leap = spawnBladeFx({ gemId: "judgment_leap", style: "axe", x: 3, y: 3, angle: 1, id: "cara", fx: "leap", color: "#f0d080" });
  assert.equal(leap.shock.material.map, textures.shock);
  assert.equal(leap.crack.material.map, textures.crack);
  assert.equal(leap.arc.material.color.getHex(), 0xf0d080);
  updateBladeFx(0.3, () => null);
  assert.equal(leap.arc.visible, false);
  assert.equal(leap.shock.visible, false);
  assert.equal(leap.crack.visible, false);
  assert.equal(leap.sparks.visible, false);
  updateBladeFx(0.45, () => ({ position: { x: 11, z: 2 }, rotation: { y: 0.8 } }));
  assert.equal(leap.arc.visible, true);
  assert.equal(leap.shock.visible, true);
  assert.equal(leap.ground.visible, true);
  assert.equal(leap.crack.visible, true);
  assert.equal(leap.sparks.visible, true);
  assert.ok(leap.dust.some((puff) => puff.visible));
  assert.equal(leap.group.position.x, 11);
  assert.equal(leap.group.rotation.y, 0.8);
  const shockMaterial = leap.shock.material;
  const leapSpark = leap.sparks.material;
  updateBladeFx(0.5, () => null);
  assert.equal(leap.crack.visible, true);
  assert.equal(leap.shock.visible, false);

  clearBladeFx();
  const leapAgain = spawnBladeFx({ gemId: "judgment_leap", style: "sword", x: 0, y: 0, angle: 0, id: "cara", fx: "leap", color: "#f0d080" });
  assert.equal(leapAgain.group.uuid, leap.group.uuid);
  assert.equal(leapAgain.shock.material, shockMaterial);
  assert.equal(leapAgain.sparks.material, leapSpark);

  clearBladeFx();
  const firedLeap = spawnBladeFx({ gemId: "judgment_leap", style: "sword", x: 0, y: 0, angle: 0, id: "cara", fx: "leap", color: "#ff6a28" });
  assert.equal(firedLeap.shock.material, shockMaterial);
  assert.equal(firedLeap.arc.material.color.getHex(), 0xff6a28);
  assert.equal(firedLeap.shock.material.color.getHex(), 0xff6a28);
  assert.equal(firedLeap.ground.material.color.getHex(), 0xff6a28);
  updateBladeFx(0.75, () => null);
  assert.equal(firedLeap.sparksUser[0].color.getHex(), 0xff6a28);
  assert.equal(firedLeap.shock.visible, true);

  clearBladeFx();
  const step = spawnBladeFx({ gemId: "shadow_step", style: "dual", x: 20, y: 8, x2: 4, y2: 8, angle: 0, id: "ada", fx: "step", color: "#8a9a88" });
  assert.equal(step.mist[0].material.map, textures.mist);
  assert.equal(step.ground.material.map, textures.ring);
  assert.equal(step.arc.material.color.getHex(), 0x8a9a88);
  updateBladeFx(0.08, () => ({ position: { x: 40, z: 8 }, rotation: { y: 0.3 } }));
  assert.equal(step.group.position.x, 20);
  assert.equal(step.group.position.z, 8);
  assert.ok(step.mist.some((puff) => puff.visible));
  assert.equal(step.groundB.visible, true);
  assert.equal(step.arc.visible, false);
  updateBladeFx(0.36, () => null);
  assert.equal(step.arc.visible, true);
  assert.equal(step.arcB.visible, true);
  assert.equal(step.ground.visible, true);
  assert.equal(step.sparks.visible, true);
  const mistMaterial = step.mist[0].material;
  const stepSpark = step.sparks.material;

  clearBladeFx();
  const stepAgain = spawnBladeFx({ gemId: "shadow_step", style: "dual", x: 0, y: 0, angle: 0, id: "ada", fx: "step", color: "#8a9a88" });
  assert.equal(stepAgain.group.uuid, step.group.uuid);
  assert.equal(stepAgain.mist[0].material, mistMaterial);
  assert.equal(stepAgain.sparks.material, stepSpark);

  clearBladeFx();
  const chilledStep = spawnBladeFx({ gemId: "shadow_step", style: "dual", x: 0, y: 0, angle: 0, id: "ada", fx: "step", color: "#9fd4ff" });
  assert.equal(chilledStep.arc.material.color.getHex(), 0x9fd4ff);
  assert.equal(chilledStep.mist[0].material.color.getHex(), 0x9fd4ff);
  updateBladeFx(0.45, () => null);
  assert.equal(chilledStep.sparksUser[0].color.getHex(), 0x9fd4ff);

  clearBladeFx();
  const knives = spawnBladeFx({ gemId: "fan_of_knives", style: "dual", x: 1, y: 1, angle: 0.2, id: "bea", fx: "knives", color: "#c0c8b0", count: 5 });
  assert.equal(knives.knives[0].material.map, textures.dagger);
  assert.equal(knives.streaks[0].material.map, textures.slash);
  assert.equal(knives.parry.material.map, textures.spark);
  updateBladeFx(0.2, () => null);
  assert.equal(knives.parry.visible, false);
  assert.equal(knives.knives.every((knife) => !knife.visible), true);
  updateBladeFx(0.18, () => ({ position: { x: 7, z: 3 }, rotation: { y: 0.5 } }));
  assert.equal(knives.parry.visible, true);
  assert.ok(knives.knives.filter((knife) => knife.visible).length >= 5);
  assert.ok(knives.streaks.some((streak) => streak.visible));
  assert.equal(knives.sparks.visible, true);
  assert.equal(knives.group.position.x, 7);
  const daggerMaterial = knives.knives[0].material;
  const knifeSpark = knives.sparks.material;

  clearBladeFx();
  const knivesAgain = spawnBladeFx({ gemId: "fan_of_knives", style: "dual", x: 0, y: 0, angle: 0, id: "bea", fx: "knives", color: "#c0c8b0", count: 5 });
  assert.equal(knivesAgain.group.uuid, knives.group.uuid);
  assert.equal(knivesAgain.knives[0].material, daggerMaterial);
  assert.equal(knivesAgain.sparks.material, knifeSpark);

  clearBladeFx();
  const firedKnives = spawnBladeFx({ gemId: "fan_of_knives", style: "dual", x: 0, y: 0, angle: 0, id: "bea", fx: "knives", color: "#ff6a28", count: 5 });
  assert.equal(firedKnives.knives[0].material.color.getHex(), 0xff6a28);
  assert.equal(firedKnives.parry.material.color.getHex(), 0xff6a28);
  updateBladeFx(0.38, () => null);
  assert.equal(firedKnives.sparksUser[0].color.getHex(), 0xff6a28);

  const shotNow = 1000;
  const handled = syncKnifeShots([
    { id: "k1", gemId: "fan_of_knives", fx: "knives", x: 3, y: 4, vx: 10, vy: 0, color: "#c0c8b0", at: shotNow },
    { id: "k2", gemId: "fan_of_knives", fx: "knives", x: 5, y: 6, vx: 0, vy: 12, color: "#c0c8b0", at: shotNow },
    { id: "arrow", gemId: "basic_shot", x: 0, y: 0, vx: 1, vy: 0 },
  ], shotNow);
  assert.equal(handled.has("k1"), true);
  assert.equal(handled.has("k2"), true);
  assert.equal(handled.has("arrow"), false);
  assert.equal(knifeShotCount(), 2);
  syncKnifeShots([{ id: "k1", gemId: "fan_of_knives", fx: "knives", x: 8, y: 4, vx: 10, vy: 0, at: shotNow }], shotNow);
  assert.equal(knifeShotCount(), 1);

  clearBladeFx();
  const dance = spawnBladeFx({ gemId: "serrated_dance", style: "dual", x: 0, y: 0, angle: 0, id: "cara", fx: "spin", color: "#b04040" });
  assert.equal(dance.ring.material.map, textures.slash);
  assert.equal(dance.bleed.material.map, textures.bleed);
  assert.equal(dance.ground.material.map, textures.ring);
  assert.equal(dance.ring.material.color.getHex(), 0xb04040);
  updateBladeFx(0.1, () => null);
  assert.equal(dance.ring.visible, false);
  assert.equal(dance.bleed.visible, false);
  updateBladeFx(0.22, () => ({ position: { x: 9, z: 2 }, rotation: { y: 0.7 } }));
  assert.equal(dance.ring.visible, true);
  assert.equal(dance.ringB.visible, true);
  assert.equal(dance.ground.visible, true);
  const spunDance = dance.ring.rotation.y;
  updateBladeFx(0.1, () => null);
  assert.ok(dance.ring.rotation.y > spunDance);
  assert.equal(dance.bleed.visible, true);
  assert.equal(dance.sparks.visible, true);
  assert.equal(dance.group.position.x, 9);
  const danceMaterial = dance.ring.material;
  const danceSpark = dance.sparks.material;

  clearBladeFx();
  const swordDance = spawnBladeFx({ gemId: "serrated_dance", style: "sword", x: 0, y: 0, angle: 0, id: "cara", fx: "spin", color: "#b04040" });
  assert.equal(swordDance.group.uuid, dance.group.uuid);
  assert.equal(swordDance.ring.material, danceMaterial);
  assert.equal(swordDance.sparks.material, danceSpark);
  updateBladeFx(0.42, () => null);
  assert.equal(swordDance.ring.visible, true);

  clearBladeFx();
  const chilledDance = spawnBladeFx({ gemId: "serrated_dance", style: "sword", x: 0, y: 0, angle: 0, id: "cara", fx: "spin", color: "#9fd4ff" });
  assert.equal(chilledDance.ring.material.color.getHex(), 0x9fd4ff);
  assert.equal(chilledDance.bleed.material.color.getHex(), 0x9fd4ff);
  updateBladeFx(0.42, () => null);
  assert.equal(chilledDance.sparksUser[0].color.getHex(), 0x9fd4ff);

  clearBladeFx();
  const venom = spawnBladeFx({ gemId: "venom_edge", style: "dual", x: 0, y: 0, angle: 0, id: "ada", fx: "buff", color: "#7dcc4a" });
  assert.equal(venom.mist[0].material.map, textures.poison);
  assert.equal(venom.ground.material.map, textures.ring);
  assert.equal(venom.ground.material.color.getHex(), 0xb6e08a);
  updateBladeFx(0.2, () => null);
  assert.equal(venom.mist.every((puff) => !puff.visible), true);
  assert.equal(venom.ground.visible, false);
  updateBladeFx(0.32, () => ({ position: { x: 5, z: 1 }, rotation: { y: 0.4 } }));
  assert.ok(venom.mist.some((puff) => puff.visible));
  assert.equal(venom.ground.visible, true);
  assert.equal(venom.group.position.x, 5);
  const poisonMaterial = venom.mist[0].material;

  clearBladeFx();
  const venomAgain = spawnBladeFx({ gemId: "venom_edge", style: "dual", x: 0, y: 0, angle: 0, id: "ada", fx: "buff", color: "#7dcc4a" });
  assert.equal(venomAgain.group.uuid, venom.group.uuid);
  assert.equal(venomAgain.mist[0].material, poisonMaterial);

  clearBladeFx();
  const chilledVenom = spawnBladeFx({ gemId: "venom_edge", style: "dual", x: 0, y: 0, angle: 0, id: "ada", fx: "buff", color: "#9fd4ff" });
  assert.equal(chilledVenom.mist[0].material.color.getHex(), 0x9fd4ff);
  assert.equal(chilledVenom.ground.material.color.getHex(), 0x9fd4ff);

  clearBladeFx();
  const gale = spawnBladeFx({ gemId: "razor_gale", style: "dual", x: 0, y: 0, angle: 0, id: "bea", fx: "spin", color: "#d0d8e0" });
  assert.equal(gale.ring.material.map, textures.slash);
  assert.equal(gale.ribbons[0].material.map, textures.wind);
  assert.equal(gale.ground.material.map, textures.ring);
  assert.equal(gale.ring.material.color.getHex(), 0xd0d8e0);
  updateBladeFx(0.08, () => null);
  assert.equal(gale.ring.visible, false);
  assert.equal(gale.ribbons.every((ribbon) => !ribbon.visible), true);
  updateBladeFx(0.28, () => ({ position: { x: 8, z: 3 }, rotation: { y: 0.6 } }));
  assert.equal(gale.ring.visible, true);
  assert.equal(gale.ringB.visible, true);
  assert.equal(gale.ground.visible, true);
  assert.ok(gale.ribbons.some((ribbon) => ribbon.visible));
  const spunGale = gale.ring.rotation.y;
  updateBladeFx(0.12, () => null);
  assert.ok(gale.ring.rotation.y > spunGale);
  assert.equal(gale.sparks.visible, true);
  assert.equal(gale.group.position.x, 8);
  const galeMaterial = gale.ring.material;
  const galeSpark = gale.sparks.material;
  const ribbonMaterial = gale.ribbons[0].material;

  clearBladeFx();
  const galeAgain = spawnBladeFx({ gemId: "razor_gale", style: "dual", x: 0, y: 0, angle: 0, id: "bea", fx: "spin", color: "#d0d8e0" });
  assert.equal(galeAgain.group.uuid, gale.group.uuid);
  assert.equal(galeAgain.ring.material, galeMaterial);
  assert.equal(galeAgain.sparks.material, galeSpark);
  assert.equal(galeAgain.ribbons[0].material, ribbonMaterial);

  clearBladeFx();
  const firedGale = spawnBladeFx({ gemId: "razor_gale", style: "dual", x: 0, y: 0, angle: 0, id: "bea", fx: "spin", color: "#ff6a28" });
  assert.equal(firedGale.ring.material.color.getHex(), 0xff6a28);
  assert.equal(firedGale.ribbons[0].material.color.getHex(), 0xff6a28);
  updateBladeFx(0.36, () => null);
  assert.equal(firedGale.sparksUser[0].color.getHex(), 0xff6a28);

  clearBladeFx();
  const cut = spawnBladeFx({ gemId: "throat_cut", style: "dual", x: 0, y: 0, angle: 0, id: "cara", fx: "cut", color: "#e05050" });
  assert.equal(cut.arc.material.map, textures.slash);
  assert.equal(cut.bleed.material.map, textures.bleed);
  assert.equal(cut.parry.material.map, textures.spark);
  assert.equal(cut.arc.material.color.getHex(), 0xe05050);
  updateBladeFx(0.2, () => null);
  assert.equal(cut.arc.visible, false);
  assert.equal(cut.bleed.visible, false);
  updateBladeFx(0.22, () => ({ position: { x: 4, z: 6 }, rotation: { y: 0.2 } }));
  assert.equal(cut.arc.visible, true);
  assert.equal(cut.parry.visible, true);
  assert.equal(cut.bleed.visible, true);
  assert.equal(cut.sparks.visible, true);
  assert.equal(cut.group.position.x, 4);
  const throatMaterial = cut.arc.material;
  const throatSpark = cut.sparks.material;

  clearBladeFx();
  const cutAgain = spawnBladeFx({ gemId: "throat_cut", style: "dual", x: 0, y: 0, angle: 0, id: "cara", fx: "cut", color: "#e05050" });
  assert.equal(cutAgain.group.uuid, cut.group.uuid);
  assert.equal(cutAgain.arc.material, throatMaterial);
  assert.equal(cutAgain.sparks.material, throatSpark);

  clearBladeFx();
  const chilledCut = spawnBladeFx({ gemId: "throat_cut", style: "dual", x: 0, y: 0, angle: 0, id: "cara", fx: "cut", color: "#9fd4ff" });
  assert.equal(chilledCut.arc.material.color.getHex(), 0x9fd4ff);
  assert.equal(chilledCut.bleed.material.color.getHex(), 0x9fd4ff);
  updateBladeFx(0.42, () => null);
  assert.equal(chilledCut.sparksUser[0].color.getHex(), 0x9fd4ff);

  clearBladeFx();
  const tumble = spawnBladeFx({ gemId: "tumble", style: "dual", x: 20, y: 8, x2: 4, y2: 8, angle: 0, id: "ada", fx: "dash", color: "#b8c8a0" });
  assert.equal(tumble.gust.material.map, textures.gust);
  assert.equal(tumble.ribbons[0].material.map, textures.wind);
  assert.equal(tumble.ground.material.map, textures.ring);
  assert.equal(tumble.dust[0].material.map, textures.dust);
  assert.equal(tumble.ground.material.color.getHex(), 0xb8c8a0);
  updateBladeFx(0.04, () => null);
  assert.equal(tumble.gust.visible, false);
  updateBladeFx(0.2, () => ({ position: { x: 18, z: 8 }, rotation: { y: 0.3 } }));
  assert.equal(tumble.gust.visible, true);
  assert.ok(tumble.ribbons.some((ribbon) => ribbon.visible));
  assert.ok(tumble.dust.some((puff) => puff.visible));
  assert.ok(tumble.mist.some((puff) => puff.visible));
  updateBladeFx(0.16, () => ({ position: { x: 18, z: 8 }, rotation: { y: 0.3 } }));
  assert.equal(tumble.ground.visible, true);
  assert.equal(tumble.group.position.x, 18);
  const tumbleMaterial = tumble.gust.material;
  const tumbleRibbon = tumble.ribbons[0].material;

  clearBladeFx();
  const tumbleAgain = spawnBladeFx({ gemId: "tumble", style: "dual", x: 0, y: 0, angle: 0, id: "ada", fx: "dash", color: "#b8c8a0" });
  assert.equal(tumbleAgain.group.uuid, tumble.group.uuid);
  assert.equal(tumbleAgain.gust.material, tumbleMaterial);
  assert.equal(tumbleAgain.ribbons[0].material, tumbleRibbon);

  clearBladeFx();
  const chilledTumble = spawnBladeFx({ gemId: "tumble", style: "dual", x: 0, y: 0, angle: 0, id: "ada", fx: "dash", color: "#9fd4ff" });
  assert.equal(chilledTumble.gust.material.color.getHex(), 0x9fd4ff);
  assert.equal(chilledTumble.ribbons[0].material.color.getHex(), 0x9fd4ff);
  assert.equal(chilledTumble.ground.material.color.getHex(), 0x9fd4ff);

  clearBladeFx();
  const flurry = spawnBladeFx({ gemId: "thousand_cuts", style: "dual", x: 0, y: 0, angle: 0, id: "bea", fx: "cut", color: "#f0e0c0" });
  assert.equal(flurry.arc.material.map, textures.flurry);
  assert.equal(flurry.arcB.material.map, textures.flurry);
  assert.equal(flurry.streaks[0].material.map, textures.flurry);
  assert.equal(flurry.ground.material.map, textures.ring);
  assert.equal(flurry.arc.material.color.getHex(), 0xf0e0c0);
  updateBladeFx(0.02, () => null);
  assert.equal(flurry.arc.visible, false);
  updateBladeFx(0.06, () => ({ position: { x: 6, z: 2 }, rotation: { y: 0.5 } }));
  assert.equal(flurry.arc.visible, true);
  assert.equal(flurry.sparks.visible, true);
  updateBladeFx(0.12, () => null);
  assert.ok(flurry.arc.visible || flurry.arcB.visible || flurry.streaks.some((streak) => streak.visible));
  assert.equal(flurry.ground.visible, true);
  assert.equal(flurry.group.position.x, 6);
  const flurryMaterial = flurry.arc.material;
  const flurrySpark = flurry.sparks.material;

  clearBladeFx();
  const flurryAgain = spawnBladeFx({ gemId: "thousand_cuts", style: "dual", x: 0, y: 0, angle: 0, id: "bea", fx: "cut", color: "#f0e0c0" });
  assert.equal(flurryAgain.group.uuid, flurry.group.uuid);
  assert.equal(flurryAgain.arc.material, flurryMaterial);
  assert.equal(flurryAgain.sparks.material, flurrySpark);

  clearBladeFx();
  const firedFlurry = spawnBladeFx({ gemId: "thousand_cuts", style: "dual", x: 0, y: 0, angle: 0, id: "bea", fx: "cut", color: "#ff6a28" });
  assert.equal(firedFlurry.arc.material.color.getHex(), 0xff6a28);
  assert.equal(firedFlurry.streaks[0].material.color.getHex(), 0xff6a28);
  updateBladeFx(0.08, () => null);
  assert.equal(firedFlurry.sparksUser[0].color.getHex(), 0xff6a28);

  const meshesBefore = group.children.length;
  for (let i = 0; i < 8; i++) spawnBladeFx({ gemId: i % 2 ? "dread_shout" : "judgment_leap", style: "sword", x: i, y: 0, angle: 0, fx: i % 2 ? "shout" : "leap" });
  assert.equal(group.children.length, meshesBefore);
  assert.equal(shoutAgain.wave.material, waveMaterial);
  assert.equal(firedLeap.shock.material, shockMaterial);

  const before = group.children.length;
  for (let i = 0; i < 10; i++) spawnBladeFx({ gemId: "basic_swing", style: "sword", x: i, y: 0, angle: 0, fx: "swing" });
  assert.equal(group.children.length, before);
  assert.ok(bladeFxActive() <= 6);

  updateBladeFx(3, () => null);
  assert.equal(bladeFxActive(), 0);
  for (const child of group.children) assert.equal(child.visible, false);
});

test("ram charge, rending strike, and riposte play the whole clip", async () => {
  stubImages();
  const orc = await loadGltf(path.join(root, "client/models/orc_warrior.glb"));
  const skills = await loadGltf(path.join(root, "client/models/blade_skills_orc.glb"));
  const model = orc.scene;
  const actions = bindClips(model, orc.animations);
  const wrap = wrapModel(model, actions, "orc", "sword");
  assert.equal(attachBladeClips(wrap, skills.animations), true);
  for (const name of ["Skill_sword_ram_charge", "Skill_sword_rending_strike", "Skill_dual_rending_strike", "Skill_sword_riposte"]) {
    assert.ok(actions[name], name);
  }

  const dt = 1 / 60;
  const pose = { time: 1, speed: 0, aim: 0.4, attacking: false, dead: false };
  for (let i = 0; i < 8; i++) stepActor(wrap, pose, dt);

  const plays = [
    ["ram_charge", "sword", "Skill_sword_ram_charge", "Idle_sword"],
    ["rending_strike", "sword", "Skill_sword_rending_strike", "Idle_sword"],
    ["rending_strike", "dual", "Skill_dual_rending_strike", "Idle_dual"],
    ["riposte", "sword", "Skill_sword_riposte", "Idle_sword"],
    ["ram_charge", "dual", "Skill_sword_ram_charge", "Idle_dual"],
    ["riposte", "axe", "Skill_sword_riposte", "Idle_sword"],
  ];
  let gen = 1;
  for (const [gemId, style, clipName, idleName] of plays) {
    wrap.userData.weaponStyle = style === "dual" ? "dual" : "sword";
    wrap.userData.seenSkill = 0;
    const action = actions[clipName];
    const clip = action.getClip();
    const restName = clipName.includes("_dual_") ? "Idle_dual" : "Idle_sword";
    const idle = actions[restName].getClip();
    for (const bone of ["hand_R", "upperarm_R", "spine1"]) {
      const endPose = quatOf(clip, `${bone}.quaternion`, clip.duration);
      const idlePose = quatOf(idle, `${bone}.quaternion`, 0);
      const startPose = quatOf(clip, `${bone}.quaternion`, 0);
      assert.ok(endPose.angleTo(idlePose) < 0.25, `${clipName} ${bone} end is ${endPose.angleTo(idlePose).toFixed(3)} rad from idle`);
      assert.ok(startPose.angleTo(idlePose) < 0.25, `${clipName} ${bone} start is ${startPose.angleTo(idlePose).toFixed(3)} rad from idle`);
    }
    let elapsed = 0;
    stepActor(wrap, { ...pose, skill: { gemId, style, elapsed, gen } }, dt);
    assert.equal(wrap.userData.clip, clipName, gemId);
    assert.equal(action.timeScale, 1, clipName);
    assert.equal(action.loop, THREE.LoopOnce, clipName);
    assert.equal(action.clampWhenFinished, true, clipName);
    assert.ok(action.time < 0.08, `${clipName} opened at ${action.time}`);
    while (elapsed < clip.duration - dt) {
      elapsed += dt;
      stepActor(wrap, { ...pose, skill: { gemId, style, elapsed, gen } }, dt);
    }
    assert.equal(wrap.userData.clip, clipName, gemId);
    assert.ok(action.time > clip.duration - 0.08, `${clipName} stopped early at ${action.time} of ${clip.duration}`);
    assert.ok(action.getEffectiveWeight() > 0.9, clipName);
    const hand = model.getObjectByName("hand_R");
    const gap = hand.quaternion.angleTo(quatOf(clip, "hand_R.quaternion", clip.duration));
    assert.ok(gap < 0.12, `${clipName} hand gap ${gap.toFixed(3)} at t ${action.time.toFixed(3)}/${clip.duration.toFixed(3)} weight ${action.getEffectiveWeight().toFixed(3)}`);
    stepActor(wrap, { ...pose, skill: { gemId, style, elapsed: clip.duration + 0.2, gen } }, dt);
    assert.equal(wrap.userData.clip, idleName, gemId);
    for (let i = 0; i < 12; i++) stepActor(wrap, { ...pose, speed: 0 }, dt);
    assert.equal(wrap.userData.gait, "idle", gemId);
    assert.equal(Number.isFinite(hand.quaternion.x), true);
    gen += 1;
  }

  wrap.userData.weaponStyle = "sword";
  wrap.userData.seenSkill = 0;
  const ramClip = actions.Skill_sword_ram_charge.getClip();
  const runOn = 3.7 * (wrap.userData.modelScale || 1) * 1.2;
  stepActor(wrap, { ...pose, skill: { gemId: "ram_charge", style: "sword", elapsed: 0, gen } }, dt);
  let elapsed = dt;
  while (elapsed < ramClip.duration - dt) {
    elapsed += dt;
    stepActor(wrap, { ...pose, skill: { gemId: "ram_charge", style: "sword", elapsed, gen } }, dt);
  }
  stepActor(wrap, {
    ...pose,
    speed: Math.max(80, runOn + 40),
    moveAngle: 0.4,
    skill: { gemId: "ram_charge", style: "sword", elapsed: ramClip.duration + 0.2, gen },
  }, dt);
  assert.equal(wrap.userData.gait, "run");
  assert.ok(wrap.userData.clip === "Run_sword" || wrap.userData.clip === "Run", wrap.userData.clip);
});

test("ram charge, rending strike, and riposte name the caster and keep their numbers", () => {
  const defs = JSON.parse(fs.readFileSync(path.join(root, "data/gems.json"), "utf8"));
  const byId = Object.fromEntries(defs.map((row) => [row.id, row]));
  assert.equal(byId.ram_charge.shape.kind, "dash");
  assert.equal(byId.ram_charge.shape.distance, 150);
  assert.equal(byId.ram_charge.shape.damage, 1.6);
  assert.equal(byId.ram_charge.shape.radius, 26);
  assert.equal(byId.ram_charge.mana, 10);
  assert.equal(byId.ram_charge.cooldown, 2.1);
  assert.equal(byId.ram_charge.color, "#e0a050");
  assert.equal(byId.rending_strike.shape.kind, "melee");
  assert.equal(byId.rending_strike.shape.damage, 1.35);
  assert.equal(byId.rending_strike.shape.bleed, 0.55);
  assert.equal(byId.rending_strike.shape.range, 48);
  assert.equal(byId.rending_strike.shape.arc, 0.7);
  assert.equal(byId.rending_strike.mana, 10);
  assert.equal(byId.rending_strike.cooldown, 1.1);
  assert.equal(byId.rending_strike.color, "#a82828");
  assert.equal(byId.riposte.shape.kind, "guard");
  assert.equal(byId.riposte.shape.duration, 4);
  assert.equal(byId.riposte.shape.reduction, 0);
  assert.equal(byId.riposte.mana, 8);
  assert.equal(byId.riposte.cooldown, 6);
  assert.equal(byId.riposte.color, "#d8c48a");

  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  player.level = 20;
  player.mana = 200;
  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  rat.maxHp = 100000;
  rat.hp = rat.maxHp;
  const host = player.equipment.mainHand;

  const casts = [
    ["ram_charge", "dash", 10, 2.1],
    ["rending_strike", "cut", 10, 1.1],
    ["riposte", "guard", 8, 6],
  ];
  casts.forEach(([gemId, fx, mana, cooldown], index) => {
    const gem = createGemItem(gemId, { uid: gemId });
    gem.x = index;
    gem.y = 4;
    player.inventory.push(gem);
    const socket = host.sockets.findIndex((row) => row && !row.gem);
    assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: socket }).ok, true, gemId);
    world.debug.place(player.id, rat.x - 28, rat.y);
    player.facing = 0;
    const x0 = player.x;
    const y0 = player.y;
    const before = rat.hp;
    world.consumeEvents();
    const cast = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
    assert.equal(cast.ok, true, gemId);
    assert.equal(cast.mana, mana, gemId);
    const events = world.consumeEvents();
    const skill = events.find((event) => event.kind === "skill" && event.gemId === gemId);
    assert.ok(skill, gemId);
    assert.equal(skill.id, player.id, gemId);
    assert.equal(skill.fx, fx, gemId);
    assert.equal(skill.color, byId[gemId].color, gemId);
    assert.equal(Number.isFinite(skill.angle), true, gemId);
    const ready = player.skillReady[gem.uid];
    assert.ok(ready > 0, gemId);
    if (gemId === "ram_charge") {
      const moved = Math.hypot(player.x - x0, player.y - y0);
      assert.ok(moved > 0 && moved <= 156.01, `ram moved ${moved}`);
      assert.ok(player.x < rat.x, "ram charge stops on the rat instead of sailing past");
      assert.ok(rat.hp < before, "ram charge hits the nearby rat");
      const boom = events.find((event) => event.kind === "explosion");
      assert.equal(boom.gemId, "ram_charge");
      assert.equal(boom.id, player.id);
      assert.ok(Math.hypot(boom.x - player.x, boom.y - player.y) < 0.05, "ram nova lands at the impact");
      assert.ok(Math.hypot(skill.x - player.x, skill.y - player.y) < 0.05, "ram skill event uses the impact");
    }
    if (gemId === "rending_strike") {
      const slash = events.find((event) => event.kind === "slash");
      assert.equal(slash.gemId, gemId);
      assert.equal(slash.id, player.id);
      assert.ok(rat.hp < before, "rending strike should still cut");
      assert.ok((rat.gemDots || []).some((row) => row.kind === "bleed"));
    }
    if (gemId === "riposte") {
      assert.equal(rat.hp, before);
      assert.equal(player.gemAura.riposte, 1);
      assert.equal(player.gemAura.reduction, 0);
      assert.ok(Math.abs(player.gemAura.until - ready - (4 - cooldown)) < 0.05);
    }
    rat.hp = rat.maxHp;
    rat.gemDots = [];
    assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: socket, x: index, y: 4 }).ok, true, gemId);
  });

  const ram = createGemItem("ram_charge", { uid: "ram2" });
  const chill = createGemItem("grave_chill", { uid: "chill" });
  ram.x = 6;
  ram.y = 4;
  chill.x = 7;
  chill.y = 4;
  player.inventory.push(ram, chill);
  host.links = [[0, 1]];
  assert.equal(world.socketGem(player.id, { from: "ram2", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(world.socketGem(player.id, { from: "chill", item: host.uid, socketIndex: 1 }).ok, true);
  world.debug.place(player.id, rat.x - 28, rat.y);
  player.mana = 200;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);
  const chilled = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "ram_charge");
  assert.equal(chilled.id, player.id);
  assert.equal(chilled.fx, "dash");
  assert.equal(chilled.color, "#9fd4ff");
  assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: 0, x: 6, y: 4 }).ok, true);
  assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: 1, x: 7, y: 4 }).ok, true);

  const rend = createGemItem("rending_strike", { uid: "rend2" });
  const touch = createGemItem("ember_touch", { uid: "touch2" });
  rend.x = 8;
  rend.y = 4;
  touch.x = 9;
  touch.y = 4;
  player.inventory.push(rend, touch);
  assert.equal(world.socketGem(player.id, { from: "rend2", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(world.socketGem(player.id, { from: "touch2", item: host.uid, socketIndex: 1 }).ok, true);
  world.debug.place(player.id, rat.x - 28, rat.y);
  rat.hp = rat.maxHp;
  player.mana = 200;
  player.facing = 0;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);
  const fired = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "rending_strike");
  assert.equal(fired.id, player.id);
  assert.equal(fired.fx, "fire");
  assert.equal(fired.color, "#ff6a28");
  assert.ok(rat.hp < rat.maxHp);
});

test("dread shout, pyre brand, and judgment leap play the whole clip", async () => {
  stubImages();
  const orc = await loadGltf(path.join(root, "client/models/orc_warrior.glb"));
  const skills = await loadGltf(path.join(root, "client/models/blade_skills_orc.glb"));
  const model = orc.scene;
  const actions = bindClips(model, orc.animations);
  const wrap = wrapModel(model, actions, "orc", "sword");
  assert.equal(attachBladeClips(wrap, skills.animations), true);
  for (const name of ["Skill_sword_dread_shout", "Skill_dual_dread_shout", "Skill_sword_pyre_brand", "Skill_sword_judgment_leap"]) {
    assert.ok(actions[name], name);
  }

  const dt = 1 / 60;
  const pose = { time: 1, speed: 0, aim: 0.4, attacking: false, dead: false };
  for (let i = 0; i < 8; i++) stepActor(wrap, pose, dt);

  const plays = [
    ["dread_shout", "sword", "Skill_sword_dread_shout", "Idle_sword"],
    ["dread_shout", "dual", "Skill_dual_dread_shout", "Idle_dual"],
    ["pyre_brand", "sword", "Skill_sword_pyre_brand", "Idle_sword"],
    ["pyre_brand", "dual", "Skill_sword_pyre_brand", "Idle_dual"],
    ["judgment_leap", "sword", "Skill_sword_judgment_leap", "Idle_sword"],
    ["judgment_leap", "axe", "Skill_sword_judgment_leap", "Idle_sword"],
    ["dread_shout", "axe", "Skill_sword_dread_shout", "Idle_sword"],
  ];
  let gen = 1;
  for (const [gemId, style, clipName, idleName] of plays) {
    wrap.userData.weaponStyle = style === "dual" ? "dual" : "sword";
    wrap.userData.seenSkill = 0;
    const action = actions[clipName];
    const clip = action.getClip();
    const restName = clipName.includes("_dual_") ? "Idle_dual" : "Idle_sword";
    const idle = actions[restName].getClip();
    for (const bone of ["hand_R", "upperarm_R", "spine1"]) {
      const endPose = quatOf(clip, `${bone}.quaternion`, clip.duration);
      const idlePose = quatOf(idle, `${bone}.quaternion`, 0);
      const startPose = quatOf(clip, `${bone}.quaternion`, 0);
      assert.ok(endPose.angleTo(idlePose) < 0.25, `${clipName} ${bone} end is ${endPose.angleTo(idlePose).toFixed(3)} rad from idle`);
      assert.ok(startPose.angleTo(idlePose) < 0.25, `${clipName} ${bone} start is ${startPose.angleTo(idlePose).toFixed(3)} rad from idle`);
    }
    let elapsed = 0;
    stepActor(wrap, { ...pose, skill: { gemId, style, elapsed, gen } }, dt);
    assert.equal(wrap.userData.clip, clipName, gemId);
    assert.equal(action.timeScale, 1, clipName);
    assert.equal(action.loop, THREE.LoopOnce, clipName);
    assert.equal(action.clampWhenFinished, true, clipName);
    assert.ok(action.time < 0.08, `${clipName} opened at ${action.time}`);
    while (elapsed < clip.duration - dt) {
      elapsed += dt;
      stepActor(wrap, { ...pose, skill: { gemId, style, elapsed, gen } }, dt);
    }
    assert.equal(wrap.userData.clip, clipName, gemId);
    assert.ok(action.time > clip.duration - 0.08, `${clipName} stopped early at ${action.time} of ${clip.duration}`);
    assert.ok(action.getEffectiveWeight() > 0.9, clipName);
    const hand = model.getObjectByName("hand_R");
    const gap = hand.quaternion.angleTo(quatOf(clip, "hand_R.quaternion", clip.duration));
    assert.ok(gap < 0.12, `${clipName} hand gap ${gap.toFixed(3)} at t ${action.time.toFixed(3)}/${clip.duration.toFixed(3)} weight ${action.getEffectiveWeight().toFixed(3)}`);
    stepActor(wrap, { ...pose, skill: { gemId, style, elapsed: clip.duration + 0.2, gen } }, dt);
    assert.equal(wrap.userData.clip, idleName, gemId);
    for (let i = 0; i < 12; i++) stepActor(wrap, { ...pose, speed: 0 }, dt);
    assert.equal(wrap.userData.gait, "idle", gemId);
    assert.equal(Number.isFinite(hand.quaternion.x), true);
    gen += 1;
  }
});

test("dread shout, pyre brand, and judgment leap name the caster and keep their numbers", () => {
  const defs = JSON.parse(fs.readFileSync(path.join(root, "data/gems.json"), "utf8"));
  const byId = Object.fromEntries(defs.map((row) => [row.id, row]));
  assert.equal(byId.dread_shout.shape.kind, "shout");
  assert.equal(byId.dread_shout.shape.radius, 110);
  assert.equal(byId.dread_shout.shape.duration, 5);
  assert.equal(byId.dread_shout.shape.less, 0.22);
  assert.equal(byId.dread_shout.mana, 10);
  assert.equal(byId.dread_shout.cooldown, 7);
  assert.equal(byId.dread_shout.color, "#c8a060");
  assert.equal(byId.pyre_brand.shape.kind, "buff");
  assert.equal(byId.pyre_brand.shape.duration, 8);
  assert.equal(byId.pyre_brand.shape.burn, true);
  assert.equal(byId.pyre_brand.mana, 12);
  assert.equal(byId.pyre_brand.cooldown, 8);
  assert.equal(byId.pyre_brand.color, "#ff6a28");
  assert.equal(byId.judgment_leap.shape.kind, "leap");
  assert.equal(byId.judgment_leap.shape.distance, 180);
  assert.equal(byId.judgment_leap.shape.radius, 54);
  assert.equal(byId.judgment_leap.shape.damage, 2);
  assert.equal(byId.judgment_leap.mana, 16);
  assert.equal(byId.judgment_leap.cooldown, 3.2);
  assert.equal(byId.judgment_leap.color, "#f0d080");

  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  player.level = 40;
  player.mana = 400;
  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  rat.maxHp = 100000;
  rat.hp = rat.maxHp;
  const host = player.equipment.mainHand;

  const casts = [
    ["dread_shout", "shout", 10, 7],
    ["pyre_brand", "brand", 12, 8],
    ["judgment_leap", "leap", 16, 3.2],
  ];
  casts.forEach(([gemId, fx, mana, cooldown], index) => {
    const gem = createGemItem(gemId, { uid: gemId });
    gem.x = index;
    gem.y = 4;
    player.inventory.push(gem);
    const socket = host.sockets.findIndex((row) => row && !row.gem);
    assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: socket }).ok, true, gemId);
    world.debug.place(player.id, rat.x - 28, rat.y);
    player.facing = 0;
    const x0 = player.x;
    const y0 = player.y;
    const before = rat.hp;
    world.consumeEvents();
    const cast = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
    assert.equal(cast.ok, true, gemId);
    assert.equal(cast.mana, mana, gemId);
    const events = world.consumeEvents();
    const skill = events.find((event) => event.kind === "skill" && event.gemId === gemId);
    assert.ok(skill, gemId);
    assert.equal(skill.id, player.id, gemId);
    assert.equal(skill.gemId, gemId);
    assert.equal(skill.fx, fx, gemId);
    assert.equal(skill.color, byId[gemId].color, gemId);
    assert.equal(Number.isFinite(skill.angle), true, gemId);
    const ready = player.skillReady[gem.uid];
    assert.ok(ready > 0, gemId);
    if (gemId === "dread_shout") {
      assert.equal(skill.radius, 110);
      assert.equal(player.dreadLess, 0.22);
      assert.equal(player.dreadRadius, 110);
      assert.ok(Math.abs(player.dreadUntil - ready - (5 - cooldown)) < 0.05);
      assert.ok(rat.hp < before, "the roar still reaches the rat");
      const boom = events.find((event) => event.kind === "explosion");
      assert.equal(boom.id, player.id);
      assert.equal(boom.gemId, gemId);
      assert.equal(boom.radius, 110);
    }
    if (gemId === "pyre_brand") {
      assert.equal(rat.hp, before);
      assert.equal(player.gemAura.burn, true);
      assert.equal(player.gemAura.burnDps, 3);
      assert.ok(Math.abs(player.gemAura.until - ready - (8 - cooldown)) < 0.05);
    }
    if (gemId === "judgment_leap") {
      const moved = Math.hypot(player.x - x0, player.y - y0);
      assert.ok(moved <= 180.01, `leap moved ${moved}`);
      assert.equal(skill.radius, 54);
      assert.ok(rat.hp < before, "the slam should still hit");
      const boom = events.find((event) => event.kind === "explosion");
      assert.equal(boom.id, player.id);
      assert.equal(boom.gemId, gemId);
      assert.equal(boom.radius, 54);
    }
    rat.hp = rat.maxHp;
    rat.gemDots = [];
    player.gemAura = null;
    assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: socket, x: index, y: 4 }).ok, true, gemId);
  });

  const leap = createGemItem("judgment_leap", { uid: "leap2" });
  const chill = createGemItem("grave_chill", { uid: "chill3" });
  leap.x = 6;
  leap.y = 4;
  chill.x = 7;
  chill.y = 4;
  player.inventory.push(leap, chill);
  host.links = [[0, 1]];
  assert.equal(world.socketGem(player.id, { from: "leap2", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(world.socketGem(player.id, { from: "chill3", item: host.uid, socketIndex: 1 }).ok, true);
  world.debug.place(player.id, rat.x - 28, rat.y);
  player.mana = 400;
  player.facing = 0;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);
  const chilled = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "judgment_leap");
  assert.equal(chilled.id, player.id);
  assert.equal(chilled.gemId, "judgment_leap");
  assert.equal(chilled.fx, "leap");
  assert.equal(chilled.color, "#9fd4ff");
  assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: 0, x: 6, y: 4 }).ok, true);
  assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: 1, x: 7, y: 4 }).ok, true);

  const leapFire = createGemItem("judgment_leap", { uid: "leap3" });
  const touch = createGemItem("ember_touch", { uid: "touch3" });
  leapFire.x = 8;
  leapFire.y = 4;
  touch.x = 9;
  touch.y = 4;
  player.inventory.push(leapFire, touch);
  assert.equal(world.socketGem(player.id, { from: "leap3", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(world.socketGem(player.id, { from: "touch3", item: host.uid, socketIndex: 1 }).ok, true);
  world.debug.place(player.id, rat.x - 28, rat.y);
  rat.hp = rat.maxHp;
  player.mana = 400;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);
  const firedLeap = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "judgment_leap");
  assert.equal(firedLeap.id, player.id);
  assert.equal(firedLeap.fx, "leap");
  assert.equal(firedLeap.color, "#ff6a28");
  assert.ok(rat.hp < rat.maxHp);
});

test("shadow step, fan of knives, and serrated dance play the whole clip", async () => {
  stubImages();
  const orc = await loadGltf(path.join(root, "client/models/orc_warrior.glb"));
  const skills = await loadGltf(path.join(root, "client/models/blade_skills_orc.glb"));
  const model = orc.scene;
  const actions = bindClips(model, orc.animations);
  const wrap = wrapModel(model, actions, "orc", "dual");
  assert.equal(attachBladeClips(wrap, skills.animations), true);
  for (const name of ["Skill_dual_shadow_step", "Skill_dual_fan_of_knives", "Skill_dual_serrated_dance", "Skill_sword_serrated_dance"]) {
    assert.ok(actions[name], name);
  }

  const dt = 1 / 60;
  const pose = { time: 1, speed: 0, aim: 0.4, attacking: false, dead: false };
  for (let i = 0; i < 8; i++) stepActor(wrap, pose, dt);

  const plays = [
    ["shadow_step", "dual", "Skill_dual_shadow_step", "Idle_dual"],
    ["fan_of_knives", "dual", "Skill_dual_fan_of_knives", "Idle_dual"],
    ["serrated_dance", "dual", "Skill_dual_serrated_dance", "Idle_dual"],
    ["serrated_dance", "sword", "Skill_sword_serrated_dance", "Idle_sword"],
    ["shadow_step", "sword", "Skill_dual_shadow_step", "Idle_dual"],
    ["fan_of_knives", "axe", "Skill_dual_fan_of_knives", "Idle_dual"],
    ["serrated_dance", "axe", "Skill_sword_serrated_dance", "Idle_sword"],
  ];
  let gen = 1;
  for (const [gemId, style, clipName, idleName] of plays) {
    wrap.userData.weaponStyle = style === "dual" || clipName.includes("_dual_") ? "dual" : "sword";
    wrap.userData.seenSkill = 0;
    const action = actions[clipName];
    const clip = action.getClip();
    const restName = clipName.includes("_dual_") ? "Idle_dual" : "Idle_sword";
    const idle = actions[restName].getClip();
    for (const bone of ["hand_R", "upperarm_R", "spine1"]) {
      const endPose = quatOf(clip, `${bone}.quaternion`, clip.duration);
      const idlePose = quatOf(idle, `${bone}.quaternion`, 0);
      const startPose = quatOf(clip, `${bone}.quaternion`, 0);
      assert.ok(endPose.angleTo(idlePose) < 0.25, `${clipName} ${bone} end is ${endPose.angleTo(idlePose).toFixed(3)} rad from idle`);
      assert.ok(startPose.angleTo(idlePose) < 0.25, `${clipName} ${bone} start is ${startPose.angleTo(idlePose).toFixed(3)} rad from idle`);
    }
    let elapsed = 0;
    stepActor(wrap, { ...pose, skill: { gemId, style, elapsed, gen } }, dt);
    assert.equal(wrap.userData.clip, clipName, gemId);
    assert.equal(action.timeScale, 1, clipName);
    assert.equal(action.loop, THREE.LoopOnce, clipName);
    assert.equal(action.clampWhenFinished, true, clipName);
    assert.ok(action.time < 0.08, `${clipName} opened at ${action.time}`);
    while (elapsed < clip.duration - dt) {
      elapsed += dt;
      stepActor(wrap, { ...pose, skill: { gemId, style, elapsed, gen } }, dt);
    }
    assert.equal(wrap.userData.clip, clipName, gemId);
    assert.ok(action.time > clip.duration - 0.08, `${clipName} stopped early at ${action.time} of ${clip.duration}`);
    assert.ok(action.getEffectiveWeight() > 0.9, clipName);
    const hand = model.getObjectByName("hand_R");
    const gap = hand.quaternion.angleTo(quatOf(clip, "hand_R.quaternion", clip.duration));
    assert.ok(gap < 0.12, `${clipName} hand gap ${gap.toFixed(3)} at t ${action.time.toFixed(3)}/${clip.duration.toFixed(3)} weight ${action.getEffectiveWeight().toFixed(3)}`);
    stepActor(wrap, { ...pose, skill: { gemId, style, elapsed: clip.duration + 0.2, gen } }, dt);
    assert.equal(wrap.userData.clip, idleName, gemId);
    for (let i = 0; i < 12; i++) stepActor(wrap, { ...pose, speed: 0 }, dt);
    assert.equal(wrap.userData.gait, "idle", gemId);
    assert.equal(Number.isFinite(hand.quaternion.x), true);
    gen += 1;
  }
});

test("shadow step, fan of knives, and serrated dance name the caster and keep their numbers", () => {
  const defs = JSON.parse(fs.readFileSync(path.join(root, "data/gems.json"), "utf8"));
  const byId = Object.fromEntries(defs.map((row) => [row.id, row]));
  assert.equal(byId.shadow_step.shape.kind, "blink");
  assert.equal(byId.shadow_step.shape.range, 175);
  assert.equal(byId.shadow_step.shape.damage, 1.55);
  assert.equal(byId.shadow_step.mana, 6);
  assert.equal(byId.shadow_step.cooldown, 1.35);
  assert.equal(byId.shadow_step.color, "#8a9a88");
  assert.equal(byId.fan_of_knives.shape.kind, "projectile");
  assert.equal(byId.fan_of_knives.shape.count, 5);
  assert.equal(byId.fan_of_knives.shape.spread, 0.55);
  assert.equal(byId.fan_of_knives.shape.speed, 480);
  assert.equal(byId.fan_of_knives.shape.range, 210);
  assert.equal(byId.fan_of_knives.mana, 8);
  assert.equal(byId.fan_of_knives.cooldown, 1.15);
  assert.equal(byId.fan_of_knives.color, "#c0c8b0");
  assert.equal(byId.serrated_dance.shape.kind, "melee");
  assert.equal(byId.serrated_dance.shape.arc, 6.3);
  assert.equal(byId.serrated_dance.shape.range, 48);
  assert.equal(byId.serrated_dance.shape.damage, 1.15);
  assert.equal(byId.serrated_dance.shape.bleed, 0.45);
  assert.equal(byId.serrated_dance.mana, 10);
  assert.equal(byId.serrated_dance.cooldown, 1.4);
  assert.equal(byId.serrated_dance.color, "#b04040");

  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  player.level = 20;
  player.mana = 200;
  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  for (const enemy of world.debug.zone("graveyard").enemies()) {
    if (enemy !== rat) enemy.dead = true;
  }
  rat.maxHp = 100000;
  rat.hp = rat.maxHp;
  world.debug.equipItem(player.id, "twin_daggers");
  const dualHost = player.equipment.mainHand;
  assert.ok(dualHost.sockets && dualHost.sockets.length >= 1, "twin daggers need a socket");

  const dualCasts = [
    ["shadow_step", "step", 6, 1.35],
    ["fan_of_knives", "knives", 8, 1.15],
    ["serrated_dance", "spin", 10, 1.4],
  ];
  dualCasts.forEach(([gemId, fx, mana, cooldown], index) => {
    const gem = createGemItem(gemId, { uid: gemId });
    gem.x = index;
    gem.y = 4;
    player.inventory.push(gem);
    const socket = dualHost.sockets.findIndex((row) => row && !row.gem);
    assert.equal(world.socketGem(player.id, { from: gem.uid, item: dualHost.uid, socketIndex: socket }).ok, true, gemId);
    world.debug.place(player.id, rat.x - 28, rat.y);
    player.facing = 0;
    const x0 = player.x;
    const y0 = player.y;
    const before = rat.hp;
    world.consumeEvents();
    const cast = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
    assert.equal(cast.ok, true, gemId);
    assert.equal(cast.mana, mana, gemId);
    const events = world.consumeEvents();
    const skill = events.find((event) => event.kind === "skill" && event.gemId === gemId);
    assert.ok(skill, gemId);
    assert.equal(skill.id, player.id, gemId);
    assert.equal(skill.gemId, gemId);
    assert.equal(skill.fx, fx, gemId);
    assert.equal(skill.color, byId[gemId].color, gemId);
    assert.equal(Number.isFinite(skill.angle), true, gemId);
    const ready = player.skillReady[gem.uid];
    assert.ok(ready > 0, gemId);
    if (gemId === "shadow_step") {
      const moved = Math.hypot(player.x - x0, player.y - y0);
      assert.ok(moved > 0, `shadow step moved ${moved}`);
      assert.equal(skill.x2, x0);
      assert.equal(skill.y2, y0);
      assert.ok(rat.hp < before, "shadow step should still strike");
    }
    if (gemId === "fan_of_knives") {
      assert.equal(skill.count, 5);
      const shots = world.snapshotFor(player.id).projectiles.filter((pr) => pr.gemId === "fan_of_knives");
      assert.equal(shots.length, 5);
      assert.equal(shots[0].fx, "knives");
    }
    if (gemId === "serrated_dance") {
      const slash = events.find((event) => event.kind === "slash");
      assert.equal(slash.gemId, gemId);
      assert.equal(slash.id, player.id);
      assert.ok(rat.hp < before, "serrated dance should still cut");
      assert.ok((rat.gemDots || []).some((row) => row.kind === "bleed"));
    }
    rat.hp = rat.maxHp;
    rat.gemDots = [];
    assert.equal(world.unsocketGem(player.id, { item: dualHost.uid, socketIndex: socket, x: index, y: 4 }).ok, true, gemId);
  });

  world.debug.equipItem(player.id, "rusty_sword");
  const swordHost = player.equipment.mainHand;
  const dance = createGemItem("serrated_dance", { uid: "dance-sword" });
  dance.x = 3;
  dance.y = 4;
  player.inventory.push(dance);
  const swordSocket = swordHost.sockets.findIndex((row) => row && !row.gem);
  assert.equal(world.socketGem(player.id, { from: dance.uid, item: swordHost.uid, socketIndex: swordSocket }).ok, true);
  world.debug.place(player.id, rat.x - 28, rat.y);
  player.facing = 0;
  player.mana = 200;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);
  const swordDance = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "serrated_dance");
  assert.equal(swordDance.id, player.id);
  assert.equal(swordDance.fx, "spin");
  assert.equal(swordDance.color, "#b04040");
  assert.ok(rat.hp < rat.maxHp);
  assert.equal(world.unsocketGem(player.id, { item: swordHost.uid, socketIndex: swordSocket, x: 3, y: 4 }).ok, true);

  world.debug.equipItem(player.id, "twin_daggers");
  const host = player.equipment.mainHand;
  const step = createGemItem("shadow_step", { uid: "step2" });
  const chill = createGemItem("grave_chill", { uid: "chill4" });
  step.x = 6;
  step.y = 4;
  chill.x = 7;
  chill.y = 4;
  player.inventory.push(step, chill);
  host.links = [[0, 1]];
  assert.equal(world.socketGem(player.id, { from: "step2", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(world.socketGem(player.id, { from: "chill4", item: host.uid, socketIndex: 1 }).ok, true);
  world.debug.place(player.id, rat.x - 28, rat.y);
  player.mana = 200;
  player.facing = 0;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);
  const chilled = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "shadow_step");
  assert.equal(chilled.id, player.id);
  assert.equal(chilled.fx, "step");
  assert.equal(chilled.color, "#9fd4ff");
  assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: 0, x: 6, y: 4 }).ok, true);
  assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: 1, x: 7, y: 4 }).ok, true);

  const knives = createGemItem("fan_of_knives", { uid: "knives2" });
  const touch = createGemItem("ember_touch", { uid: "touch4" });
  knives.x = 8;
  knives.y = 4;
  touch.x = 9;
  touch.y = 4;
  player.inventory.push(knives, touch);
  host.links = [[0, 1]];
  assert.equal(world.socketGem(player.id, { from: "knives2", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(world.socketGem(player.id, { from: "touch4", item: host.uid, socketIndex: 1 }).ok, true);
  world.debug.place(player.id, rat.x - 28, rat.y);
  player.mana = 200;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);
  const fired = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "fan_of_knives");
  assert.equal(fired.id, player.id);
  assert.equal(fired.fx, "knives");
  assert.equal(fired.color, "#ff6a28");
});

test("venom edge, razor gale, and throat cut play the whole clip", async () => {
  stubImages();
  const orc = await loadGltf(path.join(root, "client/models/orc_warrior.glb"));
  const skills = await loadGltf(path.join(root, "client/models/blade_skills_orc.glb"));
  const model = orc.scene;
  const actions = bindClips(model, orc.animations);
  const wrap = wrapModel(model, actions, "orc", "dual");
  assert.equal(attachBladeClips(wrap, skills.animations), true);
  for (const name of ["Skill_dual_venom_edge", "Skill_dual_razor_gale", "Skill_dual_throat_cut"]) {
    assert.ok(actions[name], name);
  }

  const dt = 1 / 60;
  const pose = { time: 1, speed: 0, aim: 0.4, attacking: false, dead: false };
  for (let i = 0; i < 8; i++) stepActor(wrap, pose, dt);

  const plays = [
    ["venom_edge", "dual", "Skill_dual_venom_edge", "Idle_dual"],
    ["razor_gale", "dual", "Skill_dual_razor_gale", "Idle_dual"],
    ["throat_cut", "dual", "Skill_dual_throat_cut", "Idle_dual"],
    ["razor_gale", "sword", "Skill_dual_razor_gale", "Idle_dual"],
    ["throat_cut", "axe", "Skill_dual_throat_cut", "Idle_dual"],
  ];
  let gen = 1;
  for (const [gemId, style, clipName, idleName] of plays) {
    wrap.userData.weaponStyle = "dual";
    wrap.userData.seenSkill = 0;
    const action = actions[clipName];
    const clip = action.getClip();
    const idle = actions.Idle_dual.getClip();
    for (const bone of ["hand_R", "upperarm_R", "spine1"]) {
      const endPose = quatOf(clip, `${bone}.quaternion`, clip.duration);
      const idlePose = quatOf(idle, `${bone}.quaternion`, 0);
      const startPose = quatOf(clip, `${bone}.quaternion`, 0);
      assert.ok(endPose.angleTo(idlePose) < 0.25, `${clipName} ${bone} end is ${endPose.angleTo(idlePose).toFixed(3)} rad from idle`);
      assert.ok(startPose.angleTo(idlePose) < 0.25, `${clipName} ${bone} start is ${startPose.angleTo(idlePose).toFixed(3)} rad from idle`);
    }
    let elapsed = 0;
    stepActor(wrap, { ...pose, skill: { gemId, style, elapsed, gen } }, dt);
    assert.equal(wrap.userData.clip, clipName, gemId);
    assert.equal(action.timeScale, 1, clipName);
    assert.equal(action.loop, THREE.LoopOnce, clipName);
    assert.equal(action.clampWhenFinished, true, clipName);
    assert.ok(action.time < 0.08, `${clipName} opened at ${action.time}`);
    while (elapsed < clip.duration - dt) {
      elapsed += dt;
      stepActor(wrap, { ...pose, skill: { gemId, style, elapsed, gen } }, dt);
    }
    assert.equal(wrap.userData.clip, clipName, gemId);
    assert.ok(action.time > clip.duration - 0.08, `${clipName} stopped early at ${action.time} of ${clip.duration}`);
    assert.ok(action.getEffectiveWeight() > 0.9, clipName);
    const hand = model.getObjectByName("hand_R");
    const gap = hand.quaternion.angleTo(quatOf(clip, "hand_R.quaternion", clip.duration));
    assert.ok(gap < 0.12, `${clipName} hand gap ${gap.toFixed(3)} at t ${action.time.toFixed(3)}/${clip.duration.toFixed(3)} weight ${action.getEffectiveWeight().toFixed(3)}`);
    stepActor(wrap, { ...pose, skill: { gemId, style, elapsed: clip.duration + 0.2, gen } }, dt);
    assert.equal(wrap.userData.clip, idleName, gemId);
    for (let i = 0; i < 12; i++) stepActor(wrap, { ...pose, speed: 0 }, dt);
    assert.equal(wrap.userData.gait, "idle", gemId);
    assert.equal(Number.isFinite(hand.quaternion.x), true);
    gen += 1;
  }

  wrap.userData.weaponStyle = "bow";
  wrap.userData.seenSkill = 0;
  wrap.userData.clip = "Idle_bow";
  stepActor(wrap, { ...pose, skill: { gemId: "venom_edge", style: "bow", elapsed: 0, gen: 20 } }, dt);
  assert.notEqual(wrap.userData.clip, "Skill_dual_venom_edge");
});

test("venom edge, razor gale, and throat cut name the caster and keep their numbers", () => {
  const defs = JSON.parse(fs.readFileSync(path.join(root, "data/gems.json"), "utf8"));
  const byId = Object.fromEntries(defs.map((row) => [row.id, row]));
  assert.equal(byId.venom_edge.shape.kind, "buff");
  assert.equal(byId.venom_edge.shape.duration, 8);
  assert.equal(byId.venom_edge.shape.poison, true);
  assert.equal(byId.venom_edge.shape.fx, "buff");
  assert.deepEqual(byId.venom_edge.allowedWeapons, ["dual", "bow"]);
  assert.equal(byId.venom_edge.mana, 10);
  assert.equal(byId.venom_edge.cooldown, 7);
  assert.equal(byId.venom_edge.color, "#7dcc4a");
  assert.equal(byId.razor_gale.shape.kind, "barrage");
  assert.equal(byId.razor_gale.shape.ticks, 4);
  assert.equal(byId.razor_gale.shape.interval, 0.32);
  assert.equal(byId.razor_gale.shape.arc, 6.3);
  assert.equal(byId.razor_gale.shape.range, 44);
  assert.equal(byId.razor_gale.shape.damage, 0.42);
  assert.equal(byId.razor_gale.mana, 12);
  assert.equal(byId.razor_gale.cooldown, 2.6);
  assert.equal(byId.razor_gale.color, "#d0d8e0");
  assert.equal(byId.throat_cut.shape.kind, "melee");
  assert.equal(byId.throat_cut.shape.arc, 0.55);
  assert.equal(byId.throat_cut.shape.range, 46);
  assert.equal(byId.throat_cut.shape.damage, 1.25);
  assert.equal(byId.throat_cut.shape.executeBelow, 0.5);
  assert.equal(byId.throat_cut.mana, 12);
  assert.equal(byId.throat_cut.cooldown, 1.3);
  assert.equal(byId.throat_cut.color, "#e05050");

  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  player.level = 28;
  player.mana = 200;
  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  for (const enemy of world.debug.zone("graveyard").enemies()) {
    if (enemy !== rat) enemy.dead = true;
  }
  rat.maxHp = 100000;
  rat.hp = rat.maxHp;
  world.debug.equipItem(player.id, "twin_daggers");
  const dualHost = player.equipment.mainHand;
  assert.ok(dualHost.sockets && dualHost.sockets.length >= 1, "twin daggers need a socket");

  const dualCasts = [
    ["venom_edge", "buff", 10, 7],
    ["razor_gale", "spin", 12, 2.6],
    ["throat_cut", "cut", 12, 1.3],
  ];
  dualCasts.forEach(([gemId, fx, mana, cooldown], index) => {
    const gem = createGemItem(gemId, { uid: gemId });
    gem.x = index;
    gem.y = 4;
    player.inventory.push(gem);
    const socket = dualHost.sockets.findIndex((row) => row && !row.gem);
    assert.equal(world.socketGem(player.id, { from: gem.uid, item: dualHost.uid, socketIndex: socket }).ok, true, gemId);
    world.debug.place(player.id, rat.x - 28, rat.y);
    player.facing = 0;
    const before = rat.hp;
    world.consumeEvents();
    const cast = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
    assert.equal(cast.ok, true, gemId);
    assert.equal(cast.mana, mana, gemId);
    const events = world.consumeEvents();
    const opening = events.find((event) => event.kind === "skill" && event.gemId === gemId && (gemId !== "razor_gale" || event.radius == null));
    assert.ok(opening, gemId);
    assert.equal(opening.id, player.id, gemId);
    assert.equal(opening.gemId, gemId);
    assert.equal(opening.fx, fx, gemId);
    assert.equal(opening.color, byId[gemId].color, gemId);
    const ready = player.skillReady[gem.uid];
    assert.ok(ready > 0, gemId);
    if (gemId === "venom_edge") {
      assert.equal(opening.radius, 32);
      assert.equal(Number.isFinite(opening.angle), true);
      assert.equal(player.gemAura.poison, true);
    }
    if (gemId === "razor_gale") {
      assert.equal(opening.radius, undefined);
      for (let i = 0; i < 24; i++) world.step(0.05);
      const later = world.consumeEvents().filter((event) => event.kind === "skill" && event.gemId === "razor_gale");
      assert.ok(later.length >= 1, "razor gale should keep ticking");
      assert.ok(later.every((event) => event.id === player.id));
      assert.ok(rat.hp < before, "razor gale should still cut");
    }
    if (gemId === "throat_cut") {
      const slash = events.find((event) => event.kind === "slash");
      assert.equal(slash.gemId, gemId);
      assert.equal(slash.id, player.id);
      assert.ok(rat.hp < before, "throat cut should still strike");
    }
    rat.hp = rat.maxHp;
    rat.gemDots = [];
    player.gemPending = [];
    player.gemAura = null;
    assert.equal(world.unsocketGem(player.id, { item: dualHost.uid, socketIndex: socket, x: index, y: 4 }).ok, true, gemId);
  });

  world.debug.equipItem(player.id, "hunters_bow");
  const bowHost = player.equipment.mainHand;
  const bowVenom = createGemItem("venom_edge", { uid: "venom-bow" });
  bowVenom.x = 3;
  bowVenom.y = 4;
  player.inventory.push(bowVenom);
  const bowSocket = (bowHost.sockets || []).findIndex((row) => row && !row.gem);
  assert.ok(bowSocket >= 0, "hunter's bow needs a socket");
  assert.equal(world.socketGem(player.id, { from: bowVenom.uid, item: bowHost.uid, socketIndex: bowSocket }).ok, true);
  player.mana = 200;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);
  const bowCast = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "venom_edge");
  assert.equal(bowCast.id, player.id);
  assert.equal(bowCast.fx, "buff");
  assert.equal(bowCast.color, "#7dcc4a");
  assert.equal(world.unsocketGem(player.id, { item: bowHost.uid, socketIndex: bowSocket, x: 3, y: 4 }).ok, true);

  world.debug.equipItem(player.id, "twin_daggers");
  const host = player.equipment.mainHand;
  const gale = createGemItem("razor_gale", { uid: "gale2" });
  const chill = createGemItem("grave_chill", { uid: "chill5" });
  gale.x = 6;
  gale.y = 4;
  chill.x = 7;
  chill.y = 4;
  player.inventory.push(gale, chill);
  host.links = [[0, 1]];
  assert.equal(world.socketGem(player.id, { from: "gale2", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(world.socketGem(player.id, { from: "chill5", item: host.uid, socketIndex: 1 }).ok, true);
  world.debug.place(player.id, rat.x - 28, rat.y);
  player.mana = 200;
  player.facing = 0;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);
  const chilled = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "razor_gale" && event.radius == null);
  assert.equal(chilled.id, player.id);
  assert.equal(chilled.fx, "spin");
  assert.equal(chilled.color, "#9fd4ff");
  assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: 0, x: 6, y: 4 }).ok, true);
  assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: 1, x: 7, y: 4 }).ok, true);

  const cut = createGemItem("throat_cut", { uid: "cut2" });
  const touch = createGemItem("ember_touch", { uid: "touch5" });
  cut.x = 8;
  cut.y = 4;
  touch.x = 9;
  touch.y = 4;
  player.inventory.push(cut, touch);
  host.links = [[0, 1]];
  assert.equal(world.socketGem(player.id, { from: "cut2", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(world.socketGem(player.id, { from: "touch5", item: host.uid, socketIndex: 1 }).ok, true);
  world.debug.place(player.id, rat.x - 28, rat.y);
  player.mana = 200;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);
  const fired = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "throat_cut");
  assert.equal(fired.id, player.id);
  assert.equal(fired.fx, "fire");
  assert.equal(fired.color, "#ff6a28");
});

test("tumble and thousand cuts play the whole clip", async () => {
  stubImages();
  const orc = await loadGltf(path.join(root, "client/models/orc_warrior.glb"));
  const skills = await loadGltf(path.join(root, "client/models/blade_skills_orc.glb"));
  const model = orc.scene;
  const actions = bindClips(model, orc.animations);
  const wrap = wrapModel(model, actions, "orc", "dual");
  assert.equal(attachBladeClips(wrap, skills.animations), true);
  for (const name of ["Skill_dual_tumble", "Skill_dual_thousand_cuts"]) {
    assert.ok(actions[name], name);
  }

  const dt = 1 / 60;
  const pose = { time: 1, speed: 0, aim: 0.4, attacking: false, dead: false };
  for (let i = 0; i < 8; i++) stepActor(wrap, pose, dt);

  const plays = [
    ["tumble", "dual", "Skill_dual_tumble", "Idle_dual"],
    ["thousand_cuts", "dual", "Skill_dual_thousand_cuts", "Idle_dual"],
    ["thousand_cuts", "sword", "Skill_dual_thousand_cuts", "Idle_dual"],
    ["tumble", "axe", "Skill_dual_tumble", "Idle_dual"],
  ];
  let gen = 1;
  for (const [gemId, style, clipName, idleName] of plays) {
    wrap.userData.weaponStyle = "dual";
    wrap.userData.seenSkill = 0;
    const action = actions[clipName];
    const clip = action.getClip();
    const idle = actions.Idle_dual.getClip();
    for (const bone of ["hand_R", "upperarm_R", "spine1"]) {
      const endPose = quatOf(clip, `${bone}.quaternion`, clip.duration);
      const idlePose = quatOf(idle, `${bone}.quaternion`, 0);
      const startPose = quatOf(clip, `${bone}.quaternion`, 0);
      assert.ok(endPose.angleTo(idlePose) < 0.25, `${clipName} ${bone} end is ${endPose.angleTo(idlePose).toFixed(3)} rad from idle`);
      assert.ok(startPose.angleTo(idlePose) < 0.25, `${clipName} ${bone} start is ${startPose.angleTo(idlePose).toFixed(3)} rad from idle`);
    }
    let elapsed = 0;
    stepActor(wrap, { ...pose, skill: { gemId, style, elapsed, gen } }, dt);
    assert.equal(wrap.userData.clip, clipName, gemId);
    assert.equal(action.timeScale, 1, clipName);
    assert.equal(action.loop, THREE.LoopOnce, clipName);
    assert.equal(action.clampWhenFinished, true, clipName);
    assert.ok(action.time < 0.08, `${clipName} opened at ${action.time}`);
    while (elapsed < clip.duration - dt) {
      elapsed += dt;
      stepActor(wrap, { ...pose, skill: { gemId, style, elapsed, gen } }, dt);
    }
    assert.equal(wrap.userData.clip, clipName, gemId);
    assert.ok(action.time > clip.duration - 0.08, `${clipName} stopped early at ${action.time} of ${clip.duration}`);
    assert.ok(action.getEffectiveWeight() > 0.9, clipName);
    const hand = model.getObjectByName("hand_R");
    const gap = hand.quaternion.angleTo(quatOf(clip, "hand_R.quaternion", clip.duration));
    assert.ok(gap < 0.12, `${clipName} hand gap ${gap.toFixed(3)} at t ${action.time.toFixed(3)}/${clip.duration.toFixed(3)} weight ${action.getEffectiveWeight().toFixed(3)}`);
    stepActor(wrap, { ...pose, skill: { gemId, style, elapsed: clip.duration + 0.2, gen } }, dt);
    assert.equal(wrap.userData.clip, idleName, gemId);
    for (let i = 0; i < 12; i++) stepActor(wrap, { ...pose, speed: 0 }, dt);
    assert.equal(wrap.userData.gait, "idle", gemId);
    assert.equal(Number.isFinite(hand.quaternion.x), true);
    gen += 1;
  }

  wrap.userData.weaponStyle = "bow";
  wrap.userData.seenSkill = 0;
  wrap.userData.clip = "Idle_bow";
  stepActor(wrap, { ...pose, skill: { gemId: "tumble", style: "bow", elapsed: 0, gen: 20 } }, dt);
  assert.notEqual(wrap.userData.clip, "Skill_dual_tumble");
});

test("tumble and thousand cuts name the caster and keep their numbers", () => {
  const defs = JSON.parse(fs.readFileSync(path.join(root, "data/gems.json"), "utf8"));
  const byId = Object.fromEntries(defs.map((row) => [row.id, row]));
  assert.equal(byId.tumble.shape.kind, "dash");
  assert.equal(byId.tumble.shape.distance, 100);
  assert.equal(byId.tumble.shape.back, true);
  assert.equal(byId.tumble.shape.invuln, 0.45);
  assert.equal(byId.tumble.shape.fx, "dash");
  assert.deepEqual(byId.tumble.allowedWeapons, ["dual", "bow"]);
  assert.equal(byId.tumble.mana, 6);
  assert.equal(byId.tumble.cooldown, 2.8);
  assert.equal(byId.tumble.color, "#b8c8a0");
  assert.equal(byId.thousand_cuts.shape.kind, "barrage");
  assert.equal(byId.thousand_cuts.shape.ticks, 8);
  assert.equal(byId.thousand_cuts.shape.interval, 0.12);
  assert.equal(byId.thousand_cuts.shape.arc, 0.7);
  assert.equal(byId.thousand_cuts.shape.range, 46);
  assert.equal(byId.thousand_cuts.shape.damage, 0.28);
  assert.equal(byId.thousand_cuts.shape.fx, "cut");
  assert.deepEqual(byId.thousand_cuts.allowedWeapons, ["dual"]);
  assert.equal(byId.thousand_cuts.mana, 14);
  assert.equal(byId.thousand_cuts.cooldown, 2.2);
  assert.equal(byId.thousand_cuts.color, "#f0e0c0");

  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  player.level = 40;
  player.mana = 200;
  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  for (const enemy of world.debug.zone("graveyard").enemies()) {
    if (enemy !== rat) enemy.dead = true;
  }
  rat.maxHp = 100000;
  rat.hp = rat.maxHp;
  world.debug.equipItem(player.id, "twin_daggers");
  const dualHost = player.equipment.mainHand;
  assert.ok(dualHost.sockets && dualHost.sockets.length >= 1, "twin daggers need a socket");

  const tumble = createGemItem("tumble", { uid: "tumble" });
  tumble.x = 0;
  tumble.y = 4;
  player.inventory.push(tumble);
  const tumbleSocket = dualHost.sockets.findIndex((row) => row && !row.gem);
  assert.equal(world.socketGem(player.id, { from: tumble.uid, item: dualHost.uid, socketIndex: tumbleSocket }).ok, true);
  world.debug.place(player.id, rat.x - 28, rat.y);
  player.facing = 0;
  const startX = player.x;
  const startY = player.y;
  world.consumeEvents();
  const rolled = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
  assert.equal(rolled.ok, true);
  assert.equal(rolled.mana, 6);
  const rollEvents = world.consumeEvents();
  const roll = rollEvents.find((event) => event.kind === "skill" && event.gemId === "tumble");
  assert.ok(roll);
  assert.equal(roll.id, player.id);
  assert.equal(roll.fx, "dash");
  assert.equal(roll.color, "#b8c8a0");
  assert.equal(roll.x2, startX);
  assert.equal(roll.y2, startY);
  assert.ok(Math.hypot(player.x - startX, player.y - startY) > 40, "tumble should still roll");
  assert.ok(player.tumbleUntil > 0, "tumble should still grant the roll window");
  assert.equal(world.unsocketGem(player.id, { item: dualHost.uid, socketIndex: tumbleSocket, x: 0, y: 4 }).ok, true);

  const cuts = createGemItem("thousand_cuts", { uid: "thousand_cuts" });
  cuts.x = 1;
  cuts.y = 4;
  player.inventory.push(cuts);
  const cutsSocket = dualHost.sockets.findIndex((row) => row && !row.gem);
  assert.equal(world.socketGem(player.id, { from: cuts.uid, item: dualHost.uid, socketIndex: cutsSocket }).ok, true);
  world.debug.place(player.id, rat.x - 28, rat.y);
  player.facing = 0;
  player.mana = 200;
  const before = rat.hp;
  world.consumeEvents();
  const flurry = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
  assert.equal(flurry.ok, true);
  assert.equal(flurry.mana, 14);
  const openingEvents = world.consumeEvents();
  const opening = openingEvents.find((event) => event.kind === "skill" && event.gemId === "thousand_cuts" && event.radius == null);
  assert.ok(opening);
  assert.equal(opening.id, player.id);
  assert.equal(opening.fx, "cut");
  assert.equal(opening.color, "#f0e0c0");
  for (let i = 0; i < 24; i++) world.step(0.05);
  const later = world.consumeEvents().filter((event) => event.kind === "skill" && event.gemId === "thousand_cuts");
  assert.ok(later.length >= 1, "thousand cuts should keep ticking");
  assert.ok(later.every((event) => event.id === player.id));
  assert.ok(later.every((event) => event.radius === 46));
  assert.ok(rat.hp < before, "thousand cuts should still strike");
  assert.equal(world.unsocketGem(player.id, { item: dualHost.uid, socketIndex: cutsSocket, x: 1, y: 4 }).ok, true);

  world.debug.equipItem(player.id, "hunters_bow");
  const bowHost = player.equipment.mainHand;
  const bowTumble = createGemItem("tumble", { uid: "tumble-bow" });
  bowTumble.x = 3;
  bowTumble.y = 4;
  player.inventory.push(bowTumble);
  const bowSocket = (bowHost.sockets || []).findIndex((row) => row && !row.gem);
  assert.ok(bowSocket >= 0, "hunter's bow needs a socket");
  assert.equal(world.socketGem(player.id, { from: bowTumble.uid, item: bowHost.uid, socketIndex: bowSocket }).ok, true);
  player.mana = 200;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);
  const bowCast = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "tumble");
  assert.equal(bowCast.id, player.id);
  assert.equal(bowCast.fx, "dash");
  assert.equal(bowCast.color, "#b8c8a0");
  assert.equal(world.unsocketGem(player.id, { item: bowHost.uid, socketIndex: bowSocket, x: 3, y: 4 }).ok, true);

  world.debug.equipItem(player.id, "twin_daggers");
  const host = player.equipment.mainHand;
  const linked = createGemItem("thousand_cuts", { uid: "cuts2" });
  const chill = createGemItem("grave_chill", { uid: "chill6" });
  linked.x = 6;
  linked.y = 4;
  chill.x = 7;
  chill.y = 4;
  player.inventory.push(linked, chill);
  host.links = [[0, 1]];
  assert.equal(world.socketGem(player.id, { from: "cuts2", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(world.socketGem(player.id, { from: "chill6", item: host.uid, socketIndex: 1 }).ok, true);
  world.debug.place(player.id, rat.x - 28, rat.y);
  player.mana = 200;
  player.facing = 0;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);
  const chilled = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "thousand_cuts" && event.radius == null);
  assert.equal(chilled.id, player.id);
  assert.equal(chilled.fx, "cut");
  assert.equal(chilled.color, "#9fd4ff");
  assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: 0, x: 6, y: 4 }).ok, true);
  assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: 1, x: 7, y: 4 }).ok, true);
});


