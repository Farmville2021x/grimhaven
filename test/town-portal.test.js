import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";
import { worldToMinimap, SCREEN_UP } from "../shared/minimap.js";
import { isTownPortalHotkey, portalLabel } from "../shared/townPortal.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function boot() {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  return { defs, world, player };
}

test("Town Portal opens from a combat zone and returns to the exact saved spot", () => {
  const { world, player } = boot();
  world.debug.enter(player.id, "graveyard");
  const yard = world.debug.zone("graveyard");
  const spot = yard.enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  assert.ok(spot);
  world.debug.place(player.id, spot.x - 48, spot.y);
  const from = { x: world.debug.player(player.id).x, y: world.debug.player(player.id).y };

  const opened = world.castTownPortal(player.id);
  assert.equal(opened.ok, true);
  const afterCast = world.debug.player(player.id);
  assert.equal(afterCast.zoneId, "grimhaven");
  assert.ok(afterCast.townPortal);
  assert.equal(afterCast.townPortal.zoneId, "graveyard");
  assert.equal(afterCast.townPortal.x, from.x);
  assert.equal(afterCast.townPortal.y, from.y);

  const townSnap = world.snapshotFor(player.id);
  assert.equal(townSnap.you.inTown, 1);
  const townPortal = townSnap.portals.find((portal) => portal.kind === "town" && portal.mine);
  assert.ok(townPortal);
  assert.equal(townPortal.label, portalLabel("The Graveyard"));
  assert.equal(townPortal.destZoneName, "The Graveyard");

  world.debug.place(player.id, townPortal.x, townPortal.y);
  afterCast.portalLock = 0;
  const back = world.useTownPortal(player.id, { id: townPortal.id });
  assert.equal(back.ok, true);
  const returned = world.debug.player(player.id);
  assert.equal(returned.zoneId, "graveyard");
  assert.equal(returned.x, from.x);
  assert.equal(returned.y, from.y);

  const fieldSnap = world.snapshotFor(player.id);
  const fieldPortal = fieldSnap.portals.find((portal) => portal.kind === "field" && portal.mine);
  assert.ok(fieldPortal);
  assert.equal(fieldPortal.label, portalLabel("Grimhaven"));
});

test("killed monsters stay dead after a Town Portal round trip", () => {
  const { world, player } = boot();
  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  assert.ok(rat);
  world.debug.place(player.id, rat.x - 36, rat.y);
  world.debug.hurtEnemy(rat.id, 999999, player.id);
  const deadId = rat.id;
  assert.equal(world.debug.zone("graveyard").enemies().find((enemy) => enemy.id === deadId).dead, true);

  assert.equal(world.castTownPortal(player.id).ok, true);
  const townPortal = world.snapshotFor(player.id).portals.find((portal) => portal.kind === "town");
  world.debug.place(player.id, townPortal.x, townPortal.y);
  world.debug.player(player.id).portalLock = 0;
  assert.equal(world.useTownPortal(player.id, { id: townPortal.id }).ok, true);
  assert.equal(world.debug.zone("graveyard").enemies().find((enemy) => enemy.id === deadId).dead, true);
});

test("casting a new Town Portal replaces the old return spot", () => {
  const { world, player } = boot();
  world.debug.enter(player.id, "graveyard");
  const first = { x: world.debug.player(player.id).x, y: world.debug.player(player.id).y };
  assert.equal(world.castTownPortal(player.id).ok, true);

  world.debug.enter(player.id, "north_road");
  const road = world.debug.player(player.id);
  const second = { x: road.x + 24, y: road.y + 16 };
  world.debug.place(player.id, second.x, second.y);
  world.debug.player(player.id).portalLock = 0;
  assert.equal(world.castTownPortal(player.id).ok, true);

  const saved = world.debug.player(player.id).townPortal;
  assert.equal(saved.zoneId, "north_road");
  assert.equal(saved.x, second.x);
  assert.equal(saved.y, second.y);
  assert.notEqual(saved.zoneId, "graveyard");
  assert.notEqual(saved.x, first.x);

  const townSnap = world.snapshotFor(player.id);
  const townPortals = townSnap.portals.filter((portal) => portal.kind === "town" && portal.ownerId === player.id);
  assert.equal(townPortals.length, 1);
  assert.equal(townPortals[0].destZoneId, "north_road");
});

