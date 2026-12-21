import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { stepActor } from "../client/animate.js";
import { keepClipExtras, shouldResetBowDraw } from "../client/orc-weapons.js";
import {
  ORC_SKILL_BONES,
  armSkillCast,
  bindSkillClips,
  flushPendingSkills,
  markOrcSkeleton,
  registerSkillClips,
  resolveSkillPlayback,
  skillClipName,
  skillImpactTime,
  tickSkillCasts,
} from "../client/skill-clips.js";
import {
  WAND_TIP,
  adoptFxScene,
  bowPoint,
  fxReady,
  queueSpellFx,
  resetSpellFx,
  syncSpellShots,
  tickSpellFx,
  tuneFxMaterial,
  wandTip,
} from "../client/skillfx.js";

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

function loadGlb(file) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return readFile(file).then((buf) => new Promise((resolve, reject) => {
    loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "", resolve, reject);
  }));
}

function bindOrc(model, clips) {
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clip of model.animations || []) {
    actions[clip.name] = mixer.clipAction(clip);
  }
  model.userData.mixer = mixer;
  model.userData.actions = actions;
  model.animations = clips;
  markOrcSkeleton(model);
  bindSkillClips(model, clips);
  return actions;
}

test("skill clip lookup falls back when the rig is not the orc skeleton", () => {
  assert.equal(skillClipName("basic_shot"), "Skill_bow_basic_shot");
  assert.equal(skillClipName("split_shot"), "Skill_bow_split_shot");
  assert.equal(skillClipName("basic_bolt"), "Skill_magic_basic_bolt");
  assert.equal(skillClipName("skewer_shot"), "Skill_bow_skewer_shot");
  assert.equal(skillClipName("arrow_rain"), "Skill_bow_arrow_rain");
  assert.equal(skillClipName("emberburst"), "Skill_magic_emberburst");
  assert.equal(skillClipName("pitch_arrow"), "Skill_bow_pitch_arrow");
  assert.equal(skillClipName("hoarfrost_shot"), "Skill_bow_hoarfrost_shot");
  assert.equal(skillClipName("rime_ring"), "Skill_magic_rime_ring");
  assert.equal(skillClipName("wyrmgall_arrow"), "Skill_bow_wyrmgall_arrow");
  assert.equal(skillClipName("ricochet_shot"), "Skill_bow_ricochet_shot");
  assert.equal(skillClipName("storm_chain"), "Skill_magic_storm_chain");
  assert.equal(skillClipName("falling_star"), "Skill_magic_falling_star");
  assert.equal(skillClipName("veil_step"), "Skill_magic_veil_step");
  assert.equal(skillClipName("scorching_beam"), "Skill_magic_scorching_beam");
  assert.equal(skillClipName("raise_archer"), "Skill_necro_raise_archer");
  assert.equal(skillClipName("charnel_detonation"), "Skill_necro_charnel_detonation");
  assert.equal(skillClipName("bone_cage"), "Skill_necro_bone_cage");
  assert.equal(skillClipName("soul_drain"), "Skill_necro_soul_drain");
  assert.equal(skillClipName("curse_of_rot"), "Skill_necro_curse_of_rot");
  assert.equal(skillClipName("grave_command"), "Skill_necro_grave_command");
  assert.equal(skillClipName("bone_golem"), "Skill_necro_bone_golem");
  assert.equal(skillClipName("heavy_cleave"), null);
  assert.equal(ORC_SKILL_BONES.length, 25);
  assert.equal(shouldResetBowDraw("Skill_bow_basic_shot"), false);
  assert.equal(shouldResetBowDraw("Skill_bow_skewer_shot"), false);
  assert.equal(shouldResetBowDraw("Skill_bow_arrow_rain"), false);
  assert.equal(shouldResetBowDraw("Skill_bow_pitch_arrow"), false);
  assert.equal(shouldResetBowDraw("Skill_bow_hoarfrost_shot"), false);
  assert.equal(shouldResetBowDraw("Skill_bow_wyrmgall_arrow"), false);
  assert.equal(shouldResetBowDraw("Skill_bow_ricochet_shot"), false);
  assert.equal(shouldResetBowDraw("Skill_magic_basic_bolt"), true);
  assert.equal(shouldResetBowDraw("Skill_magic_emberburst"), true);
  assert.equal(shouldResetBowDraw("Skill_magic_rime_ring"), true);
  assert.equal(shouldResetBowDraw("Skill_magic_storm_chain"), true);
  assert.equal(shouldResetBowDraw("Skill_magic_falling_star"), true);
  assert.equal(shouldResetBowDraw("Skill_magic_veil_step"), true);
  assert.equal(shouldResetBowDraw("Skill_magic_scorching_beam"), true);

  const kaykit = new THREE.Group();
  kaykit.userData.actions = {};
  kaykit.userData.orcSkeleton = false;
  const fallback = resolveSkillPlayback(kaykit, "basic_shot");
  assert.equal(fallback.mode, "fallback");
  assert.equal(fallback.pending, false);
  assert.equal(resolveSkillPlayback(kaykit, "heavy_cleave"), null);

  const waiting = new THREE.Group();
  waiting.userData.actions = {};
  waiting.userData.orcSkeleton = true;
  assert.equal(resolveSkillPlayback(waiting, "basic_bolt").pending, true);
  waiting.userData.actions.Skill_magic_basic_bolt = { name: "Skill_magic_basic_bolt" };
  assert.equal(resolveSkillPlayback(waiting, "basic_bolt").mode, "clip");
});

