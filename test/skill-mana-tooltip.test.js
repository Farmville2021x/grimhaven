import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadDefs } from "../server/defs.js";
import { buildGemBoard, buildSkillBar, chargedGemMana, createGemItem, previewMana } from "../server/gems.js";
import { describeItem, normalizeItem } from "../client/inventory-model.js";
import { createWorld } from "../server/world.js";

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

function linkedCleave() {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  const cleave = createGemItem("heavy_cleave", { uid: "cleave" });
  const touch = createGemItem("ember_touch", { uid: "touch" });
  const swing = createGemItem("basic_swing", { uid: "swing" });
  cleave.x = 0;
  cleave.y = 4;
  touch.x = 1;
  touch.y = 4;
  swing.x = 2;
  swing.y = 4;
  player.inventory.push(cleave, touch, swing);
  const host = player.equipment.mainHand;
  host.links = [[0, 1]];
  assert.equal(world.socketGem(player.id, { from: "cleave", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(world.socketGem(player.id, { from: "touch", item: host.uid, socketIndex: 1 }).ok, true);
  assert.equal(world.setSkillSlot(player.id, { slot: 0, gemItemId: "cleave" }).ok, true);
  return { world, player, host };
}

test("Gems panel mana matches the skill bar after linked supports", () => {
  const { world, player } = linkedCleave();
  const weapon = { style: "sword", damage: 8 };
  const bar = buildSkillBar(player, weapon, 0);
  const board = buildGemBoard(player, weapon, 0);
  const linked = previewMana("heavy_cleave", ["ember_touch"]);
  assert.equal(linked, 6);
  assert.equal(bar[0].manaCost, linked);
  const socketed = board.hosts[0].sockets[0].gem;
  assert.equal(socketed.gemId, "heavy_cleave");
  assert.equal(socketed.mana, linked);
  assert.equal(board.socketed.find((gem) => gem.uid === "cleave").mana, linked);
  const packSwing = board.pack.find((gem) => gem.gemId === "basic_swing");
  assert.equal(packSwing.mana, 0);
  const snap = world.snapshotFor(player.id);
  assert.equal(snap.you.skillBar[0].manaCost, linked);
  assert.equal(snap.you.gemBoard.hosts[0].sockets[0].gem.mana, linked);
});

test("an unsocketed skill gem still reports its own mana, not a linked cost", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  const cleave = createGemItem("heavy_cleave", { uid: "cleave" });
  cleave.x = 0;
  cleave.y = 4;
  player.inventory.push(cleave);
  const board = buildGemBoard(player, { style: "sword", damage: 8 }, 0);
  assert.equal(board.pack[0].mana, 5);
});

test("hovering a Gems panel skill shows the current mana cost", async () => {
  installDom();
  const { mountSkillBar } = await import("../client/skillbar.js");
  const state = {
    you: {
      inventory: [],
      gemBoard: {
        pack: [
          { uid: "swing", name: "Basic Swing", kind: "skill", mana: 0, color: "#e6d7b8", tags: ["Attack"] },
        ],
        hosts: [{
          uid: "sword-1",
          name: "Worn Blade",
          links: [[0, 1]],
          sockets: [
            { index: 0, gem: { uid: "cleave", name: "Heavy Cleave", kind: "skill", mana: 6, tags: ["Attack"] } },
            { index: 1, gem: { uid: "touch", name: "Ember Touch", kind: "support", mana: 0 } },
          ],
        }],
        socketed: [],
      },
    },
    gems: { skills: [], supports: [] },
  };
  const skillHud = mountSkillBar({
    getState: () => state,
    getAim: () => ({ angle: 0, x: 0, y: 0 }),
    send() {},
  });
  skillHud.openShop();
  const panel = document.getElementById("gem-panel");
  const tip = document.getElementById("skill-tip");
  const pack = [...panel.querySelectorAll("button")].find((btn) => btn.textContent.includes("Basic Swing"));
  pack.dispatch("mouseenter", { clientX: 40, clientY: 80 });
  assert.match(tip.textContent, /Basic Swing/);
  assert.match(tip.textContent, /No mana cost/);
  assert.doesNotMatch(tip.textContent, /0 mana/);

  const socket = [...panel.querySelectorAll("button")].find((btn) => btn.textContent.includes("Heavy Cleave"));
  socket.dispatch("mouseenter", { clientX: 60, clientY: 120 });
  assert.match(tip.textContent, /Heavy Cleave/);
  assert.match(tip.textContent, /6 mana/);
  assert.doesNotMatch(tip.textContent, /5 mana/);
});

test("bag, vendor, and skill bar gem mana match the charged cost at gem level 10", () => {
  const world = createWorld(loadDefs(root));
  const player = world.addPlayer("Ada");
  world.chooseClass(player.id, "knight");
  world.debug.setLevel(player.id, 20);
  const cleave = createGemItem("heavy_cleave", { uid: "cleave", gemLevel: 10 });
  const swing = createGemItem("basic_swing", { uid: "swing", gemLevel: 10 });
  cleave.x = 0;
  cleave.y = 4;
  swing.x = 1;
  swing.y = 4;
  player.inventory.push(cleave, swing);
  assert.equal(chargedGemMana(cleave, player, { style: "sword", damage: 8 }, 0), 6);
  assert.equal(chargedGemMana(swing, player, { style: "sword", damage: 8 }, 0), 0);
  const snap = world.snapshotFor(player.id);
  const bagCleave = snap.you.inventory.find((row) => row.item.uid === "cleave").item;
  const bagSwing = snap.you.inventory.find((row) => row.item.uid === "swing").item;
  assert.equal(bagCleave.mana, 6);
  assert.equal(bagSwing.mana, 0);
  assert.equal(snap.you.gemBoard.pack.find((gem) => gem.uid === "cleave").mana, 6);
  const bagTip = describeItem(normalizeItem(bagCleave));
  assert.equal(bagTip.lines.includes("Mana 6"), true);
  assert.equal(bagTip.lines.includes("Mana 5"), false);
  const freeTip = describeItem(normalizeItem(bagSwing));
  assert.equal(freeTip.lines.includes("No mana cost"), true);

  const host = player.equipment.mainHand;
  host.links = [[0, 1]];
  const touch = createGemItem("ember_touch", { uid: "touch" });
  touch.x = 2;
  touch.y = 4;
  player.inventory.push(touch);
  assert.equal(world.socketGem(player.id, { from: "cleave", item: host.uid, socketIndex: 0 }).ok, true);
  assert.equal(world.socketGem(player.id, { from: "touch", item: host.uid, socketIndex: 1 }).ok, true);
  assert.equal(world.setSkillSlot(player.id, { slot: 0, gemItemId: "cleave" }).ok, true);
  const linked = world.snapshotFor(player.id);
  const worn = linked.you.equipment.mainHand.sockets[0].gem;
  assert.equal(worn.mana, linked.you.skillBar[0].manaCost);
  assert.ok(worn.mana > 6);

  const vendorNpc = world.debug.map.npcs.find((npc) => npc.role === "vendor");
  world.debug.place(player.id, vendorNpc.x, vendorNpc.y);
  const shop = world.snapshotFor(player.id).you.vendor;
  assert.ok(shop, "standing next to Mira opens her shop snapshot");
  const sold = (shop.sell || []).find((row) => row.gemId === "basic_swing");
  assert.equal(sold.mana, 0);
  const offer = (shop.offers || []).find((row) => row.item?.type === "gem" && row.item?.gemKind === "skill");
  if (offer) {
    assert.equal(offer.item.mana, chargedGemMana(offer.item, player, player.equipment.mainHand, 0));
    assert.notEqual(offer.item.mana, undefined);
  }
});

test("Godot skill bar tooltips read the live mana cost", () => {
  const hud = readFileSync(path.join(root, "godot/scripts/hud.gd"), "utf8");
  assert.match(hud, /manaCost/);
  assert.match(hud, /No mana cost/);
  assert.match(hud, /func skill_slot_tooltip/);
  assert.doesNotMatch(hud, /btn\.tooltip_text = skill\n/);
});

test("browser skill bar refreshes when linked mana cost changes", () => {
  const hud = readFileSync(path.join(root, "client/hud.js"), "utf8");
  assert.match(hud, /skill\.title/);
  assert.match(hud, /skill\.manaCost/);
  assert.match(hud, /No mana cost/);
});

test("Godot gem tooltips use the charged or level-scaled mana cost", () => {
  const items = readFileSync(path.join(root, "godot/scripts/items.gd"), "utf8");
  assert.match(items, /func gem_mana_cost/);
  assert.match(items, /No mana cost/);
  const vendor = readFileSync(path.join(root, "godot/scripts/vendor_panel.gd"), "utf8");
  assert.match(vendor, /tooltip_text/);
  assert.match(vendor, /_sell_tip_item/);
  assert.match(vendor, /find_pack/);
  assert.match(items, /need > 1 and not is_gem\(item\)/);
  const hud = readFileSync(path.join(root, "godot/scripts/hud.gd"), "utf8");
  assert.match(hud, /func weapon_slot_tooltip/);
  assert.match(hud, /No mana cost/);
  const model = readFileSync(path.join(root, "client/inventory-model.js"), "utf8");
  assert.match(model, /No mana cost/);
  const shop = readFileSync(path.join(root, "client/vendor-ui.js"), "utf8");
  assert.match(shop, /gemManaLine/);
});
