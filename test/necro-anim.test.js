// The orc plays the new casts once and blends back. A KayKit rig ignores them.
// The skeleton warrior rises, walks, swings, and stays down.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { stepActor } from "../client/animate.js";
import { fitIdleBody } from "../client/fit-body.js";
import { lookForEnemy, lookForMinion, risenMinionRig } from "../client/looks.js";
import {
  applySheetFrame,
  bindOrcSkillClips,
  remapCellToUnit,
  retargetClip,
  sharesOrcRig,
  sheetFrame,
  sheetOffset,
  skillClipName,
  windowFade,
  yawForVelocity,
} from "../client/necro-anim.js";
import { keepClipExtras } from "../client/orc-weapons.js";
import { applyPendingCasts, noteMinionSwing, noteSkillCast } from "../client/skill-present.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function stubImages() {
  globalThis.self = globalThis;
  if (!globalThis.URL.createObjectURL) {
    globalThis.URL.createObjectURL = () => "blob:test";
    globalThis.URL.revokeObjectURL = () => {};
  }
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

async function loadGlb(file) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const buf = await readFile(file);
  const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await new Promise((resolve, reject) => loader.parse(arrayBuffer, "", resolve, reject));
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

function wrapModel(model, rig, style) {
  const wrap = new THREE.Group();
  wrap.add(model);
  wrap.userData.mixer = model.userData.mixer;
  wrap.userData.actions = model.userData.actions;
  wrap.userData.rig = rig;
  wrap.userData.weaponStyle = style || null;
  wrap.userData.attackCursor = 0;
  wrap.userData.bob = model;
  wrap.userData.modelScale = model.scale.x || 1;
  wrap.userData.modelYaw = 0;
  wrap.userData.clip = model.userData.clip || null;
  return wrap;
}

function advance(obj, spec, seconds) {
  const dt = 1 / 60;
  let time = 0;
  while (time < seconds) {
    stepActor(obj, spec, dt);
    time += dt;
  }
}

