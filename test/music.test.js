import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "url";
import { loadDefs } from "../server/defs.js";
import { createWorld } from "../server/world.js";
import {
  BOSS_ENGAGE_IN,
  BOSS_ENGAGE_OUT,
  CROSSFADE_SEC,
  MUSIC_BUS_MAX,
  MUSIC_VOLUME_DEFAULT,
  bossFightLatched,
  clamp01,
  createMusic,
  envelopeValue,
  musicBusGain,
  musicUrl,
  preferredMusicExt,
  readMusicVolume,
  resolveMusicTrack,
  scheduleRamp,
} from "../client/music.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const act1 = JSON.parse(readFileSync(path.join(root, "data/zones/act1.json"), "utf8"));

function memory() {
  return { boss: false };
}

test("music crossfades for about two seconds and stays under the sound effects", () => {
  assert.ok(CROSSFADE_SEC >= 1.5 && CROSSFADE_SEC <= 2.5);
  assert.equal(MUSIC_VOLUME_DEFAULT, 0.5);
  assert.ok(musicBusGain(1, false) <= 0.08);
  assert.ok(musicBusGain(MUSIC_VOLUME_DEFAULT, false) < 0.05);
  assert.equal(musicBusGain(1, true), 0);
  assert.equal(musicBusGain(0, false), 0);
  assert.equal(clamp01(1.4), 1);
  assert.equal(clamp01(-0.2), 0);
  const storage = new Map();
  const box = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, String(value)),
  };
  assert.equal(readMusicVolume(box), MUSIC_VOLUME_DEFAULT);
  box.setItem("grimhaven-music-volume", "0.25");
  assert.equal(readMusicVolume(box), 0.25);
  box.setItem("grimhaven-music-volume", "nope");
  assert.equal(readMusicVolume(box), MUSIC_VOLUME_DEFAULT);
});

test("ogg is preferred when the browser can play vorbis", () => {
  assert.equal(preferredMusicExt((type) => (type.includes("vorbis") ? "probably" : "")), "ogg");
  assert.equal(preferredMusicExt(() => ""), "mp3");
  assert.equal(preferredMusicExt(null), "mp3");
  assert.equal(musicUrl("town", "ogg"), "/assets/music/town.ogg");
});

test("an equal-power crossfade meets in the middle without a hole or a jump", () => {
  const midIn = envelopeValue(0, 1, 0.5, "in");
  const midOut = envelopeValue(1, 0, 0.5, "out");
  assert.ok(Math.abs(midIn - Math.sin(Math.PI / 4)) < 1e-9);
  assert.ok(Math.abs(midOut - Math.cos(Math.PI / 4)) < 1e-9);
  assert.ok(Math.abs(midIn * midIn + midOut * midOut - 1) < 1e-9);
  assert.equal(envelopeValue(0, 1, 0, "in"), 0);
  assert.equal(envelopeValue(0, 1, 1, "in"), 1);
  assert.equal(envelopeValue(0.4, 0, 0, "out"), 0.4);
  assert.equal(envelopeValue(0.4, 0, 1,2, "out"), 0);

  const events = [];
  const param = {
    value: 1,
    cancelScheduledValues() { events.length = 0; },
    setValueAtTime(v, t) { events.push(["set", v, t]); },
    linearRampToValueAtTime(v, t) { events.push(["ramp", v, t]); },
  };
  scheduleRamp(param, 1, CROSSFADE_SEC, 10, "in", 0);
  assert.equal(events[0][0], "set");
  assert.equal(events[0][1], 0);
  assert.equal(events[0][2], 10);
  assert.equal(events.at(-1)[1], 1);
  assert.equal(events.at(-1)[2], 10 + CROSSFADE_SEC);
  for (let i = 1; i < events.length; i++) assert.ok(events[i][2] > events[i - 1][2]);
});

