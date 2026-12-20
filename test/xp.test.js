import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import {
  XP_COMMON_SHARE,
  XP_KILLS_PER_LEVEL,
  XP_UNDERLEVEL_CUTOFF,
  enemyIsTrivial,
  enemyNameplate,
  monsterBaseXp,
  monsterXpValue,
  xpFromKill,
  xpToNext,
} from "../shared/balance.js";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function allEnemies(world) {
  const list = [];
  for (const summary of world.debug.zones()) {
    list.push(...world.debug.zone(summary.id).enemies());
  }
  return list;
}

function kill(world, player, enemy) {
  world.debug.enter(player.id, enemy.zoneId, enemy.x, enemy.y);
  world.debug.hurtEnemy(enemy.id, 999999, player.id);
}

test("the shared XP helpers pace rewards with the level curve", () => {
  assert.equal(XP_UNDERLEVEL_CUTOFF, 15);
  assert.equal(XP_KILLS_PER_LEVEL, 30);
  assert.equal(XP_COMMON_SHARE, 1 / 30);
  assert.equal(monsterXpValue(1), Math.round(xpToNext(1) * XP_COMMON_SHARE));
  assert.ok(monsterXpValue(8) > monsterXpValue(3));
  assert.ok(monsterXpValue(4, { rarity: "magic" }) > monsterXpValue(4, { rarity: "common" }));
  assert.ok(monsterXpValue(4, { rarity: "rare" }) > monsterXpValue(4, { rarity: "magic" }));
  assert.ok(monsterXpValue(5, { miniBoss: true }) > monsterXpValue(5, { rarity: "rare" }));
  assert.ok(monsterXpValue(10, { actBoss: true }) > monsterXpValue(10, { miniBoss: true }));
  assert.equal(xpFromKill(15, 1, 40), 40);
  assert.equal(xpFromKill(16, 1, 40), 0);
  assert.equal(enemyIsTrivial(16, 1), true);
  assert.equal(enemyIsTrivial(15, 1), false);
  assert.equal(enemyNameplate("Grave Rat", 2), "Grave Rat  Lv. 2");
});

test("early levels take about thirty same-level common kills", () => {
  for (let level = 1; level <= 12; level++) {
    const need = xpToNext(level);
    const gain = monsterBaseXp(level);
    const kills = Math.ceil(need / gain);
    assert.ok(kills >= 25 && kills <= 35, `level ${level} needs ${kills} common kills`);
    assert.equal(kills, 30, `level ${level} should be exactly 30 common kills`);
    assert.equal(monsterXpValue(level, { rarity: "magic" }), gain * 3);
    assert.equal(monsterXpValue(level, { rarity: "rare" }), gain * 8);
    assert.equal(monsterXpValue(level, { miniBoss: true }), gain * 10);
    assert.equal(monsterXpValue(level, { actBoss: true }), gain * 14);
  }
});

test("twenty-nine same-level common kills stay short of level 2, the thirtieth levels", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  const rats = world.debug.zone("graveyard").enemies().filter((enemy) => enemy.kind === "grave_rat" && enemy.rarity === "common" && enemy.level === 1 && !enemy.dead);
  assert.ok(rats.length >= 30, `level 1 rats ${rats.length}`);
  for (let i = 0; i < 29; i++) kill(world, player, rats[i]);
  assert.equal(player.level, 1);
  assert.ok(player.xp > 0 && player.xp < xpToNext(1));
  kill(world, player, rats[29]);
  assert.equal(player.level, 2);
});

test("a Graveyard clear no longer dumps the player past Act 1", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "mage");
  const yard = world.debug.zone("graveyard").enemies().filter((enemy) => !enemy.dead);
  assert.ok(yard.length >= 300, `graveyard spawned ${yard.length}`);
  let commons = 0;
  for (const enemy of yard) {
    if (enemy.rarity === "common") commons += 1;
    kill(world, player, enemy);
  }
  assert.ok(commons >= 280, `common kills ${commons}`);
  assert.ok(player.level >= 8, `full graveyard clear reached ${player.level}`);
  assert.ok(player.level <= 16, `full graveyard clear jumped to ${player.level}`);
});