test("sheet frames, cast names, and minion looks stay specific", () => {
  assert.equal(skillClipName("call_skeleton"), "Skill_necro_call_skeleton");
  assert.equal(skillClipName("bone_volley"), "Skill_necro_bone_volley");
  assert.equal(skillClipName("raise_archer"), "Skill_necro_raise_archer");
  assert.equal(skillClipName("charnel_detonation"), "Skill_necro_charnel_detonation");
  assert.equal(skillClipName("bone_cage"), "Skill_necro_bone_cage");
  assert.equal(skillClipName("soul_drain"), "Skill_necro_soul_drain");
  assert.equal(skillClipName("curse_of_rot"), "Skill_necro_curse_of_rot");
  assert.equal(skillClipName("grave_command"), "Skill_necro_grave_command");
  assert.equal(skillClipName("bone_golem"), "Skill_necro_bone_golem");
  assert.equal(skillClipName("heavy_cleave"), "");
  assert.equal(sheetFrame(0.07, 0.07, 0.73, 16), 0);
  assert.equal(sheetFrame(0.73, 0.07, 0.73, 16), 15);
  assert.equal(sheetFrame(0.07 + 0.66 / 16, 0.07, 0.73, 16), 1);
  const cell = sheetOffset(0, 4, 4);
  assert.ok(cell.x < 0.02 && cell.y < 0.02);
  const last = sheetOffset(15, 4, 4);
  assert.ok(last.x > 0.7 && last.y > 0.7);
  assert.equal(windowFade(0.5, [0.72, 1]), 1);
  assert.equal(windowFade(1, [0.72, 1]), 0);
  assert.ok(windowFade(0.86, [0.72, 1]) > 0.4 && windowFade(0.86, [0.72, 1]) < 0.6);
  assert.equal(yawForVelocity(1, 0), Math.PI / 2);
  assert.equal(yawForVelocity(0, 0), null);

  assert.equal(lookForEnemy("shambling_dead").url, "/models/skeleton_warrior.glb");
  assert.equal(lookForEnemy("shambling_dead").gait, 0.68);
  assert.equal(lookForEnemy("barrow_wight").height, 58);
  assert.equal(lookForEnemy("ghoul").height, 34);
  assert.equal(lookForEnemy("barrow_wight").url, "/models/bone_golem.glb");
  assert.equal(lookForEnemy("cage_dead").url, "/models/skeleton_archer.glb");
  assert.equal(lookForEnemy("shambling_dead").kind, undefined);
  assert.equal(lookForMinion("skeleton").url, "/models/skeleton_warrior.glb");
  assert.equal(lookForMinion("archer").url, "/models/skeleton_archer.glb");
  assert.equal(lookForMinion("golem").url, "/models/bone_golem.glb");
  assert.equal(lookForMinion("skeleton").rig, "skeletonWarrior");
  assert.equal(lookForMinion("archer").rig, "skeletonArcher");
  assert.equal(lookForMinion("golem").rig, "boneGolem");
  assert.equal(risenMinionRig("boneGolem"), true);
  assert.equal(risenMinionRig("skeletonWarrior"), true);
  assert.equal(risenMinionRig("skeletonArcher"), true);

  const players = new Map([["ada", { id: "ada" }]]);
  assert.equal(noteSkillCast(players, { kind: "skillCast", casterId: "ada", gemId: "bone_volley" }), true);
  assert.equal(players.get("ada").skillGem, "bone_volley");
  assert.equal(players.get("ada").skillGen, 1);
  noteSkillCast(players, { kind: "skillCast", casterId: "ada", gemId: "call_skeleton" });
  assert.equal(players.get("ada").skillGen, 2);
  assert.equal(noteSkillCast(players, { kind: "skill", gemId: "bone_volley" }), false);
  assert.equal(noteSkillCast(players, { kind: "skillCast", casterId: "bea", gemId: "call_skeleton" }), false);
  players.set("bea", { id: "bea" });
  applyPendingCasts(players);
  assert.equal(players.get("bea").skillGem, "call_skeleton");
  assert.equal(players.get("bea").skillGen, 1);

  const minions = new Map([["m1", { id: "m1" }]]);
  assert.equal(noteMinionSwing(minions, { kind: "slash", minionId: "m1" }), true);
  assert.equal(minions.get("m1").attackGen, 1);
  assert.ok(minions.get("m1").anim > 0);
});

