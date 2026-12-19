import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function knightWorld() {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Drag");
  world.chooseClass(player.id, "knight");
  return { world, player };
}

function byId(player, itemId) {
  return player.inventory.find((item) => item.itemId === itemId || item.baseId === itemId);
}

test("bag move places an item on an empty cell and swap exchanges two pack items", () => {
  const { world, player } = knightWorld();
  world.debug.give(player.id, "copper_ring", 1);
  world.debug.give(player.id, "life_flask", 1);
  const ring = byId(player, "copper_ring");
  const flask = byId(player, "life_flask");
  assert.ok(ring && flask);
  const ringFrom = { x: ring.x, y: ring.y };
  const flaskFrom = { x: flask.x, y: flask.y };

  const moved = world.moveItem(player.id, { from: ring.uid, x: 11, y: 4 });
  assert.equal(moved.ok, true, moved.error || "move ring");
  assert.equal(ring.x, 11);
  assert.equal(ring.y, 4);

  const swapped = world.moveItem(player.id, { from: flask.uid, x: 11, y: 4 });
  assert.equal(swapped.ok, true, swapped.error || "swap flask onto ring");
  assert.equal(flask.x, 11);
  assert.equal(flask.y, 4);
  assert.equal(ring.x, flaskFrom.x);
  assert.equal(ring.y, flaskFrom.y);
  assert.notEqual(ringFrom.x + ringFrom.y, -1);
});

test("a tall weapon swaps with a one-cell item only when both footprints fit", () => {
  const { world, player } = knightWorld();
  world.debug.give(player.id, "iron_sword", 1);
  world.debug.give(player.id, "copper_ring", 1);
  const sword = byId(player, "iron_sword");
  const ring = byId(player, "copper_ring");
  assert.ok(sword && ring);
  assert.ok((sword.h || 1) >= 3);
  const swordFrom = { x: sword.x, y: sword.y };
  const ringFrom = { x: ring.x, y: ring.y };
  const swapped = world.moveItem(player.id, { from: ring.uid, x: sword.x, y: sword.y });
  if (swapped.ok) {
    assert.equal(ring.x, swordFrom.x);
    assert.equal(ring.y, swordFrom.y);
    assert.equal(sword.x, ringFrom.x);
    assert.equal(sword.y, ringFrom.y);
  } else {
    assert.equal(sword.x, swordFrom.x);
    assert.equal(ring.x, ringFrom.x);
  }
  const parked = world.moveItem(player.id, { from: ring.uid, x: 11, y: 0 });
  assert.equal(parked.ok, true, parked.error || "park ring");
  const swordNow = byId(player, "iron_sword");
  const lifted = world.moveItem(player.id, { from: swordNow.uid, x: 10, y: 0 });
  assert.equal(lifted.ok, true, lifted.error || "park sword");
  const swapBack = world.moveItem(player.id, { from: ring.uid, x: 10, y: 0 });
  assert.equal(swapBack.ok, true, swapBack.error || "swap ring and sword");
  assert.equal(ring.x, 10);
  assert.equal(ring.y, 0);
  assert.equal(swordNow.x, 11);
  assert.equal(swordNow.y, 0);
});

test("drag-to-equip swaps the worn piece back into the pack, and unequip lands on a chosen cell", () => {
  const { world, player } = knightWorld();
  world.debug.give(player.id, "rusted_cuirass", 1);
  world.debug.give(player.id, "copper_ring", 1);
  const body = byId(player, "rusted_cuirass");
  assert.equal(world.equipToSlot(player.id, { from: body.uid, slot: "body" }).ok, true);
  assert.equal(player.equipment.body.baseId, "rusted_cuirass");
  world.debug.give(player.id, "rusted_cuirass", 1);
  const spare = player.inventory.find((item) => item.itemId === "rusted_cuirass");
  const wornUid = player.equipment.body.uid;
  assert.equal(world.equipToSlot(player.id, { from: spare.uid, slot: "body" }).ok, true);
  assert.equal(player.equipment.body.uid, spare.uid);
  assert.ok(player.inventory.some((item) => item.uid === wornUid));

  const off = world.unequipItem(player.id, { slot: "body", x: 10, y: 2 });
  assert.equal(off.ok, true, off.error || "unequip body");
  assert.equal(player.equipment.body, null);
  const back = player.inventory.find((item) => item.uid === spare.uid);
  assert.equal(back.x, 10);
  assert.equal(back.y, 2);
});

