// What the browser does: draw the world, listen to keys, and tell the server.
// The server (server/world.js) decides movement results, hits, and loot.

import { PLAYER_RADIUS, PLAYER_SPEED, attackStopRange, enemyIsTrivial, enemyNameplate, inAttackRange } from "/shared/balance.js";
import {
  RETRY_COPY,
  RETRY_LABEL,
  RETRY_TITLE,
  WAKE_COPY,
  WAKE_TITLE,
  canResumeCharacter,
  reconnectDelayMs,
  resumeAuthPayload,
} from "/shared/reconnect.js";
import { isTownPortalHotkey } from "/shared/townPortal.js";
import { RARITY_COLORS, RARITY_LABELS, STYLE_HINTS, STYLE_LABELS } from "/shared/codex.js";
import { isSafePosition } from "/shared/move.js";
import { createPredictMemory, noteServerSample, reconcileActionLock, resetPredictMemory, stepCamera, stepPrediction } from "./predict.js";
import { createAudio } from "./audio.js";
import { resolveMusicTrack } from "./music.js";
import { mountHud } from "./hud.js";
import { attachInventory } from "./inventory.js";
import { bootProgression } from "./login.js";
import { mountQuests } from "./quests.js";
import { mountVendor } from "./vendor-ui.js";
import { screenKeysToWorld, screenToWorld, worldToScreen } from "./iso.js";
import { buildGround, clearWorldFx, drawTitle, drawWorld, initRenderer, loadWorldModels, resizeRenderer } from "./render.js";
import { mountFlasks } from "./flasks.js";
import { isBladeGem } from "./blade-skills.js";
import { playSkill } from "./gemfx.js";
import { applyPendingCasts, noteMinionSwing, noteSkillCast } from "./skill-present.js";
import { armSkillCast, flushPendingSkills, tickSkillCasts } from "./skill-clips.js";
import { queueSpellFx, spellGem } from "./skillfx.js";
import { ATTACK_SHOW, attackShowDuration, advanceServerMove, noteServerMove } from "./motion.js";
import { mountSkillBar } from "./skillbar.js";

const canvas = document.getElementById("view");
initRenderer(canvas);
const HEALTHZ_EVERY_MS = 150000;
let healthzTimer = 0;

function pingHealthz() {
  fetch("/healthz", { cache: "no-store" }).catch(() => {});
}

function startHealthz() {
  stopHealthz();
  pingHealthz();
  healthzTimer = setInterval(pingHealthz, HEALTHZ_EVERY_MS);
}

function stopHealthz() {
  if (!healthzTimer) return;
  clearInterval(healthzTimer);
  healthzTimer = 0;
}

const audio = createAudio();
const musicMemory = { boss: false };
let inventoryPanel;

let skillHud;
const vendorUi = mountVendor({
  getState: () => state,
  send(msg) {
    if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify(msg));
  },
  onClose() {
    skillHud?.close();
  },
});
const flaskHud = mountFlasks({
  getState: () => state,
  send(msg) {
    if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify(msg));
  },
});
skillHud = mountSkillBar({
  getState: () => state,
  getAim: () => ({ angle: state.aim || 0, x: state.mouse?.x, y: state.mouse?.y }),
  send(msg) {
    if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify(msg));
  },
  onCast(row) {
    if (!row || !row.gemId || row.usable === false) return;
    state.actionLock = 0;
    state.lockPending = false;
  },
});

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
  zoneTag: document.getElementById("zone-tag"),
  safeTag: document.getElementById("safe-tag"),
  bossbar: document.getElementById("bossbar"),
  bossName: document.getElementById("boss-name"),
  bossFill: document.getElementById("boss-fill"),
  bossBlurb: document.getElementById("boss-blurb"),
  banner: document.getElementById("banner"),
  log: document.getElementById("log"),
  chatForm: document.getElementById("chat-form"),
  chatInput: document.getElementById("chat-input"),
  bag: document.getElementById("bag"),
  bagGrid: document.getElementById("bag-grid"),
  bagDetail: document.getElementById("bag-detail"),
  help: document.getElementById("help"),
  death: document.getElementById("death"),
  deathCount: document.getElementById("death-count"),
  disconnect: document.getElementById("disconnect"),
  disconnectTitle: document.getElementById("disconnect-title"),
  disconnectCopy: document.getElementById("disconnect-copy"),
  disconnectRetry: document.getElementById("disconnect-retry"),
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
  bladeFx: [],
  charnelFx: [],
  boneCageFx: [],
  soulDrainFx: [],
  curseRotFx: [],
  graveCommandFx: [],
  hazards: [],
  keys: {},
  aim: Math.PI / 2,
  mouse: { x: 0, y: 0 },
  mouseScreen: { x: 0, y: 0 },
  shake: 0,
  attackHeld: false,
  mouseSkillHeld: false,
  mouseSkillAt: 0,
  focusId: null,
  hoverId: null,
  moveTo: null,
  interactEdge: false,
  pickupEdge: null,
  ghost: { x: 0, y: 0, ready: false },
  predictMemory: createPredictMemory(),
  actionLock: 0,
  attackCd: 0,
  lockPending: false,
  camera: { x: 0, y: 0 },
  localAnim: 0,
  heldHits: [],
  localSkillGem: null,
  localSkillLeft: 0,
  localSkillGen: 0,
  soundAt: 0,
  showMinimap: true,
  minimapZoom: 1,
  minimapOverlay: false,
  portals: [],
  hoverPortalId: null,
  portalEdge: null,
  showBag: false,
  bagSig: "",
  dpr: 1,
  viewW: 800,
  viewH: 600,
  welcomed: false,
  bannerUntil: 0,
  reconnecting: false,
  reconnectAttempt: 0,
  reconnectTimer: 0,
  characterId: null,
  session: null,
  guest: false,
  resumeWorld: false,
};

ui.name.value = localStorage.getItem("grimhaven-name") || "";

const quests = mountQuests({
  send(msg) {
    if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify(msg));
  },
});

// Accounts, class choice, and the passive tree live in their own files.
let onNet = () => {};

function resize() {
  state.dpr = Math.min(2, window.devicePixelRatio || 1);
  state.viewW = window.innerWidth;
  state.viewH = window.innerHeight;
  resizeRenderer(state.viewW, state.viewH, state.dpr);
}
window.addEventListener("resize", resize);
resize();

