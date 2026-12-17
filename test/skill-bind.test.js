import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "url";
import { openAccounts } from "../server/accounts.js";
import { loadDefs } from "../server/defs.js";
import { buildSkillBar, createGemItem } from "../server/gems.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

// Q, R, T, and G are slots 0 to 3. The browser sends castSkill with that slot.
const KEYS = ["Q", "R", "T", "G"];

function knight() {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  return { world, player };
}

function giveGem(player, gemId, uid, x) {
  const gem = createGemItem(gemId, { uid });
  gem.x = x;
  gem.y = 4;
  player.inventory.push(gem);
  return gem;
}

function emptySocket(item) {
  return (item.sockets || []).findIndex((sock) => sock && !sock.gem);
}

test("socketing a skill gem binds it to Q, and pressing Q spends mana", () => {
  const { world, player } = knight();
  const gem = giveGem(player, "heavy_cleave", "cleave", 0);
  const host = player.equipment.mainHand;
  const socket = emptySocket(host);
  assert.ok(socket >= 0);
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: socket }).ok, true);

  assert.equal(player.skillBar[0], gem.uid);
  assert.deepEqual(player.skillBar.slice(1), [null, null, null]);
  const bar = buildSkillBar(player, { style: "sword", damage: 8 }, 0);
  assert.equal(bar[0].key, "Q");
  assert.equal(bar[0].name, "Heavy Cleave");
  assert.equal(bar[0].gemId, "heavy_cleave");
  assert.equal(bar[0].icon, "gems/heavy_cleave");
  assert.equal(bar[0].usable, true);
  assert.ok(bar[0].manaCost >= 1);

  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  world.debug.place(player.id, rat.x - 36, rat.y);
  const before = player.mana;
  const cast = world.castSkill(player.id, { slot: KEYS.indexOf("Q"), x: rat.x, y: rat.y });
  assert.equal(cast.ok, true);
  assert.ok(player.mana < before, "pressing Q spends mana");
  assert.equal(before - player.mana, bar[0].manaCost);

  const again = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
  assert.equal(again.ok, false);
  assert.match(again.error, /Heavy Cleave is not ready/);
  assert.equal(buildSkillBar(player, { style: "sword", damage: 8 }, 0)[0].reason, "cooldown");
});

test("the player can move a bound gem onto another key", () => {
  const { world, player } = knight();
  const gem = giveGem(player, "heavy_cleave", "cleave", 0);
  const host = player.equipment.mainHand;
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: emptySocket(host) }).ok, true);
  assert.equal(player.skillBar[0], gem.uid);

  assert.equal(world.setSkillSlot(player.id, { slot: KEYS.indexOf("R"), gemItemId: gem.uid }).ok, true);
  assert.deepEqual(player.skillBar, [null, gem.uid, null, null]);
  const bar = buildSkillBar(player, { style: "sword", damage: 8 }, 0);
  assert.equal(bar[1].key, "R");
  assert.equal(bar[1].name, "Heavy Cleave");
  assert.equal(bar[0].gemId, null);

  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  world.debug.place(player.id, rat.x - 30, rat.y);
  const before = player.mana;
  const cast = world.castSkill(player.id, { slot: 1, x: rat.x, y: rat.y });
  assert.equal(cast.ok, true);
  assert.ok(player.mana < before);
  const missed = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
  assert.equal(missed.ok, false);
  assert.match(missed.error, /empty/);
});

test("a support gem does not take a skill key", () => {
  const { world, player } = knight();
  const gem = giveGem(player, "ember_touch", "touch", 0);
  const host = player.equipment.mainHand;
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: emptySocket(host) }).ok, true);
  assert.deepEqual(player.skillBar || [null, null, null, null], [null, null, null, null]);
  assert.equal(world.setSkillSlot(player.id, { slot: 0, gemItemId: gem.uid }).ok, false);
});