test("login, town, graveyard, and boss follow the screen and the fight", () => {
  const quiet = { menu: false, welcomed: true, x: 0, y: 0, focusId: null, bosses: [] };
  assert.equal(resolveMusicTrack({ ...quiet, menu: true, zoneId: "crypt", zoneKind: "dungeon" }, memory()), "login");
  assert.equal(resolveMusicTrack({ ...quiet, welcomed: false, zoneId: "grimhaven" }, memory()), "login");
  assert.equal(resolveMusicTrack({ ...quiet, zoneId: "grimhaven", zoneKind: "town" }, memory()), "town");
  assert.equal(resolveMusicTrack({ ...quiet, zoneId: "grimhaven", zoneKind: "" }, memory()), "town");

  for (const zone of act1.zones) {
    const track = resolveMusicTrack({ ...quiet, zoneId: zone.id, zoneKind: zone.kind }, memory());
    assert.equal(track, zone.kind === "town" ? "town" : "graveyard", zone.id);
  }

  const boss = { id: "b1", boss: 1, hp: 200, maxHp: 300, x: 100, y: 0, aggro: 0, windup: 0 };
  const near = { ...quiet, zoneId: "crypt", zoneKind: "dungeon", x: 100, y: 0, bosses: [boss] };
  assert.equal(resolveMusicTrack(near, memory()), "graveyard");

  boss.aggro = 1;
  const engaged = memory();
  assert.equal(resolveMusicTrack(near, engaged), "boss");
  assert.equal(engaged.boss, true);

  near.x = 100 + BOSS_ENGAGE_IN + 50;
  assert.equal(resolveMusicTrack(near, engaged), "boss");
  near.x = 100 + BOSS_ENGAGE_OUT + 40;
  assert.equal(resolveMusicTrack(near, engaged), "graveyard");
  assert.equal(engaged.boss, false);

  near.x = 100;
  boss.aggro = 0;
  boss.hp = 0;
  assert.equal(resolveMusicTrack(near, memory()), "graveyard");

  boss.hp = 300;
  boss.aggro = 0;
  near.focusId = "b1";
  near.x = 100 + 30;
  assert.equal(resolveMusicTrack(near, memory()), "boss");
  near.x = 100 + BOSS_ENGAGE_IN + 10;
  assert.equal(bossFightLatched([boss], near.x, 0, "b1", false), false);

  const townFight = memory();
  assert.equal(resolveMusicTrack({ ...near, x: 100, zoneId: "grimhaven", zoneKind: "town", bosses: [{ ...boss, aggro: 1, hp: 10 }] }, townFight), "town");
});

function fakeContext() {
  let now = 0;
  const gains = [];
  const sources = [];
  const ctx = {
    state: "running",
    get currentTime() { return now; },
    set currentTime(value) { now = value; },
    decodeAudioData(bytes) {
      return Promise.resolve({ duration: 8, byteLength: bytes.byteLength });
    },
    createGain() {
      const events = [];
      const gain = {
        value: 1,
        events,
        cancelScheduledValues() { events.length = 0; },
        setValueAtTime(v, t) { events.push(["set", v, t]); },
        linearRampToValueAtTime(v, t) { events.push(["ramp", v, t]); },
      };
      const node = { gain, connect() {}, disconnect() {} };
      gains.push(node);
      return node;
    },
    createBufferSource() {
      const source = {
        buffer: null,
        loop: false,
        starts: 0,
        connect() {},
        disconnect() {},
        start() { this.starts += 1; },
        stop() {},
      };
      sources.push(source);
      return source;
    },
  };
  return { ctx, gains, sources };
}

async function settle() {
  for (let i = 0; i < 6; i++) await new Promise((resolve) => setTimeout(resolve, 0));
}

