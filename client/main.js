// What the browser does: draw the world, listen to keys, and tell the server.
// The server (server/world.js) decides movement results, hits, and loot.

import { PLAYER_RADIUS, PLAYER_SPEED, attackStopRange } from "/shared/balance.js";
import { RARITY_COLORS, STYLE_HINTS, STYLE_LABELS, STYLE_ORDER } from "/shared/codex.js";
import { isSafePosition, moveToward, tryMove } from "/shared/move.js";
import { createAudio } from "./audio.js";
import { bootProgression } from "./login.js";
import { buildGround, drawTitle, drawWorld } from "./render.js";

const canvas = document.getElementById("view");
const ctx = canvas.getContext("2d");
const audio = createAudio();

const ui = {
  login: document.getElementById("login"),
  loginForm: document.getElementById("login-form"),
  name: document.getElementById("name"),
  hud: document.getElementById("hud"),
  who: document.getElementById("who"),
  hpFill: document.getElementById("hp-fill"),
  hpText: document.getElementById("hp-text"),
  xpFill: document.getElementById("xp-fill"),
  xpText: document.getElementById("xp-text"),
  safeTag: document.getElementById("safe-tag"),
  bossbar: document.getElementById("bossbar"),
  bossName: document.getElementById("boss-name"),
  bossFill: document.getElementById("boss-fill"),
  bossBlurb: document.getElementById("boss-blurb"),
  banner: document.getElementById("banner"),
  log: document.getElementById("log"),
  chatForm: document.getElementById("chat-form"),
  chatInput: document.getElementById("chat-input"),
  hotbar: document.getElementById("hotbar"),
  styleLine: document.getElementById("style-line"),
  bag: document.getElementById("bag"),
  bagGrid: document.getElementById("bag-grid"),
  bagDetail: document.getElementById("bag-detail"),
  help: document.getElementById("help"),
  death: document.getElementById("death"),
  deathCount: document.getElementById("death-count"),
  disconnect: document.getElementById("disconnect"),
  mute: document.getElementById("btn-mute"),
};

const state = {
  ws: null,
  selfId: null,
  map: null,
  ground: null,
  itemsById: {},
  enemyDefs: {},
  you: null,
  players: new Map(),
  enemies: new Map(),
  minions: new Map(),
  projectiles: [],
  drops: [],
  particles: [],
  hazards: [],
  keys: {},
  aim: Math.PI / 2,
  mouse: { x: 0, y: 0 },
  attackHeld: false,
  focusId: null,
  moveTo: null,
  interactEdge: false,
  pickupEdge: null,
  ghost: { x: 0, y: 0, ready: false },
  camera: { x: 0, y: 0 },
  localAnim: 0,
  soundAt: 0,
  showMinimap: true,
  showBag: false,
  bagSig: "",
  dpr: 1,
  viewW: 800,
  viewH: 600,
  welcomed: false,
  bannerUntil: 0,
};

ui.name.value = localStorage.getItem("grimhaven-name") || "";

// Accounts, class choice, and the passive tree live in their own files.
let onNet = () => {};

function resize() {
  state.dpr = Math.min(2, window.devicePixelRatio || 1);
  state.viewW = window.innerWidth;
  state.viewH = window.innerHeight;
  canvas.width = Math.floor(state.viewW * state.dpr);
  canvas.height = Math.floor(state.viewH * state.dpr);
}
window.addEventListener("resize", resize);
resize();

function isTyping() {
  const el = document.activeElement;
  return !!(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA"));
}

function worldFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((ev.clientX - rect.left) / rect.width) * state.viewW + state.camera.x,
    y: ((ev.clientY - rect.top) / rect.height) * state.viewH + state.camera.y,
  };
}

