import assert from "node:assert/strict";
import path from "path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { WebSocket } from "ws";
import { CHARACTER_CAP, openAccounts, planCharacterSchema } from "../server/accounts.js";
import { loadDefs } from "../server/defs.js";
import { createGemItem } from "../server/gems.js";
import { createWorld } from "../server/world.js";
import { startServer } from "../server/index.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function quiet() {
  return { warn() {}, info() {} };
}

test("each class has a short description, a play style, and a starting weapon", () => {
  const defs = loadDefs(root);
  assert.equal(defs.passives.classes.length, 5);
  for (const cls of defs.passives.classes) {
    const sentences = cls.description.split(/[.!?]+/).map((part) => part.trim()).filter(Boolean);
    assert.ok(sentences.length >= 1 && sentences.length <= 3, `${cls.id} description`);
    assert.ok(cls.playStyle && cls.playStyle.length > 10, cls.id);
    const weaponId = defs.game.starterWeapons[cls.id];
    const item = defs.itemsById[weaponId];
    assert.equal(item.equip, "weapon", cls.id);
    assert.equal(/\bKnight\b/.test(`${cls.description} ${cls.playStyle}`), false, cls.id);
  }
  const knight = defs.passives.classes.find((cls) => cls.id === "knight");
  assert.equal(knight.name, "Warrior");
  assert.equal(defs.game.starterWeapons.knight, "rusty_sword");
  assert.equal(defs.itemsById.rusty_sword.name, "Rusty Sword");
});

test("an old single-character account becomes the first character", async () => {
  const accounts = await openAccounts("", quiet());
  const seeded = await accounts.importLegacy("old_ada", "secret12", {
    name: "Ada",
    level: 9,
    xp: 3,
    classId: "knight",
    passives: ["start_knight"],
    inventory: [
      { uid: "s1", itemId: "rusty_sword", qty: 1 },
      { uid: "g1", itemId: "gold", qty: 40 },
    ],
    weaponId: "rusty_sword",
    equippedUid: "s1",
    gotKit: true,
    bonusPoints: 2,
    checkpoint: { zoneId: "graveyard", x: 80, y: 120 },
    quests: { normal: { brams_lesson: { status: "complete", kills: 4, rewardGem: "heavy_cleave" } } },
  });
  assert.equal(seeded.ok, true);
  const loaded = await accounts.login("old_ada", "secret12");
  assert.equal(loaded.ok, true);
  assert.equal(loaded.characters.length, 1);
  assert.equal(loaded.character.name, "Ada");
  assert.equal(loaded.character.level, 9);
  assert.equal(loaded.character.xp, 3);
  assert.equal(loaded.character.classId, "knight");
  assert.equal(loaded.character.bonusPoints, 2);
  assert.equal(loaded.character.inventory[1].qty, 40);
  assert.deepEqual(loaded.character.checkpoint, { zoneId: "graveyard", x: 80, y: 120 });
  assert.equal(loaded.character.quests.normal.brams_lesson.status, "complete");
  assert.equal(loaded.character.quests.normal.brams_lesson.rewardGem, "heavy_cleave");
  assert.ok(loaded.character.id);

  const defs = loadDefs(root);
  const made = await accounts.createCharacter(loaded.accountId, {
    name: "Cara",
    classId: "ranger",
    passives: ["start_ranger"],
    inventory: null,
  });
  assert.equal(made.ok, true);
  assert.equal(made.characters.length, 2);
  assert.equal(made.characters[0].level, 9);
  assert.equal(made.characters[0].classId, "knight");
  assert.equal(made.characters[1].name, "Cara");
  assert.equal(made.characters[1].level, 1);

  const again = await accounts.login("Old_Ada", "secret12");
  assert.equal(again.characters[0].inventory[1].qty, 40);
  assert.equal(again.characters[0].quests.normal.brams_lesson.rewardGem, "heavy_cleave");
  const world = createWorld(defs);
  const player = world.addPlayer("Ignored", { ...again.characters[0], accountId: again.accountId, characterId: again.characters[0].id });
  assert.equal(player.level, 9);
  assert.equal(player.classId, "knight");
  assert.equal(player.checkpoint.zoneId, "graveyard");
});