function isTyping() {
  const el = document.activeElement;
  return !!(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA"));
}

function menuOpen() {
  const body = document.body;
  if (body && (body.dataset.grimMenu === "1" || body.dataset.grimClass === "1")) return true;
  const legacy = document.getElementById("login");
  return !!(legacy && !legacy.classList.contains("hidden"));
}

function syncMusic() {
  const x = state.ghost.ready ? state.ghost.x : state.you?.x || 0;
  const y = state.ghost.ready ? state.ghost.y : state.you?.y || 0;
  const bosses = [];
  for (const enemy of state.enemies.values()) if (enemy.boss) bosses.push(enemy);
  audio.cue(resolveMusicTrack({
    menu: menuOpen(),
    welcomed: !!state.welcomed,
    zoneKind: state.map?.kind || "",
    zoneId: state.zoneId || state.map?.id || "",
    bosses,
    focusId: state.focusId,
    x,
    y,
  }, musicMemory));
}

function pointerFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((ev.clientX - rect.left) / rect.width) * state.viewW,
    y: ((ev.clientY - rect.top) / rect.height) * state.viewH,
  };
}

function projectToScreen(wx, wy) {
  return worldToScreen(wx, wy, state.camera.x, state.camera.y, state.viewW, state.viewH);
}

function worldFromEvent(ev) {
  const p = pointerFromEvent(ev);
  state.mouseScreen = p;
  return screenToWorld(p.x, p.y, state.camera.x, state.camera.y, state.viewW, state.viewH);
}

function screenKeys() {
  const k = state.keys;
  return screenKeysToWorld({
    up: !!(k.w || k.arrowup),
    down: !!(k.s || k.arrowdown),
    left: !!(k.a || k.arrowleft),
    right: !!(k.d || k.arrowright),
  });
}

function pickEnemy(sp) {
  let best = null;
  let bestD = 1e9;
  for (const e of state.enemies.values()) {
    const p = projectToScreen(e.rx ?? e.x, e.ry ?? e.y);
    const lift = e.boss ? 52 : e.kind === "grave_rat" ? 14 : 34;
    const rad = e.boss ? 36 : e.kind === "grave_rat" ? 20 : 24;
    const body = Math.hypot(sp.x - p.x, sp.y - (p.y - lift));
    const feet = Math.hypot(sp.x - p.x, sp.y - p.y);
    const score = Math.min(body, feet);
    if (score < rad && score < bestD) {
      best = e;
      bestD = score;
    }
  }
  return best;
}

function pickDrop(sp) {
  let best = null;
  let bestD = 1e9;
  for (const drop of state.drops) {
    const p = projectToScreen(drop.x, drop.y);
    const tall = drop.veryRare || drop.rarity === "unique" ? 190 : drop.rarity === "rare" ? 130 : drop.rarity === "magic" ? 80 : 42;
    const dx = Math.abs(sp.x - p.x);
    if (dx < 18 && sp.y <= p.y + 12 && sp.y >= p.y - tall) {
      const d = dx + Math.max(0, p.y - sp.y) * 0.02;
      if (d < bestD) {
        best = drop;
        bestD = d;
      }
    }
  }
  return best;
}

function sendTownPortal() {
  if (!state.ws || state.ws.readyState !== 1 || !state.welcomed) return;
  if (state.you?.dead) return;
  // Drop a click-move and a pending "step into that portal" so arriving in
  // town does not immediately walk back through the return portal.
  state.portalEdge = null;
  state.moveTo = null;
  state.focusId = null;
  state.ws.send(JSON.stringify({ type: "townPortal" }));
}

function sendPortal() {
  if (!state.ws || state.ws.readyState !== 1 || !state.portalEdge) return;
  state.ws.send(JSON.stringify({ type: "usePortal", id: state.portalEdge }));
}

function pickPortal(sp) {
  let best = null;
  let bestD = 28;
  for (const portal of state.portals || []) {
    const p = projectToScreen(portal.x, portal.y);
    const d = Math.hypot(sp.x - p.x, sp.y - (p.y - 28));
    if (d < bestD) {
      best = portal;
      bestD = d;
    }
  }
  return best;
}

function pickNpc(sp) {
  if (!state.map) return null;
  for (const npc of state.map.npcs) {
    const p = projectToScreen(npc.x, npc.y);
    if (Math.hypot(sp.x - p.x, sp.y - (p.y - 36)) < 26 || Math.hypot(sp.x - p.x, sp.y - p.y) < 18) return npc;
  }
  return null;
}

function nearestPortal(maxDist) {
  if (!state.ghost.ready) return null;
  let best = null;
  let bestD = maxDist;
  for (const portal of state.portals || []) {
    const dist = Math.hypot(portal.x - state.ghost.x, portal.y - state.ghost.y);
    if (dist < bestD) {
      best = portal;
      bestD = dist;
    }
  }
  return best;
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
}

// The picture of a swing follows the server. Clicking faster does not play it sooner.
function beginSwing() {
  if ((state.localAnim || 0) > 0.04) return;
  state.localAnim = attackShowDuration(state.you);
  state.attackGen = (state.attackGen || 0) + 1;
  whoosh();
}

window.addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && !isTyping() && state.welcomed) {
    ev.preventDefault();
    ui.chatInput.focus();
    return;
  }
  if (ev.key === "Escape") {
    if (quests.isOpen()) {
      quests.close();
      return;
    }
    if (vendorUi.isOpen() || skillHud.isOpen()) {
      vendorUi.close();
      skillHud.close();
      return;
    }
    state.focusId = null;
    state.moveTo = null;
    ui.bag.classList.add("hidden");
    ui.help.classList.add("hidden");
    state.showBag = false;
    inventoryPanel?.setOpen(false);
    ui.chatInput.blur();
    return;
  }
  if (isTyping()) return;
  if (isTownPortalHotkey(ev)) sendTownPortal();
  const key = String(ev.key || "").toLowerCase();
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
    state.keys[key] = true;
    state.focusId = null;
    state.moveTo = null;
    ev.preventDefault();
  }
  if (ev.code === "Space") {
    state.attackHeld = true;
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
    const portal = nearestPortal(64);
    if (portal) {
      state.portalEdge = portal.id;
      sendPortal();
      return;
    }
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
  if (ev.key === "Tab") {
    ev.preventDefault();
    state.minimapOverlay = !state.minimapOverlay;
    state.showMinimap = true;
  }
  if (key === "=" || key === "+" || ev.key === "+") state.minimapZoom = Math.min(2.4, (state.minimapZoom || 1) * 1.15);
  if (key === "-" || key === "_") state.minimapZoom = Math.max(0.7, (state.minimapZoom || 1) / 1.15);
  if (key === "h") ui.help.classList.toggle("hidden");
  if (!ev.repeat && !ev.shiftKey && key >= "1" && key <= "5") {
    flaskHud.onKey(key);
    ev.preventDefault();
  }
  const skillKey = { q: 0, r: 1, t: 2, g: 3 }[key];
  if (!ev.repeat && skillKey != null) {
    skillHud.cast(skillKey);
    ev.preventDefault();
  }
});

