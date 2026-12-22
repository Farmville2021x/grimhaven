import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadDefs } from "../server/defs.js";
import { createGemItem } from "../server/gems.js";
import { createWorld } from "../server/world.js";
import { skillCastPacket } from "../client/skillbar.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function installDom() {
  const byId = new Map();

  class El {
    constructor(tag) {
      this.tagName = String(tag).toUpperCase();
      this.children = [];
      this.parent = null;
      this.style = {};
      this.dataset = {};
      this.attrs = {};
      this.listeners = new Map();
      this._class = new Set();
      this._text = "";
      this._html = "";
      this.disabled = false;
      this.type = "";
      this.title = "";
      this.onclick = null;
    }
    set className(value) {
      this._class = new Set(String(value || "").split(/\s+/).filter(Boolean));
    }
    get className() {
      return [...this._class].join(" ");
    }
    get classList() {
      const self = this;
      return {
        add: (...names) => names.forEach((name) => self._class.add(name)),
        remove: (...names) => names.forEach((name) => self._class.delete(name)),
        contains: (name) => self._class.has(name),
        toggle: (name, force) => {
          const on = force == null ? !self._class.has(name) : !!force;
          if (on) self._class.add(name);
          else self._class.delete(name);
          return on;
        },
      };
    }
    set id(value) {
      this._id = String(value);
      byId.set(this._id, this);
    }
    get id() {
      return this._id || "";
    }
    set textContent(value) {
      this._text = String(value ?? "");
      this.children = [];
    }
    get textContent() {
      if (this._text) return this._text;
      return this.children.map((child) => child.textContent).join("");
    }
    set innerHTML(value) {
      this._html = String(value ?? "");
    }
    get innerHTML() {
      return this._html;
    }
    append(...nodes) {
      for (const node of nodes) this.appendChild(node);
    }
    appendChild(node) {
      node.parent = this;
      this.children.push(node);
      return node;
    }
    replaceChildren(...nodes) {
      this.children = [];
      this._text = "";
      this.append(...nodes);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    dispatch(type, event = {}) {
      for (const fn of this.listeners.get(type) || []) fn(event);
      if (type === "click" && typeof this.onclick === "function") this.onclick(event);
    }
    click() {
      this.dispatch("click", { preventDefault() {}, stopPropagation() {} });
    }
    setAttribute(name, value) {
      this.attrs[name] = String(value);
      if (name === "id") this.id = value;
    }
    getAttribute(name) {
      return this.attrs[name];
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
    querySelectorAll(selector) {
      const found = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (matches(child, selector)) found.push(child);
          walk(child);
        }
      };
      walk(this);
      return found;
    }
  }

  function matches(el, selector) {
    if (selector.startsWith("#")) return el.id === selector.slice(1);
    if (selector.startsWith(".")) return el.classList.contains(selector.slice(1));
    return el.tagName === selector.toUpperCase();
  }

  const head = new El("head");
  const body = new El("body");
  globalThis.document = {
    head,
    body,
    createElement: (tag) => new El(tag),
    getElementById: (id) => byId.get(id) || null,
  };
  globalThis.window = {
    innerWidth: 1280,
    innerHeight: 720,
    addEventListener() {},
  };
  return { body };
}

function shopState() {
  return {
    you: {
      x: 10,
      y: 20,
      inventory: [],
      gemBoard: {
        pack: [{ uid: "gem-1", name: "Heavy Cleave", kind: "skill", color: "#e0b45a" }],
        hosts: [{
          uid: "sword-1",
          name: "Worn Blade",
          links: [[0]],
          sockets: [{ index: 0, gem: null }],
        }],
        socketed: [],
      },
      vendor: {
        id: "mira",
        name: "Mira",
        title: "Gems",
        gold: 40,
        offers: [{ offerId: "offer-1", price: 8, item: { type: "gem", name: "Spark", gemId: "spark", gemKind: "skill" } }],
        sell: [],
      },
    },
    gems: { skills: [{ id: "spark", name: "Spark", mana: 4 }], supports: [] },
  };
}

