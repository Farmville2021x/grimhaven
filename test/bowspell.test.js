import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { loadDefs } from "../server/defs.js";
import { createGemItem } from "../server/gems.js";
import { startServer } from "../server/index.js";
import { createWorld } from "../server/world.js";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function worldOf() {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  world.debug.enter(player.id, "graveyard");
  return { world, player };
}

function giveGem(player, gemId, uid) {
  const gem = createGemItem(gemId, { uid });
  gem.x = 0;
  gem.y = 4;
  player.inventory.push(gem);
  return gem;
}

function hold(world, player, weaponId, gems) {
  world.debug.equipItem(player.id, weaponId);
  const hand = player.equipment.mainHand;
  assert.equal(hand.itemId, weaponId);
  hand.sockets = gems.map(() => ({ gem: null }));
  hand.links = [];
  gems.forEach((gem, index) => {
    const socketed = world.socketGem(player.id, { from: gem.uid, item: hand.uid, socketIndex: index });
    assert.equal(socketed.ok, true, socketed.error || gem.gemId);
  });
}

function quietRat(world) {
  const rat = world.debug.zone("graveyard").enemies().find((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  assert.ok(rat, "a grave rat");
  rat.speed = 0;
  rat.attackCd = 30;
  return rat;
}

function get(port, urlPath) {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: "127.0.0.1", port, path: urlPath }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
  });
}

test("basic shot and split shot name the caster, the gem, and each arrow", () => {
  const { world, player } = worldOf();
  const shot = giveGem(player, "basic_shot", "shot");
  const split = giveGem(player, "split_shot", "split");
  hold(world, player, "hunters_bow", [shot, split]);
  const rat = quietRat(world);
  world.debug.place(player.id, rat.x - 80, rat.y);
  world.consumeEvents();

  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);
  assert.equal(world.castSkill(player.id, { slot: 1, x: rat.x, y: rat.y }).ok, true);

  const events = world.consumeEvents();
  const skills = events.filter((event) => event.kind === "skill");
  assert.deepEqual(skills.map((event) => event.gemId).sort(), ["basic_shot", "split_shot"]);
  for (const event of skills) assert.equal(event.casterId, player.id);

  const arrows = world.snapshotFor(player.id).projectiles;
  const basic = arrows.filter((pr) => pr.gemId === "basic_shot");
  const fanned = arrows.filter((pr) => pr.gemId === "split_shot");
  assert.equal(basic.length, 1);
  assert.equal(basic[0].style, "bow");
  assert.equal(basic[0].ownerId, player.id);
  assert.equal(fanned.length, 3);
  for (const pr of fanned) {
    assert.equal(pr.style, "bow");
    assert.equal(pr.ownerId, player.id);
  }

  for (let i = 0; i < 20; i++) world.step(0.05);
  const hits = world.consumeEvents().filter((event) => event.kind === "hit" || event.kind === "explosion");
  assert.ok(hits.some((event) => event.gemId === "basic_shot"));
  assert.ok(hits.some((event) => event.gemId === "split_shot"));
});

test("basic bolt names the gem on the shot and on the splash", () => {
  const { world, player } = worldOf();
  const bolt = giveGem(player, "basic_bolt", "bolt");
  hold(world, player, "ash_staff", [bolt]);
  const rat = quietRat(world);
  world.debug.place(player.id, rat.x - 70, rat.y);
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);

  const cast = world.consumeEvents().find((event) => event.kind === "skill");
  assert.equal(cast.gemId, "basic_bolt");
  assert.equal(cast.casterId, player.id);

  const shot = world.snapshotFor(player.id).projectiles.find((pr) => pr.gemId === "basic_bolt");
  assert.ok(shot);
  assert.equal(shot.style, "magic");
  assert.equal(shot.ownerId, player.id);

  for (let i = 0; i < 24; i++) world.step(0.05);
  const boom = world.consumeEvents().find((event) => event.kind === "explosion" && event.gemId === "basic_bolt");
  assert.ok(boom, "the bolt splash should carry gemId");
  assert.equal(boom.style, "magic");
});