test("two characters on one account keep separate progress", async () => {
  const accounts = await openAccounts("", quiet());
  const created = await accounts.register("book_1", "secret12");
  assert.equal(created.ok, true);
  assert.equal(created.character, null);
  assert.equal(created.characters.length, 0);

  const ada = await accounts.createCharacter(created.accountId, {
    name: "Ada",
    classId: "knight",
    passives: ["start_knight"],
    inventory: null,
  });
  const cara = await accounts.createCharacter(created.accountId, {
    name: "cara",
    classId: "ranger",
    passives: ["start_ranger"],
    inventory: null,
  });
  assert.equal(ada.ok, true);
  assert.equal(cara.ok, true);
  assert.equal((await accounts.createCharacter(created.accountId, { name: "ADA", classId: "mage", passives: ["start_mage"] })).ok, false);
  assert.equal((await accounts.createCharacter(created.accountId, { name: "Bo", classId: "mage" })).ok, false);
  assert.equal((await accounts.createCharacter(created.accountId, { name: "Has Space", classId: "mage" })).ok, false);

  const defs = loadDefs(root);
  const world = createWorld(defs);
  const knight = world.addPlayer("Ada", {
    ...ada.character,
    accountId: created.accountId,
    characterId: ada.character.id,
    level: 8,
    xp: 12,
    zoneId: "graveyard",
    x: 400,
    y: 500,
    inventory: {
      grid: [{ uid: "gold1", itemId: "gold", qty: 90 }],
      equipment: { mainHand: socketedWeapon("s1", "rusty_sword", createGemItem("heavy_cleave", { uid: "cleave2" })) },
      skillBar: [null, "cleave2", null, null],
    },
    quests: { normal: { brams_lesson: { status: "complete", kills: 2, rewardGem: "heavy_cleave" } } },
    checkpoint: { zoneId: "graveyard", x: 10, y: 12 },
  });
  const ranger = world.addPlayer("Cara", {
    ...cara.character,
    accountId: created.accountId,
    characterId: cara.character.id,
    level: 3,
    xp: 1,
    zoneId: "crypt",
    x: 220,
    y: 240,
    inventory: {
      grid: [{ uid: "gold2", itemId: "gold", qty: 5 }],
      equipment: { mainHand: socketedWeapon("b1", "hunters_bow", createGemItem("split_shot", { uid: "bolt1" })) },
      skillBar: ["bolt1", null, null, null],
    },
    quests: { normal: {} },
    checkpoint: { zoneId: "crypt", x: 30, y: 40 },
  });
  assert.equal(knight.level, 8);
  assert.equal(ranger.level, 3);
  assert.equal(knight.zoneId, "graveyard");
  assert.equal(ranger.zoneId, "crypt");
  assert.notEqual(knight.characterId, ranger.characterId);

  await accounts.save(world.exportCharacter(knight.id));
  await accounts.save(world.exportCharacter(ranger.id));
  const loaded = await accounts.login("book_1", "secret12");
  const savedAda = loaded.characters.find((character) => character.name === "Ada");
  const savedCara = loaded.characters.find((character) => character.name === "cara");
  assert.equal(savedAda.level, 8);
  assert.equal(savedAda.xp, 12);
  assert.equal(savedAda.zoneId, "graveyard");
  assert.equal(savedAda.classId, "knight");
  assert.equal(savedAda.inventory.grid[0].qty, 90);
  assert.equal(savedAda.inventory.equipment.mainHand.itemId, "rusty_sword");
  assert.equal(savedAda.inventory.equipment.mainHand.sockets[0].gem.gemId, "heavy_cleave");
  assert.deepEqual(savedAda.inventory.skillBar, [null, "cleave2", null, null, null]);
  assert.equal(savedAda.quests.normal.brams_lesson.status, "complete");
  assert.equal(savedAda.checkpoint.zoneId, "graveyard");
  assert.equal(savedCara.level, 3);
  assert.equal(savedCara.zoneId, "crypt");
  assert.equal(savedCara.classId, "ranger");
  assert.equal(savedCara.inventory.grid[0].qty, 5);
  assert.equal(savedCara.inventory.equipment.mainHand.itemId, "hunters_bow");
  assert.equal(savedCara.inventory.equipment.mainHand.sockets[0].gem.gemId, "split_shot");
  assert.deepEqual(savedCara.inventory.skillBar, ["bolt1", null, null, null, null]);
  assert.equal(savedCara.quests.normal.brams_lesson, undefined);

  const returned = createWorld(defs);
  const againAda = returned.addPlayer("X", { ...savedAda, accountId: loaded.accountId, characterId: savedAda.id });
  const againCara = returned.addPlayer("Y", { ...savedCara, accountId: loaded.accountId, characterId: savedCara.id });
  assert.equal(againAda.zoneId, "graveyard");
  assert.equal(againAda.level, 8);
  assert.equal(againAda.weaponId, "rusty_sword");
  assert.deepEqual(againAda.skillBar, [null, "cleave2", null, null, null]);
  assert.equal(againCara.zoneId, "crypt");
  assert.equal(againCara.level, 3);
  assert.equal(againCara.weaponId, "hunters_bow");
  assert.deepEqual(againCara.skillBar, ["bolt1", null, null, null, null]);

  const removed = await accounts.deleteCharacter(created.accountId, savedCara.id);
  assert.equal(removed.ok, true);
  assert.equal(removed.characters.length, 1);
  assert.equal(removed.characters[0].name, "Ada");
  assert.equal(await accounts.loadCharacter(created.accountId, savedCara.id), null);
  assert.equal((await accounts.loadCharacter(created.accountId, savedAda.id)).level, 8);
});