test("a cast waits for the player, then the clip timer runs out", () => {
  const state = { selfId: 4, players: new Map(), pendingSkills: [] };
  assert.equal(armSkillCast(state, { kind: "skill", gemId: "split_shot", casterId: 4 }), false);
  assert.equal(state.pendingSkills.length, 1);
  const ent = { id: 4 };
  state.players.set(4, ent);
  flushPendingSkills(state);
  assert.equal(ent.skillGem, "split_shot");
  assert.ok(ent.skillLeft > 0.8);
  assert.equal(state.localSkillGem, "split_shot");
  assert.equal(state.pendingSkills.length, 0);
  tickSkillCasts(state, ent.skillLeft);
  assert.equal(ent.skillGem, null);
  assert.equal(state.localSkillGem, null);
});

test("ricochet bounces and storm chain jumps do not restart the clip", () => {
  const state = { selfId: 4, players: new Map(), pendingSkills: [] };
  const ent = { id: 4 };
  state.players.set(4, ent);
  assert.equal(armSkillCast(state, { kind: "skill", gemId: "ricochet_shot", casterId: 4 }), true);
  const started = ent.skillGen;
  assert.equal(armSkillCast(state, { kind: "skill", gemId: "ricochet_shot", casterId: 4, fx: "chain", x: 10, y: 4, x2: 20, y2: 6 }), false);
  assert.equal(ent.skillGen, started);
  assert.equal(armSkillCast(state, { kind: "skill", gemId: "storm_chain", casterId: 4, fx: "chain", x: 3, y: 5, x2: 18, y2: 6 }), true);
  const stormGen = ent.skillGen;
  assert.equal(armSkillCast(state, { kind: "skill", gemId: "storm_chain", casterId: 4, fx: "chain", x: 18, y: 6, x2: 30, y2: 8 }), false);
  assert.equal(ent.skillGen, stormGen);
});

test("falling star landings and scorching beam ticks do not restart the clip", () => {
  const state = { selfId: 4, players: new Map(), pendingSkills: [] };
  const ent = { id: 4 };
  state.players.set(4, ent);
  assert.equal(armSkillCast(state, { kind: "skill", gemId: "falling_star", casterId: 4, fx: "meteor", x: 3, y: 5, x2: 40, y2: 8, delay: 1 }), true);
  const starGen = ent.skillGen;
  assert.equal(armSkillCast(state, { kind: "skill", gemId: "falling_star", casterId: 4, fx: "meteor", x: 40, y: 8, radius: 52, delay: 0 }), false);
  assert.equal(ent.skillGen, starGen);
  assert.equal(armSkillCast(state, { kind: "skill", gemId: "scorching_beam", casterId: 4, fx: "beam", x: 3, y: 5, angle: 0 }), true);
  const beamGen = ent.skillGen;
  assert.equal(armSkillCast(state, { kind: "skill", gemId: "scorching_beam", casterId: 4, fx: "beam", x: 3, y: 5, x2: 80, y2: 5 }), false);
  assert.equal(ent.skillGen, beamGen);
});

