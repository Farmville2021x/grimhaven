// Plays the clips that already live on the knight and the ogre, and gives
// the rat and the summoned skeleton a gait even though they have no bones
// in a file. Turning is smoothed here so nothing snaps to a new heading.

import * as THREE from "three";
import {
  ATTACK_SHOW,
  RIGS,
  dampAngle,
  facingAngle,
  naturalSpeed,
  pickGait,
  playRate,
} from "./motion.js";

const TURN = 8.4;
const TURN_ATTACK = 12;

export function stepActor(obj, spec, dt) {
  if (!obj) return;
  const aim = spec.aim;
  const speed = spec.speed || 0;
  const attacking = !!spec.attacking && !spec.dead;
  const angle = facingAngle({
    speed,
    moveAngle: spec.moveAngle,
    aim,
    attacking,
  });
  const offset = obj.userData.modelYaw || 0;
  const desired = Math.PI / 2 - angle + offset;
  if (obj.userData.face == null || spec.teleport) obj.userData.face = desired;
  else obj.userData.face = dampAngle(obj.userData.face, desired, attacking ? TURN_ATTACK : TURN, dt);
  // Yaw only. A roll or pitch on this group tips the whole body onto its side.
  obj.rotation.order = "YXZ";
  obj.rotation.x = 0;
  obj.rotation.z = spec.dead ? 1.15 : 0;
  obj.rotation.y = obj.userData.face;

  if (obj.userData.kind === "bird") {
    stepBird(obj, spec, dt, speed);
    obj.userData.gait = speed > 14 ? "walk" : "idle";
    return;
  }
  if (obj.userData.kind === "rat" && !obj.userData.mixer) {
    stepRat(obj, spec, dt, speed);
    obj.userData.gait = speed > 26 ? "run" : speed > 14 ? "walk" : "idle";
    return;
  }
  if (obj.userData.kind === "skeleton" && !obj.userData.mixer) {
    stepSkeleton(obj, spec, dt, speed, attacking);
    obj.userData.gait = attacking ? "attack" : speed > 26 ? "run" : speed > 14 ? "walk" : "idle";
    return;
  }

  const rig = RIGS[obj.userData.rig];
  if (!rig || !obj.userData.mixer) {
    idleBob(obj, spec.time || 0, 0.35);
    obj.userData.gait = "idle";
    return;
  }

  if (spec.dead) {
    drive(obj, rig.idle, dt, { rate: 0.6, fade: 0.2 });
    obj.userData.gait = "idle";
    return;
  }

  if (attacking) {
    const swing = spec.slam && rig.slam ? rig.slam : rig.attack;
    const span = Math.max(0.2, (swing.to - swing.from) || 0.8);
    const show = spec.slam ? Math.max(0.35, spec.windupMax || 0.62) : ATTACK_SHOW;
    drive(obj, swing.clip, dt, {
      rate: span / show,
      fade: 0.1,
      time: swing.from,
      restart: spec.attackRestart,
      loopFrom: swing.from,
      loopTo: swing.to,
    });
    plantLowerFoot(obj);
    obj.userData.gait = "attack";
    return;
  }

  const scale = obj.userData.modelScale || 1;
  const walkN = naturalSpeed(rig.walk, scale);
  const runN = naturalSpeed(rig.run, scale);
  const gait = pickGait(speed, obj.userData.gait, walkN, runN);
  const clip = gait === "run" ? rig.runClip : gait === "walk" ? rig.walkClip : rig.idle;
  const rate = gait === "idle" ? 1 : playRate(speed, gait === "run" ? runN : walkN);
  drive(obj, clip, dt, { rate, fade: gait === "idle" ? 0.2 : 0.16 });
  plantLowerFoot(obj);
  obj.userData.gait = gait;
}

function drive(obj, clipName, dt, opts) {
  const mixer = obj.userData.mixer;
  const actions = obj.userData.actions;
  const next = actionNamed(actions, clipName);
  if (!mixer || !next) {
    if (mixer) mixer.update(dt);
    return;
  }
  const fade = opts.fade ?? 0.16;
  next.timeScale = opts.rate ?? 1;
  next.enabled = true;
  next.setLoop(THREE.LoopRepeat, Infinity);
  next.clampWhenFinished = false;
  const changed = obj.userData.clip !== clipName || opts.restart;
  if (changed) {
    if (opts.time != null || opts.restart || !next.isRunning()) {
      next.reset();
      if (opts.time != null) next.time = opts.time;
    }
    const prev = obj.userData.action;
    if (prev && prev !== next && prev.isRunning()) next.crossFadeFrom(prev, fade, false);
    else next.fadeIn(fade);
    next.play();
    // One clip shows at a time. A second clip left at full weight
    // adds its rotation on top and folds the body over.
    for (const action of Object.values(actions)) {
      if (action !== next && action !== prev && action.isRunning()) action.fadeOut(fade);
    }
    obj.userData.action = next;
    obj.userData.clip = clipName;
  } else if (!next.isRunning()) {
    next.reset().fadeIn(fade).play();
  }
  mixer.update(dt);
  for (const action of Object.values(actions)) {
    if (action !== next && action.getEffectiveWeight() <= 0.001) action.stop();
  }
  if (opts.loopFrom != null && opts.loopTo != null && next.time >= opts.loopTo) {
    const span = Math.max(0.001, opts.loopTo - opts.loopFrom);
    next.time = opts.loopFrom + ((next.time - opts.loopTo) % span);
  }
}