window.addEventListener("keyup", (ev) => {
  const key = ev.key.toLowerCase();
  state.keys[key] = false;
  if (ev.code === "Space") state.attackHeld = false;
});

window.addEventListener("contextmenu", (ev) => ev.preventDefault());
canvas.addEventListener("mousemove", (ev) => {
  state.mouse = worldFromEvent(ev);
  if (state.ghost.ready) state.aim = Math.atan2(state.mouse.y - state.ghost.y, state.mouse.x - state.ghost.x);
  const hovered = pickEnemy(pointerFromEvent(ev));
  state.hoverId = hovered ? hovered.id : null;
  const hoverPortal = pickPortal(pointerFromEvent(ev));
  state.hoverPortalId = hoverPortal ? hoverPortal.id : null;
});
canvas.addEventListener("mousedown", (ev) => {
  if (!state.welcomed || (state.you && state.you.dead)) return;
  const sp = pointerFromEvent(ev);
  const w = worldFromEvent(ev);
  if (ev.button === 2) {
    ev.preventDefault();
    state.focusId = null;
    if (castMouseSkill(true)) state.attackHeld = false;
    else state.attackHeld = true;
    sendInput();
    return;
  }
  if (ev.button !== 0) return;
  const enemy = pickEnemy(sp);
  if (enemy) {
    state.focusId = enemy.id;
    state.moveTo = null;
    sendInput();
    return;
  }
  const portal = pickPortal(sp);
  if (portal) {
    state.portalEdge = portal.id;
    state.focusId = null;
    if (Math.hypot(portal.x - state.ghost.x, portal.y - state.ghost.y) > 48) state.moveTo = { x: portal.x, y: portal.y };
    sendPortal();
    sendInput();
    return;
  }
  const npc = pickNpc(sp);
  if (npc) {
    state.interactEdge = true;
    state.focusId = null;
    state.moveTo = { x: npc.x, y: npc.y };
    sendInput();
    return;
  }
  const drop = pickDrop(sp);
  if (drop) {
    state.pickupEdge = drop.id;
    state.focusId = null;
    if (Math.hypot(drop.x - state.ghost.x, drop.y - state.ghost.y) > 40) state.moveTo = { x: drop.x, y: drop.y };
    sendInput();
    return;
  }
  state.moveTo = w;
  state.focusId = null;
  sendInput();
});
window.addEventListener("mouseup", (ev) => {
  if (ev.button === 2) {
    state.attackHeld = false;
    state.mouseSkillHeld = false;
  }
});

// Right mouse casts the gem in slot 4 when one is bound. Holding it tries again
// as soon as the cooldown allows. An empty slot still swings the weapon.
function castMouseSkill(force) {
  const row = state.you?.skillBar?.[4];
  if (!row?.gemId) {
    state.mouseSkillHeld = false;
    return false;
  }
  state.mouseSkillHeld = true;
  const now = performance.now();
  if (!force && now - state.mouseSkillAt < 140) return true;
  state.mouseSkillAt = now;
  skillHud.cast(4);
  return true;
}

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

document.getElementById("btn-chars").addEventListener("click", () => {
  if (state.ws && state.ws.readyState === 1 && state.hasAccount) {
    state.characterId = null;
    state.resumeWorld = false;
    state.ws.send(JSON.stringify({ type: "characters" }));
  }
});
if (ui.disconnectRetry) ui.disconnectRetry.addEventListener("click", () => retryNow());
document.getElementById("btn-bag").addEventListener("click", toggleBag);
document.getElementById("bag-close").addEventListener("click", toggleBag);
document.getElementById("btn-help").addEventListener("click", () => ui.help.classList.toggle("hidden"));
document.getElementById("help-close").addEventListener("click", () => ui.help.classList.add("hidden"));
document.getElementById("respawn-btn").addEventListener("click", () => {
  if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify({ type: "respawn" }));
});
ui.mute.addEventListener("click", () => {
  const muted = audio.toggle();
  ui.mute.dataset.muted = muted ? "1" : "0";
  ui.mute.title = muted ? "Sound and music off" : "Sound and music on";
  ui.mute.setAttribute("aria-label", ui.mute.title);
});

inventoryPanel = attachInventory({
  hud: ui.hud,
  send(message) {
    if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify(message));
  },
  getYou: () => state.you,
  getCatalog: () => state.itemsById,
  onOpenChange(open) {
    state.showBag = open;
    ui.bag.classList.add("hidden");
  },
});

function toggleBag() {
  inventoryPanel.setOpen(!state.showBag);
}

const grimHud = mountHud({
  send(message) {
    if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify(message));
  },
  getAim: () => ({ angle: state.aim || 0, x: state.mouse?.x, y: state.mouse?.y }),
  onInventory: () => toggleBag(),
  onMenu: () => ui.help.classList.toggle("hidden"),
  onTree: () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "p", bubbles: true }));
  },
  onTownPortal: () => sendTownPortal(),
  musicVolume: audio.musicVolume,
  onMusicVolume: (value) => audio.setMusicVolume(value),
});

function rememberSession(payload) {
  const msg = typeof payload === "string" ? { type: "join", name: payload } : payload;
  if (!msg || typeof msg !== "object") return;
  state.guest = msg.type === "join";
  state.hasAccount = msg.type === "login" || msg.type === "register";
  state.session = {
    type: msg.type,
    username: msg.username || "",
    password: msg.password || "",
    name: msg.name || "",
  };
}

function hideDisconnect() {
  ui.disconnect.classList.add("hidden");
  if (ui.disconnectRetry) ui.disconnectRetry.classList.add("hidden");
}

