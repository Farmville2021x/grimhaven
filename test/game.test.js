import assert from "node:assert/strict";
import path from "path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { WebSocket } from "ws";
import { isSafeTile, isSolid } from "../shared/tiles.js";
import { loadDefs } from "../server/defs.js";
import { rollLoot } from "../server/loot.js";
import { createWorld } from "../server/world.js";
import { startServer } from "../server/index.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function reachable(map, fromCol, fromRow, toCol, toRow) {
  const { cols, rows, tiles } = map;
  const start = fromRow * cols + fromCol;
  const goal = toRow * cols + toCol;
  const seen = new Uint8Array(tiles.length);
  const queue = [start];
  seen[start] = 1;
  let head = 0;
  while (head < queue.length) {
    const index = queue[head++];
    if (index === goal) return true;
    const col = index % cols;
    const row = (index / cols) | 0;
    const steps = [
      [col + 1, row],
      [col - 1, row],
      [col, row + 1],
      [col, row - 1],
    ];
    for (const [nc, nr] of steps) {
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const next = nr * cols + nc;
      if (seen[next] || isSolid(tiles[next])) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return false;
}

function findClearing(map) {
  const { cols, rows, tiles, tileSize } = map;
  for (let row = 3; row < rows - 3; row++) {
    for (let col = 3; col < cols - 3; col++) {
      let open = true;
      for (let dy = -3; dy <= 3 && open; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const tile = tiles[(row + dy) * cols + (col + dx)];
          if (isSolid(tile) || isSafeTile(tile)) open = false;
        }
      }
      if (open) return { x: (col + 0.5) * tileSize, y: (row + 0.5) * tileSize };
    }
  }
  throw new Error("The map has no open patch of ground large enough for the combat tests.");
}

function park(world) {
  for (const enemy of world.debug.enemies()) {
    enemy.dead = true;
    enemy.respawnIn = 9999;
  }
}

test("data files load and the wilds are reachable from town", () => {
  const defs = loadDefs(root);
  assert.equal(new Set(defs.items.map((item) => item.style).filter(Boolean)).size >= 5, true);
  const world = createWorld(defs);
  const map = world.debug.map;
  const spawnCol = Math.floor(map.spawn.x / map.tileSize);
  const spawnRow = Math.floor(map.spawn.y / map.tileSize);
  assert.equal(isSafeTile(map.tiles[spawnRow * map.cols + spawnCol]), true);
  for (const enemy of world.debug.enemies()) {
    const col = Math.floor(enemy.x / map.tileSize);
    const row = Math.floor(enemy.y / map.tileSize);
    assert.equal(isSolid(map.tiles[row * map.cols + col]), false, `${enemy.kind} spawned inside a wall`);
    assert.equal(
      reachable(map, spawnCol, spawnRow, col, row),
      true,
      `${enemy.kind} at tile ${col},${row} cannot be walked to from town`,
    );
  }
  const kinds = new Set(world.debug.enemies().map((enemy) => enemy.kind));
  assert.ok(kinds.has("grave_rat"));
  assert.ok(kinds.has("bandit"));
  assert.ok(kinds.has("crypt_warden"));
});

test("loot rolls and the first warden kill announces a very rare drop", () => {
  const defs = loadDefs(root);
  const always = rollLoot(defs.lootTables.grave_rat, defs.itemsById, () => 0);
  assert.ok(always.some((drop) => drop.itemId === "bone_chip"));

  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  world.consumeEvents();
  const warden = world.debug.enemies().find((enemy) => enemy.kind === "crypt_warden");
  world.debug.hurtEnemy(warden.id, 99999, player.id);
  const events = world.consumeEvents();
  assert.ok(events.some((event) => event.kind === "announce" && event.text.includes("Ada")));
  assert.ok(world.debug.drops().some((drop) => drop.veryRare));
  assert.ok(player.xp > 0);
});

