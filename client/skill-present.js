// Turns server cast and minion-swing events into fields the renderer already
// reads. Combat numbers stay on the server. This only chooses a clip.

import { ATTACK_SHOW } from "./motion.js";

const waiting = new Map();

function arm(actor, gemId) {
  actor.skillGem = gemId;
  actor.skillGen = (actor.skillGen || 0) + 1;
}

export function noteSkillCast(players, event) {
  if (!event || event.kind !== "skillCast" || !event.casterId || !event.gemId) return false;
  if (!players || typeof players.get !== "function") return false;
  const actor = players.get(event.casterId);
  if (!actor) {
    waiting.set(event.casterId, event.gemId);
    return false;
  }
  arm(actor, event.gemId);
  return true;
}

// A cast can arrive in the same breath as the caster's first snapshot.
export function applyPendingCasts(players) {
  if (!players || typeof players.get !== "function") return;
  for (const [id, gemId] of waiting) {
    const actor = players.get(id);
    if (!actor) continue;
    arm(actor, gemId);
    waiting.delete(id);
  }
}

export function noteMinionSwing(minions, event) {
  if (!event || event.kind !== "slash" || !event.minionId) return false;
  if (!minions || typeof minions.get !== "function") return false;
  const minion = minions.get(event.minionId);
  if (!minion) return false;
  minion.anim = Math.max(ATTACK_SHOW, minion.anim || 0);
  minion.attackGen = (minion.attackGen || 0) + 1;
  return true;
}