test("a KayKit figure plays its own attack while the orc plays the skill clip", async () => {
  const warnings = [];
  const previous = console.warn;
  console.warn = (...args) => {
    warnings.push(args.map(String).join(" "));
  };
  try {
    const root = new THREE.Group();
    const clip = new THREE.AnimationClip("1H_Melee_Attack_Chop", 0.8, [
      new THREE.QuaternionKeyframeTrack(".quaternion", [0, 0.8], [0, 0, 0, 1, 0, 0, 0, 1]),
    ]);
    const mixer = new THREE.AnimationMixer(root);
    root.userData.mixer = mixer;
    root.userData.actions = { "1H_Melee_Attack_Chop": mixer.clipAction(clip) };
    root.userData.rig = "kaykitKnight";
    root.userData.weaponStyle = null;
    root.userData.orcSkeleton = false;
    root.userData.bob = root;
    root.userData.modelScale = 1;
    root.userData.modelYaw = 0;
    root.userData.attackCursor = 0;
    stepActor(root, {
      time: 1,
      speed: 0,
      aim: 0.4,
      attacking: false,
      skillGem: "basic_shot",
      skillLeft: 0.8,
      skillRestart: true,
      dead: false,
    }, 1 / 60);
    assert.equal(root.userData.clip, "1H_Melee_Attack_Chop");
    assert.equal(root.userData.gait, "attack");

    stubImages();
    const orcFile = await loadGlb(path.join(rootDir(), "client/models/orc_warrior.glb"));
    const clipFile = await loadGlb(path.join(rootDir(), "client/models/skill_clips_bowspell.meshopt.glb"));
    keepClipExtras(clipFile);
    registerSkillClips(clipFile.animations);
    assert.ok(Math.abs(skillImpactTime("basic_shot") - 0.4) < 0.02);
    assert.ok(Math.abs(skillImpactTime("split_shot") - 0.433) < 0.02);
    assert.ok(Math.abs(skillImpactTime("basic_bolt") - 0.333) < 0.02);
    assert.ok(Math.abs(skillImpactTime("skewer_shot") - 0.567) < 0.02);
    assert.ok(Math.abs(skillImpactTime("arrow_rain") - 0.633) < 0.02);
    assert.ok(Math.abs(skillImpactTime("emberburst") - 0.4) < 0.02);
    assert.ok(Math.abs(skillImpactTime("pitch_arrow") - 0.5) < 0.02);
    assert.ok(Math.abs(skillImpactTime("hoarfrost_shot") - 0.433) < 0.02);
    assert.ok(Math.abs(skillImpactTime("rime_ring") - 0.433) < 0.02);
    assert.ok(Math.abs(skillImpactTime("wyrmgall_arrow") - 0.5) < 0.02);
    assert.ok(Math.abs(skillImpactTime("ricochet_shot") - 0.4) < 0.02);
    assert.ok(Math.abs(skillImpactTime("storm_chain") - 0.367) < 0.02);
    assert.ok(Math.abs(skillImpactTime("falling_star") - 0.567) < 0.02);
    assert.ok(Math.abs(skillImpactTime("veil_step") - 0.333) < 0.02);
    assert.ok(Math.abs(skillImpactTime("scorching_beam") - 0.3) < 0.02);

    const model = orcFile.scene;
    model.animations = orcFile.animations;
    const actions = bindOrc(model, []);
    assert.equal(markOrcSkeleton(model), true);

    const wrap = new THREE.Group();
    wrap.add(model);
    wrap.userData.mixer = model.userData.mixer;
    wrap.userData.actions = actions;
    wrap.userData.rig = "orc";
    wrap.userData.weaponStyle = "bow";
    wrap.userData.orcSkeleton = true;
    wrap.userData.attackCursor = 0;
    wrap.userData.bob = model;
    wrap.userData.modelScale = 1;
    wrap.userData.modelYaw = 0;

    stepActor(wrap, {
      time: 1,
      speed: 0,
      aim: 0.2,
      attacking: false,
      skillGem: "basic_shot",
      skillLeft: 0.8,
      skillRestart: true,
      dead: false,
    }, 1 / 60);
    assert.equal(wrap.userData.clip, "Attack_bow");

    assert.equal(bindSkillClips(model, clipFile.animations), 15);
    assert.equal(actions.Skill_bow_basic_shot.getClip().userData.impact, 0.5);
    assert.equal(actions.Skill_bow_split_shot.getClip().userData.impact, 0.52);
    assert.equal(actions.Skill_magic_basic_bolt.getClip().userData.impact, 0.4545);
    assert.equal(actions.Skill_bow_skewer_shot.getClip().userData.impact, 0.5667);
    assert.equal(actions.Skill_bow_arrow_rain.getClip().userData.impact, 0.5278);
    assert.equal(actions.Skill_magic_emberburst.getClip().userData.impact, 0.4615);
    assert.equal(actions.Skill_bow_pitch_arrow.getClip().userData.impact, 0.5357);
    assert.equal(actions.Skill_bow_hoarfrost_shot.getClip().userData.impact, 0.52);
    assert.equal(actions.Skill_magic_rime_ring.getClip().userData.impact, 0.4643);
    assert.equal(actions.Skill_bow_wyrmgall_arrow.getClip().userData.impact, 0.5357);
    assert.equal(actions.Skill_bow_ricochet_shot.getClip().userData.impact, 0.5);
    assert.equal(actions.Skill_magic_storm_chain.getClip().userData.impact, 0.44);
    assert.equal(actions.Skill_magic_falling_star.getClip().userData.impact, 0.4857);
    assert.equal(actions.Skill_magic_veil_step.getClip().userData.impact, 0.4167);
    assert.equal(actions.Skill_magic_scorching_beam.getClip().userData.impact, 0.25);

    const hand = model.getObjectByName("hand_R");
    const idleHand = hand.quaternion.clone();
    const string = model.getObjectByName("BowString");
    stepActor(wrap, {
      time: 1,
      speed: 40,
      moveAngle: 0.2,
      aim: 1.2,
      attacking: false,
      skillGem: "basic_shot",
      skillLeft: 0.8,
      skillRestart: true,
      dead: false,
    }, 1 / 60);
    assert.equal(wrap.userData.clip, "Skill_bow_basic_shot");
    assert.equal(wrap.userData.gait, "attack");
    for (let i = 0; i < 18; i++) {
      stepActor(wrap, {
        time: 1 + i / 60,
        speed: 40,
        moveAngle: 0.2,
        aim: 1.2,
        attacking: false,
        skillGem: "basic_shot",
        skillLeft: 0.8 - i / 60,
        skillRestart: false,
        dead: false,
      }, 1 / 60);
    }
    assert.equal(wrap.userData.clip, "Skill_bow_basic_shot");
    assert.ok(hand.quaternion.angleTo(idleHand) > 0.02, "the draw should move the hand");
    assert.ok(string.morphTargetInfluences[string.morphTargetDictionary.Draw] > 0.05, "the string should draw");

    stepActor(wrap, {
      time: 3,
      speed: 200,
      moveAngle: 0.2,
      aim: 0.2,
      attacking: false,
      skillGem: null,
      skillLeft: 0,
      skillRestart: false,
      dead: false,
    }, 1 / 60);
    assert.equal(wrap.userData.clip, "Run_bow");
    assert.equal(wrap.userData.gait, "run");
    assert.ok(actions.Skill_bow_basic_shot.getEffectiveWeight() < 1);
  } finally {
    console.warn = previous;
  }
  const binding = warnings.filter((line) => /No target node|PropertyBinding/i.test(line));
  assert.deepEqual(binding, []);
});