test("an account stops at six characters", async () => {
  const accounts = await openAccounts("", quiet());
  const created = await accounts.register("full_1", "secret12", "Ada");
  assert.equal(created.characters.length, 1);
  for (let i = 2; i <= CHARACTER_CAP; i++) {
    const made = await accounts.createCharacter(created.accountId, { name: `Hero${i}`, classId: "mage", passives: ["start_mage"], inventory: null });
    assert.equal(made.ok, true, `character ${i}`);
  }
  const extra = await accounts.createCharacter(created.accountId, { name: "Seventh", classId: "mage", passives: ["start_mage"], inventory: null });
  assert.equal(extra.ok, false);
  assert.match(extra.error, /six/);
  const loaded = await accounts.login("full_1", "secret12");
  assert.equal(loaded.characters.length, 6);
  assert.equal(loaded.character.name, "Ada");
});

test("the old characters table gains an id without being recreated", () => {
  const oldColumns = [
    "account_id", "name", "level", "xp", "class_id", "passives", "inventory",
    "weapon_id", "equipped_uid", "got_kit", "bonus_points", "checkpoint", "quests", "updated_at",
  ];
  const plan = planCharacterSchema(oldColumns);
  assert.equal(plan.includes("create"), false);
  assert.equal(plan.includes("add-id"), true);
  assert.equal(plan.includes("drop-account-primary-key"), true);
  assert.equal(plan.includes("add-zone_id"), true);
  assert.equal(plan.includes("unique-name-per-account"), true);
  const fresh = planCharacterSchema([]);
  assert.deepEqual(fresh, ["create", "unique-name-per-account"]);
  const current = planCharacterSchema(["id", "account_id", "zone_id", "pos_x", "pos_y", "name"]);
  assert.equal(current.includes("add-id"), false);
  assert.equal(current.includes("create"), false);
});