test("an orc plays each necromancy cast once, then blends into Idle_necro", async () => {
  stubImages();
  const orc = await loadGlb(path.join(root, "client/models/orc_warrior.glb"));
  const pack = await loadGlb(path.join(root, "client/models/necro_skill_clips.glb"));
  assert.equal(pack.animations.length, 9);
  const byName = Object.fromEntries(pack.animations.map((clip) => [clip.name, clip]));
  assert.equal(byName.Skill_necro_call_skeleton.userData.impact, 0.567);
  assert.equal(byName.Skill_necro_call_skeleton.userData.returnsTo, "Idle_necro");
  assert.equal(byName.Skill_necro_bone_volley.userData.impactTime, 0.25);
  assert.deepEqual(byName.Skill_necro_bone_volley.userData.hitWindow, [0.217, 0.3]);
  assert.equal(byName.Skill_necro_raise_archer.userData.impact, 0.5);
  assert.equal(byName.Skill_necro_raise_archer.userData.impactTime, 0.467);
  assert.deepEqual(byName.Skill_necro_raise_archer.userData.hitWindow, [0.433, 0.567]);
  assert.equal(byName.Skill_necro_raise_archer.userData.returnsTo, "Idle_necro");
  assert.equal(byName.Skill_necro_charnel_detonation.userData.impact, 0.385);
  assert.equal(byName.Skill_necro_charnel_detonation.userData.impactTime, 0.333);
  assert.deepEqual(byName.Skill_necro_charnel_detonation.userData.hitWindow, [0.3, 0.433]);
  assert.equal(byName.Skill_necro_charnel_detonation.userData.returnsTo, "Idle_necro");
  assert.equal(byName.Skill_necro_bone_cage.userData.impact, 0.444);
  assert.equal(byName.Skill_necro_bone_cage.userData.impactTime, 0.4);
  assert.deepEqual(byName.Skill_necro_bone_cage.userData.hitWindow, [0.367, 0.5]);
  assert.equal(byName.Skill_necro_bone_cage.userData.returnsTo, "Idle_necro");
  assert.equal(byName.Skill_necro_soul_drain.userData.impact, 0.333);
  assert.equal(byName.Skill_necro_soul_drain.userData.impactTime, 0.333);
  assert.deepEqual(byName.Skill_necro_soul_drain.userData.hitWindow, [0.333, 0.7]);
  assert.equal(byName.Skill_necro_soul_drain.userData.returnsTo, "Idle_necro");
  assert.equal(byName.Skill_necro_curse_of_rot.userData.impact, 0.407);
  assert.equal(byName.Skill_necro_curse_of_rot.userData.impactTime, 0.367);
  assert.deepEqual(byName.Skill_necro_curse_of_rot.userData.hitWindow, [0.333, 0.467]);
  assert.equal(byName.Skill_necro_curse_of_rot.userData.returnsTo, "Idle_necro");
  assert.equal(byName.Skill_necro_grave_command.userData.impact, 0.552);
  assert.equal(byName.Skill_necro_grave_command.userData.impactTime, 0.533);
  assert.deepEqual(byName.Skill_necro_grave_command.userData.hitWindow, [0.5, 0.633]);
  assert.equal(byName.Skill_necro_grave_command.userData.returnsTo, "Idle_necro");
  assert.equal(byName.Skill_necro_bone_golem.userData.impact, 0.5);
  assert.equal(byName.Skill_necro_bone_golem.userData.impactTime, 0.533);
  assert.deepEqual(byName.Skill_necro_bone_golem.userData.hitWindow, [0.467, 0.633]);
  assert.equal(byName.Skill_necro_bone_golem.userData.returnsTo, "Idle_necro");

  const model = orc.scene;
  const actions = bindClips(model, orc.animations);
  const wrap = wrapModel(model, "orc", "necro");
  assert.equal(sharesOrcRig(wrap), true);
  assert.equal(bindOrcSkillClips(wrap, pack.animations), 9);
  assert.equal(bindOrcSkillClips(wrap, pack.animations), 0);
  assert.equal(actions.Skill_necro_call_skeleton.getClip().userData.gemId, "call_skeleton");
  assert.ok(actions.Cast_necro, "the basic necro attack stays on the orc");
  assert.ok(actions.Summon_necro);
  assert.ok(actions.Skill_necro_raise_archer);
  assert.ok(actions.Skill_necro_charnel_detonation);
  assert.ok(actions.Skill_necro_bone_cage);
  assert.ok(actions.Skill_necro_soul_drain);
  assert.ok(actions.Skill_necro_curse_of_rot);
  assert.ok(actions.Skill_necro_grave_command);
  assert.ok(actions.Skill_necro_bone_golem);

  const stranger = new THREE.Group();
  const stray = new THREE.Bone();
  stray.name = "mixamorigHips";
  stranger.add(stray);
  assert.equal(retargetClip(byName.Skill_necro_call_skeleton, stranger), null);

  const hand = model.getObjectByName("hand_R");
  const idleHand = hand.quaternion.clone();
  const cast = {
    time: 1,
    speed: 0,
    aim: 0.4,
    attacking: false,
    attackRestart: false,
    dead: false,
    skillGem: "call_skeleton",
    skillLeft: 1,
    skillRestart: true,
  };
  stepActor(wrap, cast, 1 / 60);
  cast.skillRestart = false;
  advance(wrap, cast, 0.24);
  assert.equal(wrap.userData.clip, "Skill_necro_call_skeleton");
  const playing = actions.Skill_necro_call_skeleton;
  assert.equal(playing.loop, THREE.LoopOnce);
  assert.equal(playing.clampWhenFinished, true);
  assert.ok(hand.quaternion.angleTo(idleHand) > 0.02, "the cast should move the wand hand");

  advance(wrap, cast, 0.9);
  cast.skillLeft = 0;
  stepActor(wrap, cast, 1 / 60);
  assert.equal(wrap.userData.clip, "Idle_necro");
  assert.ok(playing.getEffectiveWeight() > 0.05, "the cast should still be blending out");
  assert.ok(actions.Idle_necro.getEffectiveWeight() > 0.05, "idle should be blending in");

  const moving = {
    ...cast,
    skillGem: "bone_volley",
    skillLeft: 0.733,
    skillRestart: true,
    speed: 180,
    moveAngle: 0.2,
    aim: 0.2,
  };
  stepActor(wrap, moving, 1 / 60);
  moving.skillRestart = false;
  advance(wrap, moving, 0.2);
  assert.equal(wrap.userData.clip, "Skill_necro_bone_volley");
  moving.skillLeft = 0;
  advance(wrap, moving, 0.2);
  assert.ok(wrap.userData.clip === "Run_necro" || wrap.userData.clip === "Walk_necro", wrap.userData.clip);

  const raise = {
    ...cast,
    skillGem: "raise_archer",
    skillLeft: 0.933,
    skillRestart: true,
  };
  stepActor(wrap, raise, 1 / 60);
  raise.skillRestart = false;
  advance(wrap, raise, 0.2);
  assert.equal(wrap.userData.clip, "Skill_necro_raise_archer");
  raise.skillLeft = 0;
  stepActor(wrap, raise, 1 / 60);
  assert.equal(wrap.userData.clip, "Idle_necro");

  const blast = {
    ...cast,
    skillGem: "charnel_detonation",
    skillLeft: 0.867,
    skillRestart: true,
  };
  stepActor(wrap, blast, 1 / 60);
  blast.skillRestart = false;
  advance(wrap, blast, 0.2);
  assert.equal(wrap.userData.clip, "Skill_necro_charnel_detonation");

  const cage = {
    ...cast,
    skillGem: "bone_cage",
    skillLeft: 0.9,
    skillRestart: true,
  };
  stepActor(wrap, cage, 1 / 60);
  cage.skillRestart = false;
  advance(wrap, cage, 0.2);
  assert.equal(wrap.userData.clip, "Skill_necro_bone_cage");

  const drainCast = {
    ...cast,
    skillGem: "soul_drain",
    skillLeft: 1,
    skillRestart: true,
  };
  stepActor(wrap, drainCast, 1 / 60);
  drainCast.skillRestart = false;
  advance(wrap, drainCast, 0.2);
  assert.equal(wrap.userData.clip, "Skill_necro_soul_drain");

  const curseCast = {
    ...cast,
    skillGem: "curse_of_rot",
    skillLeft: 0.9,
    skillRestart: true,
  };
  stepActor(wrap, curseCast, 1 / 60);
  curseCast.skillRestart = false;
  advance(wrap, curseCast, 0.2);
  assert.equal(wrap.userData.clip, "Skill_necro_curse_of_rot");

  const commandCast = {
    ...cast,
    skillGem: "grave_command",
    skillLeft: 0.967,
    skillRestart: true,
  };
  stepActor(wrap, commandCast, 1 / 60);
  commandCast.skillRestart = false;
  advance(wrap, commandCast, 0.2);
  assert.equal(wrap.userData.clip, "Skill_necro_grave_command");

  const golemCast = {
    ...cast,
    skillGem: "bone_golem",
    skillLeft: 1.067,
    skillRestart: true,
  };
  stepActor(wrap, golemCast, 1 / 60);
  golemCast.skillRestart = false;
  advance(wrap, golemCast, 0.2);
  assert.equal(wrap.userData.clip, "Skill_necro_bone_golem");
  golemCast.skillLeft = 0;
  stepActor(wrap, golemCast, 1 / 60);
  assert.equal(wrap.userData.clip, "Idle_necro");
});