function showDisconnect({ exhausted } = {}) {
  if (ui.disconnectTitle) ui.disconnectTitle.textContent = exhausted ? RETRY_TITLE : WAKE_TITLE;
  if (ui.disconnectCopy) ui.disconnectCopy.textContent = exhausted ? RETRY_COPY : WAKE_COPY;
  if (ui.disconnectRetry) {
    ui.disconnectRetry.textContent = RETRY_LABEL;
    ui.disconnectRetry.classList.remove("hidden");
  }
  ui.disconnect.classList.remove("hidden");
}

function clearReconnectTimer() {
  if (!state.reconnectTimer) return;
  clearTimeout(state.reconnectTimer);
  state.reconnectTimer = 0;
}

function stopReconnect() {
  clearReconnectTimer();
  state.reconnecting = false;
  state.reconnectAttempt = 0;
}

function scheduleReconnect() {
  if (state.leaving) return;
  const delay = reconnectDelayMs(state.reconnectAttempt);
  if (delay == null) {
    state.reconnecting = false;
    showDisconnect({ exhausted: true });
    if (typeof onNet.wakeFailed === "function") onNet.wakeFailed(RETRY_COPY);
    return;
  }
  state.reconnecting = true;
  showDisconnect({ exhausted: false });
  if (typeof onNet.waking === "function") onNet.waking(WAKE_COPY);
  clearReconnectTimer();
  state.reconnectTimer = setTimeout(() => {
    state.reconnectTimer = 0;
    state.reconnectAttempt += 1;
    openSocket(true);
  }, delay);
}

function retryNow() {
  stopReconnect();
  state.reconnecting = true;
  showDisconnect({ exhausted: false });
  openSocket(true);
}

function connect(payload) {
  rememberSession(payload);
  stopReconnect();
  hideDisconnect();
  openSocket(false);
}

function openSocket(resuming) {
  const payload = resuming ? resumeAuthPayload(state.session) : (
    state.session?.type === "join"
      ? { type: "join", name: state.session.name || "Wanderer" }
      : state.session
  );
  if (!payload) {
    showDisconnect({ exhausted: true });
    return;
  }
  state.leaving = false;
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${proto}://${location.host}`);
  state.ws = ws;
  const early = [];
  let seenWelcome = false;
  const immediate = new Set(["welcome", "full", "auth", "treeResult", "roster"]);
  ws.addEventListener("open", () => {
    startHealthz();
    ws.send(JSON.stringify(payload));
  });
  ws.addEventListener("message", (ev) => {
    const incoming = JSON.parse(ev.data);
    if (!seenWelcome && !immediate.has(incoming.type)) {
      early.push(incoming);
      return;
    }
    onMessage(incoming);
    if (incoming.type === "welcome") {
      seenWelcome = true;
      for (const queued of early) onMessage(queued);
      early.length = 0;
    }
  });
  ws.addEventListener("close", () => {
    if (state.ws !== ws) return;
    stopHealthz();
    if (state.leaving) {
      state.leaving = false;
      stopReconnect();
      hideDisconnect();
      return;
    }
    scheduleReconnect();
  });
  ws.addEventListener("error", () => {
    /* close follows, and that starts the reconnect */
  });
}

function leaveWorldView() {
  state.welcomed = false;
  state.onRoster = true;
  state.you = null;
  state.selfId = null;
  state.players.clear();
  state.enemies.clear();
  state.minions.clear();
  state.projectiles = [];
  state.drops = [];
  state.particles = [];
  state.bladeFx = [];
  state.charnelFx = [];
  state.boneCageFx = [];
  state.soulDrainFx = [];
  state.curseRotFx = [];
  state.graveCommandFx = [];
  clearWorldFx();
  state.hazards = [];
  state.focusId = null;
  state.moveTo = null;
  state.attackHeld = false;
  state.mouseSkillHeld = false;
  state.keys = {};
  ui.hud.classList.add("hidden");
  ui.death.classList.add("hidden");
  ui.bag.classList.add("hidden");
  ui.help.classList.add("hidden");
  if (!state.reconnecting) hideDisconnect();
  state.showBag = false;
  if (inventoryPanel) inventoryPanel.setOpen(false);
}

function onMessage(msg) {
  if (msg.type === "roster") {
    leaveWorldView();
    if (state.session?.type === "register") state.session.type = "login";
    if (state.reconnecting && canResumeCharacter({
      welcomed: state.resumeWorld,
      characterId: state.characterId,
      guest: state.guest,
    }) && state.ws && state.ws.readyState === 1) {
      state.ws.send(JSON.stringify({ type: "play", characterId: state.characterId }));
    } else {
      stopReconnect();
      hideDisconnect();
    }
  }
  if (msg.type === "auth" && msg.ok === false && state.reconnecting) {
    const text = String(msg.error || "");
    if (/already in the town/i.test(text)) {
      try { state.ws?.close(); } catch { /* reconnect continues */ }
      return;
    }
    stopReconnect();
    hideDisconnect();
  }
  onNet(msg);
  if (msg.type === "full") {
    addChat("The town is full (20 adventurers). Try again in a little while.", "sys");
    return;
  }
  if (msg.type === "welcome") {
    loadWorldModels();
    state.onRoster = false;
    state.selfId = msg.id;
    state.map = msg.map;
    state.zoneId = msg.map.id;
    state.zoneName = msg.map.name;
    state.ground = buildGround(msg.map);
    state.itemsById = Object.fromEntries(msg.items.map((item) => [item.id, item]));
    state.gems = msg.gems || { skills: [], supports: [] };
    state.enemyDefs = Object.fromEntries(msg.enemies.map((enemy) => [enemy.id, enemy]));
    state.players.clear();
    state.enemies.clear();
    state.minions.clear();
    state.projectiles = [];
    state.drops = [];
    state.particles = [];
    state.bladeFx = [];
    state.charnelFx = [];
    state.boneCageFx = [];
    state.soulDrainFx = [];
    state.curseRotFx = [];
    state.graveCommandFx = [];
    clearWorldFx();
    state.hazards = [];
    state.you = null;
    state.focusId = null;
    state.moveTo = null;
    state.attackHeld = false;
    state.mouseSkillHeld = false;
    state.welcomed = true;
    state.resumeWorld = true;
    stopReconnect();
    hideDisconnect();
    if (msg.account) state.hasAccount = true;
    document.getElementById("btn-chars").classList.toggle("hidden", !state.hasAccount);
    ui.login.classList.add("hidden");
    ui.hud.classList.remove("hidden");
    ui.name.blur();
    canvas.focus();
    addChat("You step onto the stone. Press F to talk. Mira sells gear. Bram handles the passive tree.", "sys");
    showBanner(msg.map.name);
    return;
  }
  if (msg.type === "state") applyState(msg);
  if (msg.type === "events") {
    for (const event of msg.events) applyEvent(event);
  }
  vendorUi.onMessage(msg);
}