function pickEnemy(w) {
  let best = null;
  let bestD = 28;
  for (const e of state.enemies.values()) {
    const d = Math.hypot((e.rx ?? e.x) - w.x, (e.ry ?? e.y) - w.y);
    const reach = Math.max(18, (e.radius || 12) + 10);
    if (d < Math.max(bestD, reach) && d < reach + 8) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

function pickDrop(w) {
  let best = null;
  let bestD = 22;
  for (const drop of state.drops) {
    const d = Math.hypot(drop.x - w.x, drop.y - w.y);
    if (d < bestD) {
      best = drop;
      bestD = d;
    }
  }
  return best;
}

function pickNpc(w) {
  if (!state.map) return null;
  for (const npc of state.map.npcs) {
    if (Math.hypot(npc.x - w.x, npc.y - w.y) < 22) return npc;
  }
  return null;
}

function nearestDrop(maxDist) {
  if (!state.ghost.ready) return null;
  let best = null;
  let bestD = maxDist;
  for (const drop of state.drops) {
    const dist = Math.hypot(drop.x - state.ghost.x, drop.y - state.ghost.y);
    if (dist < bestD) {
      best = drop;
      bestD = dist;
    }
  }
  return best;
}

function wasdDown() {
  const k = state.keys;
  return !!(k.w || k.a || k.s || k.d || k.arrowup || k.arrowdown || k.arrowleft || k.arrowright);
}

function whoosh() {
  const now = performance.now();
  if (now - state.soundAt < 90) return;
  state.soundAt = now;
  audio.swing();
  state.localAnim = 0.12;
}

window.addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && !isTyping() && state.welcomed) {
    ev.preventDefault();
    ui.chatInput.focus();
    return;
  }
  if (ev.key === "Escape") {
    state.focusId = null;
    state.moveTo = null;
    ui.bag.classList.add("hidden");
    ui.help.classList.add("hidden");
    state.showBag = false;
    ui.chatInput.blur();
    return;
  }
  if (isTyping()) return;
  const key = ev.key.toLowerCase();
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
    state.keys[key] = true;
    state.focusId = null;
    state.moveTo = null;
    ev.preventDefault();
  }
  if (ev.code === "Space") {
    state.attackHeld = true;
    if (state.welcomed && state.you && !state.you.dead) whoosh();
    ev.preventDefault();
  }
  if (key === "e") {
    const drop = nearestDrop(220);
    state.pickupEdge = drop ? drop.id : "nearest";
    if (drop && Math.hypot(drop.x - state.ghost.x, drop.y - state.ghost.y) > 36) {
      state.moveTo = { x: drop.x, y: drop.y };
      state.focusId = null;
    }
  }
  if (key === "f" && state.map && state.ghost.ready) {
    state.interactEdge = true;
    let npc = null;
    let best = Infinity;
    for (const candidate of state.map.npcs) {
      const dist = Math.hypot(candidate.x - state.ghost.x, candidate.y - state.ghost.y);
      if (dist < best) {
        npc = candidate;
        best = dist;
      }
    }
    if (npc && best > 48) {
      state.moveTo = { x: npc.x, y: npc.y };
      state.focusId = null;
    }
  }
  if (key === "i") toggleBag();
  if (key === "m") state.showMinimap = !state.showMinimap;
  if (key === "h") ui.help.classList.toggle("hidden");
  if (key >= "1" && key <= "5") equipHotbar(Number(key) - 1);
});

window.addEventListener("keyup", (ev) => {
  const key = ev.key.toLowerCase();
  state.keys[key] = false;
  if (ev.code === "Space") state.attackHeld = false;
});

canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());
canvas.addEventListener("mousemove", (ev) => {
  state.mouse = worldFromEvent(ev);
  if (state.ghost.ready) state.aim = Math.atan2(state.mouse.y - state.ghost.y, state.mouse.x - state.ghost.x);
});
canvas.addEventListener("mousedown", (ev) => {
  if (!state.welcomed || (state.you && state.you.dead)) return;
  const w = worldFromEvent(ev);
  if (ev.button === 2) {
    state.attackHeld = true;
    state.focusId = null;
    whoosh();
    sendInput();
    return;
  }
  if (ev.button !== 0) return;
  const drop = pickDrop(w);
  if (drop) {
    state.pickupEdge = drop.id;
    state.focusId = null;
    if (Math.hypot(drop.x - state.ghost.x, drop.y - state.ghost.y) > 40) state.moveTo = { x: drop.x, y: drop.y };
    sendInput();
    return;
  }
  const npc = pickNpc(w);
  if (npc) {
    state.interactEdge = true;
    state.focusId = null;
    state.moveTo = { x: npc.x, y: npc.y };
    sendInput();
    return;
  }
  const enemy = pickEnemy(w);
  if (enemy) {
    state.focusId = enemy.id;
    state.moveTo = null;
    whoosh();
    sendInput();
    return;
  }
  state.moveTo = w;
  state.focusId = null;
  sendInput();
});
window.addEventListener("mouseup", (ev) => {
  if (ev.button === 2) state.attackHeld = false;
});

