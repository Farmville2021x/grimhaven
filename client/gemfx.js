// Canvas-drawn skill flashes. Original shapes, no outside art.
// The skill bar owns the buttons. This only turns a "skill" event into particles.

export function playSkill(state, event) {
  if (!event || event.kind !== "skill") return false;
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
  const count = fx === "fan" || fx === "knives" || fx === "bone" ? 9 : fx === "cleave" || fx === "spin" ? 12 : 6;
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