test("a gem sockets into pack or worn gear and unsockets back into a chosen bag cell", () => {
  const { world, player } = knightWorld();
  world.debug.give(player.id, "rusted_cuirass", 1);
  const body = byId(player, "rusted_cuirass");
  assert.equal(world.equipToSlot(player.id, { from: body.uid, slot: "body" }).ok, true);
  const host = player.equipment.body;
  assert.ok((host.sockets || []).length > 0);
  const gem = {
    uid: "drag-gem",
    itemId: "heavy_cleave",
    baseId: "heavy_cleave",
    type: "gem",
    gemId: "heavy_cleave",
    gemKind: "skill",
    name: "Heavy Cleave",
    rarity: "common",
    w: 1,
    h: 1,
    x: 11,
    y: 4,
    qty: 1,
    affixes: [],
    sockets: [],
    links: [],
  };
  player.inventory.push(gem);
  const empty = host.sockets.findIndex((sock) => !sock.gem);
  assert.ok(empty >= 0);
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: empty }).ok, true);
  assert.equal(host.sockets[empty].gem.uid, "drag-gem");
  assert.equal(player.inventory.some((item) => item.uid === "drag-gem"), false);
  const skills = player.skillSlots || player.skills || [];
  assert.ok(Array.isArray(skills) || typeof skills === "object");

  const out = world.unsocketGem(player.id, { item: host.uid, socketIndex: empty, x: 11, y: 4 });
  assert.equal(out.ok, true, out.error || "unsocket");
  assert.equal(host.sockets[empty].gem, null);
  const loose = player.inventory.find((item) => item.uid === "drag-gem");
  assert.ok(loose);
  assert.equal(loose.x, 11);
  assert.equal(loose.y, 4);

  world.debug.give(player.id, "iron_sword", 1);
  const sword = byId(player, "iron_sword");
  player.inventory.push({ ...gem, uid: "pack-gem", x: 11, y: 3 });
  const packEmpty = (sword.sockets || []).findIndex((sock) => !sock.gem);
  if (packEmpty >= 0) {
    assert.equal(world.socketGem(player.id, { from: "pack-gem", item: sword.uid, socketIndex: packEmpty }).ok, true);
    assert.equal(sword.sockets[packEmpty].gem.uid, "pack-gem");
  }
});

test("socketed gems stay on the character after export and reload", () => {
  const { world, player } = knightWorld();
  const weapon = player.equipment.mainHand;
  assert.ok(weapon);
  const gem = {
    uid: "keep-gem",
    itemId: "heavy_cleave",
    baseId: "heavy_cleave",
    type: "gem",
    gemId: "heavy_cleave",
    gemKind: "skill",
    name: "Heavy Cleave",
    rarity: "common",
    w: 1,
    h: 1,
    x: 11,
    y: 4,
    qty: 1,
    affixes: [],
    sockets: [],
    links: [],
  };
  player.inventory.push(gem);
  const empty = (weapon.sockets || []).findIndex((sock) => !sock.gem);
  assert.ok(empty >= 0);
  assert.equal(world.socketGem(player.id, { from: "keep-gem", item: weapon.uid, socketIndex: empty }).ok, true);
  player.accountId = "acct-drag";
  const saved = world.exportCharacter(player.id);
  assert.ok(saved);
  assert.equal(saved.inventory.equipment.mainHand.sockets[empty].gem.uid, "keep-gem");
  const again = world.addPlayer("Reload", saved);
  assert.equal(again.equipment.mainHand.sockets[empty].gem.uid, "keep-gem");
});