test("skewer shot names the caster, the gem, and each pierce", () => {
  const { world, player } = worldOf();
  world.debug.setLevel(player.id, 6);
  const gem = giveGem(player, "skewer_shot", "skewer");
  hold(world, player, "hunters_bow", [gem]);
  const rat = quietRat(world);
  world.debug.place(player.id, rat.x - 80, rat.y);
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);

  const cast = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "skewer_shot");
  assert.ok(cast);
  assert.equal(cast.casterId, player.id);
  assert.equal(cast.id, player.id);

  const shot = world.snapshotFor(player.id).projectiles.find((pr) => pr.gemId === "skewer_shot");
  assert.ok(shot);
  assert.equal(shot.style, "bow");
  assert.equal(shot.ownerId, player.id);

  for (let i = 0; i < 20; i++) world.step(0.05);
  const hit = world.consumeEvents().find((event) => event.kind === "hit" && event.gemId === "skewer_shot");
  assert.ok(hit, "the pierce should carry gemId");
  assert.equal(hit.casterId, player.id);
  assert.equal(hit.id, player.id);
  assert.equal(typeof hit.angle, "number");
});

test("arrow rain marks the patch, then lands with the gem", () => {
  const { world, player } = worldOf();
  world.debug.setLevel(player.id, 10);
  const gem = giveGem(player, "arrow_rain", "rain");
  hold(world, player, "hunters_bow", [gem]);
  const rat = quietRat(world);
  world.debug.place(player.id, rat.x - 70, rat.y);
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);

  const events = world.consumeEvents();
  const cast = events.find((event) => event.kind === "skill" && event.gemId === "arrow_rain" && event.radius == null);
  const mark = events.find((event) => event.kind === "mark");
  assert.ok(cast);
  assert.equal(cast.casterId, player.id);
  assert.equal(cast.id, player.id);
  assert.equal(cast.delay, 0.55);
  assert.ok(Math.abs(cast.x2 - rat.x) < 1);
  assert.ok(Math.abs(cast.y2 - rat.y) < 1);
  assert.ok(mark);
  assert.equal(mark.gemId, "arrow_rain");
  assert.equal(mark.casterId, player.id);
  assert.equal(mark.id, player.id);
  assert.equal(mark.radius, 58);
  assert.equal(mark.delay, 0.55);
  assert.ok(Math.abs(mark.x - rat.x) < 1);
  assert.ok(Math.abs(mark.y - rat.y) < 1);
  assert.equal(world.snapshotFor(player.id).projectiles.filter((pr) => pr.gemId === "arrow_rain").length, 0);

  for (let i = 0; i < 8; i++) world.step(0.05);
  assert.equal(world.consumeEvents().some((event) => event.kind === "skill" && event.gemId === "arrow_rain" && event.radius === 58), false);
  for (let i = 0; i < 6; i++) world.step(0.05);
  const land = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "arrow_rain" && event.radius === 58);
  assert.ok(land, "the barrage should name the gem when it lands");
  assert.equal(land.casterId, player.id);
  assert.equal(land.delay, 0);
  assert.ok(Math.abs(land.x - mark.x) < 1);
  assert.ok(Math.abs(land.y - mark.y) < 1);
});

test("emberburst names the gem on the shot and on the splash", () => {
  const { world, player } = worldOf();
  const gem = giveGem(player, "emberburst", "ember");
  hold(world, player, "ash_staff", [gem]);
  const rat = quietRat(world);
  world.debug.place(player.id, rat.x - 70, rat.y);
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);

  const cast = world.consumeEvents().find((event) => event.kind === "skill");
  assert.equal(cast.gemId, "emberburst");
  assert.equal(cast.casterId, player.id);
  assert.equal(cast.id, player.id);

  const shot = world.snapshotFor(player.id).projectiles.find((pr) => pr.gemId === "emberburst");
  assert.ok(shot);
  assert.equal(shot.style, "magic");
  assert.equal(shot.ownerId, player.id);

  for (let i = 0; i < 24; i++) world.step(0.05);
  const boom = world.consumeEvents().find((event) => event.kind === "explosion" && event.gemId === "emberburst");
  assert.ok(boom, "the ember splash should carry gemId");
  assert.equal(boom.style, "magic");
  assert.equal(boom.casterId, player.id);
  assert.equal(boom.radius, 40);
});

