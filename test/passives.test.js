import assert from "node:assert/strict";
import path from "path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { openAccounts } from "../server/accounts.js";
import { loadDefs } from "../server/defs.js";
import { pointsForLevel, respecCost, tryRefund } from "../server/passives.js";
import { createWorld } from "../server/world.js";
import { levelDamageMult, maxHpFor, xpToNext } from "../shared/balance.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function byId(passives) {
  return new Map(passives.nodes.map((node) => [node.id, node]));
}

function distances(passives, originId) {
  const nodes = byId(passives);
  const dist = new Map([[originId, 0]]);
  const queue = [originId];
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head];
    for (const next of nodes.get(id).edges) {
      if (dist.has(next)) continue;
      dist.set(next, dist.get(id) + 1);
      queue.push(next);
    }
  }
  return dist;
}

function pathFrom(passives, startId, steps) {
  const nodes = byId(passives);
  const parent = new Map();
  const dist = new Map([[startId, 0]]);
  const queue = [startId];
  while (queue.length) {
    const id = queue.shift();
    if (dist.get(id) === steps) {
      const path = [];
      let cur = id;
      while (cur !== startId) {
        path.push(cur);
        cur = parent.get(cur);
      }
      return path.reverse();
    }
    for (const next of nodes.get(id).edges) {
      if (dist.has(next)) continue;
      dist.set(next, dist.get(id) + 1);
      parent.set(next, id);
      queue.push(next);
    }
  }
  return null;
}

function nearest(passives, startId, pred) {
  const nodes = byId(passives);
  const parent = new Map();
  const queue = [startId];
  const seen = new Set(queue);
  while (queue.length) {
    const id = queue.shift();
    const node = nodes.get(id);
    if (id !== startId && pred(node)) {
      const path = [];
      let cur = id;
      while (cur !== startId) {
        path.push(cur);
        cur = parent.get(cur);
      }
      return path.reverse();
    }
    for (const next of node.edges) {
      if (seen.has(next)) continue;
      seen.add(next);
      parent.set(next, id);
      queue.push(next);
    }
  }
  return null;
}

test("passives.json is one connected tree and keystones stay a short walk from each class", () => {
  const { passives } = loadDefs(root);
  assert.equal(passives.pointsPerLevel, 1);
  assert.equal(passives.levelCap, 100);
  assert.equal(pointsForLevel(1, passives), 0);
  assert.equal(pointsForLevel(40, passives), 39);
  assert.equal(pointsForLevel(100, passives), 99);
  assert.equal(pointsForLevel(100, passives, 4), 103);
  assert.ok(passives.nodes.length >= 340 && passives.nodes.length <= 380);
  const counts = {};
  for (const node of passives.nodes) counts[node.type] = (counts[node.type] || 0) + 1;
  assert.equal(counts.start, 5);
  assert.equal(counts.keystone, 12);
  assert.equal(passives.classes.length, 5);
  for (const cls of passives.classes) {
    const dist = distances(passives, cls.startNode);
    assert.equal(dist.size, passives.nodes.length, `${cls.name} cannot reach the whole tree`);
    assert.ok(dist.get(cls.keystone) <= 8, `${cls.name} keystone is ${dist.get(cls.keystone)} points away`);
    for (const neighbor of cls.neighbors) {
      const steps = dist.get(`start_${neighbor}`);
      assert.ok(steps <= 10, `${cls.name} to ${neighbor} is ${steps} points`);
    }
  }
});

test("the server only accepts points that touch the tree and keep it connected", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  const start = defs.passives.classes.find((cls) => cls.id === "knight").startNode;
  const neighbor = defs.passives.nodes.find((node) => node.id === start).edges[0];
  assert.equal(world.allocate(player.id, neighbor).ok, false);
  assert.equal(world.chooseClass(player.id, "knight").ok, true);
  assert.equal(player.passives[0], start);
  assert.equal(world.allocate(player.id, "immovable_oath").ok, false);
  world.debug.setLevel(player.id, 5);
  const branch = pathFrom(defs.passives, start, 4);
  assert.ok(branch);
  for (const id of branch) assert.equal(world.allocate(player.id, id).ok, true, id);
  assert.equal(world.allocate(player.id, branch[0]).ok, false);
  const owned = [start, ...branch];
  const leaf = branch[branch.length - 1];
  const parent = branch[branch.length - 2];
  assert.equal(tryRefund(defs.passives, owned, "knight", parent).ok, false);
  assert.equal(tryRefund(defs.passives, owned, "knight", leaf).ok, true);

  const bram = world.debug.map.npcs[0];
  world.debug.place(player.id, bram.x + 400, bram.y + 400);
  assert.equal(world.respec(player.id, { mode: "refund", nodeId: leaf }).ok, false);
  world.debug.place(player.id, bram.x, bram.y);
  assert.equal(world.respec(player.id, { mode: "refund", nodeId: parent }).ok, false);
  assert.ok(player.passives.includes(leaf));
  assert.equal(world.respec(player.id, { mode: "refund", nodeId: leaf }).ok, true);
  assert.equal(player.passives.includes(leaf), false);
});