test("unsocketing or unequipping the gem takes it off the bar", () => {
  const { world, player } = knight();
  const gem = giveGem(player, "heavy_cleave", "cleave", 0);
  const host = player.equipment.mainHand;
  const socket = emptySocket(host);
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: socket }).ok, true);
  assert.equal(player.skillBar[0], gem.uid);

  assert.equal(world.unsocketGem(player.id, { item: host.uid, socketIndex: socket, x: 11, y: 4 }).ok, true);
  assert.deepEqual(player.skillBar, [null, null, null, null]);
  const cast = world.castSkill(player.id, { slot: 0, x: player.x, y: player.y });
  assert.equal(cast.ok, false);
  assert.match(cast.error, /empty/);

  const again = player.inventory.find((item) => item.uid === gem.uid);
  again.x = 0;
  again.y = 4;
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: socket }).ok, true);
  assert.equal(player.skillBar[0], gem.uid);
  assert.equal(world.unequipItem(player.id, { slot: "mainHand" }).ok, true);
  assert.equal(player.equipment.mainHand, null);
  assert.deepEqual(player.skillBar, [null, null, null, null]);

  const weapon = player.inventory.find((item) => item.uid === host.uid);
  assert.equal(world.equipToSlot(player.id, { from: weapon.uid, slot: "mainHand" }).ok, true);
  assert.equal(player.skillBar[0], gem.uid);
  assert.equal(buildSkillBar(player, { style: "sword", damage: 8 }, 0)[0].name, "Heavy Cleave");
});

test("the binding is saved and comes back after relog", async () => {
  const accounts = await openAccounts("", { warn() {}, info() {} });
  const created = await accounts.register("Skill_bind_1", "secret12", "Ada");
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada", { ...created.character, accountId: created.accountId });
  world.chooseClass(player.id, "knight");
  const gem = giveGem(player, "heavy_cleave", "cleave", 0);
  const host = player.equipment.mainHand;
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: emptySocket(host) }).ok, true);
  assert.equal(world.setSkillSlot(player.id, { slot: KEYS.indexOf("T"), gemItemId: gem.uid }).ok, true);

  await accounts.save(world.exportCharacter(player.id));
  const loaded = await accounts.login("Skill_bind_1", "secret12");
  assert.deepEqual(loaded.character.inventory.skillBar, [null, null, gem.uid, null]);

  const world2 = createWorld(loadDefs(root));
  const back = world2.addPlayer("Ada", { ...loaded.character, accountId: loaded.accountId });
  assert.deepEqual(back.skillBar, [null, null, gem.uid, null]);
  const bar = buildSkillBar(back, { style: "sword", damage: 8 }, 0);
  assert.equal(bar[2].key, "T");
  assert.equal(bar[2].name, "Heavy Cleave");
  assert.equal(bar[2].usable, true);

  assert.equal(world2.unequipItem(back.id, { slot: "mainHand" }).ok, true);
  assert.deepEqual(back.skillBar, [null, null, null, null]);
  await accounts.save(world2.exportCharacter(back.id));
  const cleared = await accounts.login("Skill_bind_1", "secret12");
  assert.deepEqual(cleared.character.inventory.skillBar, [null, null, null, null]);
});

test("a new character can buy Heavy Cleave from Mira, bind it to Q, and spend mana", () => {
  const { world, player } = knight();
  const vendor = world.debug.map.npcs.find((npc) => npc.role === "vendor");
  assert.equal(vendor.id, "mira");
  let offer = null;
  for (let tryNo = 0; tryNo < 80 && !offer; tryNo++) {
    offer = (player.vendorStocks.mira?.offers || []).find((row) => row.item?.gemId === "heavy_cleave");
    if (offer) break;
    world.debug.enter(player.id, "graveyard");
    world.debug.enter(player.id, "grimhaven");
  }
  assert.ok(offer, "Mira should stock Heavy Cleave within a few visits");
  world.debug.place(player.id, vendor.x, vendor.y);
  const beforeGold = player.inventory.find((item) => item.itemId === "gold").qty;
  assert.equal(world.vendorBuy(player.id, offer.offerId).ok, true);
  assert.equal(player.inventory.find((item) => item.itemId === "gold").qty, beforeGold - offer.price);

  const bought = player.inventory.find((item) => item.gemId === "heavy_cleave");
  assert.equal(bought.type, "gem");
  const host = player.equipment.mainHand;
  const socket = emptySocket(host);
  assert.ok(socket >= 0);
  assert.equal(world.socketGem(player.id, { from: bought.uid, item: host.uid, socketIndex: socket }).ok, true);
  assert.equal(player.skillBar[0], bought.uid);
  const shown = buildSkillBar(player, { style: "sword", damage: 8 }, 0)[0];
  assert.equal(shown.key, "Q");
  assert.equal(shown.name, "Heavy Cleave");

  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  world.debug.place(player.id, rat.x - 36, rat.y);
  const before = player.mana;
  const cast = world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y });
  assert.equal(cast.ok, true);
  assert.ok(player.mana < before, "pressing Q spends mana");
});