test("pitch arrow names the splash and the burning ground", () => {
  const { world, player } = worldOf();
  world.debug.setLevel(player.id, 18);
  const gem = giveGem(player, "pitch_arrow", "pitch");
  hold(world, player, "hunters_bow", [gem]);
  const rat = quietRat(world);
  world.debug.place(player.id, rat.x - 80, rat.y);
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);

  const cast = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "pitch_arrow");
  assert.ok(cast);
  assert.equal(cast.casterId, player.id);
  assert.equal(cast.id, player.id);
  assert.equal(cast.splash, 30);
  assert.equal(cast.burnGround, 4);

  const shot = world.snapshotFor(player.id).projectiles.find((pr) => pr.gemId === "pitch_arrow");
  assert.ok(shot);
  assert.equal(shot.style, "bow");
  assert.equal(shot.ownerId, player.id);

  for (let i = 0; i < 24; i++) world.step(0.05);
  const events = world.consumeEvents();
  const boom = events.find((event) => event.kind === "explosion" && event.gemId === "pitch_arrow");
  assert.ok(boom, "the pitch splash should carry gemId");
  assert.equal(boom.casterId, player.id);
  assert.equal(boom.id, player.id);
  assert.equal(boom.radius, 30);
  assert.equal(boom.burnGround, 4);
  const burn = events.find((event) => event.kind === "burn" && event.gemId === "pitch_arrow");
  assert.ok(burn, "the burning ground should name the gem");
  assert.equal(burn.casterId, player.id);
  assert.equal(burn.radius, 30);
  assert.equal(burn.duration, 4);
  assert.equal(burn.burnGround, 4);
  assert.ok(Math.abs(burn.x - boom.x) < 1);
  assert.ok(Math.abs(burn.y - boom.y) < 1);
});

test("hoarfrost shot names the caster, the gem, and the hit", () => {
  const { world, player } = worldOf();
  world.debug.setLevel(player.id, 24);
  const gem = giveGem(player, "hoarfrost_shot", "frost");
  hold(world, player, "hunters_bow", [gem]);
  const rat = quietRat(world);
  world.debug.place(player.id, rat.x - 80, rat.y);
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);

  const cast = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "hoarfrost_shot");
  assert.ok(cast);
  assert.equal(cast.casterId, player.id);
  assert.equal(cast.id, player.id);

  const shot = world.snapshotFor(player.id).projectiles.find((pr) => pr.gemId === "hoarfrost_shot");
  assert.ok(shot);
  assert.equal(shot.style, "bow");
  assert.equal(shot.ownerId, player.id);

  for (let i = 0; i < 20; i++) world.step(0.05);
  const hit = world.consumeEvents().find((event) => event.kind === "hit" && event.gemId === "hoarfrost_shot");
  assert.ok(hit, "the frost hit should carry gemId");
  assert.equal(hit.casterId, player.id);
  assert.equal(hit.id, player.id);
  assert.equal(typeof hit.angle, "number");
});

test("rime ring names the caster, the gem, and the nova", () => {
  const { world, player } = worldOf();
  world.debug.setLevel(player.id, 4);
  const gem = giveGem(player, "rime_ring", "rime");
  hold(world, player, "ash_staff", [gem]);
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: player.x + 40, y: player.y }).ok, true);

  const events = world.consumeEvents();
  const cast = events.find((event) => event.kind === "skill" && event.gemId === "rime_ring");
  assert.ok(cast);
  assert.equal(cast.casterId, player.id);
  assert.equal(cast.id, player.id);
  assert.equal(cast.radius, 74);
  assert.ok(Math.abs(cast.x - player.x) < 1);
  assert.ok(Math.abs(cast.y - player.y) < 1);
  const boom = events.find((event) => event.kind === "explosion" && event.gemId === "rime_ring");
  assert.ok(boom, "the rime nova should carry gemId");
  assert.equal(boom.casterId, player.id);
  assert.equal(boom.id, player.id);
  assert.equal(boom.radius, 74);
});

test("wyrmgall arrow names the caster, the gem, and the hit", () => {
  const { world, player } = worldOf();
  world.debug.setLevel(player.id, 30);
  const gem = giveGem(player, "wyrmgall_arrow", "wyrm");
  hold(world, player, "hunters_bow", [gem]);
  const rat = quietRat(world);
  world.debug.place(player.id, rat.x - 80, rat.y);
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);

  const cast = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "wyrmgall_arrow");
  assert.ok(cast);
  assert.equal(cast.casterId, player.id);
  assert.equal(cast.id, player.id);

  const shot = world.snapshotFor(player.id).projectiles.find((pr) => pr.gemId === "wyrmgall_arrow");
  assert.ok(shot);
  assert.equal(shot.style, "bow");
  assert.equal(shot.ownerId, player.id);

  for (let i = 0; i < 20; i++) world.step(0.05);
  const hit = world.consumeEvents().find((event) => event.kind === "hit" && event.gemId === "wyrmgall_arrow");
  assert.ok(hit, "the venom hit should carry gemId");
  assert.equal(hit.casterId, player.id);
  assert.equal(hit.id, player.id);
  assert.equal(typeof hit.angle, "number");
});