ui.loginForm.addEventListener("submit", (ev) => {
  ev.preventDefault();
  audio.unlock();
  const name = ui.name.value.trim().slice(0, 16) || "Wanderer";
  localStorage.setItem("grimhaven-name", name);
  connect(name);
});

ui.chatForm.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const text = ui.chatInput.value.trim();
  ui.chatInput.value = "";
  if (text && state.ws && state.ws.readyState === 1) {
    state.ws.send(JSON.stringify({ type: "chat", text }));
  }
  ui.chatInput.blur();
});

document.getElementById("btn-bag").addEventListener("click", toggleBag);
document.getElementById("bag-close").addEventListener("click", toggleBag);
document.getElementById("btn-help").addEventListener("click", () => ui.help.classList.toggle("hidden"));
document.getElementById("help-close").addEventListener("click", () => ui.help.classList.add("hidden"));
document.getElementById("respawn-btn").addEventListener("click", () => {
  if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify({ type: "respawn" }));
});
ui.mute.addEventListener("click", () => {
  const muted = audio.toggle();
  ui.mute.textContent = muted ? "Sound off" : "Sound on";
});

function toggleBag() {
  state.showBag = !state.showBag;
  ui.bag.classList.toggle("hidden", !state.showBag);
  if (state.showBag) renderBag(true);
}

function connect(payload) {
  const msg = typeof payload === "string" ? { type: "join", name: payload } : payload;
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${proto}://${location.host}`);
  state.ws = ws;
  const early = [];
  ws.addEventListener("open", () => {
    ws.send(JSON.stringify(msg));
  });
  ws.addEventListener("message", (ev) => {
    const incoming = JSON.parse(ev.data);
    if (!state.welcomed && incoming.type !== "welcome" && incoming.type !== "full" && incoming.type !== "auth" && incoming.type !== "treeResult") {
      early.push(incoming);
      return;
    }
    onMessage(incoming);
    if (incoming.type === "welcome") {
      for (const queued of early) onMessage(queued);
      early.length = 0;
    }
  });
  ws.addEventListener("close", () => {
    if (state.welcomed) ui.disconnect.classList.remove("hidden");
  });
}

function onMessage(msg) {
  onNet(msg);
  if (msg.type === "full") {
    addChat("The town is full (20 adventurers). Try again in a little while.", "sys");
    return;
  }
  if (msg.type === "welcome") {
    state.selfId = msg.id;
    state.map = msg.map;
    state.ground = buildGround(msg.map);
    state.itemsById = Object.fromEntries(msg.items.map((item) => [item.id, item]));
    state.enemyDefs = Object.fromEntries(msg.enemies.map((enemy) => [enemy.id, enemy]));
    state.welcomed = true;
    ui.login.classList.add("hidden");
    ui.hud.classList.remove("hidden");
    ui.name.blur();
    canvas.focus();
    buildHotbar();
    addChat("You step onto the stone. Bram is in the square — press F beside him.", "sys");
    return;
  }
  if (msg.type === "state") applyState(msg);
  if (msg.type === "events") {
    for (const event of msg.events) applyEvent(event);
  }
}

