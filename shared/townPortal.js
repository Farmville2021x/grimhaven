// Town Portal rules both the server and the clients agree on.
// T is already a skill key, so the HUD button and the B hotkey open the portal.

export const TOWN_ZONE_ID = "grimhaven";
export const PORTAL_RANGE = 64;
export const PORTAL_CAST_LOCK = 0.85;
export const PORTAL_USE_LOCK = 0.7;

export function portalLabel(zoneName) {
  const name = String(zoneName || "").trim() || "Unknown";
  return `Portal to ${name}`;
}

export function isTownZone(zoneId, kind) {
  return zoneId === TOWN_ZONE_ID || kind === "town";
}