function applyState(msg) {
  if (msg.map && msg.map.id !== state.map?.id) {
    state.map = msg.map;
    state.ground = buildGround(msg.map);
  }
  const changedZone = msg.zoneId && state.zoneId && msg.zoneId !== state.zoneId;
  const firstSight = !state.ghost.ready;
  if (msg.zoneId) state.zoneId = msg.zoneId;
  if (msg.zoneName) state.zoneName = msg.zoneName;
  state.you = msg.you;
  state.checkpoint = msg.checkpoint || null;
  state.portals = msg.portals || [];
  if (changedZone) {
    quests.close();
    vendorUi.close();
    skillHud.close();
    state.ghost.x = msg.you.x;
    state.ghost.y = msg.you.y;
    state.ghost.ready = true;
    state.camera.x = msg.you.x;
    state.camera.y = msg.you.y;
    state.snapCamera = true;
    state.enemies.clear();
    state.drops = [];
    state.projectiles = [];
    state.hazards = [];
    state.bladeFx = [];
    state.charnelFx = [];
    state.boneCageFx = [];
    state.soulDrainFx = [];
    state.curseRotFx = [];
    state.graveCommandFx = [];
    clearWorldFx();
    state.minions.clear();
    state.focusId = null;
    state.moveTo = null;
    showBanner(state.zoneName || "A new place");
  } else if (!state.ghost.ready) {
    state.ghost.x = msg.you.x;
    state.ghost.y = msg.you.y;
    state.ghost.ready = true;
    state.camera.x = msg.you.x;
    state.camera.y = msg.you.y;
  }

  const now = performance.now();
  const paceNow = PLAYER_SPEED * (msg.you.moveSpeed || 1);
  state.actionLock = reconcileActionLock(state.actionLock, msg.you.actionLock || 0, 0, state.lockPending);
  if ((msg.you.actionLock || 0) > 0.01) state.lockPending = false;
  const serverCd = msg.you.attackCd || 0;
  if (!state.lockPending || serverCd >= (state.attackCd || 0)) state.attackCd = serverCd;
  if (changedZone || firstSight) {
    resetPredictMemory(state.predictMemory, msg.you.x, msg.you.y, now);
  } else {
    const sample = noteServerSample(state.predictMemory, msg.you.x, msg.you.y, now, paceNow);
    if (sample.jumped) {
      state.ghost.x = msg.you.x;
      state.ghost.y = msg.you.y;
      state.camera.x = msg.you.x;
      state.camera.y = msg.you.y;
      state.snapCamera = true;
      resetPredictMemory(state.predictMemory, msg.you.x, msg.you.y, now);
    }
  }
  const seenPlayers = new Set();
  for (const p of msg.players) {
    seenPlayers.add(p.id);
    const prev = state.players.get(p.id);
    const ent = prev || { rx: p.x, ry: p.y, anim: 0, swinging: false };
    const prevSwing = ent.swing || 0;
    // A new swing jumps the timer up. The server is the only thing that does that.
    if (p.swing > 0.04 && p.swing > prevSwing + 0.03) {
      if (p.id === state.selfId) beginSwing();
      else {
        ent.anim = attackShowDuration({ cooldown: p.swing, attackRate: p.attackRate });
        ent.attackGen = (ent.attackGen || 0) + 1;
      }
    }
    ent.swinging = p.swing > 0.01;
    if (prev && p.hp < prev.hp) ent.flash = 0.12;
    Object.assign(ent, p);
    if (!prev) {
      ent.rx = p.x;
      ent.ry = p.y;
    }
    ent.motion = noteServerMove(ent.motion, p.x, p.y, now, ent.rx, ent.ry);
    state.players.set(p.id, ent);
  }
  for (const id of [...state.players.keys()]) if (!seenPlayers.has(id)) state.players.delete(id);
  applyPendingCasts(state.players);

  const seenEnemies = new Set();
  for (const e of msg.enemies) {
    seenEnemies.add(e.id);
    const prev = state.enemies.get(e.id);
    const ent = prev || { rx: e.x, ry: e.y, flash: 0 };
    const wasWinding = !!(prev && prev.winding);
    if (prev && e.hp < prev.hp && swingImpactReady()) ent.flash = 0.12;
    Object.assign(ent, e);
    ent.winding = (e.windup || 0) > 0.05;
    if (ent.winding && !wasWinding) ent.attackGen = (ent.attackGen || 0) + 1;
    if (!prev) {
      ent.rx = e.x;
      ent.ry = e.y;
    }
    ent.motion = noteServerMove(ent.motion, e.x, e.y, now, ent.rx, ent.ry);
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
    ent.motion = noteServerMove(ent.motion, m.x, m.y, now, ent.rx, ent.ry);
    state.minions.set(m.id, ent);
  }
  for (const id of [...state.minions.keys()]) if (!seenMinions.has(id)) state.minions.delete(id);

  state.projectiles = msg.projectiles.map((pr) => ({ ...pr, at: now }));
  state.drops = msg.drops;
  state.hazards = msg.hazards || [];
  flushPendingSkills(state);
  updateHud();
}

