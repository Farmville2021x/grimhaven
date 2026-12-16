import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { isSafeTile, isSolid } from "../shared/tiles.js";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const ORDER = [
  "grimhaven",
  "graveyard",
  "north_road",
  "crypt",
  "barrow_downs",
  "drowned_mill",
  "gallows_road",
  "pilgrims_rest",
  "gibbet_fields",
  "hanged_chapel",
];

test("Act 1 zones load with the planned sizes, packs, and links", () => {
  const defs = loadDefs(root);
  const world = createWorld(defs);
  const zones = world.debug.zones();
  assert.deepEqual(zones.map((zone) => zone.id), ORDER);

  const town = zones[0];
  assert.equal(town.kind, "town");
  assert.equal(town.packs.length, 0);
  assert.ok(town.cols < 80 && town.rows < 80);
  const townMap = world.debug.zone("grimhaven").map;
  assert.ok(townMap.npcs.some((npc) => npc.id === "bram"));

  for (const zone of zones) {
    if (zone.kind === "town") continue;
    assert.ok(zone.packs.length >= 10, `${zone.id} has ${zone.packs.length} packs`);
    if (zone.kind === "outdoor") {
      assert.equal(zone.cols, 130, zone.id);
      assert.equal(zone.rows, 130, zone.id);
      assert.ok(zone.packs.length >= 12 && zone.packs.length <= 18, zone.id);
    }
    if (zone.kind === "dungeon") {
      assert.equal(zone.cols, 100, zone.id);
      assert.equal(zone.rows, 100, zone.id);
      assert.ok(zone.packs.length >= 10 && zone.packs.length <= 14, zone.id);
    }
    for (const pack of zone.packs) {
      const size = pack.members.length;
      assert.ok(size >= 9 && size <= 25, `${zone.id} ${pack.id} size ${size}`);
      if (pack.type === "plain") assert.ok(size >= 9 && size <= 14, `${zone.id} plain ${size}`);
      if (pack.type === "blue") assert.ok(size >= 10 && size <= 18, `${zone.id} blue ${size}`);
      if (pack.type === "rare") assert.ok(size >= 18 && size <= 25, `${zone.id} rare ${size}`);
    }
    const byId = Object.fromEntries(zone.packs.map((pack) => [pack.id, pack]));
    for (const pack of zone.packs) {
      if (pack.type !== "rare") continue;
      for (const neighbor of pack.anchor?.neighbors || []) {
        assert.notEqual(byId[neighbor]?.type, "rare", `${zone.id} rares touch`);
      }
    }
    for (const gate of zone.exits) {
      const dest = zones.find((other) => other.id === gate.to);
      assert.ok(dest, gate.to);
      assert.ok(dest.entrances[gate.entrance], `${zone.id} -> ${gate.to} ${gate.entrance}`);
      const arrival = dest.entrances[gate.entrance];
      const tile = dest.id === zone.id
        ? null
        : world.debug.zone(dest.id).map.tiles[arrival.row * world.debug.zone(dest.id).map.cols + arrival.col];
      if (tile != null) assert.equal(isSolid(tile), false, `${dest.id} arrival`);
      const onExit = (dest.exits || []).some(
        (ex) => arrival.col >= ex.col && arrival.col < ex.col + ex.w && arrival.row >= ex.row && arrival.row < ex.row + ex.h,
      );
      assert.equal(onExit, false, `${dest.id} arrival sits on an exit`);
    }
  }

  const grave = world.debug.zone("graveyard");
  const road = world.debug.zone("north_road");
  const low = grave.enemies().find((enemy) => enemy.kind === "grave_rat" && enemy.rarity === "common" && enemy.level === 1);
  const high = road.enemies().find((enemy) => enemy.kind === "grave_rat" && enemy.rarity === "common");
  assert.ok(low && high);
  assert.ok(high.level >= 2);
  assert.ok(high.maxHp > low.maxHp, `road rat ${high.maxHp} should outlast a level 1 rat ${low.maxHp}`);
});

test("walking onto an exit changes zone, and death returns you to Grimhaven", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  const town = world.debug.zone("grimhaven");
  const exit = town.exits[0];
  const tile = town.map.tileSize;
  world.debug.place(player.id, (exit.col + 0.5) * tile, (exit.row + 0.5) * tile);
  world.step(0.05);
  assert.equal(player.zoneId, "graveyard");
  const grave = world.debug.zone("graveyard");
  const back = grave.exits.find((gate) => gate.to === "grimhaven");
  player.exitLock = 0;
  world.debug.place(player.id, (back.col + 0.5) * grave.map.tileSize, (back.row + 0.5) * grave.map.tileSize);
  world.step(0.05);
  assert.equal(player.zoneId, "grimhaven");
  const col = Math.floor(player.x / town.map.tileSize);
  const row = Math.floor(player.y / town.map.tileSize);
  assert.equal(isSafeTile(town.map.tiles[row * town.map.cols + col]), true);

  world.debug.enter(player.id, "north_road");
  player.hp = 10;
  world.debug.hurtPlayer(player.id, 50);
  assert.equal(player.dead, true);
  world.step(5.1);
  assert.equal(player.dead, false);
  assert.equal(player.zoneId, "grimhaven");
  assert.equal(player.hp, player.maxHp);
});

