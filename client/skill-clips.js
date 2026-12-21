// Skill clips for the bow and spell gems.
// They live in skill_clips_bowspell.meshopt.glb and bind by bone name
// onto any actor that uses the shared 25-bone orc skeleton.
// A KayKit rig keeps its own attack clip. The new effects still play.

import * as THREE from "three";

export const SKILL_CLIP_URL = "/models/skill_clips_bowspell.meshopt.glb";

// impact is the release, as a fraction of the clip. impactTime is that
// fraction times duration. The glTF extras use the same numbers.
export const SKILL_CLIPS = {
  basic_shot: {
    clip: "Skill_bow_basic_shot",
    gem: "basic_shot",
    style: "bow",
    duration: 0.8,
    impact: 0.5,
  },
  split_shot: {
    clip: "Skill_bow_split_shot",
    gem: "split_shot",
    style: "bow",
    duration: 0.833333,
    impact: 0.52,
  },
  basic_bolt: {
    clip: "Skill_magic_basic_bolt",
    gem: "basic_bolt",
    style: "magic",
    duration: 0.733333,
    impact: 0.4545,
  },
  skewer_shot: {
    clip: "Skill_bow_skewer_shot",
    gem: "skewer_shot",
    style: "bow",
    duration: 1,
    impact: 0.5667,
  },
  arrow_rain: {
    clip: "Skill_bow_arrow_rain",
    gem: "arrow_rain",
    style: "bow",
    duration: 1.2,
    impact: 0.5278,
  },
  emberburst: {
    clip: "Skill_magic_emberburst",
    gem: "emberburst",
    style: "magic",
    duration: 0.866667,
    impact: 0.4615,
  },
  pitch_arrow: {
    clip: "Skill_bow_pitch_arrow",
    gem: "pitch_arrow",
    style: "bow",
    duration: 0.933333,
    impact: 0.5357,
  },
  hoarfrost_shot: {
    clip: "Skill_bow_hoarfrost_shot",
    gem: "hoarfrost_shot",
    style: "bow",
    duration: 0.833333,
    impact: 0.52,
  },
  rime_ring: {
    clip: "Skill_magic_rime_ring",
    gem: "rime_ring",
    style: "magic",
    duration: 0.933333,
    impact: 0.4643,
  },
  wyrmgall_arrow: {
    clip: "Skill_bow_wyrmgall_arrow",
    gem: "wyrmgall_arrow",
    style: "bow",
    duration: 0.933333,
    impact: 0.5357,
  },
  ricochet_shot: {
    clip: "Skill_bow_ricochet_shot",
    gem: "ricochet_shot",
    style: "bow",
    duration: 0.8,
    impact: 0.5,
  },
  storm_chain: {
    clip: "Skill_magic_storm_chain",
    gem: "storm_chain",
    style: "magic",
    duration: 0.833333,
    impact: 0.44,
  },
  falling_star: {
    clip: "Skill_magic_falling_star",
    gem: "falling_star",
    style: "magic",
    duration: 1.166667,
    impact: 0.4857,
  },
  veil_step: {
    clip: "Skill_magic_veil_step",
    gem: "veil_step",
    style: "magic",
    duration: 0.8,
    impact: 0.4167,
  },
  scorching_beam: {
    clip: "Skill_magic_scorching_beam",
    gem: "scorching_beam",
    style: "magic",
    duration: 1.2,
    impact: 0.25,
  },
  call_skeleton: {
    clip: "Skill_necro_call_skeleton",
    gem: "call_skeleton",
    style: "necro",
    duration: 1,
    impact: 0.567,
  },
  bone_volley: {
    clip: "Skill_necro_bone_volley",
    gem: "bone_volley",
    style: "necro",
    duration: 0.733333,
    impact: 0.341,
  },
  raise_archer: {
    clip: "Skill_necro_raise_archer",
    gem: "raise_archer",
    style: "necro",
    duration: 0.933333,
    impact: 0.5,
  },
  charnel_detonation: {
    clip: "Skill_necro_charnel_detonation",
    gem: "charnel_detonation",
    style: "necro",
    duration: 0.866667,
    impact: 0.385,
  },
  bone_cage: {
    clip: "Skill_necro_bone_cage",
    gem: "bone_cage",
    style: "necro",
    duration: 0.9,
    impact: 0.444,
  },
  soul_drain: {
    clip: "Skill_necro_soul_drain",
    gem: "soul_drain",
    style: "necro",
    duration: 1,
    impact: 0.333,
  },
  curse_of_rot: {
    clip: "Skill_necro_curse_of_rot",
    gem: "curse_of_rot",
    style: "necro",
    duration: 0.9,
    impact: 0.407,
  },
  grave_command: {
    clip: "Skill_necro_grave_command",
    gem: "grave_command",
    style: "necro",
    duration: 0.966667,
    impact: 0.552,
  },
  bone_golem: {
    clip: "Skill_necro_bone_golem",
    gem: "bone_golem",
    style: "necro",
    duration: 1.066667,
    impact: 0.5,
  },
};

