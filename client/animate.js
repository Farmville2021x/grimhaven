// Plays the clips that already live on a figure, and gives the rat and the
// fallback skeleton a gait when they have no bones in a file. Turning is
// smoothed here so nothing snaps to a new heading. Necromancy casts and the
// skeleton warrior, archer, and bone golem spawn, attack, and death play once, then blend back.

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
import {
  clipFor,
  combatClipNames,
  resetBowDraw,
  shouldResetBowDraw,
} from "./orc-weapons.js";
import { bladeClipInfo, resolveBladeClip } from "./blade-skills.js";
import { basicAttackClip } from "../shared/attackTiming.js";
import { resolveSkillPlayback } from "./skill-clips.js";
import { syncUniqueDraw } from "./uniques.js";
import { risenMinionRig } from "./looks.js";
import { SKILL_RETURN_FADE, bindOrcSkillClips } from "./necro-anim.js";

const TURN = 8.4;
const TURN_ATTACK = 12;

export function stepActor(obj, spec, dt) {
  if (!obj) return;
  const aim = spec.aim;
  const speed = spec.speed || 0;
  const skill = !spec.dead && spec.skillGem && spec.skillLeft > 0 ? resolveSkillPlayback(obj, spec.skillGem) : null;
  const casting = !!(skill && (skill.mode === "clip" || skill.mode === "fallback"));
  const attacking = (!!spec.attacking || casting) && !spec.dead;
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

  // Bram and Mira blend Idle, Fidget, and Talk themselves.
  // Facing still happens above. Their clips must not bob or restart here.
  if (obj.userData.clipDriver === "town") {
    obj.userData.gait = "idle";
    return;
  }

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

  const style = obj.userData.weaponStyle;
  const warrior = risenMinionRig(obj.userData.rig);
  if (spec.skillClips) bindOrcSkillClips(obj, spec.skillClips);

  if (spec.dead) {
    if (warrior && actionNamed(obj.userData.actions, "Death")) {
      obj.userData.oneshot = null;
      driveOnce(obj, "Death", dt, { fade: 0.12, hold: true, restart: obj.userData.clip !== "Death" });
      obj.userData.gait = "death";
      return;
    }
    drive(obj, styleClip(obj, style, "idle") || rig.idle, dt, { rate: 0.6, fade: 0.2 });
    settleBow(obj);
    obj.userData.gait = "idle";
    return;
  }

  if (skill && skill.mode === "clip") {
    // The whole draw and release play through. The impact fraction stays on
    // the clip, so a swing window built with impactWindow still finds it.
    drive(obj, skill.clip, dt, {
      rate: spec.skillRate || 1,
      fade: 0.14,
      restart: spec.skillRestart,
      once: true,
    });
    plantLowerFoot(obj);
    settleBow(obj);
    obj.userData.gait = "attack";
    return;
  }

  // A blade skill plays its whole clip, then eases back into idle or run.
  // Rigs without those clips keep the ordinary swing.
  if (spec.skill && playBladeSkill(obj, spec.skill, style, dt)) {
    plantLowerFoot(obj);
    settleBow(obj);
    obj.userData.gait = "attack";
    return;
  }

  if (warrior && !spec.enemy && !obj.userData.didSpawn && !obj.userData.oneshot && actionNamed(obj.userData.actions, "Spawn")) {
    obj.userData.didSpawn = true;
    if (spec.attackRestart) obj.userData.pendingAttack = true;
    obj.userData.oneshot = { clip: "Spawn", fadeBack: SKILL_RETURN_FADE };
    driveOnce(obj, "Spawn", dt, { fade: 0.08, restart: true });
    plantLowerFoot(obj);
    obj.userData.gait = "spawn";
    return;
  }

  if (warrior && spec.attackRestart && actionNamed(obj.userData.actions, "Attack")) {
    if (obj.userData.oneshot && obj.userData.oneshot.clip === "Spawn") obj.userData.pendingAttack = true;
    else {
      obj.userData.oneshot = { clip: "Attack", fadeBack: 0.16 };
      driveOnce(obj, "Attack", dt, { fade: 0.1, restart: true });
      plantLowerFoot(obj);
      obj.userData.gait = "attack";
      return;
    }
  }

  if (obj.userData.oneshot) {
    const shot = obj.userData.oneshot;
    const done = driveOnce(obj, shot.clip, dt, { fade: 0.12, restart: false });
    if (!done) {
      plantLowerFoot(obj);
      obj.userData.gait = shot.clip === "Attack" ? "attack" : shot.clip === "Spawn" ? "spawn" : "cast";
      return;
    }
    obj.userData.oneshot = null;
    obj.userData.blendBack = shot.fadeBack || SKILL_RETURN_FADE;
    if (warrior && shot.clip === "Spawn" && obj.userData.pendingAttack && actionNamed(obj.userData.actions, "Attack")) {
      obj.userData.pendingAttack = false;
      obj.userData.oneshot = { clip: "Attack", fadeBack: 0.16 };
      driveOnce(obj, "Attack", dt, { fade: 0.1, restart: true });
      plantLowerFoot(obj);
      obj.userData.gait = "attack";
      return;
    }
  }

  if (attacking && !warrior) {
    const restartWanted = spec.attackRestart || (skill && skill.mode === "fallback" && spec.skillRestart);
    const current = obj.userData.action;
    const clipBusy = !!(current && current.isRunning() && current.getClip() && current.time < current.getClip().duration - 0.02 && obj.userData.gait === "attack");
    if (spec.slam && rig.slam) {
      const swing = rig.slam;
      const span = Math.max(0.2, (swing.to - swing.from) || 0.8);
      const show = Math.max(0.35, spec.windupMax || 0.62);
      drive(obj, swing.clip, dt, {
        rate: span / show,
        fade: 0.1,
        time: swing.from,
        restart: restartWanted,
        loopFrom: swing.from,
        loopTo: swing.to,
      });
    } else {
      const picked = style ? basicAttackClip(style) : { clip: rig.attack?.clip || "Attack", fallback: rig.attack?.clip || "Attack" };
      let clipName = picked.clip;
      if (!actionNamed(obj.userData.actions, clipName)) clipName = picked.fallback;
      if (!actionNamed(obj.userData.actions, clipName)) clipName = rig.attack?.clip || "Attack";
      const action = actionNamed(obj.userData.actions, clipName);
      const duration = action?.getClip()?.duration || ATTACK_SHOW;
      const show = Math.max(0.2, spec.attackShow || spec.attackLeft || duration);
      drive(obj, clipName, dt, {
        rate: duration / show,
        fade: 0.1,
        restart: restartWanted && !clipBusy,
        once: true,
      });
    }
    plantLowerFoot(obj);
    settleBow(obj);
    obj.userData.gait = "attack";
    return;
  }

  const scale = obj.userData.modelScale || 1;
  const walkN = naturalSpeed(rig.walk, scale);
  const runN = naturalSpeed(rig.run, scale);
  const gait = pickGait(speed, obj.userData.gait, walkN, runN);
  const fallback = gait === "run" ? rig.runClip : gait === "walk" ? rig.walkClip : rig.idle;
  const clip = styleClip(obj, style, gait) || fallback;
  const gaitScale = Math.max(0.55, Math.min(1.15, Number(spec.gait) || 1));
  const rate = (gait === "idle" ? 1 : playRate(speed, gait === "run" ? runN : walkN)) * gaitScale;
  const blendBack = obj.userData.blendBack || 0;
  if (blendBack) obj.userData.blendBack = 0;
  const fade = blendBack || (gait === "idle" ? 0.2 : 0.16);
  drive(obj, clip, dt, { rate, fade });
  plantLowerFoot(obj);
  settleBow(obj);
  obj.userData.gait = gait;
}

