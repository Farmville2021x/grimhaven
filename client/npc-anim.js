// Idle, fidget, and talk for the town models that have those three clips.
// The blend stays here so a gait change cannot restart the pose.

import * as THREE from "three";

export const FIDGET_FADE = 0.3;
export const TALK_FADE = 0.28;
export const FIDGET_WAIT_MIN = 9;
export const FIDGET_WAIT_MAX = 16;

// South, in the flat map. These models face glTF +Z, and +Z is south,
// so an aim of PI/2 with yaw 0 shows their face to someone walking up.
export const TOWN_FACE_SOUTH = Math.PI / 2;

export function hashUnit(text) {
  let h = 2166136261;
  const s = String(text);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

// 9 to 16 seconds. The salt changes after each fidget so the gap is not a metronome.
export function fidgetWait(id, salt) {
  const unit = hashUnit(`${id}:${salt}`);
  return FIDGET_WAIT_MIN + unit * (FIDGET_WAIT_MAX - FIDGET_WAIT_MIN);
}

export function createTownAnim(id) {
  const who = id || "npc";
  return {
    id: who,
    mode: "idle",
    salt: 0,
    wait: fidgetWait(who, "start"),
  };
}

// Face south, toward the gate and the camera, so a person walking up sees a face.
// Once they are close enough to talk, or the talk panel is open, turn to them.
const LOOK_AT_PLAYER = 72;

export function townNpcAim(npc, player, { talking } = {}) {
  if (!npc || !player || !Number.isFinite(player.x) || !Number.isFinite(player.y)) return TOWN_FACE_SOUTH;
  const dx = player.x - npc.x;
  const dy = player.y - npc.y;
  const dist = Math.hypot(dx, dy);
  if (talking || (dist > 8 && dist < LOOK_AT_PLAYER)) return Math.atan2(dy, dx);
  return TOWN_FACE_SOUTH;
}

// fidgetRemain is seconds left in the fidget clip, or null when that clip is not playing.
// talking wins over a fidget. Coming back to idle starts a fresh wait.
export function advanceTownAnim(state, dt, { talking, fidgetRemain } = {}) {
  const safeDt = Math.max(0, dt || 0);
  if (talking) {
    const changed = state.mode !== "talk";
    state.mode = "talk";
    return { clip: "Talk", fade: TALK_FADE, once: false, changed };
  }
  if (state.mode === "talk") {
    state.mode = "idle";
    state.salt += 1;
    state.wait = fidgetWait(state.id, state.salt);
    return { clip: "Idle", fade: TALK_FADE, once: false, changed: true };
  }
  if (state.mode === "fidget") {
    if (fidgetRemain == null || fidgetRemain <= FIDGET_FADE) {
      state.mode = "idle";
      state.salt += 1;
      state.wait = fidgetWait(state.id, state.salt);
      return { clip: "Idle", fade: FIDGET_FADE, once: false, changed: true };
    }
    return { clip: "Fidget", fade: FIDGET_FADE, once: true, changed: false };
  }
  state.wait -= safeDt;
  if (state.wait <= 0) {
    state.mode = "fidget";
    return { clip: "Fidget", fade: FIDGET_FADE, once: true, changed: true };
  }
  return { clip: "Idle", fade: FIDGET_FADE, once: false, changed: false };
}

function playTownClip(obj, clipName, opts) {
  const mixer = obj.userData.mixer;
  const actions = obj.userData.actions;
  const next = actions && actions[clipName];
  const dt = Math.max(0, opts.dt || 0);
  if (!mixer || !next) {
    if (mixer) mixer.update(dt);
    return;
  }
  const fade = opts.fade ?? FIDGET_FADE;
  next.timeScale = 1;
  next.enabled = true;
  next.setLoop(opts.once ? THREE.LoopOnce : THREE.LoopRepeat, opts.once ? 1 : Infinity);
  next.clampWhenFinished = !!opts.once;
  const same = obj.userData.clip === clipName && next.isRunning() && !opts.changed;
  if (!same) {
    next.reset();
    const prev = obj.userData.action;
    if (prev && prev !== next && prev.isRunning()) next.crossFadeFrom(prev, fade, false);
    else next.fadeIn(fade);
    next.play();
    for (const action of Object.values(actions)) {
      if (action !== next && action !== prev && action.isRunning()) action.fadeOut(fade);
    }
    obj.userData.action = next;
    obj.userData.clip = clipName;
  }
  mixer.update(dt);
  const current = obj.userData.action;
  for (const action of Object.values(actions)) {
    if (action !== current && action.getEffectiveWeight() <= 0.001) action.stop();
  }
}

export function stepTownNpc(obj, dt, { id, talking } = {}) {
  if (!obj || !obj.userData) return;
  let anim = obj.userData.townAnim;
  if (!anim) {
    anim = createTownAnim(id || "npc");
    obj.userData.townAnim = anim;
  }
  const fidget = obj.userData.actions && obj.userData.actions.Fidget;
  const fidgetRemain = anim.mode === "fidget"
    ? (fidget ? Math.max(0, fidget.getClip().duration - fidget.time) : null)
    : null;
  const step = advanceTownAnim(anim, dt, { talking: !!talking, fidgetRemain });
  playTownClip(obj, step.clip, {
    fade: step.fade,
    once: step.once,
    changed: step.changed,
    dt,
  });
}