test("a KayKit figure ignores the orc casts", async () => {
  const pack = await loadGlb(path.join(root, "client/models/necro_skill_clips.glb"));
  const model = new THREE.Group();
  const bone = new THREE.Bone();
  bone.name = "Root";
  model.add(bone);
  const actions = bindClips(model, [new THREE.AnimationClip("Idle", 1, [])]);
  const wrap = wrapModel(model, "kaykitKnight", null);
  const added = bindOrcSkillClips(wrap, pack.animations);
  assert.equal(added, 0);
  assert.equal(actions.Skill_necro_call_skeleton, undefined);
  assert.doesNotThrow(() => {
    advance(wrap, {
      time: 1,
      speed: 0,
      aim: 0,
      attacking: false,
      dead: false,
      skillGem: "call_skeleton",
      skillGen: 1,
      skillClips: pack.animations,
    }, 0.2);
  });
  assert.notEqual(wrap.userData.clip, "Skill_necro_call_skeleton");
});

test("a skeleton warrior spawns, walks, attacks once, and holds death", async () => {
  stubImages();
  const gltf = await loadGlb(path.join(root, "client/models/skeleton_warrior.glb"));
  const names = gltf.animations.map((clip) => clip.name).sort();
  assert.deepEqual(names, ["Attack", "Death", "Idle", "Spawn", "Walk"]);
  const attack = gltf.animations.find((clip) => clip.name === "Attack");
  assert.equal(attack.userData.impactTime, 0.267);
  assert.equal(attack.userData.loop, false);
  assert.equal(gltf.animations.find((clip) => clip.name === "Walk").userData.groundSpeed_mps, 3);
  assert.equal(gltf.animations.find((clip) => clip.name === "Death").userData.holdLastFrame, true);

  const model = gltf.scene;
  bindClips(model, gltf.animations);
  fitIdleBody(model, 40, "Idle");
  const box = new THREE.Box3().setFromObject(model);
  const height = box.max.y - box.min.y;
  assert.ok(Math.abs(height - 40) < 1.5, `warrior height ${height}`);

  const wrap = wrapModel(model, "skeletonWarrior", null);
  const spec = {
    time: 1,
    speed: 0,
    aim: 0.5,
    attacking: false,
    attackRestart: false,
    attackGen: 0,
    dead: false,
  };
  advance(wrap, spec, 0.2);
  assert.equal(wrap.userData.clip, "Spawn");
  assert.equal(wrap.userData.gait, "spawn");
  advance(wrap, spec, 1.25);
  assert.equal(wrap.userData.clip, "Idle");

  const walking = { ...spec, speed: 80, moveAngle: 0.4 };
  advance(wrap, walking, 0.4);
  assert.equal(wrap.userData.clip, "Walk");
  const walk = model.userData.actions.Walk;
  assert.equal(walk.loop, THREE.LoopRepeat);

  const swinging = { ...walking, speed: 0, attacking: true, attackRestart: true, attackGen: 1 };
  stepActor(wrap, swinging, 1 / 60);
  assert.equal(wrap.userData.clip, "Attack");
  assert.equal(model.userData.actions.Attack.loop, THREE.LoopOnce);
  advance(wrap, { ...swinging, attackRestart: false }, 0.7);
  assert.equal(wrap.userData.clip, "Idle");

  advance(wrap, { ...spec, dead: true, attacking: false }, 1.4);
  assert.equal(wrap.userData.clip, "Death");
  assert.equal(wrap.userData.gait, "death");
  const held = model.userData.actions.Death.time;
  assert.equal(model.userData.actions.Death.paused, true);
  advance(wrap, { ...spec, dead: true }, 0.5);
  assert.equal(wrap.userData.clip, "Death");
  assert.ok(Math.abs(model.userData.actions.Death.time - held) < 0.02);
});

