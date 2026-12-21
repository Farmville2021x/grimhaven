// Necromancy cast clips and the skeleton warrior's one-shot timing.
// The clips in necro_skill_clips.glb are aimed at the orc's 25 bone names.
// A KayKit figure (41 bones, different names) simply never receives them.

import * as THREE from "three";

export const ORC_RIG_BONES = [
  "root",
  "pelvis",
  "spine1",
  "spine2",
  "chest",
  "neck",
  "head",
  "clavicle_L",
  "upperarm_L",
  "forearm_L",
  "hand_L",
  "hand_L_socket",
  "clavicle_R",
  "upperarm_R",
  "forearm_R",
  "hand_R",
  "hand_R_socket",
  "thigh_L",
  "shin_L",
  "foot_L",
  "toe_L",
  "thigh_R",
  "shin_R",
  "foot_R",
  "toe_R",
];

// Into the cast, and back out. Long enough that the pose does not pop.
export const SKILL_CAST_FADE = 0.16;
export const SKILL_RETURN_FADE = 0.18;

// The burst sheet plays across the middle of Spawn_FX, not the whole 1.2 s.
export const SPAWN_BURST = { start: 0.07, end: 0.73, frames: 16, cols: 4, rows: 4 };
export const IMPACT_SHEET = { frames: 16, cols: 4, rows: 4, duration: 0.4 };

const SKILL_GEMS = new Set(["call_skeleton", "bone_volley", "raise_archer", "charnel_detonation", "bone_cage", "soul_drain", "curse_of_rot", "grave_command", "bone_golem"]);

export function skillClipName(gemId) {
  if (!SKILL_GEMS.has(gemId)) return "";
  return `Skill_necro_${gemId}`;
}

export function boneNameSet(root) {
  const names = new Set();
  if (!root || typeof root.traverse !== "function") return names;
  root.traverse((obj) => {
    if (obj && obj.name) names.add(obj.name);
  });
  return names;
}

export function sharesOrcRig(root) {
  const names = boneNameSet(root);
  for (const bone of ORC_RIG_BONES) if (!names.has(bone)) return false;
  return true;
}

// Copy a clip only when every track's bone exists on this figure.
// A missing bone means the rig is not the shared orc, so the clip is skipped.
export function retargetClip(clip, root) {
  if (!clip || !clip.tracks || !clip.tracks.length) return null;
  const names = boneNameSet(root);
  for (const track of clip.tracks) {
    const bone = String(track.name || "").split(".")[0];
    if (!bone || !names.has(bone)) return null;
  }
  const tracks = clip.tracks.map((track) => track.clone());
  const next = new THREE.AnimationClip(clip.name, clip.duration, tracks);
  if (clip.userData) next.userData = { ...clip.userData };
  return next;
}

// Returns how many skill clips were attached. Zero on a KayKit rig, and
// the figure is marked so we do not scan it again.
export function bindOrcSkillClips(obj, clips) {
  if (!obj || obj.userData.skillClipsBound) return 0;
  if (!clips) return 0;
  obj.userData.skillClipsBound = true;
  const mixer = obj.userData.mixer;
  const actions = obj.userData.actions;
  if (!mixer || !actions || !sharesOrcRig(obj)) return 0;
  let added = 0;
  for (const clip of clips) {
    if (!clip || !String(clip.name || "").startsWith("Skill_necro_")) continue;
    if (actions[clip.name]) continue;
    const next = retargetClip(clip, obj);
    if (!next) continue;
    actions[next.name] = mixer.clipAction(next);
    added += 1;
  }
  return added;
}

// Frame of a sheet that runs from start to end. The last frame holds at the end.
export function sheetFrame(time, start, end, count) {
  const frames = Math.max(1, count | 0);
  if (!(end > start)) return 0;
  if (!(time > start)) return 0;
  if (time >= end) return frames - 1;
  const index = Math.floor(((time - start) / (end - start)) * frames);
  return Math.max(0, Math.min(frames - 1, index));
}

// glTF textures are stored with the image's top row at v = 0.
// Row 0 of the sheet is the top row.
export function sheetOffset(frame, cols, rows) {
  const gridX = Math.max(1, cols | 0);
  const gridY = Math.max(1, rows | 0);
  const count = gridX * gridY;
  const index = ((frame % count) + count) % count;
  const col = index % gridX;
  const row = Math.floor(index / gridX);
  const bleed = 0.004;
  const w = 1 / gridX;
  const h = 1 / gridY;
  return {
    x: col * w + bleed,
    y: row * h + bleed,
    repeatX: Math.max(0.001, w - bleed * 2),
    repeatY: Math.max(0.001, h - bleed * 2),
  };
}

export function applySheetFrame(texture, frame, cols, rows) {
  if (!texture) return;
  const cell = sheetOffset(frame, cols, rows);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(cell.repeatX, cell.repeatY);
  texture.offset.set(cell.x, cell.y);
}

// 1 before the window, 0 after it, linear in between.
export function windowFade(time, span) {
  if (!span || span.length < 2) return 1;
  const start = span[0];
  const end = span[1];
  if (!(end > start)) return time >= end ? 0 : 1;
  if (time <= start) return 1;
  if (time >= end) return 0;
  return 1 - (time - start) / (end - start);
}

// The burst cards are authored on a single cell of the 4x4 sheet.
// Stretch that cell's UVs to 0..1 so a texture offset can pick the frame.
export function remapCellToUnit(attribute) {
  if (!attribute || !attribute.count) return false;
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < attribute.count; i++) {
    const u = attribute.getX(i);
    const v = attribute.getY(i);
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const spanU = maxU - minU;
  const spanV = maxV - minV;
  if (!(spanU > 0.0001) || !(spanV > 0.0001)) return false;
  if (spanU > 0.9 && spanV > 0.9) return false;
  for (let i = 0; i < attribute.count; i++) {
    attribute.setXY(i, (attribute.getX(i) - minU) / spanU, (attribute.getY(i) - minV) / spanV);
  }
  attribute.needsUpdate = true;
  return true;
}

// +Z on the bone shard points along the shot. A tiny velocity keeps the old yaw.
export function yawForVelocity(vx, vy) {
  if (!Number.isFinite(vx) || !Number.isFinite(vy)) return null;
  if (vx * vx + vy * vy < 1) return null;
  return Math.atan2(vx, vy);
}
