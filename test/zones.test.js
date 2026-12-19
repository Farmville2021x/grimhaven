import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { isSafeTile, isSolid } from "../shared/tiles.js";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";
import { auditReachability, buildZoneMap } from "../server/zoneMap.js";
import { openAccounts } from "../server/accounts.js";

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
      assert.ok(size >= 15 && size <= 34, `${zone.id} ${pack.id} size ${size}`);
      if (pack.type === "plain") assert.ok(size >= 15 && size <= 23, `${zone.id} plain ${size}`);
      if (pack.type === "blue") assert.ok(size >= 16 && size <= 28, `${zone.id} blue ${size}`);
      if (pack.type === "rare") assert.ok(size >= 26 && size <= 34, `${zone.id} rare ${size}`);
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

test("combat zones are irregular, distinct, and every fight is reachable", () => {
  const defs = loadDefs(root);
  const signatures = new Set();
  const shapes = new Set();
  for (const spec of defs.zones) {
    if (spec.kind === "town" || spec.safe) continue;
    const map = buildZoneMap(spec);
    const again = buildZoneMap(spec);
    assert.deepEqual(again.tiles, map.tiles, `${spec.id} should build the same map every time`);
    assert.deepEqual(auditReachability(map), [], spec.id);
    assert.ok(map.checkpoint, `${spec.id} shrine`);
    assert.ok(map.shape, spec.id);
    assert.equal(shapes.has(map.shape), false, map.shape);
    shapes.add(map.shape);
    const stats = shapeStats(map);
    assert.ok(stats.walk / stats.area < 0.45, `${spec.id} is still a filled square (${stats.walk / stats.area})`);
    assert.ok(stats.walk / stats.box < 0.7, `${spec.id} walkable box is filled (${stats.walk / stats.box})`);
    const long = Math.max(stats.spanC / map.cols, stats.spanR / map.rows);
    const short = Math.min(stats.spanC / map.cols, stats.spanR / map.rows);
    assert.ok(long > 0.75 && short > 0.45, `${spec.id} is a stub, not a place you travel (${long.toFixed(2)} by ${short.toFixed(2)})`);
    assert.equal(signatures.has(stats.sig), false, `${spec.id} looks like another zone`);
    signatures.add(stats.sig);
    if (spec.boss) {
      assert.ok(map.boss, spec.id);
      for (const spot of map.packSpots) {
        assert.ok(Math.hypot(spot.col - map.boss.col, spot.row - map.boss.row) >= 8, `${spec.id} boss is inside a pack`);
      }
    }
  }

  const world = createWorld(defs);
  for (const spec of defs.zones) {
    if (spec.kind === "town" || spec.safe) continue;
    const zone = world.debug.zone(spec.id);
    const origin = Object.values(zone.entrances)[0];
    const seen = flood(zone.map, origin.col, origin.row);
    for (const enemy of zone.enemies()) {
      const col = Math.floor(enemy.x / zone.map.tileSize);
      const row = Math.floor(enemy.y / zone.map.tileSize);
      const tile = zone.map.tiles[row * zone.map.cols + col];
      assert.equal(isSolid(tile), false, `${spec.id} ${enemy.kind} stands in a wall`);
      assert.equal(seen[row * zone.map.cols + col], 1, `${spec.id} ${enemy.kind} is cut off`);
    }
    for (const ex of zone.exits) {
      const col = ex.col + Math.floor(ex.w / 2);
      const row = ex.row + Math.floor(ex.h / 2);
      assert.equal(seen[row * zone.map.cols + col], 1, `${spec.id} exit ${ex.id}`);
    }
    const shrine = zone.map.checkpoint;
    assert.equal(seen[shrine.row * zone.map.cols + shrine.col], 1, `${spec.id} shrine`);
  }

  const grave = world.debug.zone("graveyard");
  const entrance = grave.entrances.north;
  const ranked = [...grave.plan.packs].sort(
    (a, b) => Math.hypot(a.anchor.tileX - entrance.col, a.anchor.tileY - entrance.row)
      - Math.hypot(b.anchor.tileX - entrance.col, b.anchor.tileY - entrance.row),
  );
  assert.equal(ranked[0].type, "plain");
  assert.equal(ranked[0].members.length, 16);
  assert.ok(ranked[0].members.every((member) => member.rarity === "common"));
  for (const pack of ranked.slice(0, 4)) assert.equal(pack.type, "plain", "a tough pack is still by the gate");
  const rares = ranked.filter((pack) => pack.type === "rare");
  assert.ok(rares.length >= 1);
  for (const rare of rares) assert.ok(ranked.indexOf(rare) >= 4);

  const player = world.addPlayer("Ada");
  assert.equal(world.mapPayload(player.id).ambient, undefined);
  world.debug.enter(player.id, "graveyard");
  player.sendMap = true;
  assert.equal(world.snapshotFor(player.id).map.ambient, 2.15);
  assert.equal(world.debug.zone("grimhaven").spec.kind, "town");
  assert.equal(world.debug.zone("grimhaven").spec.safe, true);
});