function rootDir() {
  return root;
}

test("arrow and bolt meshes face their velocity and the splash fades", async () => {
  resetSpellFx();
  stubImages();
  const arrow = await loadGlb(path.join(root, "client/models/fx/fx_arrow.glb"));
  const bolt = await loadGlb(path.join(root, "client/models/fx/fx_basic_bolt.glb"));
  const skewer = await loadGlb(path.join(root, "client/models/fx/fx_skewer_shot.glb"));
  const rain = await loadGlb(path.join(root, "client/models/fx/fx_arrow_rain.glb"));
  const ember = await loadGlb(path.join(root, "client/models/fx/fx_emberburst.glb"));
  const pitch = await loadGlb(path.join(root, "client/models/fx/fx_pitch_arrow.glb"));
  const frost = await loadGlb(path.join(root, "client/models/fx/fx_hoarfrost_shot.glb"));
  const rime = await loadGlb(path.join(root, "client/models/fx/fx_rime_ring.glb"));
  const wyrm = await loadGlb(path.join(root, "client/models/fx/fx_wyrmgall_arrow.glb"));
  const ricochet = await loadGlb(path.join(root, "client/models/fx/fx_ricochet_shot.glb"));
  const storm = await loadGlb(path.join(root, "client/models/fx/fx_storm_chain.glb"));
  const star = await loadGlb(path.join(root, "client/models/fx/fx_falling_star.glb"));
  const veil = await loadGlb(path.join(root, "client/models/fx/fx_veil_step.glb"));
  const beam = await loadGlb(path.join(root, "client/models/fx/fx_scorching_beam.glb"));
  adoptFxScene(arrow.scene);
  adoptFxScene(bolt.scene);
  adoptFxScene(skewer.scene);
  adoptFxScene(rain.scene);
  adoptFxScene(ember.scene);
  adoptFxScene(pitch.scene);
  adoptFxScene(frost.scene);
  adoptFxScene(rime.scene);
  adoptFxScene(wyrm.scene);
  adoptFxScene(ricochet.scene);
  adoptFxScene(storm.scene);
  adoptFxScene(star.scene);
  adoptFxScene(veil.scene);
  adoptFxScene(beam.scene);
  assert.equal(fxReady("basic_shot"), true);
  assert.equal(fxReady("split_shot"), true);
  assert.equal(fxReady("basic_bolt"), true);
  assert.equal(fxReady("skewer_shot"), true);
  assert.equal(fxReady("arrow_rain"), true);
  assert.equal(fxReady("emberburst"), true);
  assert.equal(fxReady("pitch_arrow"), true);
  assert.equal(fxReady("hoarfrost_shot"), true);
  assert.equal(fxReady("rime_ring"), true);
  assert.equal(fxReady("wyrmgall_arrow"), true);
  assert.equal(fxReady("ricochet_shot"), true);
  assert.equal(fxReady("storm_chain"), true);
  assert.equal(fxReady("falling_star"), true);
  assert.equal(fxReady("veil_step"), true);
  assert.equal(fxReady("scorching_beam"), true);

  const trail = arrow.scene.getObjectByName("ArrowTrail_split_shot").material;
  assert.equal(trail.blending, THREE.AdditiveBlending);
  assert.equal(trail.depthWrite, false);
  assert.equal(trail.userData.blending, "additive");
  const shaft = arrow.scene.getObjectByName("Arrow_basic_shot");
  assert.equal(shaft.material.vertexColors, true);
  assert.equal(shaft.material.uuid, arrow.scene.getObjectByName("Arrow_split_shot").material.uuid);

  const parent = new THREE.Group();
  const now = 1000;
  const handled = syncSpellShots([
    { id: 1, gemId: "basic_shot", x: 10, y: 4, vx: 100, vy: 0, at: now, ownerId: 7 },
    { id: 2, gemId: "split_shot", x: 12, y: 4, vx: 0, vy: 80, at: now, ownerId: 7 },
    { id: 3, gemId: "basic_bolt", x: 14, y: 4, vx: 40, vy: 0, at: now, ownerId: 7 },
    { id: 5, gemId: "skewer_shot", x: 16, y: 4, vx: 120, vy: 0, at: now, ownerId: 7 },
    { id: 6, gemId: "emberburst", x: 18, y: 4, vx: 90, vy: 0, at: now, ownerId: 7 },
    { id: 7, gemId: "pitch_arrow", x: 20, y: 4, vx: 110, vy: 0, at: now, ownerId: 7 },
    { id: 8, gemId: "hoarfrost_shot", x: 22, y: 4, vx: 0, vy: 90, at: now, ownerId: 7 },
    { id: 9, gemId: "wyrmgall_arrow", x: 24, y: 4, vx: 100, vy: 0, at: now, ownerId: 7 },
    { id: 10, gemId: "ricochet_shot", x: 26, y: 4, vx: 0, vy: 95, at: now, ownerId: 7 },
    { id: 4, style: "bow", x: 1, y: 1, vx: 10, vy: 0, at: now },
  ], parent, () => null, now);
  assert.equal(handled.has(1), true);
  assert.equal(handled.has(4), false);
  const shot = parent.children.find((child) => child.userData.gemId === "basic_shot");
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(shot.quaternion);
  assert.ok(forward.x > 0.9 && Math.abs(forward.z) < 0.1, "the arrow points along its velocity");
  assert.ok(shot.getObjectByName("ArrowTrail_basic_shot"));
  const fan = parent.children.find((child) => child.userData.gemId === "split_shot");
  assert.ok(fan.getObjectByName("Arrow_split_shot"));
  assert.ok(fan.getObjectByName("ArrowTrail_split_shot"));
  const orb = parent.children.find((child) => child.userData.gemId === "basic_bolt");
  assert.ok(orb.getObjectByName("BoltCore"));
  assert.ok(orb.getObjectByName("BoltHalo"));
  assert.ok(orb.getObjectByName("BoltTrail"));
  const lance = parent.children.find((child) => child.userData.gemId === "skewer_shot");
  const lanceForward = new THREE.Vector3(0, 0, -1).applyQuaternion(lance.quaternion);
  assert.ok(lanceForward.x > 0.9 && Math.abs(lanceForward.z) < 0.1, "the skewer points along its velocity");
  assert.ok(lance.getObjectByName("SkewerArrow"));
  assert.ok(lance.getObjectByName("SkewerCore"));
  assert.ok(lance.getObjectByName("SkewerWindCone"));
  assert.ok(lance.getObjectByName("SkewerTrail"));
  const fireball = parent.children.find((child) => child.userData.gemId === "emberburst");
  assert.ok(fireball.getObjectByName("EmberCore"));
  assert.ok(fireball.getObjectByName("EmberFlameHalo"));
  assert.ok(fireball.getObjectByName("EmberSwirl"));
  assert.ok(fireball.getObjectByName("EmberTrail"));
  const pitchShot = parent.children.find((child) => child.userData.gemId === "pitch_arrow");
  const pitchForward = new THREE.Vector3(0, 0, -1).applyQuaternion(pitchShot.quaternion);
  assert.ok(pitchForward.x > 0.9 && Math.abs(pitchForward.z) < 0.1, "the pitch arrow points along its velocity");
  assert.ok(pitchShot.getObjectByName("PitchArrow"));
  assert.ok(pitchShot.getObjectByName("PitchTipFlame"));
  assert.ok(pitchShot.getObjectByName("PitchSmokeTrail"));
  const frostShot = parent.children.find((child) => child.userData.gemId === "hoarfrost_shot");
  const frostForward = new THREE.Vector3(0, 0, -1).applyQuaternion(frostShot.quaternion);
  assert.ok(frostForward.z > 0.9 && Math.abs(frostForward.x) < 0.1, "the frost arrow points along its velocity");
  assert.ok(frostShot.getObjectByName("FrostArrow"));
  assert.ok(frostShot.getObjectByName("FrostTipGlimmer"));
  assert.ok(frostShot.getObjectByName("FrostMistTrail"));
  const wyrmShot = parent.children.find((child) => child.userData.gemId === "wyrmgall_arrow");
  const wyrmForward = new THREE.Vector3(0, 0, -1).applyQuaternion(wyrmShot.quaternion);
  assert.ok(wyrmForward.x > 0.9 && Math.abs(wyrmForward.z) < 0.1, "the wyrmgall arrow points along its velocity");
  assert.ok(wyrmShot.getObjectByName("WyrmgallArrow"));
  assert.ok(wyrmShot.getObjectByName("WyrmgallTipGlow"));
  assert.ok(wyrmShot.getObjectByName("WyrmgallTrail"));
  const ricochetShot = parent.children.find((child) => child.userData.gemId === "ricochet_shot");
  const ricochetForward = new THREE.Vector3(0, 0, -1).applyQuaternion(ricochetShot.quaternion);
  assert.ok(ricochetForward.z > 0.9 && Math.abs(ricochetForward.x) < 0.1, "the ricochet arrow points along its velocity");
  assert.ok(ricochetShot.getObjectByName("RicochetArrow"));
  assert.ok(ricochetShot.getObjectByName("RicochetTrail"));

  const again = syncSpellShots([
    { id: 2, gemId: "split_shot", x: 12, y: 4, vx: 0, vy: 80, at: now, ownerId: 7 },
  ], parent, () => null, now + 16);
  assert.equal(again.has(1), false);
  assert.equal(parent.children.some((child) => child.userData.gemId === "basic_shot"), false);
  assert.equal(parent.children.some((child) => child.userData.gemId === "skewer_shot"), false);

  assert.equal(queueSpellFx({ kind: "skill", gemId: "basic_shot", casterId: 7, x: 3, y: 5, angle: 0 }), true);
  assert.equal(queueSpellFx({ kind: "hit", gemId: "split_shot", x: 8, y: 2 }), true);
  assert.equal(queueSpellFx({ kind: "explosion", gemId: "basic_bolt", x: 9, y: 2 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "skewer_shot", casterId: 7, x: 3, y: 5, angle: 0 }), true);
  assert.equal(queueSpellFx({ kind: "hit", gemId: "skewer_shot", casterId: 7, x: 11, y: 2, angle: 0 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "emberburst", casterId: 7, x: 3, y: 5, angle: 0 }), true);
  assert.equal(queueSpellFx({ kind: "explosion", gemId: "emberburst", casterId: 7, x: 15, y: 2, radius: 40 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "arrow_rain", casterId: 7, x: 3, y: 5, angle: 0, delay: 0.55 }), true);
  assert.equal(queueSpellFx({ kind: "mark", gemId: "arrow_rain", casterId: 7, x: 40, y: 12, radius: 58, delay: 0.55 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "pitch_arrow", casterId: 7, x: 3, y: 5, angle: 0 }), true);
  assert.equal(queueSpellFx({ kind: "explosion", gemId: "pitch_arrow", casterId: 7, x: 18, y: 6, radius: 30, burnGround: 4 }), true);
  assert.equal(queueSpellFx({ kind: "burn", gemId: "pitch_arrow", casterId: 7, x: 18, y: 6, radius: 30, duration: 4, burnGround: 4 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "hoarfrost_shot", casterId: 7, x: 3, y: 5, angle: 0 }), true);
  assert.equal(queueSpellFx({ kind: "hit", gemId: "hoarfrost_shot", casterId: 7, x: 14, y: 3, angle: 0 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "rime_ring", casterId: 7, x: 3, y: 5, radius: 74 }), true);
  assert.equal(queueSpellFx({ kind: "explosion", gemId: "rime_ring", casterId: 7, x: 3, y: 5, radius: 74 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "wyrmgall_arrow", casterId: 7, x: 3, y: 5, angle: 0 }), true);
  assert.equal(queueSpellFx({ kind: "hit", gemId: "wyrmgall_arrow", casterId: 7, x: 16, y: 4, angle: 0 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "ricochet_shot", casterId: 7, x: 3, y: 5, angle: 0 }), true);
  assert.equal(queueSpellFx({ kind: "hit", gemId: "ricochet_shot", casterId: 7, x: 18, y: 4, angle: 0 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "ricochet_shot", casterId: 7, fx: "chain", x: 18, y: 4, x2: 30, y2: 8 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "storm_chain", casterId: 7, fx: "chain", x: 3, y: 5, x2: 22, y2: 6 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "storm_chain", casterId: 7, fx: "chain", x: 22, y: 6, x2: 34, y2: 10 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "falling_star", casterId: 7, fx: "meteor", x: 3, y: 5, x2: 40, y2: 8, delay: 0.05 }), true);
  assert.equal(queueSpellFx({ kind: "mark", gemId: "falling_star", casterId: 7, x: 40, y: 8, radius: 52, delay: 0.05 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "falling_star", casterId: 7, fx: "meteor", x: 40, y: 8, radius: 52, delay: 0 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "veil_step", casterId: 7, fx: "step", x: 28, y: 4, x2: 3, y2: 5, radius: 36 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "scorching_beam", casterId: 7, fx: "beam", x: 3, y: 5, angle: 0 }), true);
  assert.equal(queueSpellFx({ kind: "skill", gemId: "scorching_beam", casterId: 7, fx: "beam", x: 3, y: 5, x2: 80, y2: 5 }), true);
  assert.equal(queueSpellFx({ kind: "hit", gemId: "heavy_cleave", x: 0, y: 0 }), false);
  tickSpellFx(1 / 60, parent, () => null);
  const spark = parent.getObjectByName("spark");
  const splash = parent.getObjectByName("splash");
  const flash = parent.getObjectByName("flash");
  assert.ok(spark && splash && flash);
  assert.ok(parent.getObjectByName("skewer-flash"));
  assert.ok(parent.getObjectByName("skewer-spark"));
  assert.ok(parent.getObjectByName("ember-charge"));
  const emberSplash = parent.getObjectByName("ember-splash");
  assert.ok(emberSplash);
  assert.ok(emberSplash.getObjectByName("EmberScorchRing"));
  assert.ok(emberSplash.getObjectByName("EmberBurstFlare"));
  assert.ok(emberSplash.getObjectByName("EmberFlamePetals"));
  assert.ok(emberSplash.getObjectByName("EmberSparks"));
  const rainRing = parent.getObjectByName("rain-ring");
  assert.ok(rainRing);
  assert.ok(Math.abs(rainRing.scale.x - 1) < 0.001);
  assert.ok(parent.getObjectByName("rain-flash"));
  assert.ok(parent.getObjectByName("pitch-flash"));
  assert.ok(parent.getObjectByName("frost-flash"));
  assert.ok(parent.getObjectByName("rime-charge"));
  assert.ok(parent.getObjectByName("wyrm-flash"));
  assert.ok(parent.getObjectByName("ricochet-flash"));
  const wyrmSplash = parent.getObjectByName("wyrm-splash");
  assert.ok(wyrmSplash);
  assert.ok(wyrmSplash.getObjectByName("WyrmgallSplashDecal"));
  assert.ok(wyrmSplash.getObjectByName("WyrmgallBurst"));
  assert.ok(wyrmSplash.getObjectByName("WyrmgallDroplets"));
  assert.ok(parent.getObjectByName("ricochet-spark"));
  assert.ok(parent.getObjectByName("ricochet-arc"));
  assert.ok(parent.getObjectByName("storm-charge"));
  assert.ok(parent.getObjectByName("storm-bolt"));
  const stormHit = parent.getObjectByName("storm-hit");
  assert.ok(stormHit);
  assert.ok(stormHit.getObjectByName("StormHitBurst"));
  assert.ok(stormHit.getObjectByName("StormGroundRing"));
  assert.ok(parent.getObjectByName("star-flare"));
  const starRing = parent.getObjectByName("star-ring");
  assert.ok(starRing);
  assert.ok(starRing.getObjectByName("StarTargetRing"));
  const veilDepart = parent.getObjectByName("veil-depart");
  assert.ok(veilDepart);
  assert.ok(veilDepart.getObjectByName("VeilDepartRing"));
  assert.ok(veilDepart.getObjectByName("VeilSmokeCloud"));
  assert.ok(parent.getObjectByName("veil-streak"));
  const veilArrive = parent.getObjectByName("veil-arrive");
  assert.ok(veilArrive);
  assert.ok(veilArrive.getObjectByName("VeilArriveRing"));
  assert.ok(veilArrive.getObjectByName("VeilArriveWisps"));
  assert.ok(parent.getObjectByName("beam-muzzle"));
  assert.ok(parent.getObjectByName("beam-core"));
  assert.ok(parent.getObjectByName("beam-flame"));
  assert.ok(parent.getObjectByName("beam-scorch"));
  assert.ok(parent.getObjectByName("beam-hit"));
  const pitchPool = parent.getObjectByName("pitch-pool");
  assert.ok(pitchPool);
  assert.ok(pitchPool.getObjectByName("PitchPoolDecal"));
  assert.ok(pitchPool.getObjectByName("PitchPoolFlames"));
  assert.ok(pitchPool.getObjectByName("PitchPoolEmbers"));
  assert.ok(Math.abs(pitchPool.scale.x - 1) < 0.001);
  const frostBurst = parent.getObjectByName("frost-shatter");
  assert.ok(frostBurst);
  assert.ok(frostBurst.getObjectByName("FrostImpactBurst"));
  assert.ok(frostBurst.getObjectByName("FrostShatterShards"));
  assert.ok(frostBurst.getObjectByName("FrostGroundPatch"));
  const decal = splash.getObjectByName("SplashDecal");
  const start = decal.scale.x;
  tickSpellFx(0.2, parent, () => null);
  assert.ok(decal.scale.x > start);
  assert.ok(decal.material.opacity < 0.95);
  assert.ok(splash.getObjectByName("SplashShards").position.y > 0);
  assert.ok(parent.getObjectByName("star-meteor"), "the meteor should drop after the telegraph");
  tickSpellFx(0.6, parent, () => null);
  assert.ok(parent.getObjectByName("rain-arrow"), "the volley should start after the delay");
  const starImpact = parent.getObjectByName("star-impact");
  assert.ok(starImpact, "the meteor should burst on impact");
  assert.ok(starImpact.getObjectByName("StarShockwave"));
  assert.ok(starImpact.getObjectByName("StarCraterDecal"));
  assert.ok(starImpact.getObjectByName("StarImpactBurst"));
  assert.ok(starImpact.getObjectByName("StarEmbers"));
  const rimeNova = parent.getObjectByName("rime-nova");
  assert.ok(rimeNova, "the rune ring should erupt after the wand charge");
  assert.equal(rimeNova.visible, true);
  assert.ok(rimeNova.getObjectByName("RimeRuneRing"));
  assert.ok(rimeNova.getObjectByName("RimeShockwave"));
  assert.ok(rimeNova.getObjectByName("RimeIceSpikes"));
  assert.ok(rimeNova.getObjectByName("RimeFrostMist"));
  assert.ok(Math.abs(rimeNova.getObjectByName("RimeRuneRing").scale.x - 1) < 0.25);
  tickSpellFx(1, parent, () => null);
  assert.equal(parent.getObjectByName("splash"), undefined);
  assert.equal(parent.getObjectByName("spark"), undefined);
  assert.equal(parent.getObjectByName("ember-splash"), undefined);
  assert.equal(parent.getObjectByName("rain-ring"), undefined);
  assert.equal(parent.getObjectByName("frost-shatter"), undefined);
  assert.equal(parent.getObjectByName("rime-nova"), undefined);
  assert.equal(parent.getObjectByName("wyrm-splash"), undefined);
  assert.equal(parent.getObjectByName("storm-charge"), undefined);
  assert.equal(parent.getObjectByName("storm-bolt"), undefined);
  assert.ok(parent.getObjectByName("pitch-pool"), "the pitch pool should stay lit through the burn window");
  tickSpellFx(3.2, parent, () => null);
  assert.equal(parent.getObjectByName("pitch-pool"), undefined);

  const mat = new THREE.MeshBasicMaterial();
  mat.userData = { blending: "additive" };
  tuneFxMaterial(mat, null);
  assert.equal(mat.blending, THREE.AdditiveBlending);
  assert.equal(mat.depthWrite, false);
  resetSpellFx();
});

test("the bolt leaves the wand skull and falls back when the hand socket is missing", async () => {
  stubImages();
  const orc = await loadGlb(path.join(root, "client/models/orc_warrior.glb"));
  const scene = orc.scene;
  const tip = wandTip(scene);
  const wand = scene.getObjectByName("Weapon_Wand");
  const expected = WAND_TIP.clone();
  wand.localToWorld(expected);
  assert.ok(tip.distanceTo(expected) < 0.001);

  const socketOnly = new THREE.Group();
  const socket = new THREE.Group();
  socket.name = "hand_R_socket";
  socket.position.set(2, 3, 4);
  socketOnly.add(socket);
  const fromSocket = wandTip(socketOnly);
  const socketExpected = WAND_TIP.clone();
  socket.localToWorld(socketExpected);
  assert.ok(fromSocket.distanceTo(socketExpected) < 0.001);

  const bare = new THREE.Group();
  assert.equal(wandTip(bare), null);
  assert.equal(bowPoint(bare), null);
  const bow = bowPoint(scene);
  assert.ok(bow);
  assert.ok(bow.distanceTo(scene.getObjectByName("Weapon_Bow").getWorldPosition(new THREE.Vector3())) < 0.001);
});
