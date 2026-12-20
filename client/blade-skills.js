// Basic Swing, Heavy Cleave, Whirling Reap, Ram Charge, Rending Strike, Riposte,
// Dread Shout, Pyre Brand, Judgment Leap, Shadow Step, Fan of Knives, Serrated Dance,
// Venom Edge, Razor Gale, Throat Cut, Tumble, and Thousand Cuts.
// The clip names and times match client/models/blade_skills.anim.json.
// Play the whole clip. The swing is not cut down to the impact window.

export const BLADE_GEMS = ["basic_swing", "heavy_cleave", "whirling_reap", "ram_charge", "rending_strike", "riposte", "dread_shout", "pyre_brand", "judgment_leap", "shadow_step", "fan_of_knives", "serrated_dance", "venom_edge", "razor_gale", "throat_cut", "tumble", "thousand_cuts"];

const CAST_FX = new Set(["swing", "cleave", "spin", "fire", "dash", "cut", "guard", "shout", "brand", "leap", "step", "knives"]);

const DUAL_ONLY = new Set(["shadow_step", "fan_of_knives", "venom_edge", "razor_gale", "throat_cut", "tumble", "thousand_cuts"]);

const CLIPS = {
  Skill_sword_basic_swing: {
    gem: "basic_swing",
    style: "sword",
    duration: 0.867,
    impactTime: 0.3,
    hitWindow: [0.308, 0.423],
  },
  Skill_dual_basic_swing: {
    gem: "basic_swing",
    style: "dual",
    duration: 0.8,
    impactTime: 0.267,
    hitWindow: [0.292, 0.417],
  },
  Skill_sword_heavy_cleave: {
    gem: "heavy_cleave",
    style: "sword",
    duration: 1.267,
    impactTime: 0.4,
    hitWindow: [0.289, 0.368],
  },
  Skill_sword_whirling_reap: {
    gem: "whirling_reap",
    style: "sword",
    duration: 1.4,
    impactTime: 0.367,
    hitWindow: [0.19, 0.524],
  },
  Skill_dual_rending_strike: {
    gem: "rending_strike",
    style: "dual",
    duration: 1.0,
    impactTime: 0.333,
    hitWindow: [0.3, 0.5],
  },
  Skill_dual_whirling_reap: {
    gem: "whirling_reap",
    style: "dual",
    duration: 1.4,
    impactTime: 0.367,
    hitWindow: [0.19, 0.524],
  },
  Skill_sword_ram_charge: {
    gem: "ram_charge",
    style: "sword",
    duration: 1.2,
    impactTime: 0.567,
    hitWindow: [0.333, 0.556],
  },
  Skill_sword_rending_strike: {
    gem: "rending_strike",
    style: "sword",
    duration: 1.067,
    impactTime: 0.367,
    hitWindow: [0.312, 0.469],
  },
  Skill_sword_riposte: {
    gem: "riposte",
    style: "sword",
    duration: 1.267,
    impactTime: 0.733,
    hitWindow: [0.526, 0.658],
  },
  Skill_sword_dread_shout: {
    gem: "dread_shout",
    style: "sword",
    duration: 1.133,
    impactTime: 0.4,
    hitWindow: [0.324, 0.529],
  },
  Skill_dual_dread_shout: {
    gem: "dread_shout",
    style: "dual",
    duration: 1.133,
    impactTime: 0.4,
    hitWindow: [0.324, 0.529],
  },
  Skill_sword_pyre_brand: {
    gem: "pyre_brand",
    style: "sword",
    duration: 1.2,
    impactTime: 0.467,
    hitWindow: [0.333, 0.5],
  },
  Skill_sword_judgment_leap: {
    gem: "judgment_leap",
    style: "sword",
    duration: 1.4,
    impactTime: 0.7,
    hitWindow: [0.476, 0.595],
  },
  Skill_dual_shadow_step: {
    gem: "shadow_step",
    style: "dual",
    duration: 1.067,
    impactTime: 0.433,
    hitWindow: [0.375, 0.531],
  },
  Skill_dual_fan_of_knives: {
    gem: "fan_of_knives",
    style: "dual",
    duration: 1.0,
    impactTime: 0.367,
    hitWindow: [0.333, 0.433],
  },
  Skill_dual_serrated_dance: {
    gem: "serrated_dance",
    style: "dual",
    duration: 1.333,
    impactTime: 0.4,
    hitWindow: [0.2, 0.55],
  },
  Skill_sword_serrated_dance: {
    gem: "serrated_dance",
    style: "sword",
    duration: 1.333,
    impactTime: 0.4,
    hitWindow: [0.2, 0.55],
  },
  Skill_dual_venom_edge: {
    gem: "venom_edge",
    style: "dual",
    duration: 1.133,
    impactTime: 0.5,
    hitWindow: [0.382, 0.5],
  },
  Skill_dual_razor_gale: {
    gem: "razor_gale",
    style: "dual",
    duration: 1.333,
    impactTime: 0.333,
    hitWindow: [0.2, 0.65],
  },
  Skill_dual_throat_cut: {
    gem: "throat_cut",
    style: "dual",
    duration: 1.0,
    impactTime: 0.4,
    hitWindow: [0.367, 0.467],
  },
  Skill_dual_tumble: {
    gem: "tumble",
    style: "dual",
    duration: 0.967,
    impactTime: 0.367,
    hitWindow: [0.172, 0.621],
  },
  Skill_dual_thousand_cuts: {
    gem: "thousand_cuts",
    style: "dual",
    duration: 1.4,
    impactTime: 0.267,
    hitWindow: [0.167, 0.786],
  },
};

