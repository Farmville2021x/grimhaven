import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "url";
import { openAccounts } from "../server/accounts.js";
import { loadDefs } from "../server/defs.js";
import { buildSkillBar, createGemItem, normalizeSkillBar, SKILL_KEYS } from "../server/gems.js";
import { gemArtMarkup } from "../client/inventory-icons.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const MOUSE = SKILL_KEYS.indexOf("RMB");

function knight() {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  return { world, player };
}

function giveGem(player, gemId, uid) {
  const gem = createGemItem(gemId, { uid });
  gem.x = 0;
  gem.y = 4;
  player.inventory.push(gem);
  return gem;
}

function emptySocket(item) {
  return (item.sockets || []).findIndex((sock) => sock && !sock.gem);
}

function bindMouse(world, player, gem) {
  const host = player.equipment.mainHand;
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: emptySocket(host) }).ok, true);
  assert.equal(world.setSkillSlot(player.id, { slot: MOUSE, gemItemId: gem.uid }).ok, true);
}

test("the right mouse button is a skill slot, and casting it spends mana", () => {
  const { world, player } = knight();
  const gem = giveGem(player, "heavy_cleave", "cleave");
  bindMouse(world, player, gem);

  assert.equal(MOUSE, 4);
  assert.equal(player.skillBar[MOUSE], gem.uid);
  assert.deepEqual(player.skillBar.slice(0, 4), [null, null, null, null]);
  const bar = buildSkillBar(player, { style: "sword", damage: 8 }, 0);
  assert.equal(bar.length, 5);
  assert.equal(bar[MOUSE].key, "RMB");
  assert.equal(bar[MOUSE].name, "Heavy Cleave");
  assert.equal(bar[MOUSE].gemId, "heavy_cleave");
  assert.equal(bar[MOUSE].usable, true);

  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  world.debug.place(player.id, rat.x - 36, rat.y);
  const before = player.mana;
  const cast = world.castSkill(player.id, { slot: MOUSE, x: rat.x, y: rat.y });
  assert.equal(cast.ok, true);
  assert.ok(player.mana < before, "right-click spends mana");
  assert.equal(before - player.mana, bar[MOUSE].manaCost);

  const again = world.castSkill(player.id, { slot: MOUSE, x: rat.x, y: rat.y });
  assert.equal(again.ok, false);
  assert.match(again.error, /not ready/);
  assert.equal(world.castSkill(player.id, { slot: 5, x: rat.x, y: rat.y }).ok, false);
});

test("a support gem cannot be bound to the right mouse button", () => {
  const { world, player } = knight();
  const gem = giveGem(player, "ember_touch", "touch");
  const host = player.equipment.mainHand;
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: emptySocket(host) }).ok, true);
  const bound = world.setSkillSlot(player.id, { slot: MOUSE, gemItemId: gem.uid });
  assert.equal(bound.ok, false);
  assert.equal(normalizeSkillBar(player.skillBar)[MOUSE], null);
});

test("unequipping the gem clears the right mouse button", () => {
  const { world, player } = knight();
  const gem = giveGem(player, "heavy_cleave", "cleave");
  bindMouse(world, player, gem);
  assert.equal(player.skillBar[MOUSE], gem.uid);

  assert.equal(world.unequipItem(player.id, { slot: "mainHand" }).ok, true);
  assert.deepEqual(player.skillBar, [null, null, null, null, null]);
  const cast = world.castSkill(player.id, { slot: MOUSE, x: player.x, y: player.y });
  assert.equal(cast.ok, false);
  assert.match(cast.error, /empty/);
});

test("the right-mouse binding is saved and comes back after relog", async () => {
  const accounts = await openAccounts("", { warn() {}, info() {} });
  const created = await accounts.register("Mouse_bind_1", "secret12", "Ada");
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada", { ...created.character, accountId: created.accountId });
  world.chooseClass(player.id, "knight");
  const gem = giveGem(player, "heavy_cleave", "cleave");
  bindMouse(world, player, gem);

  await accounts.save(world.exportCharacter(player.id));
  const loaded = await accounts.login("Mouse_bind_1", "secret12");
  assert.deepEqual(loaded.character.inventory.skillBar, [null, null, null, null, gem.uid]);

  const world2 = createWorld(loadDefs(root));
  const back = world2.addPlayer("Ada", { ...loaded.character, accountId: loaded.accountId });
  assert.deepEqual(back.skillBar, [null, null, null, null, gem.uid]);
  const bar = buildSkillBar(back, { style: "sword", damage: 8 }, 0);
  assert.equal(bar[MOUSE].key, "RMB");
  assert.equal(bar[MOUSE].name, "Heavy Cleave");
  assert.equal(bar[MOUSE].usable, true);

  world2.debug.enter(back.id, "graveyard");
  const rat = world2.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  world2.debug.place(back.id, rat.x - 36, rat.y);
  const before = back.mana;
  assert.equal(world2.castSkill(back.id, { slot: MOUSE, x: rat.x, y: rat.y }).ok, true);
  assert.ok(back.mana < before);
});

