// The Graveyard south gate sits between the isometric camera and the player.
// Fade that gatehouse so the body stays readable. The north gate stays solid.

export const SOUTH_GATE_FADE_NEAR = 88;
export const SOUTH_GATE_FADE_FAR = 260;
export const SOUTH_GATE_MIN_OPACITY = 0.16;

export function isSouthYardGate(prop) {
  if (!prop || prop.model !== "yard_gate") return false;
  if (prop.to === "north_road" || prop.name === "north_road") return true;
  return prop.edge === "south";
}

export function southGateOpacity(playerX, playerZ, gateX, gateZ) {
  const dist = Math.hypot((playerX || 0) - (gateX || 0), (playerZ || 0) - (gateZ || 0));
  // Camera sits south of the player, so the south gate occludes while the
  // player is still north of it or standing in the opening.
  const southOfGate = (playerZ || 0) > (gateZ || 0) + 36;
  if (southOfGate || dist >= SOUTH_GATE_FADE_FAR) return 1;
  if (dist <= SOUTH_GATE_FADE_NEAR) return SOUTH_GATE_MIN_OPACITY;
  const t = (dist - SOUTH_GATE_FADE_NEAR) / (SOUTH_GATE_FADE_FAR - SOUTH_GATE_FADE_NEAR);
  return SOUTH_GATE_MIN_OPACITY + (1 - SOUTH_GATE_MIN_OPACITY) * t;
}

export function applySouthGateOpacity(root, opacity) {
  if (!root) return;
  const fade = opacity < 0.999;
  root.traverse((child) => {
    if (!child || !child.isMesh || !child.material) return;
    const list = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of list) {
      if (!mat) continue;
      mat.transparent = fade;
      mat.opacity = opacity;
      mat.depthWrite = !fade;
      mat.needsUpdate = true;
    }
    child.castShadow = !fade;
  });
  root.visible = opacity > 0.04;
}