function styleClip(obj, style, kind) {
  if (!style) return null;
  const name = clipFor(style, kind);
  return actionNamed(obj.userData.actions, name) ? name : null;
}

// The server swing lasts ATTACK_SHOW. The axe slice in the orc rig is the
// timing every other weapon style follows: the same lead and trail around
// that clip's impact, played across the server's swing.
function styleSwing(obj, style, restart, fallback) {
  const names = combatClipNames(style);
  let clipName = obj.userData.attackClip;
  if (restart || !names.includes(clipName) || !actionNamed(obj.userData.actions, clipName)) {
    const index = obj.userData.attackCursor || 0;
    clipName = names[index % names.length];
    if (!actionNamed(obj.userData.actions, clipName)) clipName = fallback.clip;
    obj.userData.attackClip = clipName;
    if (restart) obj.userData.attackCursor = index + 1;
  }
  if (clipName === fallback.clip && fallback.from != null && fallback.to != null) {
    return { clip: clipName, from: fallback.from, to: fallback.to };
  }
  const window = impactWindow(obj, clipName, fallback);
  return { clip: clipName, from: window.from, to: window.to };
}

function impactWindow(obj, clipName, fallback) {
  const span = Math.max(0.2, (fallback.to ?? 0) - (fallback.from ?? 0) || 0.55);
  const action = actionNamed(obj.userData.actions, clipName);
  const clip = action && action.getClip();
  const impactFrac = clip && clip.userData ? Number(clip.userData.impact) : NaN;
  const fallbackAction = actionNamed(obj.userData.actions, fallback.clip);
  const fallbackClip = fallbackAction && fallbackAction.getClip();
  const fallbackImpact = fallbackClip && fallbackClip.userData ? Number(fallbackClip.userData.impact) : NaN;
  let lead = span * 0.68;
  let trail = span - lead;
  if (fallbackClip && Number.isFinite(fallbackImpact) && fallback.from != null && fallback.to != null) {
    const at = fallbackImpact * fallbackClip.duration;
    lead = Math.max(0.05, at - fallback.from);
    trail = Math.max(0.05, fallback.to - at);
  }
  if (!clip || !Number.isFinite(impactFrac) || !(clip.duration > 0)) {
    return { from: 0, to: Math.min(clip ? clip.duration : span, lead + trail) };
  }
  const impact = impactFrac * clip.duration;
  let from = impact - lead;
  let to = impact + trail;
  if (from < 0) {
    to -= from;
    from = 0;
  }
  if (to > clip.duration) {
    const shift = to - clip.duration;
    from = Math.max(0, from - shift);
    to = clip.duration;
  }
  if (to - from < 0.2) from = Math.max(0, to - 0.2);
  return { from, to };
}