test("browser castSkill packets carry the aimed angle", () => {
  assert.deepEqual(skillCastPacket(0, { x: 120, y: 80, angle: 0.3 }), {
    type: "castSkill",
    slot: 0,
    x: 120,
    y: 80,
    angle: 0.3,
  });
  const fromPoint = skillCastPacket(2, { x: 10, y: 30 }, { x: 10, y: 20 });
  assert.equal(fromPoint.angle, Math.PI / 2);
  assert.equal(skillCastPacket(1, { x: 4, y: 5 }).angle, 0);

  const skillbar = readFileSync(path.join(root, "client/skillbar.js"), "utf8");
  const hud = readFileSync(path.join(root, "client/hud.js"), "utf8");
  const main = readFileSync(path.join(root, "client/main.js"), "utf8");
  const godot = readFileSync(path.join(root, "godot/scripts/sim.gd"), "utf8");
  assert.match(skillbar, /send\(skillCastPacket\(slot, aim, getState\(\)\?\.you\)\)/);
  assert.match(hud, /send\?\.\(skillCastPacket\(slotIndex, aim\)\)/);
  assert.match(main, /getAim: \(\) => \(\{ angle: state\.aim \|\| 0, x: state\.mouse\?\.x, y: state\.mouse\?\.y \}\)/);
  assert.match(godot, /"angle": angle/);
});

test("an explicit castSkill angle aims the skill, and a missing angle keeps facing", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  const gem = createGemItem("heavy_cleave", { uid: "cleave" });
  gem.x = 0;
  gem.y = 4;
  player.inventory.push(gem);
  const host = player.equipment.mainHand;
  const socket = (host.sockets || []).findIndex((sock) => sock && !sock.gem);
  assert.ok(socket >= 0);
  assert.equal(world.socketGem(player.id, { from: gem.uid, item: host.uid, socketIndex: socket }).ok, true);

  world.debug.enter(player.id, "graveyard");
  player.facing = 0;
  const kept = world.castSkill(player.id, { slot: 0, x: player.x, y: player.y + 40 });
  assert.equal(kept.ok, true, kept.error);
  assert.equal(player.facing, 0);

  player.skillReady = {};
  player.mana = player.maxMana;
  player.facing = 0;
  const aimed = world.castSkill(player.id, skillCastPacket(0, {
    x: player.x,
    y: player.y + 40,
    angle: Math.PI / 2,
  }));
  assert.equal(aimed.ok, true, aimed.error);
  assert.ok(Math.abs(player.facing - Math.PI / 2) < 1e-9);
});