function applyState(msg) {
  state.you = msg.you;
  if (!state.ghost.ready) {
    state.ghost.x = msg.you.x;
    state.ghost.y = msg.you.y;
    state.ghost.ready = true;
    state.camera.x = msg.you.x - state.viewW / 2;
    state.camera.y = msg.you.y - state.viewH / 2;
  }

  const seenPlayers = new Set();
  for (const p of msg.players) {
    seenPlayers.add(p.id);
    const prev = state.players.get(p.id);
    const ent = prev || { rx: p.x, ry: p.y, anim: 0, swinging: false };
    if (p.swing > 0.01 && !ent.swinging) {
      if (p.id === state.selfId) {
        if (state.localAnim <= 0) {
          state.localAnim = 0.12;
          whoosh();
        }
      } else ent.anim = 0.12;
    }
    ent.swinging = p.swing > 0.01;
    if (prev && p.hp < prev.hp) ent.flash = 0.12;
    Object.assign(ent, p);
    if (!prev) {
      ent.rx = p.x;
      ent.ry = p.y;
    }
    state.players.set(p.id, ent);
  }
  for (const id of [...state.players.keys()]) if (!seenPlayers.has(id)) state.players.delete(id);

  const seenEnemies = new Set();
  for (const e of msg.enemies) {
    seenEnemies.add(e.id);
    const prev = state.enemies.get(e.id);
    const ent = prev || { rx: e.x, ry: e.y, flash: 0 };
    if (prev && e.hp < prev.hp) ent.flash = 0.12;
    Object.assign(ent, e);
    if (!prev) {
      ent.rx = e.x;
      ent.ry = e.y;
    }
    state.enemies.set(e.id, ent);
  }
  for (const id of [...state.enemies.keys()]) if (!seenEnemies.has(id)) state.enemies.delete(id);
  if (state.focusId && !state.enemies.has(state.focusId)) state.focusId = null;

  const seenMinions = new Set();
  for (const m of msg.minions) {
    seenMinions.add(m.id);
    const prev = state.minions.get(m.id);
    const ent = prev || { rx: m.x, ry: m.y };
    Object.assign(ent, m);
    if (!prev) {
      ent.rx = m.x;
      ent.ry = m.y;
    }
    state.minions.set(m.id, ent);
  }
  for (const id of [...state.minions.keys()]) if (!seenMinions.has(id)) state.minions.delete(id);

  const now = performance.now();
  state.projectiles = msg.projectiles.map((pr) => ({ ...pr, at: now }));
  state.drops = msg.drops;
  state.hazards = msg.hazards || [];
  updateHud();
}

function applyEvent(event) {
  if (event.kind === "chat") addChat(event.system ? event.text : event.text, event.system ? "sys" : "say", event.name);
  if (event.kind === "announce") {
    addChat(event.text, "rare");
    showBanner(event.text);
    audio.rare();
    burst(event.x, event.y, "#ffb020", 18);
  }
  if (event.kind === "level") {
    burst(event.x, event.y, "#ffd060", 16);
    if (event.id === state.selfId) audio.level();
  }
  if (event.kind === "dmg" || event.kind === "hurt") {
    state.particles.push({
      kind: "text",
      x: event.x + (Math.random() * 10 - 5),
      y: event.y,
      text: String(event.amount),
      color: event.kind === "hurt" ? "#ff8080" : "#f4f0e4",
      life: 0.7,
      max: 0.7,
      vy: -36,
    });
    if (event.kind === "hurt" && event.id === state.selfId) {
      state.shake = 0.18;
      audio.hurt();
    } else if (event.kind === "dmg") audio.hit();
  }
  if (event.kind === "explosion") {
    state.particles.push({
      kind: "ring",
      x: event.x,
      y: event.y,
      radius: 8,
      grow: event.radius || 40,
      life: 0.35,
      max: 0.35,
      color: "rgba(190, 160, 255, 0.9)",
    });
    burst(event.x, event.y, "#d8c8ff", 12);
    audio.magic();
  }
  if (event.kind === "mark") {
    state.particles.push({
      kind: "ring",
      x: event.x,
      y: event.y,
      radius: 8,
      grow: event.radius || 40,
      life: 0.45,
      max: 0.45,
      color: event.color || "rgba(224, 192, 96, 0.9)",
    });
  }
  if (event.kind === "slam") {
    state.particles.push({
      kind: "ring",
      x: event.x,
      y: event.y,
      radius: 10,
      grow: event.radius || 70,
      life: 0.4,
      max: 0.4,
      color: "rgba(230, 70, 50, 0.9)",
    });
    if (state.ghost.ready && Math.hypot(event.x - state.ghost.x, event.y - state.ghost.y) < (event.radius || 80) + 30) {
      state.shake = 0.28;
    }
  }
  if (event.kind === "summon") burst(event.x, event.y, "#9dffb8", 10);
  if (event.kind === "pickup" && event.id === state.selfId) audio.pickup();
  if (event.kind === "death" && event.foe && event.foe !== "player") burst(event.x, event.y, "#c8c2b4", 8);
}

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 20 + Math.random() * 50;
    state.particles.push({
      kind: "bit",
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.4 + Math.random() * 0.3,
      max: 0.6,
      color,
      size: 2,
    });
  }
}