test("two characters keep separate right-mouse bindings", async () => {
  const accounts = await openAccounts("", { warn() {}, info() {} });
  const created = await accounts.register("Mouse_book", "secret12");
  const ada = await accounts.createCharacter(created.accountId, {
    name: "Ada",
    classId: "knight",
    passives: ["start_knight"],
    inventory: null,
  });
  const cara = await accounts.createCharacter(created.accountId, {
    name: "Cara",
    classId: "ranger",
    passives: ["start_ranger"],
    inventory: null,
  });
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const knight = world.addPlayer("Ada", { ...ada.character, accountId: created.accountId, characterId: ada.character.id });
  const cleave = giveGem(knight, "heavy_cleave", "cleaveAda");
  bindMouse(world, knight, cleave);

  const ranger = world.addPlayer("Cara", { ...cara.character, accountId: created.accountId, characterId: cara.character.id });
  const shot = giveGem(ranger, "split_shot", "shotCara");
  const bow = ranger.equipment.mainHand;
  assert.equal(world.socketGem(ranger.id, { from: shot.uid, item: bow.uid, socketIndex: emptySocket(bow) }).ok, true);
  assert.equal(world.setSkillSlot(ranger.id, { slot: MOUSE, gemItemId: shot.uid }).ok, true);

  await accounts.save(world.exportCharacter(knight.id));
  await accounts.save(world.exportCharacter(ranger.id));
  const loaded = await accounts.login("Mouse_book", "secret12");
  const savedAda = loaded.characters.find((character) => character.name === "Ada");
  const savedCara = loaded.characters.find((character) => character.name === "Cara");
  assert.equal(savedAda.inventory.skillBar[MOUSE], cleave.uid);
  assert.equal(savedCara.inventory.skillBar[MOUSE], shot.uid);
  assert.notEqual(savedAda.inventory.skillBar[MOUSE], savedCara.inventory.skillBar[MOUSE]);

  world.removePlayer(knight.id);
  const switched = await accounts.loadCharacter(created.accountId, cara.character.id);
  assert.equal(switched.inventory.skillBar[MOUSE], shot.uid);
  assert.equal(ranger.skillBar[MOUSE], shot.uid);
});

test("an old four-slot bar still loads, keeps its key, and leaves the mouse slot empty", async () => {
  const accounts = await openAccounts("", { warn() {}, info() {} });
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  const gem = giveGem(player, "heavy_cleave", "cleave");
  const host = player.equipment.mainHand;
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: emptySocket(host) }).ok, true);
  assert.equal(world.setSkillSlot(player.id, { slot: 2, gemItemId: gem.uid }).ok, true);
  player.accountId = 1;
  const blob = world.exportCharacter(player.id);
  const legacyBar = blob.inventory.skillBar.slice(0, 4);
  assert.deepEqual(legacyBar, [null, null, gem.uid, null]);
  assert.deepEqual(normalizeSkillBar(legacyBar), [null, null, gem.uid, null, null]);

  const seeded = await accounts.importLegacy("Old_mouse", "secret12", {
    name: "Ada",
    level: player.level,
    classId: "knight",
    passives: ["start_knight"],
    gotKit: true,
    inventory: { ...blob.inventory, skillBar: legacyBar },
  });
  assert.equal(seeded.ok, true);
  const loaded = await accounts.login("Old_mouse", "secret12");
  assert.equal(loaded.ok, true);
  assert.deepEqual(loaded.character.inventory.skillBar, [null, null, gem.uid, null, null]);

  const world2 = createWorld(loadDefs(root));
  const back = world2.addPlayer("Ada", { ...loaded.character, accountId: loaded.accountId, characterId: loaded.character.id });
  assert.deepEqual(back.skillBar, [null, null, gem.uid, null, null]);
  const bar = buildSkillBar(back, { style: "sword", damage: 8 }, 0);
  assert.equal(bar[2].key, "T");
  assert.equal(bar[2].name, "Heavy Cleave");
  assert.equal(bar[MOUSE].key, "RMB");
  assert.equal(bar[MOUSE].gemId, null);

  world2.debug.enter(back.id, "graveyard");
  const rat = world2.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  world2.debug.place(back.id, rat.x - 36, rat.y);
  const before = back.mana;
  assert.equal(world2.castSkill(back.id, { slot: 2, x: rat.x, y: rat.y }).ok, true);
  assert.ok(back.mana < before);
  assert.equal(world2.castSkill(back.id, { slot: MOUSE, x: rat.x, y: rat.y }).ok, false);
});

test("a new character can buy Heavy Cleave, bind it to the right mouse button, and spend mana", () => {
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
  assert.equal(world.vendorBuy(player.id, offer.offerId).ok, true);

  const bought = player.inventory.find((item) => item.gemId === "heavy_cleave");
  const host = player.equipment.mainHand;
  assert.equal(world.socketGem(player.id, { from: bought.uid, item: host.uid, socketIndex: emptySocket(host) }).ok, true);
  assert.equal(world.setSkillSlot(player.id, { slot: MOUSE, gemItemId: bought.uid }).ok, true);
  const shown = buildSkillBar(player, { style: "sword", damage: 8 }, 0)[MOUSE];
  assert.equal(shown.key, "RMB");
  assert.equal(shown.name, "Heavy Cleave");

  world.debug.enter(player.id, "graveyard");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  world.debug.place(player.id, rat.x - 36, rat.y);
  const before = player.mana;
  const cast = world.castSkill(player.id, { slot: MOUSE, x: rat.x, y: rat.y });
  assert.equal(cast.ok, true);
  assert.ok(player.mana < before, "right-click spends mana");
});

test("skill gem art is round and support gem art is a diamond", () => {
  const skill = gemArtMarkup("skill", "#d4553a");
  const support = gemArtMarkup("support", "#7ec4ff");
  assert.match(skill, /<circle /);
  assert.doesNotMatch(skill, /points="32,4 58,32 32,60 6,32"/);
  assert.match(support, /points="32,4 58,32 32,60 6,32"/);
  assert.doesNotMatch(support, /<circle /);
  assert.notEqual(skill, support);
});
