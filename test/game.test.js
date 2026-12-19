import assert from "node:assert/strict";
import path from "path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { WebSocket } from "ws";
import { RARITY_COLORS, RARITIES } from "../shared/codex.js";
import { attackFamily, resolveBasicAttack } from "../shared/basicAttack.js";
import { attackPlayback } from "../shared/attackTiming.js";
import { isSafeTile, isSolid } from "../shared/tiles.js";
import { mulberry32 } from "../shared/rng.js";
import { loadDefs } from "../server/defs.js";
import { openAccounts } from "../server/accounts.js";
import { applyRolls, rollLoot, rollUniqueAffixes, uniqueChance } from "../server/loot.js";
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

test("data files load and each zone can be walked", () => {
  const defs = loadDefs(root);
  assert.equal(new Set(defs.items.map((item) => item.style).filter(Boolean)).size >= 5, true);
  const world = createWorld(defs);
  const town = world.debug.zone("grimhaven");
  const spawnCol = Math.floor(town.map.spawn.x / town.map.tileSize);
  const spawnRow = Math.floor(town.map.spawn.y / town.map.tileSize);
  assert.equal(isSafeTile(town.map.tiles[spawnRow * town.map.cols + spawnCol]), true);
  const kinds = new Set();
  for (const summary of world.debug.zones()) {
    const zone = world.debug.zone(summary.id);
    const entrance = Object.values(zone.entrances)[0] || {
      col: Math.floor(zone.map.spawn.x / zone.map.tileSize),
      row: Math.floor(zone.map.spawn.y / zone.map.tileSize),
    };
    for (const enemy of zone.enemies()) {
      kinds.add(enemy.kind);
      const col = Math.floor(enemy.x / zone.map.tileSize);
      const row = Math.floor(enemy.y / zone.map.tileSize);
      assert.equal(isSolid(zone.map.tiles[row * zone.map.cols + col]), false, `${enemy.kind} in ${summary.id} spawned inside a wall`);
      assert.equal(
        reachable(zone.map, entrance.col, entrance.row, col, row),
        true,
        `${enemy.kind} in ${summary.id} at ${col},${row} cannot be walked to`,
      );
    }
  }
  assert.ok(kinds.has("grave_rat"));
  assert.ok(kinds.has("bandit"));
  assert.ok(kinds.has("crypt_warden"));
});

test("rarity tiers are common, magic, rare, and unique", () => {
  const defs = loadDefs(root);
  assert.deepEqual(RARITIES, ["common", "magic", "rare", "unique"]);
  assert.equal(RARITY_COLORS.common, "#f4f4f4");
  assert.equal(RARITY_COLORS.magic, "#3d8bff");
  assert.equal(RARITY_COLORS.rare, "#f2d230");
  assert.equal(RARITY_COLORS.unique, "#ff7a18");
  for (const item of defs.items) {
    assert.ok(RARITIES.includes(item.rarity), item.id);
    if (item.veryRare) assert.equal(item.rarity, "unique", item.id);
  }
  assert.equal(defs.itemsById.shadowfang.rarity, "unique");
  assert.equal(defs.itemsById.lichbone.rarity, "unique");
  assert.equal(defs.itemsById.iron_sword.rarity, "magic");
  assert.equal(defs.itemsById.warden_crest.rarity, "rare");
});