function addChat(text, kind, name) {
  const line = document.createElement("div");
  if (kind === "say") {
    const who = document.createElement("span");
    who.className = "name";
    who.textContent = `${name}: `;
    line.appendChild(who);
    line.appendChild(document.createTextNode(text));
  } else {
    line.className = kind === "rare" ? "rare" : "sys";
    line.textContent = text;
  }
  ui.log.appendChild(line);
  while (ui.log.children.length > 80) ui.log.removeChild(ui.log.firstChild);
  ui.log.scrollTop = ui.log.scrollHeight;
}

let bannerTimer = 0;
function showBanner(text) {
  ui.banner.textContent = text;
  ui.banner.classList.add("show");
  state.bannerUntil = performance.now() + 5200;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => ui.banner.classList.remove("show"), 5200);
}

function sendInput() {
  if (!state.ws || state.ws.readyState !== 1 || !state.welcomed) return;
  const typing = isTyping();
  const dead = !!(state.you && state.you.dead);
  const packet = {
    type: "input",
    up: !typing && !dead && !!(state.keys.w || state.keys.arrowup),
    down: !typing && !dead && !!(state.keys.s || state.keys.arrowdown),
    left: !typing && !dead && !!(state.keys.a || state.keys.arrowleft),
    right: !typing && !dead && !!(state.keys.d || state.keys.arrowright),
    aim: state.aim,
    attack: !typing && !dead && state.attackHeld,
    focusId: dead ? null : state.focusId,
    moveTo: dead || wasdDown() ? null : state.moveTo,
    interact: state.interactEdge,
    pickupId: state.pickupEdge,
  };
  state.interactEdge = false;
  state.pickupEdge = null;
  state.ws.send(JSON.stringify(packet));
}
setInterval(sendInput, 1000 / 30);

function hotbarSlots() {
  const inv = state.you?.inventory || [];
  return STYLE_ORDER.map((style) => {
    const match = (slot) => state.itemsById[slot.itemId]?.style === style;
    return inv.find((slot) => slot.uid === state.you?.equippedUid && match(slot)) || inv.find(match) || null;
  });
}

function buildHotbar() {
  ui.hotbar.innerHTML = "";
  STYLE_ORDER.forEach((style, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "slot";
    btn.dataset.index = String(index);
    const key = document.createElement("span");
    key.className = "key";
    key.textContent = String(index + 1);
    const mark = document.createElement("span");
    mark.className = "mark";
    const nm = document.createElement("span");
    nm.className = "nm";
    const cd = document.createElement("span");
    cd.className = "cd";
    btn.append(key, mark, nm, cd);
    btn.addEventListener("click", () => equipHotbar(index));
    ui.hotbar.appendChild(btn);
  });
}

function equipHotbar(index) {
  const slot = hotbarSlots()[index];
  if (!slot || !state.ws || state.ws.readyState !== 1) return;
  state.ws.send(JSON.stringify({ type: "equip", uid: slot.uid }));
}