const ORC_MARKERS = ["root", "pelvis", "spine1", "hand_R", "hand_L"];

export function isBladeGem(gemId) {
  return BLADE_GEMS.includes(gemId);
}

// The cast itself, not a later chain or beam that borrowed the same gem.
export function isBladeCast(event) {
  if (!event || event.kind !== "skill" || !isBladeGem(event.gemId)) return false;
  // Razor Gale and Thousand Cuts later barrage ticks reuse the cast fx and would restart the clip.
  if ((event.gemId === "razor_gale" || event.gemId === "thousand_cuts") && event.radius != null) return false;
  if (event.gemId === "venom_edge") return (event.fx || "buff") === "buff";
  return CAST_FX.has(event.fx || "swing");
}

export function bladeClipName(gemId, style) {
  if (!isBladeGem(gemId)) return null;
  if (gemId === "heavy_cleave") return "Skill_sword_heavy_cleave";
  if (gemId === "shadow_step") return "Skill_dual_shadow_step";
  if (gemId === "fan_of_knives") return "Skill_dual_fan_of_knives";
  // Venom Edge also works on a bow. That weapon keeps its own draw.
  if (gemId === "venom_edge") return style === "bow" ? null : "Skill_dual_venom_edge";
  if (gemId === "razor_gale") return "Skill_dual_razor_gale";
  if (gemId === "throat_cut") return "Skill_dual_throat_cut";
  // Tumble also works on a bow. That weapon keeps its own roll.
  if (gemId === "tumble") return style === "bow" ? null : "Skill_dual_tumble";
  if (gemId === "thousand_cuts") return "Skill_dual_thousand_cuts";
  const hand = style === "dual" ? "dual" : "sword";
  const named = `Skill_${hand}_${gemId}`;
  if (CLIPS[named]) return named;
  const sword = `Skill_sword_${gemId}`;
  return CLIPS[sword] ? sword : null;
}

export function bladeClipInfo(name) {
  const row = CLIPS[name];
  if (!row) return null;
  return { name, ...row, hitWindow: row.hitWindow.slice() };
}

export function bladeClipFor(gemId, style) {
  return bladeClipInfo(bladeClipName(gemId, style));
}

function findAction(actions, name) {
  if (!actions || !name) return null;
  if (actions[name]) return actions[name];
  const want = name.toLowerCase();
  for (const [key, action] of Object.entries(actions)) {
    if (key.toLowerCase() === want) return action;
  }
  return null;
}

// Sword clip when the style clip was not bound. Heavy Cleave is sword only.
// Shadow Step, Fan of Knives, Venom Edge, Razor Gale, Throat Cut, Tumble, and Thousand Cuts are dual only.
export function resolveBladeClip(actions, gemId, style) {
  const primary = bladeClipName(gemId, style);
  if (primary && findAction(actions, primary)) return primary;
  if (DUAL_ONLY.has(gemId)) return null;
  const sword = gemId === "heavy_cleave" ? primary : `Skill_sword_${gemId}`;
  if (sword && sword !== primary && findAction(actions, sword)) return sword;
  return null;
}

export function isOrcRig(root) {
  if (!root || typeof root.getObjectByName !== "function") return false;
  return ORC_MARKERS.every((name) => root.getObjectByName(name));
}

// Bind the shared skill clips onto one orc. KayKit and other rigs are left alone.
export function attachBladeClips(wrap, clips) {
  if (!wrap || !clips || !clips.length) return false;
  if (wrap.userData.rig !== "orc") return false;
  const model = wrap.userData.bob;
  const mixer = wrap.userData.mixer;
  const actions = wrap.userData.actions;
  if (!mixer || !actions || !isOrcRig(model)) return false;
  let added = 0;
  for (const clip of clips) {
    if (!clip || !clip.name || !clip.name.startsWith("Skill_")) continue;
    if (findAction(actions, clip.name)) continue;
    actions[clip.name] = mixer.clipAction(clip);
    added += 1;
  }
  if (added > 0) wrap.userData.bladeReady = true;
  return added > 0 || !!wrap.userData.bladeReady;
}

export function bladeClipTable() {
  return CLIPS;
}