test("the Gems panel closes with Mira's shop, its Close button, and toggle", async () => {
  installDom();
  const { mountSkillBar } = await import("../client/skillbar.js");
  const { mountVendor } = await import("../client/vendor-ui.js");

  let state = shopState();
  const sent = [];
  const skillHud = mountSkillBar({
    getState: () => state,
    getAim: () => ({ angle: 0.4, x: 12, y: 18 }),
    send: (msg) => sent.push(msg),
  });
  const vendorUi = mountVendor({
    getState: () => state,
    send: (msg) => sent.push(msg),
    onClose: () => skillHud.close(),
  });

  const panel = document.getElementById("gem-panel");
  assert.equal(skillHud.isOpen(), false);
  assert.equal(panel.classList.contains("gem-hidden"), true);

  vendorUi.onMessage({ type: "events", events: [{ kind: "vendor", open: true }] });
  skillHud.openShop();
  assert.equal(vendorUi.isOpen(), true);
  assert.equal(skillHud.isOpen(), true);
  assert.equal(panel.classList.contains("gem-hidden"), false);
  const close = panel.querySelector(".gem-close");
  assert.ok(close, "Gems panel needs a Close button");
  assert.equal(close.textContent, "Close");

  const packGem = panel.querySelectorAll("button").find((btn) => btn.textContent.includes("Heavy Cleave"));
  packGem.click();
  const socket = document.getElementById("gem-panel").querySelector(".sock");
  socket.click();
  assert.deepEqual(sent.at(-1), { type: "socketGem", from: "gem-1", item: "sword-1", socketIndex: 0 });

  document.getElementById("gem-panel").querySelector(".gem-close").click();
  assert.equal(skillHud.isOpen(), false);
  assert.equal(panel.classList.contains("gem-hidden"), true);
  assert.equal(vendorUi.isOpen(), true);

  skillHud.openShop();
  document.getElementById("vendor-panel").querySelector(".vendor-close").click();
  assert.equal(vendorUi.isOpen(), false);
  assert.equal(skillHud.isOpen(), false);
  assert.equal(panel.classList.contains("gem-hidden"), true);

  vendorUi.onMessage({ type: "events", events: [{ kind: "vendor", open: true }] });
  skillHud.openShop();
  state = { ...state, you: { ...state.you, vendor: null } };
  vendorUi.onMessage({ type: "state" });
  assert.equal(vendorUi.isOpen(), false);
  assert.equal(skillHud.isOpen(), false);

  skillHud.openShop();
  skillHud.toggle();
  assert.equal(skillHud.isOpen(), false);
  skillHud.toggle();
  assert.equal(skillHud.isOpen(), true);
  skillHud.close();
  assert.equal(skillHud.isOpen(), false);

  skillHud.cast(0);
  assert.deepEqual(sent.at(-1), { type: "castSkill", slot: 0, x: 12, y: 18, angle: 0.4 });

  const main = readFileSync(path.join(root, "client/main.js"), "utf8");
  assert.match(main, /onClose\(\) \{\s*skillHud\?\.close\(\);/);
  assert.match(main, /if \(vendorUi\.isOpen\(\) \|\| skillHud\.isOpen\(\)\) \{\s*vendorUi\.close\(\);\s*skillHud\.close\(\);/);
  assert.match(main, /if \(changedZone\) \{\s*quests\.close\(\);\s*vendorUi\.close\(\);\s*skillHud\.close\(\);/);
});

test("Mira's shop and the Gems panel reopen after Close and Escape", async () => {
  installDom();
  const { mountSkillBar } = await import("../client/skillbar.js");
  const { mountVendor } = await import("../client/vendor-ui.js");
  let state = shopState();
  const skillHud = mountSkillBar({
    getState: () => state,
    getAim: () => ({ angle: 0, x: 0, y: 0 }),
    send() {},
  });
  const vendorUi = mountVendor({
    getState: () => state,
    send() {},
    onClose: () => skillHud.close(),
  });
  const gems = () => document.getElementById("gem-panel");
  const shop = () => document.getElementById("vendor-panel");

  function openFromServer() {
    skillHud.openShop();
    vendorUi.onMessage({ type: "events", events: [{ kind: "vendor", open: true }] });
    vendorUi.onMessage({ type: "state" });
  }

  openFromServer();
  assert.equal(vendorUi.isOpen(), true);
  assert.equal(skillHud.isOpen(), true);

  shop().querySelector(".vendor-close").click();
  assert.equal(vendorUi.isOpen(), false);
  assert.equal(skillHud.isOpen(), false);
  assert.equal(shop().classList.contains("vendor-hidden"), true);
  assert.equal(gems().classList.contains("gem-hidden"), true);

  openFromServer();
  assert.equal(vendorUi.isOpen(), true, "shop stays hidden after talking to Mira again");
  assert.equal(skillHud.isOpen(), true, "Gems panel stays hidden after talking to Mira again");
  assert.equal(shop().classList.contains("vendor-hidden"), false);
  assert.equal(gems().classList.contains("gem-hidden"), false);

  vendorUi.close();
  skillHud.close();
  assert.equal(vendorUi.isOpen(), false);
  assert.equal(skillHud.isOpen(), false);
  openFromServer();
  assert.equal(vendorUi.isOpen(), true);
  assert.equal(skillHud.isOpen(), true);

  gems().querySelector(".gem-close").click();
  assert.equal(skillHud.isOpen(), false);
  assert.equal(vendorUi.isOpen(), true);
});

test("a vendor open is not cancelled by an empty snapshot that arrives first", async () => {
  installDom();
  const { mountSkillBar } = await import("../client/skillbar.js");
  const { mountVendor } = await import("../client/vendor-ui.js");
  let state = shopState();
  state = { ...state, you: { ...state.you, vendor: null } };
  const skillHud = mountSkillBar({
    getState: () => state,
    getAim: () => ({ angle: 0, x: 0, y: 0 }),
    send() {},
  });
  const vendorUi = mountVendor({
    getState: () => state,
    send() {},
    onClose: () => skillHud.close(),
  });

  vendorUi.onMessage({ type: "events", events: [{ kind: "vendor", open: true }] });
  skillHud.openShop();
  vendorUi.onMessage({ type: "state" });
  assert.equal(skillHud.isOpen(), true, "Gems panel closed before Mira's stock arrived");
  assert.equal(document.getElementById("vendor-panel").classList.contains("vendor-hidden"), true);

  state = shopState();
  vendorUi.onMessage({ type: "state" });
  assert.equal(vendorUi.isOpen(), true);
  assert.equal(skillHud.isOpen(), true);
  assert.equal(document.getElementById("gem-panel").classList.contains("gem-hidden"), false);
});
