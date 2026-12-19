// Server-side Town Portal placement. The world decides who may travel.

import { PLAYER_RADIUS } from "../shared/balance.js";
import { blockedCircle } from "../shared/move.js";
import { PORTAL_RANGE, TOWN_ZONE_ID, isTownZone, portalLabel } from "../shared/townPortal.js";

export { PORTAL_RANGE, TOWN_ZONE_ID, isTownZone, portalLabel };

export function exitUnder(zone, x, y) {
  if (!zone?.map) return null;
  const col = Math.floor(x / zone.map.tileSize);
  const row = Math.floor(y / zone.map.tileSize);
  return (zone.map.exits || []).find(
    (ex) => col >= ex.col && col < ex.col + ex.w && row >= ex.row && row < ex.row + ex.h,
  ) || null;
}

export function spotOpen(zone, x, y, radius = PLAYER_RADIUS) {
  if (!zone?.map) return false;
  if (x < radius || y < radius) return false;
  if (x > zone.map.cols * zone.map.tileSize - radius) return false;
  if (y > zone.map.rows * zone.map.tileSize - radius) return false;
  if (blockedCircle(zone.map, x, y, radius)) return false;
  if (exitUnder(zone, x, y)) return false;
  return true;
}

export function findOpenSpot(zone, x, y, radius = PLAYER_RADIUS) {
  if (spotOpen(zone, x, y, radius)) return { x, y };
  const ts = zone.map.tileSize;
  const originCol = Math.floor(x / ts);
  const originRow = Math.floor(y / ts);
  for (let rad = 1; rad <= 18; rad++) {
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
        const px = (originCol + dx + 0.5) * ts;
        const py = (originRow + dy + 0.5) * ts;
        if (spotOpen(zone, px, py, radius)) return { x: px, y: py };
      }
    }
  }
  return { x: zone.map.spawn.x, y: zone.map.spawn.y };
}

export function townPlaza(town) {
  const spawn = town?.map?.spawn || { x: 0, y: 0 };
  return findOpenSpot(town, spawn.x, spawn.y);
}

export function townArrival(town, portal) {
  const plaza = townPlaza(town);
  const px = portal?.townX ?? plaza.x;
  const py = portal?.townY ?? plaza.y;
  const offsets = [
    [36, 18],
    [-36, 18],
    [36, -18],
    [-36, -18],
    [48, 0],
    [-48, 0],
    [0, 42],
    [0, -42],
  ];
  for (const [dx, dy] of offsets) {
    const spot = { x: px + dx, y: py + dy };
    if (spotOpen(town, spot.x, spot.y)) return spot;
  }
  return findOpenSpot(town, plaza.x + 40, plaza.y);
}

export function fieldPortalSpot(zone, x, y) {
  return findOpenSpot(zone, x, y);
}

export function portalView(portal, zoneId, townName) {
  if (!portal) return [];
  const list = [];
  if (zoneId === TOWN_ZONE_ID) {
    list.push({
      id: `town:${portal.ownerId}`,
      ownerId: portal.ownerId,
      kind: "town",
      x: portal.townX,
      y: portal.townY,
      destZoneId: portal.zoneId,
      destZoneName: portal.zoneName,
      label: portalLabel(portal.zoneName),
    });
  }
  if (zoneId === portal.zoneId) {
    list.push({
      id: `field:${portal.ownerId}`,
      ownerId: portal.ownerId,
      kind: "field",
      x: portal.fieldX ?? portal.x,
      y: portal.fieldY ?? portal.y,
      destZoneId: TOWN_ZONE_ID,
      destZoneName: townName || "Grimhaven",
      label: portalLabel(townName || "Grimhaven"),
    });
  }
  return list;
}

export function nearestPortal(portals, x, y, range = PORTAL_RANGE) {
  let best = null;
  let bestD = range;
  for (const portal of portals || []) {
    const d = Math.hypot(portal.x - x, portal.y - y);
    if (d <= bestD) {
      best = portal;
      bestD = d;
    }
  }
  return best;
}