test("every spawned enemy NPC has a valid level and level-scaled xp", () => {
  const world = createWorld(loadDefs(root));
  const enemies = allEnemies(world);
  assert.ok(enemies.length > 20);
  for (const enemy of enemies) {
    assert.ok(Number.isInteger(enemy.level) && enemy.level >= 1, `${enemy.kind} level ${enemy.level}`);
    assert.ok(Number.isInteger(enemy.xp) && enemy.xp >= 1, `${enemy.kind} xp ${enemy.xp}`);
    const zone = world.debug.zones().find((row) => row.id === enemy.zoneId);
    assert.ok(zone, enemy.zoneId);
    if (enemy.miniBoss) {
      assert.ok(enemy.level >= zone.levelMax, `${enemy.kind} boss level ${enemy.level}`);
    } else {
      assert.ok(enemy.level >= zone.levelMin && enemy.level <= zone.levelMax + 1, `${enemy.kind} ${enemy.level} outside ${zone.levelMin}-${zone.levelMax}`);
    }
    const expected = monsterXpValue(enemy.level, {
      rarity: enemy.rarity,
      miniBoss: !!enemy.miniBoss,
      actBoss: !!enemy.actBoss,
    });
    assert.equal(enemy.xp, expected, `${enemy.kind} ${enemy.rarity} lv${enemy.level}`);
  }

  const rats = enemies.filter((enemy) => enemy.kind === "grave_rat" && enemy.rarity === "common");
  const low = rats.reduce((best, enemy) => (enemy.level < best.level ? enemy : best));
  const high = rats.reduce((best, enemy) => (enemy.level > best.level ? enemy : best));
  assert.ok(high.level > low.level);
  assert.ok(high.xp > low.xp, `level ${high.level} rat xp ${high.xp} should beat level ${low.level} rat xp ${low.xp}`);
});

test("killing an enemy 14 levels below still awards XP, 15 or more awards none", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  const rats = world.debug.zone("graveyard").enemies().filter((enemy) => enemy.kind === "grave_rat" && enemy.rarity === "common" && !enemy.dead);
  assert.ok(rats.length >= 2);
  const near = rats[0];
  const far = rats[1];

  world.debug.setLevel(player.id, near.level + 14);
  const beforeNear = { xp: player.xp, level: player.level };
  kill(world, player, near);
  assert.equal(near.dead, true);
  assert.ok(player.xp > beforeNear.xp || player.level > beforeNear.level, "14 levels under still grants XP");

  world.debug.setLevel(player.id, far.level + 15);
  const beforeFar = { xp: player.xp, level: player.level, drops: world.debug.drops().length };
  kill(world, player, far);
  assert.equal(far.dead, true);
  assert.equal(player.xp, beforeFar.xp);
  assert.equal(player.level, beforeFar.level);
  assert.ok(world.debug.drops().length >= beforeFar.drops, "loot still drops when XP is cut off");
});

test("enemy level and xp are present in client snapshots", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.debug.enter(player.id, "graveyard");
  const snap = world.snapshotFor(player.id);
  assert.ok(snap.enemies.length > 0);
  for (const enemy of snap.enemies) {
    assert.ok(enemy.level >= 1, enemy.kind);
    assert.ok(enemy.xp >= 1, enemy.kind);
  }
  const render = readFileSync(path.join(root, "client/render.js"), "utf8");
  const main = readFileSync(path.join(root, "client/main.js"), "utf8");
  const godot = readFileSync(path.join(root, "godot/scripts/world.gd"), "utf8");
  assert.match(render, /enemyNameplate/);
  assert.match(render, /Lv\.|enemyNameplate/);
  assert.match(render, /enemyIsTrivial/);
  assert.match(render, /view\.hoverId/);
  assert.match(main, /hoverId/);
  assert.match(godot, /enemy_nameplate/);
  assert.match(godot, /enemy_is_trivial/);
});