function handOff(actions, next, prev, fade) {
  const held = prev && prev !== next && (prev.isRunning() || prev.isScheduled());
  if (held) next.crossFadeFrom(prev, fade, false);
  else next.fadeIn(fade);
  for (const action of Object.values(actions)) {
    if (action === next || action === prev) continue;
    if (action.isRunning() || action.isScheduled()) action.fadeOut(fade);
  }
}

function settleBow(obj) {
  if (!obj.userData.weaponStyle && !obj.userData.uniqueDraw) return;
  if (obj.userData.weaponStyle && shouldResetBowDraw(obj.userData.clip)) {
    resetBowDraw(obj);
    return;
  }
  if (obj.userData.uniqueDraw) syncUniqueDraw(obj);
}

function playBladeSkill(obj, skill, style, dt) {
  const name = resolveBladeClip(obj.userData.actions, skill.gemId, skill.style || style);
  if (!name) return false;
  const info = bladeClipInfo(name);
  const action = actionNamed(obj.userData.actions, name);
  const duration = (action && action.getClip().duration) || info?.duration || 0;
  const playRate = skill.rate || 1;
  if (!(duration > 0) || skill.elapsed > duration / playRate + 0.05) return false;
  const restart = skill.gen !== obj.userData.seenSkill || obj.userData.clip !== name;
  driveSkill(obj, name, dt, { fade: 0.14, restart, elapsed: skill.elapsed || 0, rate: skill.rate || 1 });
  obj.userData.seenSkill = skill.gen;
  return true;
}

// One shot of the authored clip. The last frame matches idle, so the
// blend back does not snap the limbs.
function driveSkill(obj, clipName, dt, opts) {
  const mixer = obj.userData.mixer;
  const actions = obj.userData.actions;
  const next = actionNamed(actions, clipName);
  if (!mixer || !next) {
    if (mixer) mixer.update(dt);
    return false;
  }
  const fade = opts.fade ?? 0.14;
  next.enabled = true;
  next.paused = false;
  next.setLoop(THREE.LoopOnce, 1);
  next.clampWhenFinished = true;
  next.timeScale = opts.rate || 1;
  if (opts.restart || obj.userData.clip !== clipName) {
    const prev = obj.userData.action;
    next.reset();
    next.time = 0;
    handOff(actions, next, prev, fade);
    next.play();
    obj.userData.action = next;
    obj.userData.clip = clipName;
    const dur = next.getClip().duration || 0;
    const seek = Math.max(0, Math.min(dur, (opts.elapsed || 0) * (opts.rate || 1)));
    if (seek > 0) next.time = seek;
  } else if (!next.isRunning()) {
    next.play();
  }
  mixer.update(dt);
  for (const action of Object.values(actions)) {
    if (action !== next && action.getEffectiveWeight() <= 0.001) action.stop();
  }
  return true;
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
  if (opts.once) {
    next.setLoop(THREE.LoopOnce, 1);
    next.clampWhenFinished = true;
  } else {
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = false;
  }
  const changed = obj.userData.clip !== clipName || opts.restart;
  if (changed) {
    if (opts.time != null || opts.restart || !next.isRunning()) {
      next.reset();
      if (opts.time != null) next.time = opts.time;
    }
    const prev = obj.userData.action;
    // One clip shows at a time. A finished skill stays paused, and a
    // second clip left at full weight folds the body over.
    handOff(actions, next, prev, fade);
    next.play();
    obj.userData.action = next;
    obj.userData.clip = clipName;
  } else if (!next.isRunning() && !opts.once) {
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

// One play, then hold the last frame. The caller blends back into idle
// or a walk when this returns true. Death passes hold and never finishes.
function driveOnce(obj, clipName, dt, opts) {
  const mixer = obj.userData.mixer;
  const actions = obj.userData.actions;
  const next = actionNamed(actions, clipName);
  if (!mixer || !next) return true;
  const fade = opts.fade ?? 0.16;
  const starting = opts.restart || obj.userData.clip !== clipName;
  next.enabled = true;
  next.timeScale = opts.rate ?? 1;
  if (starting) {
    next.reset();
    next.setLoop(THREE.LoopOnce, 1);
    next.clampWhenFinished = true;
    next.timeScale = opts.rate ?? 1;
    handOff(actions, next, obj.userData.action, fade);
    next.play();
    obj.userData.action = next;
    obj.userData.clip = clipName;
  }
  mixer.update(dt);
  for (const action of Object.values(actions)) {
    if (action !== next && action.getEffectiveWeight() <= 0.001) action.stop();
  }
  if (opts.hold) return false;
  const duration = next.getClip().duration || 0;
  return duration > 0 && (next.time >= duration - 1e-3 || (next.paused && next.time > 0));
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