test("login shows the book, and two lives stay apart after you leave and come back", async () => {
  const server = await startServer({ port: 0, databaseUrl: "" });
  const sockets = [];
  try {
    const bag = await openSocket(server.port);
    sockets.push(bag.ws);
    bag.ws.send(JSON.stringify({ type: "register", username: "Roster_1", password: "secret12" }));
    let roster = await waitFor(bag, (msg) => msg.type === "roster" && msg.characters.length === 0);
    assert.equal(roster.classes.length, 5);
    const warrior = roster.classes.find((cls) => cls.id === "knight");
    const ranger = roster.classes.find((cls) => cls.id === "ranger");
    assert.equal(warrior.name, "Warrior");
    assert.match(warrior.description, /sword stays low/);
    assert.equal(warrior.starterWeaponName, "Rusty Sword");
    assert.equal(ranger.starterWeaponName, "Hunter's Bow");
    assert.match(ranger.playStyle, /bow/i);

    bag.ws.send(JSON.stringify({ type: "create", name: "Ada", classId: "knight" }));
    roster = await waitFor(bag, (msg) => msg.type === "roster" && msg.characters.length === 1);
    assert.equal(roster.characters[0].name, "Ada");
    assert.equal(roster.characters[0].className, "Warrior");
    assert.equal(roster.characters[0].level, 1);
    assert.equal(roster.characters[0].zoneName, "Grimhaven");

    bag.ws.send(JSON.stringify({ type: "create", name: "Cara", classId: "ranger" }));
    roster = await waitFor(bag, (msg) => msg.type === "roster" && msg.characters.length === 2);
    const ada = roster.characters.find((character) => character.name === "Ada");
    const cara = roster.characters.find((character) => character.name === "Cara");
    assert.equal(cara.className, "Ranger");

    bag.ws.send(JSON.stringify({ type: "play", characterId: ada.id }));
    const welcome = await waitFor(bag, (msg) => msg.type === "welcome");
    assert.equal(welcome.classId, "knight");
    assert.equal(welcome.account, true);
    assert.equal(welcome.map.id, "grimhaven");
    const firstState = await waitFor(bag, (msg) => msg.type === "state" && msg.you && msg.you.name === "Ada");
    assert.equal(firstState.you.weaponId, "rusty_sword");
    assert.equal(firstState.you.className, "Warrior");

    server.world.debug.setLevel(welcome.id, 6);
    server.world.debug.enter(welcome.id, "graveyard");
    bag.ws.send(JSON.stringify({ type: "characters" }));
    roster = await waitFor(bag, (msg) => msg.type === "roster" && msg.characters.some((character) => character.level === 6));
    const progressed = roster.characters.find((character) => character.name === "Ada");
    const other = roster.characters.find((character) => character.name === "Cara");
    assert.equal(progressed.level, 6);
    assert.equal(progressed.zoneName, "The Graveyard");
    assert.equal(other.level, 1);
    assert.equal(other.zoneName, "Grimhaven");

    const beforeCara = bag.messages.length;
    bag.ws.send(JSON.stringify({ type: "play", characterId: cara.id }));
    const caraWelcome = await waitFor(bag, (msg) => msg.type === "welcome" && msg.id !== welcome.id, beforeCara);
    assert.equal(caraWelcome.classId, "ranger");
    assert.equal(caraWelcome.map.id, "grimhaven");
    const caraState = await waitFor(bag, (msg) => msg.type === "state" && msg.you && msg.you.name === "Cara", beforeCara);
    assert.equal(caraState.you.level, 1);
    assert.equal(caraState.you.weaponId, "hunters_bow");
    assert.equal(caraState.you.className, "Ranger");

    bag.ws.send(JSON.stringify({ type: "characters" }));
    await waitFor(bag, (msg) => msg.type === "roster" && msg.characters.length === 2);
    const beforeReturn = bag.messages.length;
    bag.ws.send(JSON.stringify({ type: "play", characterId: ada.id }));
    const back = await waitFor(bag, (msg) => msg.type === "welcome" && msg.classId === "knight" && msg.map.id === "graveyard", beforeReturn);
    const backState = await waitFor(bag, (msg) => msg.type === "state" && msg.you && msg.you.name === "Ada" && msg.you.level === 6, beforeReturn);
    assert.equal(back.map.id, "graveyard");
    assert.equal(backState.you.weaponId, "rusty_sword");
    assert.equal(backState.zoneId, "graveyard");
  } finally {
    for (const ws of sockets) ws.terminate();
    await server.close();
  }
});

function socketedWeapon(uid, itemId, gem) {
  return {
    uid,
    itemId,
    qty: 1,
    sockets: [{ gem }, { gem: null }],
    links: [[0, 1]],
  };
}

function openSocket(port) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    const bag = { ws, messages: [] };
    ws.on("message", (buf) => bag.messages.push(JSON.parse(buf.toString())));
    ws.on("open", () => resolve(bag));
    ws.on("error", reject);
  });
}

function waitFor(bag, pred, from = 0, ms = 4000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      const found = bag.messages.slice(from).find(pred);
      if (found) {
        clearInterval(timer);
        resolve(found);
      } else if (Date.now() - start > ms) {
        clearInterval(timer);
        reject(new Error(`timed out waiting. last: ${JSON.stringify(bag.messages.at(-1)?.type || bag.messages.at(-1))}`));
      }
    }, 20);
  });
}