test("town is safe and the five styles do different things", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.consumeEvents();
  const before = player.hp;
  world.debug.hurtPlayer(player.id, 40);
  assert.equal(player.hp, before);

  world.handleInput(player.id, { attack: true, aim: 0, up: false, down: false, left: false, right: false });
  for (let i = 0; i < 10; i++) world.step(0.05);
  assert.equal(player.swings, 0);

  park(world);
  const spot = findClearing(world.debug.map);
  world.debug.place(player.id, spot.x, spot.y);

  function swings(weaponId) {
    world.debug.equipItem(player.id, weaponId);
    world.debug.resetCombat(player.id);
    world.debug.clearCombat();
    world.handleInput(player.id, { attack: true, aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
    for (let i = 0; i < 20; i++) world.step(0.05);
    return world.debug.player(player.id).swings;
  }

  const sword = swings("rusty_sword");
  const dual = swings("twin_daggers");
  assert.ok(sword >= 2, `sword swings ${sword}`);
  assert.ok(dual > sword, `dual ${dual} should be faster than sword ${sword}`);

  world.debug.equipItem(player.id, "hunters_bow");
  world.debug.resetCombat(player.id);
  world.debug.clearCombat();
  world.handleInput(player.id, { attack: true, aim: 0, focusId: null, moveTo: null });
  let seenArrow = 0;
  for (let i = 0; i < 6; i++) {
    world.step(0.05);
    seenArrow = Math.max(seenArrow, world.debug.projectiles().length);
  }
  assert.ok(seenArrow >= 1);

  world.debug.equipItem(player.id, "ash_staff");
  world.debug.resetCombat(player.id);
  world.debug.clearCombat();
  const rats = world.debug.enemies().filter((enemy) => enemy.kind === "grave_rat");
  const a = rats[0];
  const b = rats[1];
  for (const rat of [a, b]) {
    rat.dead = false;
    rat.hp = rat.maxHp;
    rat.respawnIn = 0;
    rat.speed = 0;
    rat.attackCd = 50;
  }
  a.x = spot.x + 90;
  a.y = spot.y;
  b.x = spot.x + 112;
  b.y = spot.y + 8;
  world.handleInput(player.id, { attack: true, aim: 0, focusId: null, moveTo: null });
  for (let i = 0; i < 20; i++) world.step(0.05);
  assert.ok(a.hp < a.maxHp, "magic should hit the first rat");
  assert.ok(b.hp < b.maxHp, "magic burst should hit the rat beside it");

  world.debug.equipItem(player.id, "grave_charm");
  world.debug.resetCombat(player.id);
  world.debug.clearCombat();
  a.dead = true;
  a.respawnIn = 9999;
  b.dead = true;
  b.respawnIn = 9999;
  world.handleInput(player.id, { attack: true, aim: 0, focusId: null, moveTo: null });
  for (let i = 0; i < 6; i++) world.step(0.05);
  assert.ok(world.debug.minions().length >= 1);
});

test("a rat dies, drops loot, and the killer can pick it up", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  park(world);
  const spot = findClearing(world.debug.map);
  const rat = world.debug.enemies().find((enemy) => enemy.kind === "grave_rat");
  rat.dead = false;
  rat.hp = rat.maxHp;
  rat.respawnIn = 0;
  rat.x = spot.x + 28;
  rat.y = spot.y;
  rat.homeX = rat.x;
  rat.homeY = rat.y;
  world.debug.place(player.id, spot.x, spot.y);
  world.debug.equipItem(player.id, "rusty_sword");
  world.debug.resetCombat(player.id);
  world.handleInput(player.id, { focusId: rat.id, aim: 0, attack: false, moveTo: null, up: false, down: false, left: false, right: false });
  for (let i = 0; i < 80 && !rat.dead; i++) world.step(0.05);
  assert.equal(rat.dead, true);
  assert.ok(player.xp > 0);
  const bone = world.debug.drops().find((drop) => drop.itemId === "bone_chip");
  assert.ok(bone);
  world.debug.place(player.id, bone.x, bone.y);
  world.handleInput(player.id, { pickupId: bone.id, focusId: null, attack: false, moveTo: null });
  world.step(0.05);
  assert.ok(player.inventory.some((slot) => slot.itemId === "bone_chip"));
});

test("one weapon stays equipped until you equip another item", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.consumeEvents();
  assert.equal(player.weaponId, "rusty_sword");
  const swordUid = player.equippedUid;
  assert.equal(typeof swordUid, "string");

  assert.equal(world.chooseClass(player.id, "knight").ok, true);
  assert.equal(player.weaponId, "rusty_sword");
  assert.equal(player.equippedUid, swordUid);

  world.debug.give(player.id, "hunters_bow", 1);
  const bow = player.inventory.find((slot) => slot.itemId === "hunters_bow");
  assert.ok(bow);

  world.equip(player.id, "bow");
  world.equip(player.id, "magic");
  world.equip(player.id, 3);
  world.equip(player.id, "3");
  world.handleInput(player.id, {
    style: "dual",
    weaponStyle: "necro",
    index: 4,
    weapon: 5,
    attack: false,
    up: false,
    down: false,
    left: false,
    right: false,
  });
  world.step(0.05);
  assert.equal(player.weaponId, "rusty_sword");
  assert.equal(player.equippedUid, swordUid);

  world.equip(player.id, bow.uid);
  assert.equal(player.weaponId, "hunters_bow");
  assert.equal(player.equippedUid, bow.uid);
  assert.equal(player.inventory.filter((slot) => slot.uid === player.equippedUid).length, 1);
});