function updateHud() {
  const you = state.you;
  if (!you) return;
  const weapon = state.itemsById[you.weaponId];
  const rank = you.classId ? you.classId.charAt(0).toUpperCase() + you.classId.slice(1) : "";
  ui.who.textContent = rank ? `${you.name}  ·  ${rank}  ·  level ${you.level}` : `${you.name}  ·  level ${you.level}`;
  const hpRatio = you.maxHp ? you.hp / you.maxHp : 0;
  ui.hpFill.style.width = `${Math.max(0, hpRatio) * 100}%`;
  ui.hpText.textContent = `${Math.max(0, you.hp)} / ${you.maxHp}`;
  const xpRatio = you.xpNext ? you.xp / you.xpNext : 0;
  ui.xpFill.style.width = `${Math.max(0, Math.min(1, xpRatio)) * 100}%`;
  ui.xpText.textContent = `XP ${you.xp} / ${you.xpNext}`;
  const safe = state.map && isSafePosition(state.map, state.ghost.ready ? state.ghost.x : you.x, state.ghost.ready ? state.ghost.y : you.y);
  ui.safeTag.classList.toggle("hidden", !safe);
  const build = document.getElementById("build-line") || document.getElementById("stats")?.appendChild(Object.assign(document.createElement("div"), { id: "build-line" }));
  if (build) build.textContent = buildCounters(you);
  ui.styleLine.textContent = weapon
    ? `${STYLE_LABELS[weapon.style] || weapon.style}: ${weapon.name} — ${weapon.description || ""}`
    : "";

  const slots = hotbarSlots();
  [...ui.hotbar.children].forEach((btn, index) => {
    const slot = slots[index];
    const style = STYLE_ORDER[index];
    const mark = btn.querySelector(".mark");
    const nm = btn.querySelector(".nm");
    const cd = btn.querySelector(".cd");
    btn.classList.toggle("empty", !slot);
    btn.classList.toggle("on", !!(slot && slot.uid === you.equippedUid));
    const item = slot ? state.itemsById[slot.itemId] : null;
    mark.textContent = style === "sword" ? "I" : style === "dual" ? "II" : style === "bow" ? "↑" : style === "magic" ? "✶" : "☠";
    mark.style.color = item ? RARITY_COLORS[item.rarity] : "#6a6258";
    nm.textContent = item ? item.name : STYLE_LABELS[style];
    btn.style.borderColor = item ? RARITY_COLORS[item.rarity] : "#4a3e30";
    let ratio = 0;
    if (slot && slot.uid === you.equippedUid && weapon) {
      if (weapon.style === "necro" && you.summonCooldown) ratio = you.summonCd / you.summonCooldown;
      else if (you.cooldown) ratio = you.attackCd / you.cooldown;
    }
    cd.style.height = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
  });

  ui.death.classList.toggle("hidden", !you.dead);
  if (you.dead) ui.deathCount.textContent = `Back in town in ${Math.max(0, Math.ceil(you.respawnIn))}…`;

  const boss = nearestBoss();
  ui.bossbar.classList.toggle("hidden", !boss);
  if (boss) {
    const def = state.enemyDefs[boss.kind];
    ui.bossName.textContent = def?.name || "Crypt Warden";
    ui.bossFill.style.width = `${(boss.hp / boss.maxHp) * 100}%`;
    ui.bossBlurb.textContent = def?.blurb || "";
  }

  if (state.showBag) renderBag(false);
}

function buildCounters(you) {
  const parts = [];
  if (you.soulsMax) parts.push(`Souls ${you.souls || 0}/${you.soulsMax}`);
  if (you.momentumOn) parts.push(`Momentum +${Math.round((you.momentum || 0) * 100)}%`);
  if (you.painOn && you.painStored) parts.push(`Pain stored ${you.painStored}`);
  if (you.frenzyMax && you.frenzy) parts.push(`Frenzy ${you.frenzy}/${you.frenzyMax}`);
  const foe = state.focusId ? state.enemies.get(state.focusId) : null;
  if (foe && foe.wither) parts.push(`Wither ${foe.wither}/${foe.witherMax || 10}`);
  return parts.join("  ·  ");
}