// Keep the lower foot on the ground. The clips bob, but they must not
// leave the body floating or sunk while the figure turns.
function plantLowerFoot(obj) {
  const model = obj.userData.bob;
  if (!model) return;
  const left = named(model, ["foot_L", "foot.l", "foot_l"]);
  const right = named(model, ["foot_R", "foot.r", "foot_r"]);
  if (!left || !right) return;
  model.updateWorldMatrix(true, true);
  const fl = new THREE.Vector3();
  const fr = new THREE.Vector3();
  left.getWorldPosition(fl);
  right.getWorldPosition(fr);
  const low = Math.min(fl.y, fr.y);
  model.position.y += 0.35 - low;
}

function named(root, names) {
  for (const name of names) {
    const found = root.getObjectByName(name);
    if (found) return found;
  }
  return null;
}

function actionNamed(actions, name) {
  if (!actions || !name) return null;
  if (actions[name]) return actions[name];
  const want = name.toLowerCase();
  for (const [key, action] of Object.entries(actions)) {
    if (key.toLowerCase() === want) return action;
  }
  return null;
}

function idleBob(obj, time, amount) {
  const bob = obj.userData.bob;
  if (!bob) return;
  const base = bob.userData.baseY || 0;
  bob.position.y = base + Math.sin(time * 1.7) * amount;
}

function stepBird(obj, spec, dt, speed) {
  const inner = obj.userData.bob;
  if (!inner) return;
  const moving = speed > 14;
  const flap = Math.sin((spec.time || 0) * (moving ? 14 : 4));
  const left = inner.getObjectByName("wing_L");
  const right = inner.getObjectByName("wing_R");
  if (left) left.rotation.z = 0.4 + flap * (moving ? 0.7 : 0.25);
  if (right) right.rotation.z = -0.4 - flap * (moving ? 0.7 : 0.25);
  const base = inner.userData.baseY || 0;
  inner.position.y = base + (moving ? 6 + Math.sin((spec.time || 0) * 8) * 1.2 : Math.sin((spec.time || 0) * 2) * 0.3);
}

function stepRat(obj, spec, dt, speed) {
  const inner = obj.userData.bob;
  if (!inner) return;
  const moving = speed > 14;
  if (moving) obj.userData.phase = (obj.userData.phase || 0) + (speed * dt / 12) * Math.PI * 2;
  const phase = obj.userData.phase || 0;
  const amp = moving ? Math.min(1, speed / 70) : 0;
  const base = inner.userData.baseY || 0;
  inner.position.y = base + (moving ? Math.abs(Math.sin(phase)) * 1.15 * amp : Math.sin((spec.time || 0) * 2.2) * 0.18);
  const lean = moving ? Math.sin(phase * 2) * 0.1 * amp : 0;
  const roll = moving ? Math.sin(phase) * 0.28 * amp : 0;
  inner.rotation.x += (lean - inner.rotation.x) * Math.min(1, dt * 10);
  inner.rotation.z += (roll - inner.rotation.z) * Math.min(1, dt * 10);
}

function stepSkeleton(obj, spec, dt, speed, attacking) {
  const limbs = obj.userData.limbs;
  const moving = speed > 14;
  if (moving) obj.userData.phase = (obj.userData.phase || 0) + (speed * dt / 16) * Math.PI * 2;
  const phase = obj.userData.phase || 0;
  const amp = moving ? Math.min(1, speed / 60) : 0;
  const swing = Math.sin(phase) * 0.65 * amp;
  if (limbs) {
    limbs.legL.rotation.x = swing;
    limbs.legR.rotation.x = -swing;
    const left = ATTACK_SHOW - Math.min(ATTACK_SHOW, spec.attackLeft || 0);
    const chop = attacking ? Math.sin((left / ATTACK_SHOW) * Math.PI) : 0;
    limbs.armL.rotation.x = -swing * 0.85;
    limbs.armR.rotation.x = attacking ? -1.15 * chop : swing * 0.85;
  }
  const bob = obj.userData.bob;
  if (!bob) return;
  const base = bob.userData.baseY || 0;
  bob.position.y = base + (moving ? Math.abs(Math.sin(phase)) * 0.7 * amp : Math.sin((spec.time || 0) * 2) * 0.2);
  const lean = moving ? 0.12 * amp : 0;
  bob.rotation.x += (lean - bob.rotation.x) * Math.min(1, dt * 8);
}