test("tracks load one at a time and crossfade without restarting a loop", async () => {
  const requested = [];
  const pending = new Map();
  const { ctx, gains, sources } = fakeContext();
  const music = createMusic({
    fetchImpl(url) {
      requested.push(url);
      return new Promise((resolve) => {
        pending.set(url, () => resolve({
          ok: true,
          arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
        }));
      });
    },
  });
  music.setBus(musicBusGain(MUSIC_VOLUME_DEFAULT, false), 0);
  music.attach(ctx);
  music.cue("login");
  music.cue("town");
  assert.deepEqual(requested, ["/assets/music/login.mp3", "/assets/music/town.mp3"]);
  pending.get("/assets/music/login.mp3")();
  await settle();
  assert.equal(music.playing().active, null);
  pending.get("/assets/music/town.mp3")();
  await settle();
  assert.equal(music.playing().active, "town");
  assert.deepEqual(music.playing().fading, []);
  assert.equal(sources.length, 1);
  assert.equal(sources[0].loop, true);
  assert.equal(sources[0].starts, 1);
  const townGain = gains[gains.length - 1].gain;
  assert.equal(townGain.events[0][1], 0);
  assert.equal(townGain.events.at(-1)[1], 1);

  ctx.currentTime = 1;
  music.cue("graveyard");
  assert.equal(requested.includes("/assets/music/graveyard.mp3"), true);
  assert.equal(requested.includes("/assets/music/boss.mp3"), false);
  pending.get("/assets/music/graveyard.mp3")();
  await settle();
  assert.equal(music.playing().active, "graveyard");
  assert.deepEqual(music.playing().fading, ["town"]);
  const faded = gains[gains.length - 2].gain.events;
  assert.equal(faded[0][0], "set");
  assert.ok(faded[0][1] > 0.6 && faded[0][1] < 0.8);
  assert.equal(faded.at(-1)[1], 0);
  const townStarts = sources[0].starts;

  music.cue("town");
  await settle();
  assert.equal(music.playing().active, "town");
  assert.equal(sources[0].starts, townStarts);
  assert.equal(music.playing().fading.includes("graveyard"), true);
});

test("boss snapshots report aggro, and zone maps report their kind", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  assert.equal(world.mapPayload(player.id).kind, "town");
  world.debug.enter(player.id, "crypt");
  assert.equal(world.mapPayload(player.id).kind, "dungeon");
  const snap = world.snapshotFor(player.id);
  const warden = snap.enemies.find((enemy) => enemy.kind === "crypt_warden");
  assert.equal(warden.boss, 1);
  assert.equal(warden.aggro, 0);
  const other = snap.enemies.find((enemy) => !enemy.boss);
  assert.ok(other);
  assert.equal(other.aggro, undefined);
  world.debug.enter(player.id, "graveyard");
  assert.equal(world.mapPayload(player.id).kind, "outdoor");
});

test("the score is credited and the mute control keeps a music slider", () => {
  const credits = readFileSync(path.join(root, "CREDITS.md"), "utf8");
  assert.match(credits, /## Music/);
  assert.match(credits, /MuseScore_General SoundFont by S\. Christian Collins/);
  assert.match(credits, /FluidR3_GM by Frank Wen/);
  assert.match(credits, /VSCO 2 Community Edition by Versilian Studios/);
  for (const id of ["login", "town", "graveyard", "boss"]) {
    assert.match(credits, new RegExp(`client/assets/music/${id}\\.ogg`));
    assert.match(credits, new RegExp(`${id}\\.mp3`));
  }
  const hud = readFileSync(path.join(root, "client/hud.js"), "utf8");
  assert.match(hud, /id = "music-volume"/);
  assert.match(hud, /Music volume/);
  assert.match(hud, /Sound and music off/);
  const css = readFileSync(path.join(root, "client/hud.css"), "utf8");
  assert.match(css, /\.grim-music input\[type="range"\]/);
  const main = readFileSync(path.join(root, "client/main.js"), "utf8");
  assert.match(main, /resolveMusicTrack/);
  assert.match(main, /onMusicVolume/);
  assert.match(main, /audio\.toggle\(\)/);
});