test("ricochet shot names the bounce after the first hit", () => {
  const { world, player } = worldOf();
  world.debug.setLevel(player.id, 36);
  const gem = giveGem(player, "ricochet_shot", "bounce");
  hold(world, player, "hunters_bow", [gem]);
  const rats = world.debug.zone("graveyard").enemies().filter((enemy) => enemy.kind === "grave_rat" && !enemy.dead);
  assert.ok(rats.length >= 2, "two grave rats");
  const first = rats[0];
  const second = rats[1];
  first.speed = 0;
  first.attackCd = 30;
  second.speed = 0;
  second.attackCd = 30;
  world.debug.place(player.id, first.x - 80, first.y);
  second.x = first.x + 40;
  second.y = first.y;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: first.x, y: first.y }).ok, true);

  const cast = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "ricochet_shot" && event.x2 == null);
  assert.ok(cast);
  assert.equal(cast.casterId, player.id);

  const shot = world.snapshotFor(player.id).projectiles.find((pr) => pr.gemId === "ricochet_shot");
  assert.ok(shot);
  assert.equal(shot.style, "bow");
  assert.equal(shot.ownerId, player.id);

  let bounce = null;
  for (let i = 0; i < 30 && !bounce; i++) {
    world.step(0.05);
    bounce = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "ricochet_shot" && event.x2 != null);
  }
  assert.ok(bounce, "the bounce should name the next foe");
  assert.equal(bounce.casterId, player.id);
  assert.equal(bounce.fx, "chain");
});

test("falling star names the telegraph and the landing", () => {
  const { world, player } = worldOf();
  world.debug.setLevel(player.id, 16);
  const gem = giveGem(player, "falling_star", "star");
  hold(world, player, "ash_staff", [gem]);
  const rat = quietRat(world);
  world.debug.place(player.id, rat.x - 70, rat.y);
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);

  const events = world.consumeEvents();
  const cast = events.find((event) => event.kind === "skill" && event.gemId === "falling_star" && event.radius == null);
  const mark = events.find((event) => event.kind === "mark" && event.gemId === "falling_star");
  assert.ok(cast);
  assert.equal(cast.casterId, player.id);
  assert.equal(cast.id, player.id);
  assert.equal(cast.fx, "meteor");
  assert.equal(cast.delay, 1);
  assert.ok(cast.x2 != null);
  assert.ok(cast.y2 != null);
  assert.ok(mark);
  assert.equal(mark.radius, 52);
  assert.equal(mark.delay, 1);

  for (let i = 0; i < 22; i++) world.step(0.05);
  const land = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "falling_star" && event.radius === 52);
  assert.ok(land, "the meteor should name the gem when it lands");
  assert.equal(land.casterId, player.id);
  assert.equal(land.delay, 0);
});

test("veil step names the departure and the arrival", () => {
  const { world, player } = worldOf();
  world.debug.setLevel(player.id, 22);
  const gem = giveGem(player, "veil_step", "veil");
  hold(world, player, "ash_staff", [gem]);
  world.debug.place(player.id, player.x, player.y);
  const fromX = player.x;
  const fromY = player.y;
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: player.x + 80, y: player.y }).ok, true);

  const cast = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "veil_step");
  assert.ok(cast);
  assert.equal(cast.casterId, player.id);
  assert.equal(cast.id, player.id);
  assert.equal(cast.fx, "step");
  assert.equal(cast.radius, 36);
  assert.ok(Math.abs(cast.x2 - fromX) < 1);
  assert.ok(Math.abs(cast.y2 - fromY) < 1);
  assert.ok(Math.hypot(cast.x - fromX, cast.y - fromY) > 8);
});