// The 25 bones the skill clips animate, in the orc rig's names.
export const ORC_SKILL_BONES = [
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

const BONE_SET = new Set(ORC_SKILL_BONES);
const SKILL_CLIPS_BY_NAME = new Set(Object.values(SKILL_CLIPS).map((info) => info.clip));

let readyClips = [];

export function skillClipInfo(gemId) {
  return SKILL_CLIPS[gemId] || null;
}

export function skillClipName(gemId) {
  return SKILL_CLIPS[gemId]?.clip || null;
}

// Seconds from the start of the clip to the release. Prefers the loaded
// clip's impact extra, which is the fraction impactWindow already reads.
export function skillImpactTime(gemId) {
  const info = SKILL_CLIPS[gemId];
  if (!info) return null;
  const clip = readyClips.find((row) => row.name === info.clip);
  const fraction = clip && clip.userData ? Number(clip.userData.impact) : info.impact;
  const duration = clip?.duration || info.duration;
  if (!Number.isFinite(fraction) || !(duration > 0)) return null;
  return fraction * duration;
}

export function skillCastDuration(gemId) {
  const info = SKILL_CLIPS[gemId];
  if (!info) return 0;
  const clip = readyClips.find((row) => row.name === info.clip);
  return clip?.duration || info.duration;
}

export function registerSkillClips(clips) {
  const incoming = Array.isArray(clips) ? clips.filter((clip) => clip && SKILL_CLIPS_BY_NAME.has(clip.name)) : [];
  const byName = new Map(readyClips.map((clip) => [clip.name, clip]));
  for (const clip of incoming) byName.set(clip.name, clip);
  readyClips = [...byName.values()];
  return readyClips.length;
}

export function markOrcSkeleton(root) {
  const names = new Set();
  if (root && typeof root.traverse === "function") {
    root.traverse((obj) => {
      if (obj.name) names.add(obj.name);
    });
  }
  let ok = true;
  for (const bone of BONE_SET) {
    if (!names.has(bone)) {
      ok = false;
      break;
    }
  }
  if (root && root.userData) {
    root.userData.orcSkeleton = ok;
    if (ok) root.userData.boneNames = names;
  }
  return ok;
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

// "clip" plays the skill clip. "fallback" plays the rig's existing attack.
// An orc whose clips have not loaded yet also falls back until they do.
export function resolveSkillPlayback(actor, gemId) {
  const info = skillClipInfo(gemId);
  if (!info) return null;
  const actions = actor && actor.userData ? actor.userData.actions : null;
  if (actionNamed(actions, info.clip)) {
    return { mode: "clip", ...info };
  }
  return { mode: "fallback", pending: !!(actor && actor.userData && actor.userData.orcSkeleton), ...info };
}

// Shared bow clips animate the orc's BowString node. The ranger owns that
// mesh on Weapon_Bow, so the draw track is renamed onto the node that exists.
export function remapBowTrack(name, names) {
  if (typeof name !== "string" || !name.startsWith("BowString.")) return name;
  if (!names || names.has("BowString") || !names.has("Weapon_Bow")) return name;
  return `Weapon_Bow${name.slice("BowString".length)}`;
}

export function bindSkillClips(model, clips = readyClips) {
  const mixer = model && model.userData ? model.userData.mixer : null;
  const actions = model && model.userData ? model.userData.actions : null;
  if (!mixer || !actions || !model.userData.orcSkeleton) return 0;
  const names = model.userData.boneNames;
  if (!names) return 0;
  let added = 0;
  for (const clip of clips || []) {
    if (!clip || !SKILL_CLIPS_BY_NAME.has(clip.name)) continue;
    if (actions[clip.name]) {
      added += 1;
      continue;
    }
    const tracks = clip.tracks.map((track) => {
      const renamed = remapBowTrack(track.name, names);
      if (renamed === track.name) return track;
      const copy = track.clone();
      copy.name = renamed;
      return copy;
    }).filter((track) => names.has(track.name.split(".")[0]));
    if (!tracks.some((track) => track.name.startsWith("pelvis."))) continue;
    const next = new THREE.AnimationClip(clip.name, clip.duration, tracks);
    if (clip.userData) next.userData = { ...clip.userData };
    actions[clip.name] = mixer.clipAction(next);
    added += 1;
  }
  return added;
}

export function bindReadySkillClips(model) {
  return bindSkillClips(model, readyClips);
}

function startSkill(state, ent, gemId, rate = 1) {
  const duration = skillCastDuration(gemId);
  if (!(duration > 0)) return;
  const playRate = rate > 0 ? rate : 1;
  ent.skillGem = gemId;
  ent.skillRate = playRate;
  ent.skillLeft = duration / playRate;
  ent.skillGen = (ent.skillGen || 0) + 1;
  if (ent.id != null && ent.id === state.selfId) {
    state.localSkillGem = gemId;
    state.localSkillRate = playRate;
    state.localSkillLeft = duration / playRate;
    state.localSkillGen = (state.localSkillGen || 0) + 1;
  }
}

// Remember who cast, and which gem, so the figure can play the matching clip.
// If that player has not been drawn yet, the cast waits for the next snapshot.
export function armSkillCast(state, event) {
  const gemId = event && event.gemId;
  const casterId = event && event.casterId != null ? event.casterId : event && event.id;
  if (!skillClipInfo(gemId) || casterId == null || !state) return false;
  // Arrow Rain lands later as a second skill event. That one is the volley,
  // not another draw of the bow. Pitch Arrow's burning ground ticks the same way.
  if (gemId === "arrow_rain" && Number(event.radius) > 0) return false;
  if (gemId === "pitch_arrow" && Number(event.radius) > 0) return false;
  // Falling Star lands later as a second skill event. That one is the meteor,
  // not another lift of the wand.
  if (gemId === "falling_star" && Number(event.radius) > 0) return false;
  // Scorching Beam ticks repeat the skill event with the beam end in x2/y2.
  // The opening cast already started the clip.
  if (gemId === "scorching_beam" && event.x2 != null) return false;
  // Ricochet bounces send a later skill event with the next foe in x2/y2.
  // That arc is the shot, not another draw of the bow.
  if (gemId === "ricochet_shot" && event.x2 != null) return false;
  // Storm Chain jumps repeat the skill event. The opening cast already
  // started the clip, so a jump must not draw the wand again.
  if (gemId === "storm_chain") {
    const playing = state.players && casterId != null ? state.players.get(casterId) : null;
    if (playing && playing.skillGem === "storm_chain" && playing.skillLeft > 0) return false;
    if (state.localSkillGem === "storm_chain" && state.localSkillLeft > 0 && casterId === state.selfId) return false;
    if (state.pendingSkills && state.pendingSkills.some((row) => row.id === casterId && row.gemId === "storm_chain")) return false;
  }
  const ent = state.players && state.players.get(casterId);
  if (!ent) {
    if (!state.pendingSkills) state.pendingSkills = [];
    state.pendingSkills.push({ id: casterId, gemId, attackRate: Number(event.attackRate) || 1, at: nowMs() });
    return false;
  }
  startSkill(state, ent, gemId, Number(event.attackRate) || 1);
  return true;
}

export function flushPendingSkills(state) {
  const pending = state && state.pendingSkills;
  if (!pending || !pending.length) return;
  const keep = [];
  const now = nowMs();
  for (const row of pending) {
    const ent = state.players && state.players.get(row.id);
    if (!ent) {
      if (now - row.at < 500) keep.push(row);
      continue;
    }
    startSkill(state, ent, row.gemId, Number(row.attackRate) || 1);
  }
  state.pendingSkills = keep;
}

export function tickSkillCasts(state, dt) {
  if (!state || !(dt > 0)) return;
  if (state.localSkillLeft > 0) {
    state.localSkillLeft -= dt;
    if (state.localSkillLeft <= 0) state.localSkillGem = null;
  }
  if (!state.players) return;
  for (const ent of state.players.values()) {
    if (!(ent.skillLeft > 0)) continue;
    ent.skillLeft -= dt;
    if (ent.skillLeft <= 0) ent.skillGem = null;
  }
}

function nowMs() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}