function applyEvent(event) {
  if (event.kind === "zone" && event.text) addChat(event.text, "sys");
  if (event.kind === "chat") addChat(event.system ? event.text : event.text, event.system ? "sys" : "say", event.name);
  if (event.kind === "dialogue") quests.show(event);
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
  if (event.kind === "hurt") {
    state.particles.push({
      kind: "text",
      x: event.x + (Math.random() * 10 - 5),
      y: event.y,
      text: String(event.amount),
      color: "#ff8080",
      life: 0.75,
      max: 0.75,
      rise: 0,
    });
    spray(event.x, event.y, "#ff4a4a", 12, "blood");
    if (event.id === state.selfId) {
      state.shake = 0.18;
      audio.hurt();
    }
  }
  if (event.kind === "dmg") {
    if (holdLocalHit(event)) state.heldHits.push({ event, age: 0 });
    else showEnemyHit(event);
  }
  if (event.kind === "skill") armSkillCast(state, event);
  if (event.kind === "skill" && event.gemId === "ram_charge" && event.id === state.selfId && state.ghost.ready) {
    state.ghost.x = event.x;
    state.ghost.y = event.y;
  }
  const spellFx = spellGem(event.gemId) && queueSpellFx(event);
  const charnel = event.kind === "skill" && (event.gemId === "charnel_detonation" || event.fx === "charnel");
  if (charnel && Number(event.radius) > 24) {
    if (!state.charnelFx) state.charnelFx = [];
    state.charnelFx.push({ x: event.x, z: event.y, radius: event.radius || 56 });
  }
  const boneCage = event.kind === "skill" && event.gemId === "bone_cage";
  if (boneCage) {
    if (!state.boneCageFx) state.boneCageFx = [];
    state.boneCageFx.push({
      casterId: event.casterId != null ? event.casterId : event.id,
      x: event.x,
      z: event.y,
      radius: event.radius || 28,
      duration: Number(event.duration) > 0 ? Number(event.duration) : 5,
    });
  }
  const soulDrain = event.kind === "skill" && event.gemId === "soul_drain";
  if (soulDrain) {
    if (!state.soulDrainFx) state.soulDrainFx = [];
    state.soulDrainFx.push({
      casterId: event.casterId != null ? event.casterId : event.id,
      x: event.x,
      z: event.y,
      x2: event.x2,
      z2: event.y2,
      angle: event.angle || 0,
      duration: Number(event.duration) > 0 ? Number(event.duration) : 1.2,
    });
  }
  const curseRot = event.kind === "skill" && event.gemId === "curse_of_rot";
  if (curseRot) {
    if (!state.curseRotFx) state.curseRotFx = [];
    state.curseRotFx.push({
      targetId: event.targetId ?? null,
      x: event.x,
      z: event.y,
      radius: event.radius || 28,
      duration: Number(event.duration) > 0 ? Number(event.duration) : 6,
    });
  }
  const graveCommand = event.kind === "skill" && event.gemId === "grave_command";
  if (graveCommand) {
    if (!state.graveCommandFx) state.graveCommandFx = [];
    state.graveCommandFx.push({
      casterId: event.casterId != null ? event.casterId : event.id,
      x: event.x,
      z: event.y,
      radius: event.radius || 32,
      duration: Number(event.duration) > 0 ? Number(event.duration) : 8,
    });
  }
  if (!spellFx && !charnel && !boneCage && !soulDrain && !curseRot && !graveCommand && playSkill(state, event)) {
    /* skill flashes are drawn with the other particles */
  }
  if (event.kind === "vendor" && event.open) skillHud.openShop();
  if (event.kind === "slash") {
    if (!isBladeGem(event.gemId)) {
      state.particles.push({
        kind: "slash",
        x: event.x,
        y: event.y,
        angle: event.angle || 0,
        life: 0.14,
        max: 0.14,
        color: event.hit ? "#fff0d0" : "#d8ccb4",
      });
      if (event.hit) spray(event.x, event.y, "#f0e2c4", 5, "spark");
    }
    if (!noteMinionSwing(state.minions, event)) armNearestSwing(event.x, event.y);
  }
  if (event.kind === "skillCast") noteSkillCast(state.players, event);
  if (event.kind === "hit" && !spellFx) {
    const color = event.style === "magic" ? "#d8c8ff" : event.style === "necro" ? "#b8ffc8" : event.style === "bolt" ? "#d0a0ff" : "#f4e6c8";
    spray(event.x, event.y, color, 8, "spark");
  }
  if (event.kind === "cast") {
    const necro = event.style === "necro";
    spray(event.x, event.y, necro ? "#9dffb8" : event.style === "bolt" ? "#c080ff" : "#d2c4ff", 10, necro ? "wisp" : "spark");
  }
  if (event.kind === "explosion" && !spellFx && !isBladeGem(event.gemId)) {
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
  if (event.kind === "mark" && !spellFx) {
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
  if (event.kind === "summon") {
    spray(event.x, event.y, "#9dffb8", 14, "wisp");
    burst(event.x, event.y, "#d8ffe4", 8);
  }
  if (event.kind === "pickup" && event.id === state.selfId) audio.pickup();
  if (event.kind === "death" && event.foe && event.foe !== "player") {
    const bone = event.foe === "skeleton";
    spray(event.x, event.y, bone ? "#e6e0d4" : "#6e1218", 16, bone ? "spark" : "blood");
  }
}

function burst(x, y, color, n) {
  spray(x, y, color, n, "spark");
}

function spray(x, y, color, n, kind) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 28 + Math.random() * 100;
    state.particles.push({
      kind,
      x,
      y: y + 6,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s * 0.62,
      lift: 6 + Math.random() * 14,
      liftV: 36 + Math.random() * 80,
      life: 0.32 + Math.random() * 0.4,
      max: 0.72,
      color,
      size: kind === "blood" ? 1.7 + Math.random() * 2.2 : 1.6 + Math.random() * 1.8,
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
  if (!typing && !dead && state.mouseSkillHeld) castMouseSkill(false);
  const move = screenKeys();
  const packet = {
    type: "input",
    up: !typing && !dead && move.dy < 0,
    down: !typing && !dead && move.dy > 0,
    left: !typing && !dead && move.dx < 0,
    right: !typing && !dead && move.dx > 0,
    dx: !typing && !dead ? move.dx : 0,
    dy: !typing && !dead ? move.dy : 0,
    aim: state.aim,
    attack: !typing && !dead && state.attackHeld,
    focusId: dead ? null : state.focusId,
    moveTo: dead || wasdDown() ? null : state.moveTo,
    interact: state.interactEdge,
    pickupId: state.pickupEdge,
    portal: !!state.portalEdge,
  };
  state.interactEdge = false;
  state.pickupEdge = null;
  if (state.portalEdge && nearestPortal(64)) state.portalEdge = null;
  state.ws.send(JSON.stringify(packet));
}
setInterval(sendInput, 1000 / 30);

function updateHud() {
  const you = state.you;
  if (!you) return;
  const rank = you.className || "";
  ui.who.textContent = rank ? `${you.name}  ·  ${rank}  ·  level ${you.level}` : `${you.name}  ·  level ${you.level}`;
  const lo = state.map?.levelMin;
  const hi = state.map?.levelMax;
  const range = lo && hi && lo !== hi ? `  ·  levels ${lo}–${hi}` : lo ? `  ·  level ${lo}` : "";
  if (ui.zoneTag) ui.zoneTag.textContent = `${state.zoneName || ""}${range}`;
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

  ui.death.classList.toggle("hidden", !you.dead);
  quests.sync(you);
  if (you.dead) {
    const left = Math.max(0, Math.ceil(you.respawnIn));
    ui.deathCount.textContent = you.wake && you.wake !== "Grimhaven"
      ? `Back at the shrine in ${you.wake} in ${left}…`
      : `Back in town in ${left}…`;
  }

  const boss = nearestBoss();
  ui.bossbar.classList.toggle("hidden", !boss);
  if (boss) {
    const def = state.enemyDefs[boss.kind];
    ui.bossName.textContent = enemyNameplate(def?.name || boss.name || "Crypt Warden", boss.level || 1);
    ui.bossName.style.color = enemyIsTrivial(you.level || 1, boss.level || 1) ? "#8a8478" : "";
    ui.bossFill.style.width = `${(boss.hp / boss.maxHp) * 100}%`;
    ui.bossBlurb.textContent = def?.blurb || "";
  }

  if (state.showBag) renderBag(false);
  flaskHud.sync();
  inventoryPanel?.sync();
  grimHud.sync(you, state.itemsById);
  skillHud.sync();
}

function rollText(rolls) {
  if (!rolls?.length) return "";
  const lines = rolls.map((roll) => roll.text).filter(Boolean);
  return lines.length ? ` ${lines.join(" ")}` : "";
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
    const gem = slot.type === "gem";
    cell.style.borderColor = gem ? "#7eb8ff" : item ? RARITY_COLORS[item.rarity] : "#3a322a";
    if (slot.uid === state.you.equippedUid) cell.classList.add("on");
    const qn = document.createElement("div");
    qn.className = "qn";
    qn.textContent = gem ? slot.name || slot.gemId : item ? item.name : slot.itemId;
    cell.appendChild(qn);
    if (slot.qty > 1) {
      const qt = document.createElement("div");
      qt.className = "qt";
      qt.textContent = `×${slot.qty}`;
      cell.appendChild(qt);
    }
    cell.addEventListener("mouseenter", () => {
      if (gem) {
        ui.bagDetail.textContent = `${slot.name || slot.gemId} (skill gem). Quality ${slot.quality || 0}%. It stays in your pack until gems can be socketed.`;
        return;
      }
      if (!item) return;
      const style = item.style ? `${STYLE_LABELS[item.style]}. ${STYLE_HINTS[item.style]}` : "Tucked in the pack. Anyone can trade this.";
      const base = item.baseName ? ` Base: ${item.baseName}.` : "";
      const tier = RARITY_LABELS[item.rarity] || item.rarity;
      ui.bagDetail.textContent = `${slot.name || item.name} (${tier}). ${item.description || ""}${base}${rollText(slot.affixes || slot.item?.affixes || slot.rolls)} ${style}`;
    });
    cell.addEventListener("click", () => {
      if (gem) return;
      if (!state.ws || state.ws.readyState !== 1) return;
      if (item?.equip === "weapon" || item?.slot === "flask") {
        state.ws.send(JSON.stringify({ type: "equip", uid: slot.uid }));
      }
    });
    ui.bagGrid.appendChild(cell);
  }
}

function predict(dt) {
  const you = state.you;
  if (!you || !state.map || !state.ghost.ready) return;
  state.actionLock = Math.max(0, (state.actionLock || 0) - dt);
  state.attackCd = Math.max(0, (state.attackCd || 0) - dt);
  const typing = isTyping();
  const inTown = isSafePosition(state.map, state.ghost.x, state.ghost.y);
  let focusInRange = false;
  if (!typing && !you.dead && state.focusId && state.enemies.has(state.focusId)) {
    const foe = state.enemies.get(state.focusId);
    const weapon = state.itemsById[you.weaponId];
    const dist = Math.hypot((foe.rx ?? foe.x) - state.ghost.x, (foe.ry ?? foe.y) - state.ghost.y);
    focusInRange = inAttackRange(weapon, dist, foe.radius || 0);
  }
  const swinging = !typing && !you.dead && !inTown && state.attackCd <= 0 && (state.attackHeld || focusInRange);
  if (swinging) {
    state.attackCd = attackShowDuration(you);
  }
  state.actionLock = 0;
  state.lockPending = false;
  const planted = false;
  const speedScale = 1;
  const pace = PLAYER_SPEED * (you.moveSpeed || 1);
  const move = typing ? { dx: 0, dy: 0 } : screenKeys();
  let intent;
  if (you.dead) intent = { kind: "dead" };
  else if (!typing && wasdDown()) intent = { kind: "wasd", dx: move.dx, dy: move.dy };
  else if (state.focusId && state.enemies.has(state.focusId)) {
    const foe = state.enemies.get(state.focusId);
    const weapon = state.itemsById[you.weaponId];
    intent = {
      kind: "chase",
      tx: foe.rx ?? foe.x,
      ty: foe.ry ?? foe.y,
      stopRange: attackStopRange(weapon),
    };
  } else if (state.moveTo) intent = { kind: "moveto", tx: state.moveTo.x, ty: state.moveTo.y, arrive: 8 };
  else intent = { kind: "idle" };

  const result = stepPrediction(state.ghost, you, dt, {
    map: state.map,
    radius: PLAYER_RADIUS,
    pace,
    speedScale,
    planted,
    intent,
    memory: state.predictMemory,
  });
  if (you.dead) {
    state.focusId = null;
    state.moveTo = null;
  } else if (result.arrived) state.moveTo = null;
  if (!you.dead && state.ghost.ready) {
    state.aim = Math.atan2(state.mouse.y - state.ghost.y, state.mouse.x - state.ghost.x);
  }
}

function easeEntities(dt) {
  for (const ent of state.players.values()) {
    if (ent.anim > 0) ent.anim -= dt;
    if (ent.flash > 0) ent.flash -= dt;
    if (ent.id === state.selfId) continue;
    glide(ent, dt);
  }
  for (const ent of state.enemies.values()) {
    if (ent.anim > 0) ent.anim -= dt;
    if (ent.flash > 0) ent.flash -= dt;
    glide(ent, dt);
  }
  for (const ent of state.minions.values()) {
    if (ent.anim > 0) ent.anim -= dt;
    glide(ent, dt);
  }
}

function glide(ent, dt) {
  const pose = advanceServerMove(ent.motion, dt);
  if (!ent.motion) return;
  ent.rx = pose.x;
  ent.ry = pose.y;
  ent.vx = pose.vx;
  ent.vy = pose.vy;
  ent.speed = pose.speed;
}

function armNearestSwing(x, y) {
  let best = null;
  let bestD = 42;
  let onPlayer = false;
  for (const ent of state.players.values()) {
    const d = Math.hypot(ent.x - x, ent.y - y);
    if (d < bestD) {
      best = ent;
      bestD = d;
      onPlayer = true;
    }
  }
  for (const list of [state.enemies, state.minions]) {
    for (const ent of list.values()) {
      const d = Math.hypot(ent.x - x, ent.y - y);
      if (d < bestD) {
        best = ent;
        bestD = d;
        onPlayer = false;
      }
    }
  }
  if (!best || onPlayer) return;
  best.anim = attackShowDuration(state.you);
  best.attackGen = (best.attackGen || 0) + 1;
}

function swingImpactReady() {
  const dur = attackShowDuration(state.you);
  if (!(dur > 0) || !(state.localAnim > 0.02)) return true;
  return dur - state.localAnim >= dur * 0.38;
}

function holdLocalHit(event) {
  if (!state.you || swingImpactReady()) return false;
  const x = state.ghost?.ready ? state.ghost.x : state.you.x;
  const y = state.ghost?.ready ? state.ghost.y : state.you.y;
  return Math.hypot(x - event.x, y - event.y) < 92;
}

function showEnemyHit(event) {
  state.particles.push({
    kind: "text",
    x: event.x + (Math.random() * 10 - 5),
    y: event.y,
    text: String(event.amount),
    color: "#fff2d4",
    life: 0.75,
    max: 0.75,
    rise: 0,
  });
  spray(event.x, event.y, "#e02020", 14, "blood");
  audio.hit();
  let nearest = null;
  let nearestD = 46;
  for (const foe of state.enemies.values()) {
    const dx = (foe.rx ?? foe.x) - event.x;
    const dy = (foe.ry ?? foe.y) - event.y;
    const dist = Math.hypot(dx, dy);
    if (dist < nearestD) {
      nearestD = dist;
      nearest = foe;
    }
  }
  if (nearest) nearest.flash = 0.12;
}

function flushHeldHits(dt) {
  if (!state.heldHits.length) return;
  const keep = [];
  for (const row of state.heldHits) {
    row.age += dt;
    if (swingImpactReady() || row.age > 0.55) showEnemyHit(row.event);
    else keep.push(row);
  }
  state.heldHits = keep;
}

function updateParticles(dt) {
  for (const part of state.particles) {
    part.life -= dt;
    if (part.kind === "text") {
      part.rise = (part.rise || 0) + 34 * dt;
      continue;
    }
    if (part.vx) part.x += part.vx * dt;
    if (part.vy) part.y += part.vy * dt;
    if (part.lift != null) {
      part.liftV = (part.liftV || 0) - 170 * dt;
      part.lift += part.liftV * dt;
      if (part.lift <= 0) {
        part.lift = 0;
        part.liftV *= -0.2;
        part.vx *= 0.55;
        part.vy *= 0.55;
      }
    }
  }
  state.particles = state.particles.filter((part) => part.life > 0);
  if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
  if (state.shake > 0) state.shake -= dt;
  if (state.localAnim > 0) state.localAnim -= dt;
  flushHeldHits(dt);
  tickSkillCasts(state, dt);
}

function updateCamera(dt) {
  if (!state.ghost.ready || !state.map) return false;
  const snap = !!state.snapCamera;
  state.snapCamera = false;
  stepCamera(state.camera, state.ghost, dt, snap);
  return snap;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  syncMusic();
  if (state.ghost && state.ghost.ready) {
    window.__grim = {
      x: state.ghost.x,
      y: state.ghost.y,
      name: state.you && state.you.name,
      hp: state.you && state.you.hp,
      dead: !!(state.you && state.you.dead),
      drops: state.drops || [],
      enemies: [...state.enemies.values()].map((e) => ({ id: e.id, kind: e.kind, x: e.x, y: e.y, hp: e.hp, maxHp: e.maxHp })),
    };
  }
  if (!state.welcomed) {
    drawTitle(now / 1000);
  } else {
    predict(dt);
    easeEntities(dt);
    updateParticles(dt);
    const snapCamera = updateCamera(dt);
    drawWorld({
      dpr: state.dpr,
      viewW: state.viewW,
      viewH: state.viewH,
      map: state.map,
      ground: state.ground,
      camera: state.camera,
      time: now / 1000,
      frameDt: dt,
      selfId: state.selfId,
      ghost: state.ghost,
      players: state.players,
      enemies: state.enemies,
      minions: state.minions,
      projectiles: state.projectiles,
      drops: state.drops,
      hazards: state.hazards,
      particles: state.particles,
      bladeFx: state.bladeFx,
      charnelFx: state.charnelFx,
      boneCageFx: state.boneCageFx,
      soulDrainFx: state.soulDrainFx,
      curseRotFx: state.curseRotFx,
      graveCommandFx: state.graveCommandFx,
      itemsById: state.itemsById,
      enemyDefs: state.enemyDefs,
      focusId: state.focusId,
      hoverId: state.hoverId,
      localAnim: state.localAnim,
      localSkillGem: state.localSkillGem,
      localSkillLeft: state.localSkillLeft,
      localSkillRate: state.localSkillRate || 1,
      localSkillGen: state.localSkillGen || 0,
      you: state.you,
      showMinimap: state.showMinimap,
      minimapZoom: state.minimapZoom || 1,
      minimapOverlay: !!state.minimapOverlay,
      portals: state.portals || [],
      hoverPortalId: state.hoverPortalId,
      cursor: state.mouse,
      moveTo: state.moveTo,
      shake: state.shake || 0,
      snapCamera,
      selfIntent: wasdDown() || !!state.moveTo || !!(state.focusId && state.enemies.has(state.focusId)),
      aim: state.aim,
      attackGen: state.attackGen || 0,
      zoneName: state.zoneName,
      checkpoint: state.checkpoint,
      talkNpcId: vendorUi.isOpen() ? state.you?.vendor?.id || null : quests.isOpen() ? quests.npcId() : null,
    });
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
onNet = bootProgression({ state, connect, ui, unlock: () => audio.unlock() });
syncMusic();