test("Town Portal in town does not teleport and names the return portal", () => {
  const { world, player } = boot();
  const start = world.debug.player(player.id);
  assert.equal(start.zoneId, "grimhaven");
  const idle = world.castTownPortal(player.id);
  assert.equal(idle.ok, false);
  assert.equal(idle.inTown, true);
  assert.equal(world.debug.player(player.id).zoneId, "grimhaven");
  assert.equal(world.debug.player(player.id).townPortal, null);

  world.debug.enter(player.id, "graveyard");
  assert.equal(world.castTownPortal(player.id).ok, true);
  const again = world.castTownPortal(player.id);
  assert.equal(again.ok, false);
  assert.equal(again.inTown, true);
  assert.match(again.error, /already in Grimhaven/);
  assert.match(again.error, /Graveyard/);
  assert.equal(world.debug.player(player.id).zoneId, "grimhaven");
  assert.equal(world.debug.player(player.id).townPortal.zoneId, "graveyard");
});

test("using a portal from too far away is refused", () => {
  const { world, player } = boot();
  world.debug.enter(player.id, "graveyard");
  assert.equal(world.castTownPortal(player.id).ok, true);
  world.debug.player(player.id).portalLock = 0;
  const town = world.debug.zone("grimhaven");
  world.debug.place(player.id, town.map.spawn.x + 400, town.map.spawn.y + 400);
  const far = world.useTownPortal(player.id);
  assert.equal(far.ok, false);
  assert.equal(world.debug.player(player.id).zoneId, "grimhaven");
});

test("the field portal can send the player back to town", () => {
  const { world, player } = boot();
  world.debug.enter(player.id, "graveyard");
  const from = { x: world.debug.player(player.id).x, y: world.debug.player(player.id).y };
  assert.equal(world.castTownPortal(player.id).ok, true);
  const townPortal = world.snapshotFor(player.id).portals.find((portal) => portal.kind === "town");
  world.debug.place(player.id, townPortal.x, townPortal.y);
  world.debug.player(player.id).portalLock = 0;
  assert.equal(world.useTownPortal(player.id).ok, true);
  assert.equal(world.debug.player(player.id).zoneId, "graveyard");

  const fieldPortal = world.snapshotFor(player.id).portals.find((portal) => portal.kind === "field");
  world.debug.place(player.id, fieldPortal.x, fieldPortal.y);
  world.debug.player(player.id).portalLock = 0;
  assert.equal(world.useTownPortal(player.id, { id: fieldPortal.id }).ok, true);
  assert.equal(world.debug.player(player.id).zoneId, "grimhaven");
  assert.equal(world.debug.player(player.id).townPortal.x, from.x);
  assert.equal(world.debug.player(player.id).townPortal.y, from.y);
});

test("B is the Town Portal key even when the event only names the physical key", () => {
  assert.equal(isTownPortalHotkey({ key: "b", code: "KeyB" }), true);
  assert.equal(isTownPortalHotkey({ key: "B", code: "KeyB" }), true);
  assert.equal(isTownPortalHotkey({ key: "", code: "KeyB" }), true);
  assert.equal(isTownPortalHotkey({ code: "KeyB" }), true);
  assert.equal(isTownPortalHotkey({ key: "b", code: "KeyB", repeat: true }), false);
  assert.equal(isTownPortalHotkey({ key: "b", ctrlKey: true }), false);
  assert.equal(isTownPortalHotkey({ key: "w", code: "KeyW" }), false);
});

test("a movement portal press does not drag you back to the Graveyard after Town Portal", () => {
  const { world, player } = boot();
  world.debug.enter(player.id, "graveyard");
  const yard = world.debug.zone("graveyard");
  const spot = yard.enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  world.debug.place(player.id, spot.x - 40, spot.y);
  world.handleInput(player.id, { portal: true, up: true, moveTo: { x: spot.x, y: spot.y } });
  assert.equal(world.castTownPortal(player.id).ok, true);
  assert.equal(world.debug.player(player.id).zoneId, "grimhaven");
  for (let i = 0; i < 40; i++) {
    world.handleInput(player.id, { portal: true, up: true, moveTo: { x: spot.x, y: spot.y } });
    world.step(0.05);
  }
  assert.equal(world.debug.player(player.id).zoneId, "grimhaven");
  world.handleInput(player.id, { portal: false, up: false, moveTo: null });
  world.step(0.05);
  assert.equal(world.debug.player(player.id).zoneId, "grimhaven");
});

test("minimap axes follow the 35 degree camera so W walks up the map", () => {
  const up = worldToMinimap(SCREEN_UP.x, SCREEN_UP.y);
  assert.ok(Math.abs(up.x) < 1e-9);
  assert.ok(up.y < -0.99);
  const right = worldToMinimap(-SCREEN_UP.y, SCREEN_UP.x);
  assert.ok(right.x > 0.99);
  assert.ok(Math.abs(right.y) < 1e-9);
});