test("touching a shrine makes death wake you there, and a saved character keeps it", async () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.debug.enter(player.id, "graveyard");
  const shrine = world.debug.zone("graveyard").map.checkpoint;
  player.exitLock = 0;
  world.debug.place(player.id, shrine.x, shrine.y);
  world.step(0.05);
  assert.equal(player.checkpoint.zoneId, "graveyard");
  assert.equal(world.snapshotFor(player.id).checkpoint.active, 1);
  assert.equal(world.snapshotFor(player.id).you.wake, "The Graveyard");

  const road = world.debug.zone("north_road");
  world.debug.enter(player.id, "north_road");
  player.exitLock = 0;
  world.debug.place(player.id, road.map.checkpoint.x, road.map.checkpoint.y);
  world.step(0.05);
  assert.equal(player.checkpoint.zoneId, "north_road");

  world.debug.place(player.id, road.map.checkpoint.x + 400, road.map.checkpoint.y);
  player.hp = 5;
  world.debug.hurtPlayer(player.id, 80);
  assert.equal(player.dead, true);
  world.step(5.1);
  assert.equal(player.dead, false);
  assert.equal(player.zoneId, "north_road");
  assert.ok(Math.hypot(player.x - road.map.checkpoint.x, player.y - road.map.checkpoint.y) < 8);
  assert.equal(player.hp, player.maxHp);

  const accounts = await openAccounts("", { warn() {}, info() {} });
  const created = await accounts.register("Ada_shrine", "secret12", "Ada");
  const savedWorld = createWorld(loadDefs(root));
  const savedPlayer = savedWorld.addPlayer("Ignored", { ...created.character, accountId: created.accountId });
  savedWorld.debug.enter(savedPlayer.id, "crypt");
  savedPlayer.exitLock = 0;
  const cryptShrine = savedWorld.debug.zone("crypt").map.checkpoint;
  savedWorld.debug.place(savedPlayer.id, cryptShrine.x, cryptShrine.y);
  savedWorld.step(0.05);
  await accounts.save(savedWorld.exportCharacter(savedPlayer.id));
  const loaded = await accounts.login("Ada_shrine", "secret12");
  assert.equal(loaded.character.checkpoint.zoneId, "crypt");

  const returned = createWorld(loadDefs(root));
  const again = returned.addPlayer("Ignored", { ...loaded.character, accountId: loaded.accountId });
  assert.equal(again.checkpoint.zoneId, "crypt");
  returned.debug.enter(again.id, "barrow_downs");
  again.hp = 4;
  returned.debug.hurtPlayer(again.id, 80);
  returned.step(5.1);
  assert.equal(again.zoneId, "crypt");
  assert.ok(Math.hypot(again.x - cryptShrine.x, again.y - cryptShrine.y) < 8);
});

function shapeStats(map) {
  let walk = 0;
  let minC = map.cols;
  let maxC = 0;
  let minR = map.rows;
  let maxR = 0;
  const sig = [];
  for (let gy = 0; gy < 8; gy++) {
    let bits = 0;
    for (let gx = 0; gx < 8; gx++) {
      const col = Math.min(map.cols - 1, Math.floor(((gx + 0.5) * map.cols) / 8));
      const row = Math.min(map.rows - 1, Math.floor(((gy + 0.5) * map.rows) / 8));
      if (!isSolid(map.tiles[row * map.cols + col])) bits |= 1 << gx;
    }
    sig.push(bits.toString(16));
  }
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      if (isSolid(map.tiles[row * map.cols + col])) continue;
      walk += 1;
      if (col < minC) minC = col;
      if (col > maxC) maxC = col;
      if (row < minR) minR = row;
      if (row > maxR) maxR = row;
    }
  }
  return {
    walk,
    area: map.cols * map.rows,
    box: (maxC - minC + 1) * (maxR - minR + 1),
    spanC: maxC - minC,
    spanR: maxR - minR,
    sig: sig.join("-"),
  };
}

function flood(map, col, row) {
  const seen = new Uint8Array(map.tiles.length);
  const start = row * map.cols + col;
  if (isSolid(map.tiles[start])) return seen;
  const queue = [start];
  seen[start] = 1;
  let head = 0;
  while (head < queue.length) {
    const index = queue[head++];
    const x = index % map.cols;
    const y = (index / map.cols) | 0;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= map.cols || ny >= map.rows) continue;
      const next = ny * map.cols + nx;
      if (seen[next] || isSolid(map.tiles[next])) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return seen;
}