test("a skeleton archer spawns, walks, attacks once, and holds death", async () => {
  stubImages();
  const gltf = await loadGlb(path.join(root, "client/models/skeleton_archer.glb"));
  const names = gltf.animations.map((clip) => clip.name).sort();
  assert.deepEqual(names, ["Attack", "Death", "Idle", "Spawn", "Walk"]);
  const attack = gltf.animations.find((clip) => clip.name === "Attack");
  assert.equal(attack.userData.impactTime, 0.5);
  assert.deepEqual(attack.userData.hitWindow, [0.467, 0.567]);
  assert.equal(attack.userData.loop, false);
  assert.equal(gltf.animations.find((clip) => clip.name === "Walk").userData.loop, true);

  const arrow = await loadGlb(path.join(root, "client/models/fx_skeleton_arrow.glb"));
  assert.equal(arrow.animations.some((clip) => clip.name === "Spin"), true);
  const blast = await loadGlb(path.join(root, "client/models/fx_charnel_detonation.glb"));
  const detonate = blast.animations.find((clip) => clip.name === "Detonate");
  assert.ok(detonate);
  assert.equal(detonate.userData.impactTime, 0.167);
  assert.deepEqual(detonate.userData.hitWindow, [0.133, 0.267]);
  const cageFx = await loadGlb(path.join(root, "client/models/fx_bone_cage.glb"));
  assert.deepEqual(cageFx.animations.map((clip) => clip.name).sort(), ["Crumble", "Erupt", "Hold"]);
  assert.equal(cageFx.animations.find((clip) => clip.name === "Erupt").userData.impactTime, 0.167);
  assert.equal(cageFx.animations.find((clip) => clip.name === "Hold").userData.loop, true);
  const drainFx = await loadGlb(path.join(root, "client/models/fx_soul_drain.glb"));
  assert.equal(drainFx.animations.some((clip) => clip.name === "Drain"), true);
  assert.equal(drainFx.animations.find((clip) => clip.name === "Drain").userData.loop, true);
  const curseFx = await loadGlb(path.join(root, "client/models/fx_curse_of_rot.glb"));
  assert.deepEqual(curseFx.animations.map((clip) => clip.name).sort(), ["Apply", "Fade", "Loop"]);
  assert.equal(curseFx.animations.find((clip) => clip.name === "Apply").userData.impactTime, 0.167);
  assert.equal(curseFx.animations.find((clip) => clip.name === "Loop").userData.loop, true);
  const commandFx = await loadGlb(path.join(root, "client/models/fx_grave_command.glb"));
  assert.deepEqual(commandFx.animations.map((clip) => clip.name).sort(), ["Command", "Loop"]);
  assert.equal(commandFx.animations.find((clip) => clip.name === "Command").userData.impactTime, 0.333);
  assert.equal(commandFx.animations.find((clip) => clip.name === "Loop").userData.loop, true);

  const model = gltf.scene;
  bindClips(model, gltf.animations);
  fitIdleBody(model, 40, "Idle");
  const box = new THREE.Box3().setFromObject(model);
  const height = box.max.y - box.min.y;
  assert.ok(Math.abs(height - 40) < 1.5, `archer height ${height}`);

  const wrap = wrapModel(model, "skeletonArcher", null);
  const spec = {
    time: 1,
    speed: 0,
    aim: 0.5,
    attacking: false,
    attackRestart: false,
    attackGen: 0,
    dead: false,
  };
  advance(wrap, spec, 0.2);
  assert.equal(wrap.userData.clip, "Spawn");
  assert.equal(wrap.userData.gait, "spawn");
  advance(wrap, spec, 1.25);
  assert.equal(wrap.userData.clip, "Idle");

  const walking = { ...spec, speed: 80, moveAngle: 0.4 };
  advance(wrap, walking, 0.4);
  assert.equal(wrap.userData.clip, "Walk");
  const walk = model.userData.actions.Walk;
  assert.equal(walk.loop, THREE.LoopRepeat);

  const swinging = { ...walking, speed: 0, attacking: true, attackRestart: true, attackGen: 1 };
  stepActor(wrap, swinging, 1 / 60);
  assert.equal(wrap.userData.clip, "Attack");
  assert.equal(model.userData.actions.Attack.loop, THREE.LoopOnce);
  advance(wrap, { ...swinging, attackRestart: false }, 0.9);
  assert.equal(wrap.userData.clip, "Idle");

  advance(wrap, { ...spec, dead: true, attacking: false }, 1.4);
  assert.equal(wrap.userData.clip, "Death");
  assert.equal(wrap.userData.gait, "death");
  const held = model.userData.actions.Death.time;
  assert.equal(model.userData.actions.Death.paused, true);
  advance(wrap, { ...spec, dead: true }, 0.5);
  assert.equal(wrap.userData.clip, "Death");
  assert.ok(Math.abs(model.userData.actions.Death.time - held) < 0.02);
});