function nearestBoss() {
  let best = null;
  let bestD = 640;
  const x = state.ghost.ready ? state.ghost.x : state.you?.x || 0;
  const y = state.ghost.ready ? state.ghost.y : state.you?.y || 0;
  for (const e of state.enemies.values()) {
    if (!e.boss) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < bestD) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

function renderBag(force) {
  const sig = JSON.stringify(state.you?.inventory || []) + (state.you?.equippedUid || "");
  if (!force && sig === state.bagSig) return;
  state.bagSig = sig;
  ui.bagGrid.innerHTML = "";
  const slots = state.you?.inventory || [];
  for (let i = 0; i < 24; i++) {
    const slot = slots[i];
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "cell";
    if (!slot) {
      ui.bagGrid.appendChild(cell);
      continue;
    }
    const item = state.itemsById[slot.itemId];
    cell.style.borderColor = item ? RARITY_COLORS[item.rarity] : "#3a322a";
    if (slot.uid === state.you.equippedUid) cell.classList.add("on");
    const qn = document.createElement("div");
    qn.className = "qn";
    qn.textContent = item ? item.name : slot.itemId;
    cell.appendChild(qn);
    if (slot.qty > 1) {
      const qt = document.createElement("div");
      qt.className = "qt";
      qt.textContent = `×${slot.qty}`;
      cell.appendChild(qt);
    }
    cell.addEventListener("mouseenter", () => {
      if (!item) return;
      const style = item.style ? `${STYLE_LABELS[item.style]}. ${STYLE_HINTS[item.style]}` : "Tucked in the pack.";
      ui.bagDetail.textContent = `${item.name} (${item.rarity}). ${item.description || ""} ${style}`;
    });
    cell.addEventListener("click", () => {
      if (item?.equip === "weapon" && state.ws && state.ws.readyState === 1) {
        state.ws.send(JSON.stringify({ type: "equip", uid: slot.uid }));
      }
    });
    ui.bagGrid.appendChild(cell);
  }
}

function predict(dt) {
  const you = state.you;
  if (!you || !state.map || !state.ghost.ready) return;
  if (you.dead) {
    state.ghost.x = you.x;
    state.ghost.y = you.y;
    state.focusId = null;
    state.moveTo = null;
    return;
  }
  const err = Math.hypot(you.x - state.ghost.x, you.y - state.ghost.y);
  if (err > 96) {
    state.ghost.x = you.x;
    state.ghost.y = you.y;
  }
  const speedScale = you.castingTime > 0 ? 0.55 : 1;
  const pace = PLAYER_SPEED * (you.moveSpeed || 1);
  const body = { x: state.ghost.x, y: state.ghost.y, radius: PLAYER_RADIUS };
  const typing = isTyping();
  const up = !typing && !!(state.keys.w || state.keys.arrowup);
  const down = !typing && !!(state.keys.s || state.keys.arrowdown);
  const left = !typing && !!(state.keys.a || state.keys.arrowleft);
  const right = !typing && !!(state.keys.d || state.keys.arrowright);
  if (up || down || left || right) {
    let dx = 0;
    let dy = 0;
    if (left) dx -= 1;
    if (right) dx += 1;
    if (up) dy -= 1;
    if (down) dy += 1;
    const len = Math.hypot(dx, dy) || 1;
    tryMove(body, (dx / len) * pace * speedScale * dt, (dy / len) * pace * speedScale * dt, state.map);
    state.ghost.x = body.x;
    state.ghost.y = body.y;
    if (err > 28) nudge(0.18);
  } else if (state.focusId && state.enemies.has(state.focusId)) {
    const foe = state.enemies.get(state.focusId);
    const weapon = state.itemsById[you.weaponId];
    const tx = foe.rx ?? foe.x;
    const ty = foe.ry ?? foe.y;
    if (Math.hypot(tx - body.x, ty - body.y) > attackStopRange(weapon)) {
      moveToward(body, tx, ty, pace, dt, state.map, speedScale);
    }
    state.ghost.x = body.x;
    state.ghost.y = body.y;
    if (err > 36) nudge(0.2);
  } else if (state.moveTo) {
    moveToward(body, state.moveTo.x, state.moveTo.y, pace, dt, state.map, speedScale);
    state.ghost.x = body.x;
    state.ghost.y = body.y;
    if (Math.hypot(state.moveTo.x - state.ghost.x, state.moveTo.y - state.ghost.y) < 8) state.moveTo = null;
    if (err > 36) nudge(0.2);
  } else {
    const k = Math.min(1, dt * 16);
    state.ghost.x += (you.x - state.ghost.x) * k;
    state.ghost.y += (you.y - state.ghost.y) * k;
  }
  if (state.ghost.ready) state.aim = Math.atan2(state.mouse.y - state.ghost.y, state.mouse.x - state.ghost.x);
}

function nudge(amount) {
  state.ghost.x += (state.you.x - state.ghost.x) * amount;
  state.ghost.y += (state.you.y - state.ghost.y) * amount;
}

function easeEntities(dt) {
  const follow = Math.min(1, dt * 14);
  for (const ent of state.players.values()) {
    if (ent.id === state.selfId) continue;
    ent.rx += ((ent.x ?? ent.rx) - ent.rx) * follow;
    ent.ry += ((ent.y ?? ent.ry) - ent.ry) * follow;
    if (ent.anim > 0) ent.anim -= dt;
    if (ent.flash > 0) ent.flash -= dt;
  }
  for (const ent of state.enemies.values()) {
    ent.rx += ((ent.x ?? ent.rx) - ent.rx) * follow;
    ent.ry += ((ent.y ?? ent.ry) - ent.ry) * follow;
    if (ent.flash > 0) ent.flash -= dt;
  }
  for (const ent of state.minions.values()) {
    ent.rx += ((ent.x ?? ent.rx) - ent.rx) * follow;
    ent.ry += ((ent.y ?? ent.ry) - ent.ry) * follow;
  }
}

function updateParticles(dt) {
  for (const part of state.particles) {
    part.life -= dt;
    if (part.vx) part.x += part.vx * dt;
    if (part.vy) part.y += part.vy * dt;
  }
  state.particles = state.particles.filter((part) => part.life > 0);
  if (state.shake > 0) state.shake -= dt;
  if (state.localAnim > 0) state.localAnim -= dt;
}

function updateCamera(dt) {
  if (!state.ghost.ready || !state.map) return;
  const worldW = state.map.cols * state.map.tileSize;
  const worldH = state.map.rows * state.map.tileSize;
  let wantX = state.ghost.x - state.viewW / 2;
  let wantY = state.ghost.y - state.viewH / 2;
  if (state.viewW < worldW) wantX = Math.max(0, Math.min(worldW - state.viewW, wantX));
  else wantX = (worldW - state.viewW) / 2;
  if (state.viewH < worldH) wantY = Math.max(0, Math.min(worldH - state.viewH, wantY));
  else wantY = (worldH - state.viewH) / 2;
  if (state.shake > 0) {
    wantX += Math.sin(performance.now() * 0.05) * 4 * (state.shake / 0.2);
    wantY += Math.cos(performance.now() * 0.04) * 3 * (state.shake / 0.2);
  }
  const k = Math.min(1, dt * 8);
  state.camera.x += (wantX - state.camera.x) * k;
  state.camera.y += (wantY - state.camera.y) * k;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.welcomed) {
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    drawTitle(ctx, state.viewW, state.viewH, now / 1000);
  } else {
    predict(dt);
    easeEntities(dt);
    updateParticles(dt);
    updateCamera(dt);
    drawWorld(ctx, {
      dpr: state.dpr,
      viewW: state.viewW,
      viewH: state.viewH,
      map: state.map,
      ground: state.ground,
      camera: state.camera,
      time: now / 1000,
      selfId: state.selfId,
      ghost: state.ghost,
      players: state.players,
      enemies: state.enemies,
      minions: state.minions,
      projectiles: state.projectiles,
      drops: state.drops,
      hazards: state.hazards,
      particles: state.particles,
      itemsById: state.itemsById,
      enemyDefs: state.enemyDefs,
      focusId: state.focusId,
      localAnim: state.localAnim,
      you: state.you,
      showMinimap: state.showMinimap,
    });
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
onNet = bootProgression({ state, connect, ui, unlock: () => audio.unlock() });
