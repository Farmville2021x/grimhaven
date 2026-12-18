// Clips that ship inside a model keep their tracks. A shared clip is
// authored on the orc. Position keys on any bone but root and pelvis
// would write the orc's limb length onto a human-proportioned ranger.

const ROOT_POSITIONS = new Set(["root", "pelvis"]);

export function trackBone(name) {
  const text = typeof name === "string" ? name : "";
  const dot = text.lastIndexOf(".");
  return dot < 0 ? text : text.slice(0, dot);
}

export function isForeignPositionTrack(track) {
  const name = track && track.name;
  if (typeof name !== "string" || !name.endsWith(".position")) return false;
  return !ROOT_POSITIONS.has(trackBone(name));
}

export function tracksForRig(clip, options = {}) {
  const shared = !!(options && options.shared);
  const tracks = (clip && clip.tracks) || [];
  return tracks.filter((track) => {
    const name = (track && track.name) || "";
    if (name.startsWith("Pivot") || name.startsWith("rig.")) return false;
    if (shared && isForeignPositionTrack(track)) return false;
    return true;
  });
}
