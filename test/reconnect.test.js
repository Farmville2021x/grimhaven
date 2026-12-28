import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { WebSocket } from "ws";
import {
  RECONNECT_DELAYS_MS,
  canResumeCharacter,
  reconnectDelayMs,
  reconnectWindowMs,
  resumeAuthPayload,
} from "../shared/reconnect.js";
import { startServer } from "../server/index.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(rel) {
  return readFileSync(path.join(root, rel), "utf8");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

function waitFor(bag, pred, from = 0, ms = 5000) {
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

const LOCAL_DB = process.env.DATABASE_URL || "postgresql://grimhaven:grimhaven@127.0.0.1:5432/grimhaven";

function startChild(port) {
  const child = spawn(process.execPath, ["server/index.js"], {
    cwd: root,
    env: { ...process.env, PORT: String(port), DATABASE_URL: LOCAL_DB },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  return child;
}

async function waitHealth(port, ms = 8000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/healthz`);
      if (res.ok) return;
    } catch {
      /* still waking */
    }
    await sleep(50);
  }
  throw new Error(`server on ${port} did not answer`);
}

async function stopChild(child, signal = "SIGTERM") {
  if (!child || child.exitCode != null) return;
  const exited = new Promise((resolve) => child.once("exit", resolve));
  child.kill(signal);
  await Promise.race([exited, sleep(4000)]);
  if (child.exitCode == null) child.kill("SIGKILL");
}

async function signInAndPlay(port, username) {
  const bag = await openSocket(port);
  bag.ws.send(JSON.stringify({ type: "register", username, password: "secret12" }));
  let roster = await waitFor(bag, (msg) => msg.type === "roster" || (msg.type === "auth" && msg.ok === false));
  if (roster.type !== "roster") {
    bag.ws.send(JSON.stringify({ type: "login", username, password: "secret12" }));
    roster = await waitFor(bag, (msg) => msg.type === "roster");
  }
  if (!roster.characters.length) {
    bag.ws.send(JSON.stringify({ type: "create", name: "Ada", classId: "knight" }));
    roster = await waitFor(bag, (msg) => msg.type === "roster" && msg.characters.length === 1);
  }
  const characterId = roster.characters[0].id;
  bag.ws.send(JSON.stringify({ type: "play", characterId }));
  const welcome = await waitFor(bag, (msg) => msg.type === "welcome");
  return { bag, characterId, welcome };
}

async function resumeCharacter(port, username, characterId) {
  const bag = await openSocket(port);
  const payload = resumeAuthPayload({ type: "login", username, password: "secret12" });
  bag.ws.send(JSON.stringify(payload));
  await waitFor(bag, (msg) => msg.type === "roster");
  bag.ws.send(JSON.stringify({ type: "play", characterId }));
  const welcome = await waitFor(bag, (msg) => msg.type === "welcome");
  const state = await waitFor(bag, (msg) => msg.type === "state" && msg.you);
  return { bag, welcome, state };
}

async function reconnectLoop(port, username, characterId, { until, delays = RECONNECT_DELAYS_MS } = {}) {
  const started = Date.now();
  let attempt = 0;
  let lastError = null;
  while (Date.now() - started < until) {
    try {
      return await resumeCharacter(port, username, characterId);
    } catch (err) {
      lastError = err;
      const delay = delays[Math.min(attempt, delays.length - 1)] ?? 200;
      attempt += 1;
      await sleep(delay);
    }
  }
  throw lastError || new Error("reconnect window ended");
}

test("reconnect waits cover a 20 to 30 second cold start, then stop", () => {
  assert.ok(reconnectWindowMs() >= 30000, `window ${reconnectWindowMs()}`);
  assert.equal(reconnectDelayMs(0), 400);
  assert.equal(reconnectDelayMs(RECONNECT_DELAYS_MS.length), null);
  assert.equal(reconnectDelayMs(99), null);
  assert.equal(canResumeCharacter({ welcomed: true, characterId: 4, guest: false }), true);
  assert.equal(canResumeCharacter({ welcomed: true, characterId: 4, guest: true }), false);
  assert.deepEqual(resumeAuthPayload({ type: "register", username: "ada", password: "secret12" }), {
    type: "login",
    username: "ada",
    password: "secret12",
  });
});

test("browser and Godot clients show a waking state, retry, and keep the password off disk", () => {
  const main = read("client/main.js");
  const login = read("client/login.js");
  const html = read("client/index.html");
  const net = read("godot/scripts/network.gd");
  const world = read("godot/scripts/world.gd");
  const gLogin = read("godot/scripts/login.gd");
  const book = read("godot/scripts/character_select.gd");

  assert.match(html, /The server is waking up/);
  assert.match(html, /Stay on this page/);
  assert.match(html, /id="disconnect-retry"/);
  assert.match(main, /scheduleReconnect/);
  assert.match(main, /resumeAuthPayload/);
  assert.match(main, /canResumeCharacter/);
  assert.match(main, /quietArrival/);
  assert.match(main, /Stay on the town reconnect overlay/);
  assert.match(login, /state\.characterId = characterId/);
  assert.match(login, /roster\.showError\(""\)/);
  assert.match(login, /grim-roster-retry/);
  assert.match(login, /showRetry/);
  assert.match(login, /roster\.showRetry\(true\)/);
  assert.doesNotMatch(login, /localStorage\.setItem\("grimhaven-pass/);
  assert.doesNotMatch(main, /localStorage\.setItem\([^)]*password/);

  assert.match(net, /WAKE_COPY/);
  assert.match(net, /RETRY_COPY/);
  assert.match(net, /Stay on this page/);
  assert.match(net, /Your account is still signed in on this page/);
  assert.match(net, /HANDSHAKE_TIMEOUT/);
  assert.match(net, /Time\.get_ticks_msec/);
  assert.match(net, /func retry_now/);
  assert.match(net, /remember_auth/);
  assert.match(net, /resume_world/);
  assert.doesNotMatch(net, /set_setting\("session", "password"/);
  assert.match(world, /Retry/);
  assert.match(gLogin, /remember_auth/);
  assert.match(gLogin, /WakeRetry/);
  assert.match(book, /remember_character/);
  assert.match(book, /reconnecting/);
  assert.match(book, /_status\.text = ""/);
});

test("a dropped player reconnects to the same character after the server returns", { timeout: 25000 }, async () => {
  const port = 3461;
  const user = `drop${Date.now().toString().slice(-8)}`;
  let child = startChild(port);
  let resumed;
  try {
    await waitHealth(port);
    const entered = await signInAndPlay(port, user);
    entered.bag.ws.send(JSON.stringify({
      type: "input", down: true, up: false, left: false, right: false, aim: 1.2, attack: false,
    }));
    await waitFor(entered.bag, (msg) => msg.type === "state" && msg.you);
    const closed = new Promise((resolve) => entered.bag.ws.on("close", (code) => resolve(code)));
    await stopChild(child, "SIGTERM");
    const code = await closed;
    assert.equal(code, 1006);

    child = startChild(port);
    await waitHealth(port);
    resumed = await reconnectLoop(port, user, entered.characterId, { until: 8000 });
    assert.equal(resumed.welcome.classId, "knight");
    assert.equal(resumed.state.you.name, "Ada");
  } finally {
    resumed?.bag.ws.terminate();
    await stopChild(child, "SIGTERM");
  }
});

test("reconnect keeps trying through a slow restart of about 20 seconds", { timeout: 50000 }, async () => {
  const port = 3462;
  const user = `slow${Date.now().toString().slice(-8)}`;
  let child = startChild(port);
  let resumed;
  try {
    await waitHealth(port);
    const entered = await signInAndPlay(port, user);
    const closed = new Promise((resolve) => entered.bag.ws.on("close", () => resolve()));
    await stopChild(child, "SIGTERM");
    await closed;

    const pending = reconnectLoop(port, user, entered.characterId, { until: 35000 });
    await sleep(20000);
    child = startChild(port);
    await waitHealth(port);
    resumed = await pending;
    assert.equal(resumed.state.you.name, "Ada");
    assert.equal(resumed.welcome.map.id, "grimhaven");
  } finally {
    resumed?.bag.ws.terminate();
    await stopChild(child, "SIGTERM");
  }
});

test("reconnect stops after the wait budget and leaves Retry available", { timeout: 15000 }, async () => {
  const port = 3463;
  const user = `gone${Date.now().toString().slice(-8)}`;
  const child = startChild(port);
  try {
    await waitHealth(port);
    const entered = await signInAndPlay(port, user);
    await stopChild(child, "SIGTERM");
    const short = [50, 50, 50];
    let failed = false;
    try {
      await reconnectLoop(port, user, entered.characterId, { until: 400, delays: short });
    } catch {
      failed = true;
    }
    assert.equal(failed, true);
    assert.equal(reconnectDelayMs(RECONNECT_DELAYS_MS.length), null);
    assert.match(read("client/main.js"), /showDisconnect\(\{ exhausted: true \}\)/);
    assert.match(read("godot/scripts/network.gd"), /connection_changed\.emit\("retry"/);
  } finally {
    await stopChild(child, "SIGTERM");
  }
});

test("closing the server saves position, experience, gold, and the pack", { timeout: 15000 }, async () => {
  const server = await startServer({ port: 0 });
  try {
    const entered = await signInAndPlay(portOf(server), "saveada");
    const id = entered.welcome.id;
    server.world.debug.give(id, "gold", 17);
    server.world.debug.enter(id, "graveyard");
    const before = server.world.snapshotFor(id);
    assert.equal(before.zoneId, "graveyard");
    await server.close();
    const accounts = server.accounts;
    const listed = await accounts.listCharacters((await accounts.login("saveada", "secret12")).accountId);
    const saved = listed.find((character) => character.id === entered.characterId);
    assert.equal(saved.zoneId, "graveyard");
    assert.equal(Number.isFinite(saved.x), true);
    assert.equal(Number.isFinite(saved.y), true);
    const gold = (saved.inventory?.grid || saved.inventory || []).find((item) => (item.itemId || item.baseId) === "gold");
    assert.ok(gold && gold.qty >= 17, `gold saved: ${JSON.stringify(gold)}`);
  } catch (err) {
    try { await server.close(); } catch { /* already closed */ }
    throw err;
  }
});

function portOf(server) {
  return server.port;
}

test("SIGTERM asks the process to save and exit", () => {
  const src = read("server/index.js");
  assert.match(src, /process\.once\("SIGTERM", stop\)/);
  assert.match(src, /srv\.close\(\)/);
  assert.match(src, /saveAccount/);
});

test("a hard kill can lose walking that never reached the 15 second save", () => {
  const world = read("server/world.js");
  const index = read("server/index.js");
  assert.match(world, /if \(p\.moving\) \{\s*p\.lastMove = clock;\s*p\.stillSince = null;\s*touch\(p\);/s);
  assert.match(index, /setInterval\(\(\) => \{/);
  assert.match(index, /15000/);
});
