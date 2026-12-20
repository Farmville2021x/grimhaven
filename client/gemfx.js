// Skill flashes. The blade skills use the painted swings in bladefx.js.
// Every other skill still uses the small sparks below.
// The skill bar owns the buttons. This only turns a "skill" event into a flash.

import { isBladeCast } from "./blade-skills.js";

export function playSkill(state, event) {
  if (!event || event.kind !== "skill") return false;
  const caster = state.players && typeof state.players.get === "function" ? state.players.get(event.id) : null;
  // Venom Edge and Tumble on a bow keep the ordinary flash. Dual blades play the clip.
  const bowVenom = event.gemId === "venom_edge" && caster && caster.style === "bow";
  const bowTumble = event.gemId === "tumble" && caster && caster.style === "bow";
  // Later Razor Gale and Thousand Cuts ticks still hit. The opening cast already started the clip.
  if ((event.gemId === "razor_gale" || event.gemId === "thousand_cuts") && event.radius != null) return true;
  if (!bowVenom && !bowTumble && isBladeCast(event)) {
    rememberBladeCast(state, event);
    if (!state.bladeFx) state.bladeFx = [];
    state.bladeFx.push({
      id: event.id || null,
      gemId: event.gemId,
      style: caster?.style || "sword",
      x: event.x,
      y: event.y,
      x2: event.x2,
      y2: event.y2,
      angle: event.angle || 0,
      fx: event.fx || "swing",
      color: event.color || "#e6d7b8",
      count: event.count,
    });
    return true;
  }
  const color = event.color || "#f0e2c0";
  const fx = event.fx || "swing";
  if (event.x2 != null && event.y2 != null) {
    const steps = 7;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      state.particles.push({
        kind: "spark",
        x: event.x + (event.x2 - event.x) * t,
        y: event.y + (event.y2 - event.y) * t,
        color,
        life: 0.28,
        max: 0.28,
        size: fx === "beam" ? 7 : 4,
      });
    }
  }
  if (event.radius) {
    state.particles.push({
      kind: "ring",
      x: event.x,
      y: event.y,
      radius: 8,
      grow: event.radius,
      life: fx === "cold" || fx === "guard" ? 0.5 : 0.34,
      max: 0.5,
      color,
    });
  }
  const count = fx === "fan" || fx === "knives" || fx === "bone" || fx === "arrow" ? 9 : fx === "cleave" || fx === "spin" ? 12 : 6;
  const arc = event.arc || (fx === "spin" ? Math.PI * 2 : 1.4);
  const angle = event.angle || 0;
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1) - 0.5;
    const aim = angle + t * arc;
    const dist = 16 + (i % 4) * 8;
    state.particles.push({
      kind: fx === "fire" || fx === "brand" ? "spark" : "spark",
      x: event.x + Math.cos(aim) * dist,
      y: event.y + Math.sin(aim) * dist,
      color,
      life: 0.32,
      max: 0.32,
      size: fx === "cleave" ? 8 : 5,
    });
  }
  return true;
}

function rememberBladeCast(state, event) {
  const players = state.players;
  if (!players || typeof players.get !== "function" || !event.id) return;
  const ent = players.get(event.id);
  if (!ent) return;
  const gen = (ent.skillGen || 0) + 1;
  ent.skillGen = gen;
  ent.skillCast = {
    gemId: event.gemId,
    style: ent.style || "sword",
    gen,
    rate: Number(event.attackRate) || 1,
    startedAt: typeof performance !== "undefined" ? performance.now() : 0,
  };
}