test("Bram does not tell you to swap weapons with number keys", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.consumeEvents();
  const bram = world.debug.map.npcs.find((npc) => npc.id === "bram");
  world.debug.place(player.id, bram.x, bram.y);
  world.handleInput(player.id, { interact: true, attack: false, up: false, down: false, left: false, right: false });
  world.step(0.05);
  const text = world.consumeEvents().filter((event) => event.kind === "chat").map((event) => event.text).join("\n");
  assert.match(text, /one weapon/i);
  assert.doesNotMatch(text, /keys 1|1 to 5|1, 2, 3/i);
  assert.ok(player.inventory.some((slot) => slot.itemId === "hunters_bow"));
  assert.equal(player.weaponId, "rusty_sword");
});

test("a raw style message does not change the equipped weapon", { timeout: 10000 }, async () => {
  const server = await startServer({ port: 0 });
  const sockets = [];
  try {
    const ada = await join(server.port, "Ada");
    sockets.push(ada.ws);
    await waitFor(() => ada.states.length && ada.states.at(-1).you?.weaponId);
    assert.equal(ada.states.at(-1).you.weaponId, "rusty_sword");
    const swordUid = ada.states.at(-1).you.equippedUid;
    const seen = ada.states.length;
    for (const msg of [
      { type: "equip", style: "bow" },
      { type: "equip", uid: 3 },
      { type: "equip", uid: "bow" },
      { type: "equip", uid: "3" },
      { type: "equip", weaponStyle: "magic", index: 4 },
      { type: "setStyle", style: "dual" },
      { type: "style", style: "necro" },
      { type: "input", style: "bow", weapon: 3, index: 2, attack: false, up: false, down: false, left: false, right: false },
    ]) ada.ws.send(JSON.stringify(msg));
    await waitFor(() => ada.states.length >= seen + 2);
    const after = ada.states.at(-1).you;
    assert.equal(after.weaponId, "rusty_sword");
    assert.equal(after.equippedUid, swordUid);
    ada.ws.send(JSON.stringify({ type: "equip", uid: swordUid }));
    await waitFor(() => ada.states.at(-1).you.weaponId === "rusty_sword" && ada.states.at(-1).you.equippedUid === swordUid);
  } finally {
    for (const ws of sockets) ws.terminate();
    await server.close();
  }
});

test("two browsers see each other move and can chat", { timeout: 10000 }, async () => {
  const server = await startServer({ port: 0 });
  const sockets = [];
  try {
    const ada = await join(server.port, "Ada");
    const ben = await join(server.port, "Ben");
    sockets.push(ada.ws, ben.ws);
    await waitFor(() => ada.welcome && ben.welcome && ada.states.length && ben.states.length);
    ada.ws.send(JSON.stringify({ type: "input", down: true, up: false, left: false, right: false, aim: 1, attack: false }));
    await waitFor(() => {
      const latest = ben.states.at(-1);
      const a = latest?.players?.find((p) => p.name === "Ada");
      const b = latest?.players?.find((p) => p.name === "Ben");
      return a && b && a.y > b.y + 20;
    });
    ada.ws.send(JSON.stringify({ type: "chat", text: "The gate is south." }));
    await waitFor(() => ben.events.some((event) => event.kind === "chat" && event.text === "The gate is south." && event.name === "Ada"));
  } finally {
    for (const ws of sockets) ws.terminate();
    await server.close();
  }
});

function join(port, name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    const bag = { ws, welcome: null, states: [], events: [] };
    ws.on("message", (buf) => {
      const msg = JSON.parse(buf.toString());
      if (msg.type === "welcome") bag.welcome = msg;
      else if (msg.type === "state") bag.states.push(msg);
      else if (msg.type === "events") bag.events.push(...msg.events);
    });
    ws.on("open", () => {
      ws.send(JSON.stringify({ type: "join", name }));
      resolve(bag);
    });
    ws.on("error", reject);
  });
}

function waitFor(fn, ms = 2500) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      let ok = false;
      try {
        ok = fn();
      } catch (err) {
        clearInterval(timer);
        reject(err);
        return;
      }
      if (ok) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - start > ms) {
        clearInterval(timer);
        reject(new Error("timed out waiting for the game"));
      }
    }, 20);
  });
}