test("weapon nodes turn off when you swap weapons, and life nodes stay on", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const knight = world.addPlayer("Ada");
  const reaver = world.addPlayer("Ben");
  world.chooseClass(knight.id, "knight");
  world.chooseClass(reaver.id, "reaver");
  world.debug.equipItem(knight.id, "rusty_sword");
  world.debug.equipItem(reaver.id, "rusty_sword");
  assert.ok(world.debug.steadyDamage(knight.id) > world.debug.steadyDamage(reaver.id));
  assert.equal(knight.maxHp, 140);

  world.debug.setLevel(knight.id, 20);
  const beforeSword = world.debug.steadyDamage(knight.id);
  world.debug.equipItem(knight.id, "hunters_bow");
  const beforeBow = world.debug.steadyDamage(knight.id);
  world.debug.equipItem(knight.id, "rusty_sword");
  const swordPath = nearest(defs.passives, "start_knight", (node) => {
    const styles = node.weaponStyle == null ? [] : [].concat(node.weaponStyle);
    return styles.includes("sword") && node.stats?.damage > 0;
  });
  const lifePath = nearest(defs.passives, "start_knight", (node) => !node.weaponStyle && node.stats?.maxLife > 0);
  assert.ok(swordPath?.length);
  assert.ok(lifePath?.length);
  const lifeBefore = knight.maxHp;
  for (const id of new Set([...swordPath, ...lifePath])) assert.equal(world.allocate(knight.id, id).ok, true, id);
  world.debug.equipItem(knight.id, "rusty_sword");
  assert.ok(world.debug.steadyDamage(knight.id) > beforeSword);
  assert.ok(knight.maxHp > lifeBefore);
  const lifeWithSword = knight.maxHp;
  world.debug.equipItem(knight.id, "hunters_bow");
  assert.equal(world.debug.steadyDamage(knight.id), beforeBow);
  assert.equal(knight.maxHp, lifeWithSword);
});

test("respec is free through level 10 and spends the right tokens after that", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  const bram = world.debug.map.npcs[0];
  world.debug.place(player.id, bram.x, bram.y);
  const neighbor = defs.passives.nodes.find((node) => node.id === "start_knight").edges[0];

  world.debug.setLevel(player.id, 8);
  assert.equal(world.allocate(player.id, neighbor).ok, true);
  assert.equal(world.respec(player.id, { mode: "refund", nodeId: neighbor }).ok, true);
  assert.equal(world.respec(player.id, { mode: "class", classId: "mage" }).ok, true);
  assert.equal(player.classId, "mage");
  assert.deepEqual(player.passives, ["start_mage"]);

  world.debug.setLevel(player.id, 15);
  const mageNeighbor = defs.passives.nodes.find((node) => node.id === "start_mage").edges[0];
  assert.equal(world.allocate(player.id, mageNeighbor).ok, true);
  assert.equal(world.respec(player.id, { mode: "refund", nodeId: mageNeighbor }).ok, false);
  assert.ok(player.passives.includes(mageNeighbor));
  world.debug.give(player.id, "bandit_token", 1);
  assert.equal(world.respec(player.id, { mode: "refund", nodeId: mageNeighbor }).ok, true);
  assert.equal(player.inventory.some((slot) => slot.itemId === "bandit_token"), false);

  world.debug.setLevel(player.id, 25);
  assert.equal(world.allocate(player.id, mageNeighbor).ok, true);
  assert.equal(world.respec(player.id, { mode: "reset" }).ok, false);
  world.debug.give(player.id, "warden_crest", 3);
  assert.equal(world.respec(player.id, { mode: "reset" }).ok, true);
  assert.deepEqual(player.passives, ["start_mage"]);
  assert.equal(player.inventory.some((slot) => slot.itemId === "warden_crest"), false);

  assert.equal(world.respec(player.id, { mode: "class", classId: "ranger" }).ok, false);
  world.debug.give(player.id, "warden_crest", 3);
  assert.equal(world.respec(player.id, { mode: "class", classId: "ranger" }).ok, false);
  world.debug.give(player.id, "ancient_coin", 1);
  assert.equal(world.respec(player.id, { mode: "class", classId: "ranger" }).ok, true);
  assert.equal(player.classId, "ranger");
  assert.deepEqual(player.passives, ["start_ranger"]);
  assert.equal(player.inventory.some((slot) => slot.itemId === "ancient_coin"), false);
});