test("scorching beam names the caster and each barrage tick", () => {
  const { world, player } = worldOf();
  world.debug.setLevel(player.id, 28);
  const gem = giveGem(player, "scorching_beam", "beam");
  hold(world, player, "ash_staff", [gem]);
  const rat = quietRat(world);
  world.debug.place(player.id, rat.x - 70, rat.y);
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);

  const opening = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "scorching_beam" && event.x2 == null);
  assert.ok(opening);
  assert.equal(opening.casterId, player.id);
  assert.equal(opening.id, player.id);
  assert.equal(opening.fx, "beam");

  let tick = null;
  for (let i = 0; i < 8 && !tick; i++) {
    world.step(0.05);
    tick = world.consumeEvents().find((event) => event.kind === "skill" && event.gemId === "scorching_beam" && event.x2 != null);
  }
  assert.ok(tick, "the beam tick should name the far end");
  assert.equal(tick.casterId, player.id);
  assert.equal(tick.fx, "beam");
});

test("storm chain names the caster and each jump", () => {
  const { world, player } = worldOf();
  world.debug.setLevel(player.id, 10);
  const gem = giveGem(player, "storm_chain", "storm");
  hold(world, player, "ash_staff", [gem]);
  const rat = quietRat(world);
  world.debug.place(player.id, rat.x - 70, rat.y);
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);

  const events = world.consumeEvents();
  const cast = events.find((event) => event.kind === "skill" && event.gemId === "storm_chain");
  assert.ok(cast);
  assert.equal(cast.casterId, player.id);
  assert.equal(cast.id, player.id);
  assert.equal(cast.fx, "chain");
  assert.ok(cast.x2 != null);
  assert.ok(cast.y2 != null);
});

test("a plain bow shot still omits gemId", () => {
  const { world, player } = worldOf();
  world.debug.equipItem(player.id, "hunters_bow");
  world.debug.resetCombat(player.id);
  world.consumeEvents();
  const rat = quietRat(world);
  world.debug.place(player.id, rat.x - 100, rat.y);
  for (const enemy of world.debug.zone("graveyard").enemies()) {
    if (Math.hypot(enemy.x - player.x, enemy.y - player.y) < 140) enemy.dead = true;
  }
  world.handleInput(player.id, { attack: true, aim: 0, focusId: null, moveTo: null, up: false, down: false, left: false, right: false });
  world.step(0.05);
  const shots = world.snapshotFor(player.id).projectiles.filter((pr) => pr.team === "player");
  assert.ok(shots.length >= 1);
  for (const pr of shots) assert.equal(pr.gemId, undefined);
});

test("a melee skill event names the caster and the gem", () => {
  const { world, player } = worldOf();
  const gem = giveGem(player, "heavy_cleave", "cleave");
  hold(world, player, "rusty_sword", [gem]);
  const rat = quietRat(world);
  world.debug.place(player.id, rat.x - 20, rat.y);
  world.consumeEvents();
  assert.equal(world.castSkill(player.id, { slot: 0, x: rat.x, y: rat.y }).ok, true);
  const skill = world.consumeEvents().find((event) => event.kind === "skill");
  assert.equal(skill.gemId, "heavy_cleave");
  assert.equal(skill.casterId, player.id);
});

test("the bow and bolt files are served", async () => {
  const server = await startServer({ port: 0, databaseUrl: "" });
  try {
    for (const urlPath of [
      "/models/skill_clips_bowspell.meshopt.glb",
      "/models/fx/fx_arrow.glb",
      "/models/fx/fx_basic_bolt.glb",
      "/models/fx/fx_skewer_shot.glb",
      "/models/fx/fx_arrow_rain.glb",
      "/models/fx/fx_emberburst.glb",
      "/models/fx/fx_pitch_arrow.glb",
      "/models/fx/fx_hoarfrost_shot.glb",
      "/models/fx/fx_rime_ring.glb",
      "/models/fx/fx_wyrmgall_arrow.glb",
      "/models/fx/fx_ricochet_shot.glb",
      "/models/fx/fx_storm_chain.glb",
      "/models/fx/fx_falling_star.glb",
      "/models/fx/fx_veil_step.glb",
      "/models/fx/fx_scorching_beam.glb",
    ]) {
      const redirect = await get(server.port, urlPath);
      assert.equal(redirect.status, 302, urlPath);
      const file = await get(server.port, redirect.headers.location);
      assert.equal(file.status, 200, redirect.headers.location);
      assert.ok(file.body.length > 1000, urlPath);
      assert.equal(file.body.subarray(0, 4).toString(), "glTF");
    }
  } finally {
    await server.close();
  }
});
