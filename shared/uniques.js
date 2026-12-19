// Optional picture data on an item definition. Absent means the old
// silhouette, spinning gem, and built-in weapon stay in use.
// Paths are relative to the icons folder or the models folder
// (uniques/wrathbrand.png, uniques/wrathbrand_equipped.glb).

const VISUAL_KEYS = ["icon", "equipped", "equippedLeft", "drop", "glow", "draw", "socket"];

export function itemVisual(def) {
  const visual = def && def.visual;
  if (!visual || typeof visual !== "object" || Array.isArray(visual)) return null;
  const out = {};
  for (const key of VISUAL_KEYS) {
    if (typeof visual[key] === "string" && visual[key]) out[key] = visual[key];
  }
  if (visual.hand === "left" || visual.hand === "right") out.hand = visual.hand;
  if (out.socket && out.socket !== "pelvis") delete out.socket;
  if (!out.icon && !out.equipped && !out.drop) return null;
  return out;
}

export function dropVisualFields(itemId, itemsById) {
  const visual = itemVisual(itemsById?.[itemId]);
  return visual ? { visual } : {};
}