test("level 100 keeps the old early curve, then grows more slowly", () => {
  assert.equal(xpToNext(1), 28);
  assert.equal(xpToNext(40), 28 + 39 * 22);
  assert.equal(maxHpFor(1), 100);
  assert.equal(maxHpFor(40), 100 + 39 * 12);
  assert.equal(levelDamageMult(1), 1);
  assert.equal(levelDamageMult(40), 1 + 39 * 0.06);
  assert.equal(maxHpFor(100), 568 + 60 * 6);
  assert.equal(levelDamageMult(100), 1 + 39 * 0.06 + 60 * 0.02);
  assert.ok(xpToNext(100) < 28 + 99 * 22);
  assert.ok(maxHpFor(100) < 100 + 99 * 12);
  assert.ok(levelDamageMult(100) < 1 + 99 * 0.06);

  const { passives } = loadDefs(root);
  assert.equal(respecCost(passives, 100, "reset").costs[0].qty, 10);
  assert.equal(respecCost(passives, 100, "class").costs[1].qty, 1);
  assert.equal(respecCost(passives, 10, "reset").free, true);

  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  world.debug.setLevel(player.id, 150);
  assert.equal(player.level, 100);
  assert.equal(world.snapshotFor(player.id).you.points, 99);
  const warden = world.debug.enemies().find((enemy) => enemy.kind === "crypt_warden");
  world.debug.hurtEnemy(warden.id, 99999, player.id);
  assert.equal(player.level, 100);

  const newbie = world.addPlayer("Ned");
  world.chooseClass(newbie.id, "knight");
  const neighbor = passives.nodes.find((node) => node.id === "start_knight").edges[0];
  assert.equal(world.allocate(newbie.id, neighbor).ok, false);
  newbie.bonusPoints = 1;
  assert.equal(world.allocate(newbie.id, neighbor).ok, true);
  assert.equal(world.snapshotFor(newbie.id).you.points, 1);
  assert.equal(world.snapshotFor(newbie.id).you.bonusPoints, 1);
});

test("an in-memory account saves and loads a character", async () => {
  const accounts = await openAccounts("", { warn() {}, info() {} });
  const created = await accounts.register("Ada_1", "secret12", "Ada");
  assert.equal(created.ok, true);
  assert.equal(created.character.bonusPoints, 0);
  assert.equal((await accounts.register("ada_1", "otherpass", "Other")).ok, false);
  assert.equal((await accounts.login("ada_1", "wrong-password")).ok, false);
  await accounts.save({
    accountId: created.accountId,
    name: "Ada",
    level: 6,
    xp: 4,
    classId: "mage",
    passives: ["start_mage", "s_3_0"],
    inventory: [{ uid: "staff1", itemId: "ash_staff", qty: 1 }, { uid: "tok1", itemId: "bandit_token", qty: 2 }],
    weaponId: "ash_staff",
    equippedUid: "staff1",
    gotKit: true,
    bonusPoints: 4,
  });
  const loaded = await accounts.login("Ada_1", "secret12");
  assert.equal(loaded.ok, true);
  assert.equal(loaded.character.bonusPoints, 4);
  assert.equal(loaded.character.level, 6);
  assert.equal(loaded.character.xp, 4);
  assert.equal(loaded.character.classId, "mage");
  assert.deepEqual(loaded.character.passives, ["start_mage", "s_3_0"]);
  assert.equal(loaded.character.inventory[1].qty, 2);

  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ignored", { ...loaded.character, accountId: loaded.accountId });
  assert.equal(player.name, "Ada");
  assert.equal(player.level, 6);
  assert.equal(player.classId, "mage");
  assert.equal(player.weaponId, "ash_staff");
  assert.equal(player.equippedUid, "staff1");
  assert.equal(player.bonusPoints, 4);
  assert.equal(world.snapshotFor(player.id).you.points, 5 + 4);
  assert.ok(player.inventory.some((slot) => slot.itemId === "bandit_token" && slot.qty === 2));
  const saved = world.exportCharacter(player.id);
  assert.equal(saved.accountId, loaded.accountId);
  assert.equal(saved.classId, "mage");
  assert.equal(saved.bonusPoints, 4);
  assert.ok(saved.passives.includes("start_mage"));
});