test("a bone golem spawns, walks, attacks once, and holds death", async () => {
  stubImages();
  const gltf = await loadGlb(path.join(root, "client/models/bone_golem.glb"));
  const names = gltf.animations.map((clip) => clip.name).sort();
  assert.deepEqual(names, ["Attack", "Death", "Idle", "Spawn", "Walk"]);
  const attack = gltf.animations.find((clip) => clip.name === "Attack");
  assert.equal(attack.userData.impactTime, 0.6);
  assert.deepEqual(attack.userData.hitWindow, [0.533, 0.667]);
  assert.equal(attack.userData.loop, false);
  assert.equal(gltf.animations.find((clip) => clip.name === "Walk").userData.loop, true);
  assert.equal(gltf.animations.find((clip) => clip.name === "Walk").userData.groundSpeed_mps, 2.4);
  assert.equal(gltf.animations.find((clip) => clip.name === "Death").userData.holdLastFrame, true);
  assert.equal(gltf.animations.find((clip) => clip.name === "Spawn").userData.impactTime, 0.6);

  const spawnFx = await loadGlb(path.join(root, "client/models/fx_bone_golem_spawn.glb"));
  assert.equal(spawnFx.animations.some((clip) => clip.name === "Spawn"), true);
  assert.equal(spawnFx.animations.find((clip) => clip.name === "Spawn").userData.impactTime, 0.6);
  assert.equal(spawnFx.animations.find((clip) => clip.name === "Spawn").userData.playsWith, "Spawn");

  const model = gltf.scene;
  bindClips(model, gltf.animations);
  fitIdleBody(model, 57, "Idle");
  const box = new THREE.Box3().setFromObject(model);
  const height = box.max.y - box.min.y;
  assert.ok(Math.abs(height - 57) < 1.5, `golem height ${height}`);

  const wrap = wrapModel(model, "boneGolem", null);
  const spec = {
    time: 1,
    speed: 0,
    aim: 0.5,
    attacking: false,
    attackRestart: false,
    attackGen: 0,
    dead: false,
  };
  advance(wrap, spec, 0.2);
  assert.equal(wrap.userData.clip, "Spawn");
  assert.equal(wrap.userData.gait, "spawn");
  advance(wrap, spec, 1.35);
  assert.equal(wrap.userData.clip, "Idle");

  const walking = { ...spec, speed: 80, moveAngle: 0.4 };
  advance(wrap, walking, 0.4);
  assert.equal(wrap.userData.clip, "Walk");
  const walk = model.userData.actions.Walk;
  assert.equal(walk.loop, THREE.LoopRepeat);

  const swinging = { ...walking, speed: 0, attacking: true, attackRestart: true, attackGen: 1 };
  stepActor(wrap, swinging, 1 / 60);
  assert.equal(wrap.userData.clip, "Attack");
  assert.equal(model.userData.actions.Attack.loop, THREE.LoopOnce);
  advance(wrap, { ...swinging, attackRestart: false }, 1.3);
  assert.equal(wrap.userData.clip, "Idle");

  advance(wrap, { ...spec, dead: true, attacking: false }, 1.5);
  assert.equal(wrap.userData.clip, "Death");
  assert.equal(wrap.userData.gait, "death");
  const held = model.userData.actions.Death.time;
  assert.equal(model.userData.actions.Death.paused, true);
  advance(wrap, { ...spec, dead: true }, 0.5);
  assert.equal(wrap.userData.clip, "Death");
  assert.ok(Math.abs(model.userData.actions.Death.time - held) < 0.02);
});

test("a burst card's single cell can be stepped across the sheet", () => {
  const uv = new THREE.BufferAttribute(new Float32Array([0.75, 0.25, 1, 0.25, 1, 0.5, 0.75, 0.5]), 2);
  assert.equal(remapCellToUnit(uv), true);
  assert.ok(Math.abs(uv.getX(0)) < 0.001);
  assert.ok(Math.abs(uv.getY(0)) < 0.001);
  assert.ok(Math.abs(uv.getX(1) - 1) < 0.001);
  const tex = new THREE.Texture();
  applySheetFrame(tex, 5, 4, 4);
  assert.ok(Math.abs(tex.repeat.x - sheetOffset(5, 4, 4).repeatX) < 0.0001);
  assert.ok(tex.offset.x > 0.2 && tex.offset.x < 0.3);
});
