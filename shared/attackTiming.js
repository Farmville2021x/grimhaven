// Attack cadence follows the clip that actually plays. Weapon, gem, and gear
// attack speed can hurry that clip, inside the authored 0.6–2.0 playback range.
// Clicking faster never shortens the swing.
// Durations match data/attack-clips.json, which Godot reads after the asset copy.

import { resolveStyle } from "./basicAttack.js";

export const ATTACK_RATE_MIN = 0.6;
export const ATTACK_RATE_MAX = 2.0;

export const ATTACK_CLIPS = {
  rateMin: ATTACK_RATE_MIN,
  rateMax: ATTACK_RATE_MAX,
  basic: {
    sword: { clip: "Attack_sword", duration: 1.1333 },
    dual: { clip: "Skill_dual_basic_swing", fallback: "Attack_dual", duration: 0.8, fallbackDuration: 1.2667 },
    bow: { clip: "Attack_bow", duration: 1.4 },
    magic: { clip: "Cast_magic", duration: 1.2667 },
    necro: { clip: "Cast_necro", duration: 1.4333 },
  },
  classes: {
    mage: {
      sword: 1.125,
      bow: 1.375,
      magic: 1.25,
      necro: 1.4167,
      dualFallback: 1.25,
    },
  },
  skills: {
    basic_swing: { sword: 0.8667, dual: 0.8 },
    heavy_cleave: { sword: 1.2667, dual: 1.2667 },
    whirling_reap: { sword: 1.4, dual: 1.4 },
    ram_charge: { sword: 1.2, dual: 1.2 },
    rending_strike: { sword: 1.0667, dual: 1.0 },
    riposte: { sword: 1.2667, dual: 1.2667 },
    dread_shout: { sword: 1.1333, dual: 1.1333 },
    pyre_brand: { sword: 1.2, dual: 1.2 },
    judgment_leap: { sword: 1.4, dual: 1.4 },
    shadow_step: { sword: 1.067, dual: 1.067 },
    fan_of_knives: { sword: 1.0, dual: 1.0 },
    serrated_dance: { sword: 1.333, dual: 1.333 },
    venom_edge: { dual: 1.133 },
    razor_gale: { dual: 1.333 },
    throat_cut: { dual: 1.0 },
    tumble: { dual: 0.967 },
    thousand_cuts: { dual: 1.4 },
    basic_shot: { bow: 0.8 },
    split_shot: { bow: 0.8333 },
    skewer_shot: { bow: 1.0 },
    arrow_rain: { bow: 1.2 },
    pitch_arrow: { bow: 0.9333 },
    hoarfrost_shot: { bow: 0.8333 },
    wyrmgall_arrow: { bow: 0.9333 },
    ricochet_shot: { bow: 0.8 },
    basic_bolt: { magic: 0.7333 },
    emberburst: { magic: 0.8667 },
    rime_ring: { magic: 0.9333 },
    storm_chain: { magic: 0.8333 },
    falling_star: { magic: 1.1667 },
    veil_step: { magic: 0.8, necro: 0.8 },
    scorching_beam: { magic: 1.2 },
    call_skeleton: { necro: 1.0 },
    bone_volley: { necro: 0.7333 },
    raise_archer: { necro: 0.9333 },
    charnel_detonation: { necro: 0.8667 },
    bone_cage: { necro: 0.9 },
    soul_drain: { necro: 1 },
    curse_of_rot: { necro: 0.9 },
    grave_command: { necro: 0.9667 },
    bone_golem: { necro: 1.0667 },
  },
};

const STYLE_PACE = {
  sword: 0.46,
  dual: 0.2,
  bow: 0.5,
  magic: 1,
  necro: 0.4,
};

export function attackClipCatalog() {
  return ATTACK_CLIPS;
}

export function basicAttackClip(style, classId) {
  const resolved = resolveStyle(style);
  const row = ATTACK_CLIPS.basic[resolved] || ATTACK_CLIPS.basic.sword;
  const mage = classId === "mage" ? ATTACK_CLIPS.classes.mage : null;
  let duration = Number(row.duration) || 1.1333;
  if (mage && resolved !== "dual" && Number(mage[resolved]) > 0) duration = Number(mage[resolved]);
  return {
    clip: row.clip,
    fallback: row.fallback || row.clip,
    duration,
    fallbackDuration: Number(mage?.dualFallback) || Number(row.fallbackDuration) || duration,
    style: resolved,
  };
}

export function basicAttackDuration(style, classId) {
  return basicAttackClip(style, classId).duration;
}

export function skillAttackDuration(gemId, style, classId) {
  const resolved = resolveStyle(style);
  const row = ATTACK_CLIPS.skills[gemId];
  if (row) {
    const direct = Number(row[resolved]);
    if (direct > 0) return direct;
    const sword = Number(row.sword);
    if (sword > 0) return sword;
    const first = Object.values(row).map(Number).find((n) => n > 0);
    if (first) return first;
  }
  return basicAttackDuration(resolved, classId);
}

export function clampAttackRate(rate) {
  const n = Number(rate);
  if (!(n > 0)) return 1;
  return Math.min(ATTACK_RATE_MAX, Math.max(ATTACK_RATE_MIN, n));
}

// stylePace is the style default (game.attackInterval). A weapon whose
// cooldown matches that pace plays the clip at 1.0. A quicker weapon, gem, or
// piece of gear raises the playback rate, never above rateMax.
export function attackPlayback({
  style,
  classId,
  weaponCooldown,
  stylePace,
  haste = 1,
  attackTimeMul = 1,
} = {}) {
  const clip = basicAttackClip(style, classId);
  const pace = Number(stylePace) > 0 ? Number(stylePace) : STYLE_PACE[clip.style] || 0.46;
  const wanted = Number(weaponCooldown) > 0 ? Number(weaponCooldown) : pace;
  const slow = (Number(haste) > 0 ? Number(haste) : 1) * (Number(attackTimeMul) > 0 ? Number(attackTimeMul) : 1);
  const rate = clampAttackRate(pace / (wanted * slow));
  const interval = clip.duration / rate;
  return {
    clip: clip.clip,
    duration: clip.duration,
    rate,
    interval,
    stylePace: pace,
  };
}

export function skillPlayback(gemId, style, classId, cooldown) {
  const duration = skillAttackDuration(gemId, style, classId);
  const wanted = Number(cooldown) > 0 ? Number(cooldown) : duration;
  if (wanted + 1e-6 >= duration) {
    return { duration, rate: 1, cooldown: wanted };
  }
  const rate = clampAttackRate(duration / wanted);
  return { duration, rate, cooldown: Math.max(wanted, duration / rate) };
}

export function animationSyncedCooldown(duration, rate) {
  const clip = Number(duration);
  const play = clampAttackRate(rate);
  if (!(clip > 0)) return 0;
  return clip / play;
}