test("a zone with nobody in it does not move its monsters", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  assert.equal(player.zoneId, "grimhaven");
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => !enemy.dead);
  const x = rat.x;
  const y = rat.y;
  for (let i = 0; i < 40; i++) world.step(0.05);
  assert.equal(rat.x, x);
  assert.equal(rat.y, y);
  world.debug.enter(player.id, "graveyard");
  for (let i = 0; i < 40; i++) world.step(0.05);
  assert.ok(rat.x !== x || rat.y !== y || rat.dead);
});

test("Old Tom telegraphs the shovel and is weaker once his dead are gone", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  const tom = world.debug.enemies().find((enemy) => enemy.kind === "old_tom");
  assert.ok(tom);
  assert.equal(tom.miniBoss, true);
  for (const enemy of world.debug.enemies()) {
    enemy.dead = true;
    enemy.respawnIn = 9999;
  }
  tom.dead = false;
  tom.hp = tom.maxHp;
  tom.respawnIn = 0;
  world.debug.enter(player.id, tom.zoneId);
  const sweep = tom.loadout.abilities.find((ability) => ability.effect === "sweep");
  const summon = tom.loadout.abilities.find((ability) => ability.effect === "summon");
  assert.ok(sweep && summon);
  for (const key of Object.keys(tom.cd)) tom.cd[key] = 30;
  tom.cd[summon.key] = 0;
  tom.phase = null;
  world.debug.place(player.id, tom.x + 140, tom.y);
  let summoned = null;
  for (let i = 0; i < 40 && !summoned; i++) {
    world.step(0.05);
    summoned = world.debug.enemies().find((enemy) => enemy.masterId === tom.id && !enemy.dead);
  }
  assert.ok(summoned, "Old Tom should dig up a fresh dead");
  assert.equal(summoned.name, "Fresh Dead");
  const before = tom.hp;
  world.debug.hurtEnemy(tom.id, 100, player.id);
  const guarded = before - tom.hp;
  assert.ok(guarded > 0 && guarded < 70, `guarded hit ${guarded}`);
  for (const enemy of world.debug.enemies()) if (enemy.masterId === tom.id) enemy.dead = true;
  const mid = tom.hp;
  world.debug.hurtEnemy(tom.id, 100, player.id);
  const open = mid - tom.hp;
  assert.ok(open > guarded, `open hit ${open} should exceed guarded ${guarded}`);

  tom.phase = null;
  tom.cd[sweep.key] = 0;
  tom.cd[summon.key] = 30;
  world.debug.place(player.id, tom.x + 70, tom.y);
  const start = player.hp;
  for (let i = 0; i < 20 && !(tom.phase && tom.phase.effect === "sweep"); i++) world.step(0.05);
  assert.equal(tom.phase && tom.phase.effect, "sweep");
  assert.equal(tom.phase.stage, "windup");
  assert.equal(tom.telegraph && tom.telegraph.kind, "cone");
  assert.equal(player.hp, start);
  world.debug.place(player.id, tom.x + 30, tom.y + 140);
  for (let i = 0; i < 30 && tom.phase; i++) world.step(0.05);
  assert.equal(player.hp, start);
});

test("the Gallows Knight marks cages and pulls with a telegraphed noose", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  const knight = world.debug.enemies().find((enemy) => enemy.kind === "gallows_knight");
  assert.ok(knight);
  assert.equal(knight.actBoss, true);
  for (const enemy of world.debug.enemies()) {
    enemy.dead = true;
    enemy.respawnIn = 9999;
  }
  knight.dead = false;
  knight.hp = knight.maxHp;
  knight.respawnIn = 0;
  world.debug.enter(player.id, knight.zoneId);
  const cages = knight.loadout.abilities.find((ability) => ability.effect === "cages");
  const noose = knight.loadout.abilities.find((ability) => ability.effect === "harpoon");
  assert.ok(cages && noose);
  for (const key of Object.keys(knight.cd)) knight.cd[key] = 30;
  knight.cd[cages.key] = 0;
  knight.phase = null;
  world.debug.place(player.id, knight.x + 120, knight.y);
  const start = player.hp;
  for (let i = 0; i < 24 && !(knight.phase && knight.phase.effect === "cages"); i++) world.step(0.05);
  assert.equal(knight.phase && knight.phase.effect, "cages");
  assert.equal(knight.phase.stage, "windup");
  assert.ok(knight.telegraph);
  assert.ok((knight.marks || []).length >= 2);
  assert.equal(player.hp, start);
  world.debug.place(player.id, knight.x - 220, knight.y - 180);
  for (let i = 0; i < 30 && knight.phase; i++) world.step(0.05);
  assert.equal(player.hp, start);
  assert.equal(knight.phase, null);

  knight.phase = null;
  knight.cd[noose.key] = 0;
  knight.cd[cages.key] = 30;
  world.debug.place(player.id, knight.x + 150, knight.y);
  player.hp = player.maxHp;
  for (let i = 0; i < 20 && !(knight.phase && knight.phase.effect === "harpoon"); i++) world.step(0.05);
  assert.equal(knight.phase && knight.phase.effect, "harpoon");
  assert.equal(knight.telegraph && knight.telegraph.kind, "line");
  const far = player.x;
  for (let i = 0; i < 30 && knight.phase; i++) world.step(0.05);
  assert.ok(player.x < far - 20, `noose should pull the player inward (${player.x} vs ${far})`);
});