test("loot rolls and the first warden kill announces a unique drop", () => {
  const defs = loadDefs(root);
  const always = rollLoot(defs.lootTables.grave_rat, defs.itemsById, () => 0);
  assert.equal(always.some((drop) => drop.itemId === "bone_chip"), false);
  assert.ok(always.some((drop) => drop.itemId === "frayed_cloth"));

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
  world.debug.enter(player.id, "graveyard");
  const spot = findClearing(world.debug.map);
  world.debug.place(player.id, spot.x, spot.y);

  function swings(weaponId) {
    world.debug.equipItem(player.id, weaponId);
    world.debug.resetCombat(player.id);
    world.debug.clearCombat();
    world.handleInput(player.id, { attack: true, aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
    for (let i = 0; i < 50; i++) world.step(0.05);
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
  const rats = world.debug.zone("graveyard").enemies().filter((enemy) => enemy.kind === "grave_rat");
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

// How many swings a held button produces when each step is dt and the weapon
// cannot swing again until interval seconds have passed.
function swingsAtRate(steps, dt, interval) {
  let count = 0;
  let last = -1e9;
  let clock = 0;
  for (let i = 0; i < steps; i++) {
    clock += dt;
    if (clock - last + 1e-4 >= interval) {
      count += 1;
      last = clock;
    }
  }
  return count;
}

function standOutside(world, player) {
  for (const enemy of world.debug.enemies()) {
    enemy.dead = true;
    enemy.respawnIn = 9999;
  }
  world.debug.enter(player.id, "graveyard");
  const spot = findClearing(world.debug.map);
  world.debug.place(player.id, spot.x, spot.y);
}

function countSwings(world, player, steps, drive, dt = 0.05) {
  world.debug.resetCombat(player.id);
  world.handleInput(player.id, { attack: false, aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
  const before = player.swings;
  for (let i = 0; i < steps; i++) {
    drive(i);
    world.step(dt);
  }
  return player.swings - before;
}

test("spamming attack never beats the weapon, and attack speed stats swing faster", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  standOutside(world, player);
  world.debug.equipItem(player.id, "rusty_sword");
  const dt = 0.05;
  const steps = 40;
  const swordInterval = attackPlayback({
    style: "sword",
    classId: player.classId,
    weaponCooldown: defs.itemsById.rusty_sword.cooldown,
    stylePace: defs.game.attackInterval.sword,
  }).interval;
  const cap = swingsAtRate(steps, dt, swordInterval);
  const quiet = { aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false };

  const held = countSwings(world, player, steps, () => {
    world.handleInput(player.id, { ...quiet, attack: true });
  });
  const spam = countSwings(world, player, steps, () => {
    for (let n = 0; n < 12; n++) world.handleInput(player.id, { ...quiet, attack: n % 2 === 0 });
  });
  assert.equal(held, cap, `holding should match the sword interval, got ${held}, expected ${cap}`);
  assert.equal(spam, held, `mashing the button swung ${spam} times; holding swung ${held}`);

  world.debug.resetCombat(player.id);
  world.handleInput(player.id, { ...quiet, attack: true });
  world.step(dt);
  const first = player.swings;
  for (let i = 0; i < 3; i++) {
    world.handleInput(player.id, { ...quiet, attack: true });
    world.handleInput(player.id, { ...quiet, attack: false });
    world.step(dt);
  }
  assert.equal(player.swings, first, "clicks during the pause must not add swings");
  world.handleInput(player.id, { ...quiet, attack: false });
  for (let i = 0; i < 30; i++) world.step(dt);
  assert.equal(player.swings, first + 1, "one click during the pause should come out once the weapon is ready");

  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat");
  rat.dead = false;
  rat.maxHp = 100000;
  rat.hp = rat.maxHp;
  rat.speed = 0;
  rat.attackCd = 999;
  rat.respawnIn = 0;
  function pinRat() {
    rat.dead = false;
    rat.hp = rat.maxHp;
    rat.speed = 0;
    rat.attackCd = 999;
    rat.x = player.x + 22;
    rat.y = player.y;
  }
  const focusHeld = countSwings(world, player, steps, () => {
    pinRat();
    world.handleInput(player.id, { ...quiet, attack: false, focusId: rat.id });
  });
  const focusSpam = countSwings(world, player, steps, () => {
    pinRat();
    for (let n = 0; n < 8; n++) world.handleInput(player.id, { ...quiet, attack: n % 2 === 0, focusId: rat.id });
  });
  assert.equal(focusHeld, cap, `chasing a target should still use the sword interval, got ${focusHeld}`);
  assert.ok(focusSpam <= focusHeld, `spamming the target swung ${focusSpam}, steady aim swung ${focusHeld}`);

  world.debug.equipItem(player.id, "ash_staff");
  const magicCap = swingsAtRate(steps, dt, attackPlayback({
    style: "magic",
    classId: player.classId,
    weaponCooldown: defs.itemsById.ash_staff.cooldown,
    stylePace: defs.game.attackInterval.magic,
  }).interval);
  const magicSpam = countSwings(world, player, steps, () => {
    for (let n = 0; n < 8; n++) world.handleInput(player.id, { ...quiet, attack: true });
    world.handleInput(player.id, { ...quiet, attack: false });
  });
  const magicHeld = countSwings(world, player, steps, () => {
    world.handleInput(player.id, { ...quiet, attack: true });
  });
  assert.equal(magicHeld, magicCap);
  assert.equal(magicSpam, magicHeld);

  const plain = createWorld(defs);
  const bea = plain.addPlayer("Bea");
  standOutside(plain, bea);
  plain.debug.equipItem(bea.id, "paired_sabers");
  const reaverWorld = createWorld(defs);
  const rex = reaverWorld.addPlayer("Rex");
  standOutside(reaverWorld, rex);
  assert.equal(reaverWorld.chooseClass(rex.id, "reaver").ok, true);
  reaverWorld.debug.equipItem(rex.id, "paired_sabers");
  assert.equal(rex.mods.attackSpeed, 0.1);
  const tick = 1 / 30;
  const bladeSteps = 180;
  const plainBlades = countSwings(plain, bea, bladeSteps, () => {
    plain.handleInput(bea.id, { ...quiet, attack: true });
  }, tick);
  const fastBlades = countSwings(reaverWorld, rex, bladeSteps, () => {
    reaverWorld.handleInput(rex.id, { ...quiet, attack: true });
  }, tick);
  const saberPlay = attackPlayback({
    style: "dual",
    weaponCooldown: defs.itemsById.paired_sabers.cooldown,
    stylePace: defs.game.attackInterval.dual,
  });
  const fastPlay = attackPlayback({
    style: "dual",
    classId: "reaver",
    weaponCooldown: defs.itemsById.paired_sabers.cooldown,
    stylePace: defs.game.attackInterval.dual,
    haste: 0.9,
  });
  assert.equal(plainBlades, swingsAtRate(bladeSteps, tick, saberPlay.interval));
  assert.equal(fastBlades, swingsAtRate(bladeSteps, tick, fastPlay.interval));
  assert.ok(fastBlades > plainBlades, `reaver blades ${fastBlades} should outpace plain blades ${plainBlades}`);

  const geared = createWorld(defs);
  const cara = geared.addPlayer("Cara");
  standOutside(geared, cara);
  cara.inventory.push({
    uid: "fast",
    itemId: "duskwhisper",
    qty: 1,
    rolls: [{ id: "attack_speed", value: 100, active: true, applies: "moreAttackSpeed", text: "+100% attack speed." }],
  });
  geared.equip(cara.id, "fast");
  const stock = createWorld(defs);
  const dan = stock.addPlayer("Dan");
  standOutside(stock, dan);
  stock.debug.equipItem(dan.id, "duskwhisper");
  const stockSwings = countSwings(stock, dan, steps, () => {
    stock.handleInput(dan.id, { ...quiet, attack: true });
  });
  const gearedSwings = countSwings(geared, cara, steps, () => {
    for (let n = 0; n < 10; n++) geared.handleInput(cara.id, { ...quiet, attack: true });
  });
  const stockInterval = attackPlayback({
    style: "dual",
    weaponCooldown: defs.itemsById.duskwhisper.cooldown,
    stylePace: defs.game.attackInterval.dual,
  }).interval;
  const gearedCooldown = applyRolls(defs.itemsById.duskwhisper, [{ active: true, applies: "moreAttackSpeed", value: 100 }]).cooldown;
  const gearedInterval = attackPlayback({
    style: "dual",
    weaponCooldown: gearedCooldown,
    stylePace: defs.game.attackInterval.dual,
  }).interval;
  assert.ok(gearedCooldown < defs.itemsById.duskwhisper.cooldown);
  assert.ok(gearedInterval <= stockInterval);
  assert.equal(stockSwings, swingsAtRate(steps, dt, stockInterval));
  assert.equal(gearedSwings, swingsAtRate(steps, dt, gearedInterval));
  assert.ok(gearedSwings > stockSwings, `rolled attack speed ${gearedSwings} should beat the base knives ${stockSwings}`);
});

test("a weapon with no cooldown uses its style default or attacksPerSecond", () => {
  const defs = loadDefs(root);
  for (const style of ["sword", "dual", "bow", "magic", "necro"]) {
    assert.ok(defs.game.attackInterval[style] > 0, style);
  }
  assert.ok(defs.game.attackInterval.dual < defs.game.attackInterval.sword);
  assert.ok(defs.game.attackInterval.magic > defs.game.attackInterval.bow);

  const steps = 30;
  const dt = 0.05;
  const quiet = { aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false };
  function swingsOf(setup) {
    const custom = loadDefs(root);
    setup(custom);
    const world = createWorld(custom);
    const player = world.addPlayer("Ada");
    standOutside(world, player);
    world.debug.equipItem(player.id, "rusty_sword");
    return countSwings(world, player, steps, () => {
      world.handleInput(player.id, { ...quiet, attack: true });
    });
  }

  const normal = swingsOf(() => {});
  const slowDefault = swingsOf((custom) => {
    delete custom.itemsById.rusty_sword.cooldown;
    custom.game.attackInterval = { ...custom.game.attackInterval, sword: 0.9 };
  });
  const slowWeapon = swingsOf((custom) => {
    custom.itemsById.rusty_sword.cooldown = 0.9;
  });
  const fromRate = swingsOf((custom) => {
    delete custom.itemsById.rusty_sword.cooldown;
    custom.itemsById.rusty_sword.attacksPerSecond = 5;
  });
  assert.equal(normal, swingsAtRate(steps, dt, attackPlayback({
    style: "sword",
    weaponCooldown: defs.itemsById.rusty_sword.cooldown,
    stylePace: defs.game.attackInterval.sword,
  }).interval));
  assert.equal(slowDefault, swingsAtRate(steps, dt, attackPlayback({
    style: "sword",
    weaponCooldown: 0.9,
    stylePace: 0.9,
  }).interval));
  assert.equal(slowWeapon, swingsAtRate(steps, dt, attackPlayback({
    style: "sword",
    weaponCooldown: 0.9,
    stylePace: defs.game.attackInterval.sword,
  }).interval));
  assert.equal(fromRate, swingsAtRate(steps, dt, attackPlayback({
    style: "sword",
    weaponCooldown: 0.2,
    stylePace: defs.game.attackInterval.sword,
  }).interval));
  assert.equal(slowDefault, normal);
  assert.ok(slowWeapon < normal);
  assert.ok(fromRate > normal);
});

test("rarity changes how much gear drops, and grave rats never drop uniques", () => {
  const defs = loadDefs(root);
  assert.equal(defs.lootTables.grave_rat.noUniques, true);
  assert.equal(defs.lootRarity.common.uniqueMultiplier, 1);
  assert.equal(defs.lootRarity.magic.uniqueMultiplier, 5);
  assert.equal(defs.lootRarity.rare.uniqueMultiplier, 20);
  assert.equal(defs.lootTables.bandit.uniques.find((row) => row.itemId === "shadowfang").oneIn, 50000);
  assert.equal(defs.lootTables.crypt_warden.uniques.find((row) => row.itemId === "wardens_lantern").oneIn, 10000);

  const shadow = { itemId: "shadowfang", oneIn: 50000 };
  assert.equal(uniqueChance(shadow, { ...defs.lootRarity.common, affixCount: 0 }), 1 / 50000);
  assert.equal(uniqueChance(shadow, { ...defs.lootRarity.magic, affixCount: 0 }), 5 / 50000);
  assert.equal(uniqueChance(shadow, { ...defs.lootRarity.rare, affixCount: 0 }), 20 / 50000);
  assert.ok(Math.abs(uniqueChance(shadow, { ...defs.lootRarity.magic, affixCount: 2 }) - (5 / 50000) * 1.08) < 1e-12);

  const blocked = {
    noUniques: true,
    uniques: [{ itemId: "shadowfang", oneIn: 1 }],
  };
  const quiet = { gearChance: 0, gearCount: 0, tiers: {}, uniqueMultiplier: 1, ancientCoin: 0 };
  const denied = rollLoot(blocked, defs.itemsById, () => 0, { monsterRarity: "rare", rarityBonus: quiet });
  assert.equal(denied.some((drop) => drop.itemId === "shadowfang"), false);

  const coinFlip = { uniques: [{ itemId: "shadowfang", oneIn: 2 }] };
  const hit = rollLoot(coinFlip, defs.itemsById, () => 0.4, { rarityBonus: quiet });
  const miss = rollLoot(coinFlip, defs.itemsById, () => 0.6, { rarityBonus: quiet });
  assert.equal(hit.some((drop) => drop.itemId === "shadowfang"), true);
  assert.equal(miss.some((drop) => drop.itemId === "shadowfang"), false);
  assert.ok(hit.find((drop) => drop.itemId === "shadowfang").rolls.length >= 1);

  function tally(table, rarity, kills) {
    const rng = mulberry32(11);
    const gear = { common: 0, magic: 0, rare: 0 };
    let uniques = 0;
    for (let i = 0; i < kills; i++) {
      const drops = rollLoot(table, defs.itemsById, rng, {
        monsterRarity: rarity,
        affixCount: 0,
        rarityBonus: defs.lootRarity[rarity],
      });
      for (const drop of drops) {
        const item = defs.itemsById[drop.itemId];
        if (!item) continue;
        if (item.rarity === "unique") uniques += 1;
        else if (item.equip === "weapon") gear[item.rarity] += 1;
      }
    }
    return { gear, total: gear.common + gear.magic + gear.rare, uniques };
  }

  for (const rarity of ["common", "magic", "rare"]) {
    assert.equal(tally(defs.lootTables.grave_rat, rarity, 4000).uniques, 0, rarity);
  }
  const white = tally(defs.lootTables.bandit, "common", 20000);
  const blue = tally(defs.lootTables.bandit, "magic", 20000);
  const yellow = tally(defs.lootTables.bandit, "rare", 20000);
  assert.ok(yellow.total > blue.total && blue.total > white.total);
  assert.equal(yellow.total, 40000);
  assert.ok(white.total > 1100 && white.total < 1700);
  assert.ok(blue.gear.magic / blue.total > white.gear.magic / white.total);
  assert.ok(yellow.gear.rare / yellow.total > blue.gear.rare / blue.total);
  const warden = tally(defs.lootTables.crypt_warden, "common", 2000);
  assert.equal(warden.total, 4000);
  assert.equal(warden.gear.common, 0);
  assert.ok(warden.gear.rare > warden.gear.magic);
});

test("unique affixes roll inside their range and the live ones change the weapon", () => {
  const defs = loadDefs(root);
  const seen = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const rolls = rollUniqueAffixes(defs.itemsById.shadowfang, mulberry32(seed));
    for (const roll of rolls) {
      const affix = defs.itemsById.shadowfang.affixes.find((row) => row.id === roll.id);
      assert.ok(roll.value >= affix.min && roll.value <= affix.max, `${roll.id} ${roll.value}`);
    }
    const melee = rolls.find((roll) => roll.id === "melee_damage");
    const doubled = rolls.find((roll) => roll.id === "third_hit");
    assert.equal(melee.active, true);
    assert.match(melee.text, /^\+\d+% melee damage\.$/);
    assert.equal(doubled.active, false);
    assert.match(doubled.text, /^Not active yet:/);
    seen.add(melee.value);
  }
  assert.ok(seen.size >= 3);

  for (const item of defs.items) {
    if (item.rarity !== "unique") continue;
    const rolls = rollUniqueAffixes(item, mulberry32(3));
    assert.equal(rolls.length, item.affixes.length, item.id);
    for (const roll of rolls) {
      const affix = item.affixes.find((row) => row.id === roll.id);
      assert.ok(roll.value >= affix.min && roll.value <= affix.max, item.id);
      if (affix.active) assert.equal(roll.text.includes("Not active yet"), false, item.id);
      else assert.match(roll.text, /^Not active yet:/);
    }
  }

  const base = defs.itemsById.shadowfang;
  const stronger = applyRolls(base, [{ active: true, applies: "moreDamage", value: 20 }]);
  assert.equal(stronger.damage, 31.2);
  assert.equal(base.damage, 26);
  const ignored = applyRolls(base, [{ active: false, applies: "moreDamage", value: 100 }]);
  assert.equal(ignored.damage, 26);
  const slower = applyRolls(defs.itemsById.cairn_cleaver, [{ active: true, applies: "lessAttackSpeed", value: 25 }]);
  assert.equal(slower.cooldown, Math.round(0.42 * 1.25 * 100) / 100);

  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  park(world);
  world.debug.enter(player.id, "graveyard");
  const spot = findClearing(world.debug.map);
  world.debug.place(player.id, spot.x, spot.y);
  player.inventory.push({
    uid: "fast",
    itemId: "duskwhisper",
    qty: 1,
    rolls: [{ id: "attack_speed", value: 100, active: true, applies: "moreAttackSpeed", text: "+100% attack speed." }],
  });
  world.equip(player.id, "fast");
  world.debug.resetCombat(player.id);
  world.handleInput(player.id, { attack: true, aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
  for (let i = 0; i < 40; i++) world.step(0.05);
  const fastSwings = world.debug.player(player.id).swings;

  const plain = createWorld(defs);
  const other = plain.addPlayer("Bea");
  park(plain);
  plain.debug.enter(other.id, "graveyard");
  plain.debug.place(other.id, spot.x, spot.y);
  plain.debug.equipItem(other.id, "duskwhisper");
  plain.debug.resetCombat(other.id);
  plain.handleInput(other.id, { attack: true, aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
  for (let i = 0; i < 40; i++) plain.step(0.05);
  assert.ok(fastSwings > plain.debug.player(other.id).swings);

  function raised(rolls) {
    const fight = createWorld(defs);
    const nec = fight.addPlayer("Cara");
    park(fight);
    fight.debug.enter(nec.id, "graveyard");
    fight.debug.place(nec.id, spot.x, spot.y);
    nec.inventory.push({ uid: "bone", itemId: "lichbone", qty: 1, rolls });
    fight.equip(nec.id, "bone");
    for (let n = 0; n < 4; n++) {
      fight.debug.resetCombat(nec.id);
      fight.handleInput(nec.id, { attack: true, aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
      fight.step(0.05);
    }
    return fight.debug.minions().filter((minion) => !minion.dead).length;
  }
  assert.equal(raised([]), 2);
  assert.equal(raised([{ id: "max_skeletons", value: 2, active: true, applies: "moreMinions", text: "+2 maximum skeletons." }]), 4);
});

test("a unique drop keeps its rolled numbers into the pack", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  world.consumeEvents();
  const warden = world.debug.enemies().find((enemy) => enemy.kind === "crypt_warden");
  world.debug.hurtEnemy(warden.id, 99999, player.id);
  const drop = world.debug.drops().find((row) => row.veryRare);
  assert.ok(drop.rolls.length);
  const item = defs.itemsById[drop.itemId];
  for (const roll of drop.rolls) {
    const affix = item.affixes.find((row) => row.id === roll.id);
    assert.ok(roll.value >= affix.min && roll.value <= affix.max);
  }
  world.debug.enter(player.id, "crypt");
  assert.ok(world.snapshotFor(player.id).drops.some((row) => row.veryRare && row.rolls.length));
  world.debug.place(player.id, drop.x, drop.y);
  world.handleInput(player.id, { pickupId: drop.id, focusId: null, attack: false, moveTo: null });
  world.step(0.05);
  const slot = player.inventory.find((row) => row.itemId === drop.itemId && row.rolls);
  assert.ok(slot);
  assert.equal(slot.rolls.length, drop.rolls.length);
  assert.ok(world.snapshotFor(player.id).you.inventory.some((row) => row.rolls && row.rolls.length));
  assert.equal(item.bound, undefined);
});

test("a rat dies without bone chips, and a chip on the ground is not picked up", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  park(world);
  world.debug.enter(player.id, "graveyard");
  const spot = findClearing(world.debug.map);
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && enemy.rarity === "common");
  rat.dead = false;
  rat.hp = 36;
  rat.maxHp = 36;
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
  assert.equal(world.debug.drops().some((drop) => drop.itemId === "bone_chip"), false);

  world.debug.drops().splice(0);
  const chip = world.debug.seedDrop("graveyard", { itemId: "bone_chip", qty: 4, x: spot.x, y: spot.y });
  const cloth = world.debug.seedDrop("graveyard", { itemId: "frayed_cloth", qty: 2, x: spot.x, y: spot.y });
  world.debug.place(player.id, spot.x, spot.y);
  world.handleInput(player.id, { pickupId: chip.id, focusId: null, attack: false, moveTo: null });
  world.step(0.05);
  assert.equal(player.inventory.some((slot) => slot.itemId === "bone_chip"), false);
  assert.equal(world.snapshotFor(player.id).drops.some((drop) => drop.itemId === "bone_chip"), false);
  world.handleInput(player.id, { pickupId: cloth.id, focusId: null, attack: false, moveTo: null });
  world.step(0.05);
  const picked = player.inventory.find((slot) => slot.itemId === "frayed_cloth");
  assert.ok(picked);
  assert.equal(picked.qty, 2);
});

test("a saved character drops bone chips and keeps the rest of the pack", async () => {
  const defs = loadDefs(root);
  for (const [name, table] of Object.entries(defs.lootTables)) {
    if (name.startsWith("_")) continue;
    const rows = [...(table.always || []), ...(table.currency || []), ...(table.uniques || [])];
    assert.equal(rows.some((row) => row.itemId === "bone_chip"), false, name);
  }
  assert.equal(defs.itemsById.bone_chip.name, "Bone Chips");

  const accounts = await openAccounts("", { warn() {}, info() {} });
  const created = await accounts.register("chips_1", "secret12", "Ada");
  const world = createWorld(defs);
  const player = world.addPlayer("Ada", {
    ...created.character,
    accountId: created.accountId,
    characterId: created.character.id,
    classId: null,
    inventory: {
      grid: [
        { uid: "gold1", itemId: "gold", qty: 15, x: 0, y: 0 },
        { uid: "chips", itemId: "bone_chip", qty: 40, x: 1, y: 0 },
        { uid: "cloth1", itemId: "frayed_cloth", qty: 3, x: 2, y: 0 },
      ],
      equipment: {
        mainHand: { uid: "sword1", itemId: "rusty_sword", qty: 1 },
        ring1: { uid: "worn-chips", itemId: "bone_chip", qty: 2 },
      },
      skillBar: [null, null, null, null],
      stash: [
        { uid: "stash-chips", itemId: "bone_chip", qty: 9 },
        { uid: "stash-cloth", itemId: "frayed_cloth", qty: 4 },
      ],
    },
  });
  assert.equal(player.inventory.some((slot) => slot.itemId === "bone_chip"), false);
  assert.equal(player.inventory.find((slot) => slot.itemId === "gold").qty, 15);
  assert.equal(player.inventory.find((slot) => slot.itemId === "frayed_cloth").qty, 3);
  assert.equal(player.equipment.mainHand.itemId, "rusty_sword");
  assert.equal(player.equipment.ring1, null);
  assert.equal(player.stash.some((slot) => slot.itemId === "bone_chip"), false);
  assert.equal(player.stash.find((slot) => slot.itemId === "frayed_cloth").qty, 4);
  assert.equal(player.dirty, true);

  const blob = world.exportCharacter(player.id);
  assert.equal(blob.inventory.grid.some((slot) => slot.itemId === "bone_chip"), false);
  assert.equal(blob.inventory.equipment.mainHand.itemId, "rusty_sword");
  assert.equal(blob.inventory.stash.some((slot) => slot.itemId === "bone_chip"), false);
  assert.equal(blob.inventory.stash.find((slot) => slot.itemId === "frayed_cloth").qty, 4);
  await accounts.save(blob);
  const loaded = await accounts.login("chips_1", "secret12");
  const saved = loaded.characters.find((character) => character.name === "Ada");
  assert.equal(saved.inventory.grid.some((slot) => slot.itemId === "bone_chip"), false);
  assert.equal(saved.inventory.grid.find((slot) => slot.itemId === "gold").qty, 15);
  assert.equal(saved.inventory.stash.find((slot) => slot.itemId === "frayed_cloth").qty, 4);

  const quiet = createWorld(defs);
  const again = quiet.addPlayer("Ada", { ...saved, accountId: loaded.accountId, characterId: saved.id, classId: null });
  assert.equal(again.inventory.some((slot) => slot.itemId === "bone_chip"), false);
  assert.equal(again.stash.find((slot) => slot.itemId === "frayed_cloth").qty, 4);
  assert.equal(again.dirty, false);
});

test("one weapon stays equipped until you equip another item", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.consumeEvents();
  assert.equal(player.weaponId, null);

  const before = world.snapshotFor(player.id).players.find((row) => row.id === player.id);
  assert.equal(before.classId, null);
  assert.equal(before.style, "sword");

  assert.equal(world.chooseClass(player.id, "knight").ok, true);
  assert.equal(player.weaponId, "rusty_sword");
  const swordUid = player.equippedUid;
  assert.equal(typeof swordUid, "string");
  assert.equal(player.equipment.mainHand.uid, swordUid);
  const asKnight = world.snapshotFor(player.id).players.find((row) => row.id === player.id);
  assert.equal(asKnight.classId, "knight");
  assert.equal(asKnight.style, "sword");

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
  assert.equal(player.equipment.mainHand.itemId, "hunters_bow");
  assert.equal(player.inventory.some((slot) => slot.uid === bow.uid), false);
  assert.ok(player.inventory.some((slot) => slot.itemId === "rusty_sword"));
  const withBow = world.snapshotFor(player.id).players.find((row) => row.id === player.id);
  assert.equal(withBow.classId, "knight");
  assert.equal(withBow.style, "bow");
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
  assert.match(text, /pick a path/i);
  assert.doesNotMatch(text, /keys 1|1 to 5|1, 2, 3/i);
  assert.equal(player.inventory.some((slot) => slot.itemId === "hunters_bow"), false);
  assert.equal(player.weaponId, null);
});

test("a raw style message does not change the equipped weapon", { timeout: 10000 }, async () => {
  const server = await startServer({ port: 0 });
  const sockets = [];
  try {
    const ada = await join(server.port, "Ada");
    sockets.push(ada.ws);
    await waitFor(() => ada.states.length);
    ada.ws.send(JSON.stringify({ type: "chooseClass", classId: "knight" }));
    await waitFor(() => ada.states.at(-1).you?.weaponId === "rusty_sword");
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

test("malformed play messages do not stop the server", { timeout: 10000 }, async () => {
  const server = await startServer({ port: 0 });
  const sockets = [];
  try {
    const ada = await join(server.port, "Ada");
    sockets.push(ada.ws);
    await waitFor(() => ada.welcome && ada.states.length);
    const junk = [
      "[]",
      "null",
      "{",
      JSON.stringify(["input", { up: true }]),
      JSON.stringify({ type: "input", moveTo: "nope", aim: "sideways", focusId: { bad: true } }),
      JSON.stringify({ type: "vendorBuy" }),
      JSON.stringify({ type: "vendorSell" }),
      JSON.stringify({ type: "socketGem", from: 12, item: null, socketIndex: "x" }),
      JSON.stringify({ type: "unsocketGem", item: {}, socketIndex: -4, x: "a", y: "b" }),
      JSON.stringify({ type: "castSkill", slot: "nope", x: null, y: null, angle: "east" }),
      JSON.stringify({ type: "setSkillSlot", slot: 99, gemItemId: { uid: 1 } }),
      JSON.stringify({ type: "equip", from: { uid: "x" }, slot: 3 }),
      JSON.stringify({ type: "chat", text: { hello: true } }),
      JSON.stringify({ type: "useFlask", slot: ["flask1"] }),
    ];
    for (const packet of junk) ada.ws.send(packet);
    ada.ws.send(JSON.stringify({ type: "input", down: true, up: false, left: false, right: false, aim: 1.2, attack: false }));
    await waitFor(() => ada.states.length >= 4);
    const health = await fetch(`http://127.0.0.1:${server.port}/healthz`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true });
    assert.equal(ada.ws.readyState, WebSocket.OPEN);
  } finally {
    for (const ws of sockets) ws.terminate();
    await server.close();
  }
});

test("a queued swing does not freeze a chase, and the foe still takes damage", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.consumeEvents();
  park(world);
  world.debug.enter(player.id, "graveyard");
  const spot = findClearing(world.debug.map);
  world.debug.place(player.id, spot.x, spot.y);
  world.debug.equipItem(player.id, "rusty_sword");
  world.debug.resetCombat(player.id);

  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat");
  rat.dead = false;
  rat.hp = rat.maxHp;
  rat.speed = 0;
  rat.attackCd = 999;
  rat.x = player.x + 160;
  rat.y = player.y;
  const hp0 = rat.hp;
  const x0 = player.x;

  world.handleInput(player.id, { attack: true, aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
  world.step(0.05);
  world.handleInput(player.id, { attack: false, aim: 0, focusId: rat.id, moveTo: null, up: false, down: false, left: false, right: false });
  for (let i = 0; i < 80; i++) {
    world.handleInput(player.id, { attack: false, aim: 0, focusId: rat.id, moveTo: null, up: false, down: false, left: false, right: false });
    world.step(0.05);
  }
  assert.ok(player.x > x0 + 40, `the chase still closed after a swing, x ${player.x}`);
  assert.ok(rat.hp < hp0, `the focused rat took damage, hp ${rat.hp}`);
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

test("every weapon family, unique, starter, and unarmed swing damages a foe", () => {
  const defs = loadDefs(root);
  const weapons = defs.items.filter((item) => item.equip === "weapon" || item.slot === "mainHand");
  assert.ok(weapons.length >= 10, "catalog has weapons");
  for (const item of weapons) {
    const resolved = resolveBasicAttack(item);
    assert.ok(resolved.damage > 0, `${item.id} damage`);
    assert.ok(resolved.range > 0, `${item.id} range`);
    assert.ok(["sword", "dual", "bow", "magic", "necro"].includes(resolved.style), `${item.id} style ${resolved.style}`);
  }
  assert.equal(resolveBasicAttack(null).id, "unarmed");
  assert.equal(attackFamily("bow"), "bow");
  assert.equal(attackFamily("staff"), "caster");
  assert.equal(attackFamily("scepter"), "caster");
  assert.equal(attackFamily("axe"), "melee");

  const world = createWorld(defs);
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  world.consumeEvents();
  park(world);
  world.debug.enter(player.id, "graveyard");
  const spot = findClearing(world.debug.map);
  world.debug.place(player.id, spot.x, spot.y);

  function strike(weaponId) {
    if (weaponId) world.debug.equipItem(player.id, weaponId);
    else {
      const held = player.equipment?.mainHand;
      if (held) {
        const off = world.unequipItem(player.id, { slot: "mainHand" });
        assert.equal(off.ok, true, off.error || "unequip");
      }
    }
    world.debug.resetCombat(player.id);
    world.debug.clearCombat();
    const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat");
    rat.dead = false;
    rat.hp = rat.maxHp;
    rat.maxHp = Math.max(rat.maxHp, 400);
    rat.hp = rat.maxHp;
    rat.speed = 0;
    rat.attackCd = 999;
    rat.respawnIn = 0;
    const reach = resolveBasicAttack(weaponId ? defs.itemsById[weaponId] : null);
    const dist = reach.style === "sword" || reach.style === "dual" ? 22 : 70;
    rat.x = spot.x + dist;
    rat.y = spot.y;
    world.debug.place(player.id, spot.x, spot.y);
    const before = rat.hp;
    world.handleInput(player.id, { attack: true, aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
    let sawShot = 0;
    let sawSlash = false;
    for (let i = 0; i < 36; i++) {
      world.step(0.05);
      sawShot = Math.max(sawShot, world.debug.projectiles().filter((pr) => pr.team === "player").length);
      if (world.consumeEvents().some((event) => event.kind === "slash" || event.kind === "cast" || event.kind === "hit")) sawSlash = true;
    }
    return { before, hp: rat.hp, sawShot, sawSlash, swings: world.debug.player(player.id).swings, style: reach.style };
  }

  const families = [
    ["rusty_sword", "melee"],
    ["oaken_maul", "melee"],
    ["twin_daggers", "melee"],
    ["hunters_bow", "bow"],
    ["ash_staff", "caster"],
    ["grave_charm", "caster"],
    ["shadowfang", "melee"],
    ["crowfeather_bow", "bow"],
    ["rimeheart_staff", "caster"],
    ["gravetenders_scepter", "caster"],
  ];
  for (const [weaponId, family] of families) {
    const result = strike(weaponId);
    assert.ok(result.swings >= 1, `${weaponId} swung`);
    assert.ok(result.hp < result.before, `${weaponId} damaged the rat (${result.before} -> ${result.hp})`);
    if (family === "bow" || family === "caster") {
      assert.ok(result.sawShot >= 1, `${weaponId} fired a projectile`);
    } else {
      assert.equal(result.sawSlash, true, `${weaponId} showed a slash`);
    }
  }

  for (const weaponId of Object.values(defs.game.starterWeapons)) {
    const result = strike(weaponId);
    assert.ok(result.hp < result.before, `starter ${weaponId} damaged the rat`);
  }

  const unarmed = strike(null);
  assert.equal(player.weaponId, null);
  assert.ok(unarmed.swings >= 1, "unarmed swung");
  assert.ok(unarmed.hp < unarmed.before, `unarmed damaged the rat (${unarmed.before} -> ${unarmed.hp})`);
});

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
