// The inventory panel. Drag, click, and right-click stay in the browser.
// Equipping a weapon you already carry still tells the current server,
// so the fighter in the world changes weapon. Armour waits for the Loot agent.
// Switch client/inventory-source.js to "live" when their snapshot arrives.

import { assetUrl } from "./asset-url.js";
import { gemArtMarkup, iconMarkup } from "./inventory-icons.js";
import {
  EQUIPMENT_SLOTS,
  GRID_COLS,
  GRID_ROWS,
  applyEquip,
  applyMove,
  applySocket,
  applyUnequip,
  applyUnsocket,
  canPlace,
  cloneLoadout,
  describeItem,
  emptyEquipment,
  entryAt,
  equipMessage,
  familyOfSlot,
  findHost,
  fromLive,
  itemFitsSlot,
  itemSize,
  linkCaption,
  mergeOwnedWeapons,
  moveMessage,
  quickEquip,
  quickUnequip,
  rarityStyle,
  showcaseLoadout,
  socketBars,
  socketColumns,
  socketGemMessage,
  socketLayout,
  unequipMessage,
  unsocketGemMessage,
} from "./inventory-model.js";
import { INVENTORY_SOURCE } from "./inventory-source.js";

let cell = 32;
let gap = 3;
const PREVIEW = new URLSearchParams(location.search).get("pack") === "preview";
const DOLL_SLOTS = ["mainHand", "offHand", "helmet", "amulet", "body", "ring1", "ring2", "gloves", "belt", "boots"];
const FLASK_SLOTS = ["flask1", "flask2", "flask3", "flask4", "flask5"];

const EMPTY_ICON = {
  mainHand: "sword",
  offHand: "lantern",
  helmet: "helmet",
  body: "body",
  gloves: "gloves",
  boots: "boots",
  belt: "belt",
  amulet: "amulet",
  ring1: "ring",
  ring2: "ring",
  flask1: "flask",
  flask2: "flask",
  flask3: "flask",
  flask4: "flask",
  flask5: "flask",
};

const SLOT_LABEL = {
  mainHand: "Main hand",
  offHand: "Off hand",
  helmet: "Helmet",
  body: "Body armour",
  gloves: "Gloves",
  boots: "Boots",
  belt: "Belt",
  amulet: "Amulet",
  ring1: "Ring",
  ring2: "Ring",
  flask1: "Flask",
  flask2: "Flask",
  flask3: "Flask",
  flask4: "Flask",
  flask5: "Flask",
};

function boneTint(hex) {
  const body = String(hex || "").trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(body)) return "";
  const src = [0, 2, 4].map((index) => parseInt(body.slice(index, index + 2), 16));
  const bone = [196, 184, 164];
  const mix = bone.map((value, index) => Math.round(value * 0.72 + src[index] * 0.28));
  return `#${mix.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

function ensureCss() {
  if (document.getElementById("grim-inventory-css")) return;
  const link = document.createElement("link");
  link.id = "grim-inventory-css";
  link.rel = "stylesheet";
  link.href = "/inventory.css";
  document.head.appendChild(link);
}

function statue(flip) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 80 170");
  svg.setAttribute("aria-hidden", "true");
  if (flip) svg.style.transform = "scaleX(-1)";
  svg.innerHTML = `
    <path fill="#14110e" stroke="#5a4a38" stroke-width="1.2" d="M40 14c9 0 15 7 15 15 0 5-2 9-5 11 8 4 13 13 13 24v30H17V64c0-11 5-20 13-24-3-2-5-6-5-11 0-8 6-15 15-15z"/>
    <path fill="#100e0c" stroke="#5a4a38" d="M24 96h32l8 22H16z"/>
    <rect x="12" y="118" width="56" height="8" fill="#1a1612" stroke="#6e5a38"/>
    <rect x="6" y="128" width="68" height="7" fill="#12100e" stroke="#6e5a38"/>
    <path d="M48 70l16 8-2 4-14-6v22h-4V70z" fill="#2a241c" stroke="#8a7044" stroke-width="0.8"/>
  `;
  return svg;
}

export function attachInventory({ hud, send, getYou, getCatalog, onOpenChange }) {
  ensureCss();
  const root = document.createElement("aside");
  root.id = "grim-inventory";
  root.className = "grim-inventory hidden";
  root.setAttribute("aria-label", "Inventory");
  root.innerHTML = `
    <img class="grim-inv-frame" alt="" draggable="false" src="${assetUrl("/textures/inventory-frame.png")}" />
    <div class="grim-inv-shell">
      <div class="grim-corners" aria-hidden="true">
        <svg class="c tl" viewBox="0 0 64 64"><path d="M6 58V10h8v40h40v8z" fill="#8a7044"/><path d="M14 50V18h6v26h26v6z" fill="#c4a46a"/><path d="M8 22c10 2 16 8 18 18" fill="none" stroke="#e0c080" stroke-width="2"/></svg>
        <svg class="c tr" viewBox="0 0 64 64"><path d="M58 58V10h-8v40H10v8z" fill="#8a7044"/><path d="M50 50V18h-6v26H18v6z" fill="#c4a46a"/><path d="M56 22c-10 2-16 8-18 18" fill="none" stroke="#e0c080" stroke-width="2"/></svg>
        <svg class="c bl" viewBox="0 0 64 64"><path d="M6 6v48h8V14h40V6z" fill="#8a7044"/><path d="M14 14v32h6V20h26v-6z" fill="#c4a46a"/><path d="M8 42c10-2 16-8 18-18" fill="none" stroke="#e0c080" stroke-width="2"/></svg>
        <svg class="c br" viewBox="0 0 64 64"><path d="M58 6v48h-8V14H10V6z" fill="#8a7044"/><path d="M50 14v32h-6V20H18v-6z" fill="#c4a46a"/><path d="M56 42c-10-2-16-8-18-18" fill="none" stroke="#e0c080" stroke-width="2"/></svg>
      </div>
      <header class="grim-inv-banner">
        <h2>INVENTORY</h2>
        <button type="button" class="grim-inv-close" aria-label="Close inventory">×</button>
      </header>
      <div class="grim-doll">
        <div class="grim-statues"></div>
        <div class="grim-doll-grid"></div>
      </div>
      <div class="grim-flasks"></div>
      <div class="grim-grid-wrap">
        <div class="grim-grid"></div>
        <div class="grim-grid-items"></div>
      </div>
      <p class="grim-inv-note"></p>
    </div>
    <div class="grim-tip hidden" role="tooltip"></div>
  `;
  hud.appendChild(root);

  const statues = root.querySelector(".grim-statues");
  statues.append(statue(false), statue(true));
  const doll = root.querySelector(".grim-doll-grid");
  const flaskRow = root.querySelector(".grim-flasks");
  const grid = root.querySelector(".grim-grid");
  const wrap = root.querySelector(".grim-grid-wrap");
  const itemsLayer = root.querySelector(".grim-grid-items");
  const note = root.querySelector(".grim-inv-note");
  const tip = root.querySelector(".grim-tip");
  const footprint = document.createElement("div");
  footprint.className = "grim-footprint hidden";
  itemsLayer.appendChild(footprint);

  const dollWrap = root.querySelector(".grim-doll");

  const slotEls = new Map();
  for (const id of DOLL_SLOTS) {
    const el = document.createElement("div");
    el.className = `grim-slot grim-slot-${id}`;
    el.dataset.slot = id;
    doll.appendChild(el);
    slotEls.set(id, el);
  }
  for (const id of FLASK_SLOTS) {
    const el = document.createElement("div");
    el.className = "grim-flask";
    el.dataset.slot = id;
    flaskRow.appendChild(el);
    slotEls.set(id, el);
  }

  for (let y = 0; y < GRID_ROWS; y++) {
    for (let x = 0; x < GRID_COLS; x++) {
      const cell = document.createElement("div");
      cell.className = "grim-cell";
      grid.appendChild(cell);
    }
  }

  const ghost = document.createElement("div");
  ghost.className = "grim-inv-ghost hidden";
  document.body.appendChild(ghost);

  let model = PREVIEW ? showcaseLoadout() : { equipment: emptyEquipment(), inventory: [] };
  let open = false;
  let drag = null;
  let liveSig = "";
  let noteTimer = 0;

  root.querySelector(".grim-inv-close").addEventListener("click", () => setOpen(false));
  window.addEventListener("keydown", (ev) => {
    if (ev.key !== "Alt" || !open) return;
    root.classList.add("alt-sockets");
  });
  window.addEventListener("keyup", (ev) => {
    if (ev.key === "Alt") root.classList.remove("alt-sockets");
  });
  window.addEventListener("blur", () => root.classList.remove("alt-sockets"));
  root.addEventListener("pointerdown", onPointerDown);
  root.addEventListener("pointermove", onPointerMove);
  root.addEventListener("pointerup", onPointerUp);
  root.addEventListener("pointercancel", onPointerUp);
  root.addEventListener("contextmenu", onContext);
  root.addEventListener("pointerover", onOver);
  root.addEventListener("pointerout", onOut);

  function restingNote() {
    return "Drag or click to move gear. Hold Alt to see sockets. A gem in your pack can drop onto an empty socket.";
  }

  function setNote(text, sticky) {
    note.textContent = text || restingNote();
    clearTimeout(noteTimer);
    if (!sticky && text) noteTimer = setTimeout(() => { note.textContent = restingNote(); }, 2200);
  }

  function setOpen(next) {
    open = !!next;
    root.classList.toggle("hidden", !open);
    if (!open) hideTip();
    onOpenChange?.(open);
    if (open) {
      setNote("", true);
      fitPanel();
    }
  }

  function applyGridSize() {
    const width = GRID_COLS * cell + (GRID_COLS - 1) * gap;
    const height = GRID_ROWS * cell + (GRID_ROWS - 1) * gap;
    wrap.style.width = `${width}px`;
    wrap.style.height = `${height}px`;
    grid.style.width = `${width}px`;
    grid.style.height = `${height}px`;
    grid.style.gridTemplateColumns = `repeat(${GRID_COLS}, ${cell}px)`;
    grid.style.gridTemplateRows = `repeat(${GRID_ROWS}, ${cell}px)`;
    grid.style.gap = `${gap}px`;
    root.style.setProperty("--cell", `${cell}px`);
    if (dollWrap) dollWrap.style.height = `${Math.round(cell * 5.6)}px`;
    if (flaskRow) flaskRow.style.height = `${Math.round(cell * 1.45)}px`;
  }

  function shellInner() {
    const shell = root.querySelector(".grim-inv-shell");
    const rect = shell.getBoundingClientRect();
    const style = getComputedStyle(shell);
    return {
      left: rect.left + parseFloat(style.paddingLeft),
      right: rect.right - parseFloat(style.paddingRight),
      top: rect.top + parseFloat(style.paddingTop),
      bottom: rect.bottom - parseFloat(style.paddingBottom),
      chromeX: parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth),
    };
  }

  function cellsInsideFrame() {
    const inner = shellInner();
    if (inner.right - inner.left < 20) return false;
    for (const el of grid.children) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return false;
      if (rect.left < inner.left - 0.5 || rect.right > inner.right + 0.5) return false;
      if (rect.top < inner.top - 0.5 || rect.bottom > inner.bottom + 0.5) return false;
    }
    return true;
  }

  function contentWidth() {
    const shell = root.querySelector(".grim-inv-shell");
    const style = getComputedStyle(shell);
    return shell.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  }

  function hugWidth(maxW) {
    const shell = root.querySelector(".grim-inv-shell");
    const shellStyle = getComputedStyle(shell);
    const rootStyle = getComputedStyle(root);
    const shellChrome = shell.offsetWidth - shell.clientWidth + parseFloat(shellStyle.paddingLeft) + parseFloat(shellStyle.paddingRight);
    const rootChrome = root.offsetWidth - root.clientWidth + parseFloat(rootStyle.paddingLeft) + parseFloat(rootStyle.paddingRight);
    const gridW = GRID_COLS * cell + (GRID_COLS - 1) * gap;
    root.style.width = `${Math.min(maxW, Math.max(360, Math.ceil(gridW + shellChrome + rootChrome)))}px`;
  }

  function fitPanel() {
    const margin = 28;
    const styles = getComputedStyle(document.documentElement);
    const mapSideValue = Number.parseFloat(styles.getPropertyValue("--map-side"));
    const mapSide = Number.isFinite(mapSideValue) ? mapSideValue : 196;
    const maxW = Math.min(Math.floor(window.innerWidth * 0.42), window.innerWidth - mapSide - margin);
    // Leave the minimap, life globe, mana globe, and the bar uncovered.
    const foot = Number.parseFloat(styles.getPropertyValue("--hud-foot"));
    const reserved = Number.isFinite(foot) ? foot : 0;
    const maxBottom = window.innerHeight - reserved;
    const wasHidden = root.classList.contains("hidden");
    if (wasHidden) {
      root.style.visibility = "hidden";
      root.classList.remove("hidden");
    }
    root.style.top = `${margin}px`;
    root.style.right = `${mapSide}px`;
    root.style.height = "auto";
    root.style.width = `${maxW}px`;
    cell = 32;
    applyGridSize();
    let size = Math.floor((contentWidth() - (GRID_COLS - 1) * gap) / GRID_COLS);
    size = Math.max(16, Math.min(64, size));
    const place = (next) => {
      cell = next;
      root.style.width = `${maxW}px`;
      applyGridSize();
      hugWidth(maxW);
    };
    place(size);
    const fits = () => {
      const rect = root.getBoundingClientRect();
      const frame = root.querySelector(".grim-inv-frame");
      const frameRect = frame ? frame.getBoundingClientRect() : rect;
      return rect.top >= margin - 1
        && frameRect.right <= window.innerWidth - mapSide + 8
        && frameRect.bottom <= maxBottom + 0.5
        && cellsInsideFrame();
    };
    while (size > 16 && !fits()) {
      size -= 1;
      place(size);
    }
    if (wasHidden) {
      root.classList.add("hidden");
      root.style.visibility = "";
    }
    if (open) paint();
  }

  function sync() {
    const you = getYou?.() || null;
    const catalog = getCatalog?.() || {};
    if (PREVIEW) return;
    if (INVENTORY_SOURCE === "live") {
      if (!you || !you.equipment || !Array.isArray(you.inventory)) return;
      const liveGrid = you.inventory.length === 0 || you.inventory.every((row) => row && Number.isInteger(row.x) && row.item);
      if (!liveGrid) return;
      const next = fromLive(you, catalog);
      const sig = JSON.stringify(next);
      if (sig === liveSig) return;
      if (drag) return;
      liveSig = sig;
      model = next;
      if (open) paint();
      return;
    }
    const next = mergeOwnedWeapons(model, you, catalog);
    if (next.inventory.length === model.inventory.length) return;
    if (drag) return;
    model = next;
    if (open) paint();
  }

  function paint() {
    for (const id of EQUIPMENT_SLOTS) fillSlot(slotEls.get(id), id, model.equipment[id]);
    itemsLayer.querySelectorAll(".grim-item").forEach((node) => node.remove());
    for (const entry of model.inventory) {
      itemsLayer.appendChild(renderItem(entry.item, "grid", entry));
    }
  }

  function fillSlot(el, id, item) {
    el.replaceChildren();
    el.classList.toggle("filled", !!item);
    const label = item ? `${SLOT_LABEL[id]}, ${item.name}` : `${SLOT_LABEL[id]}, empty`;
    el.setAttribute("aria-label", label);
    if (!item) {
      const mark = document.createElement("div");
      mark.className = "grim-watermark";
      mark.innerHTML = iconMarkup(EMPTY_ICON[id], id === "flask1" ? "life" : id === "flask2" ? "mana" : "");
      el.appendChild(mark);
      return;
    }
    el.appendChild(renderItem(item, "slot", { slot: id }));
  }

  function fillArt(el, item) {
    el.replaceChildren();
    const fallback = () => {
      el.innerHTML = item?.gem
        ? gemArtMarkup(item.gemKind, item.color)
        : iconMarkup(item?.icon, item?.flask, item?.color);
    };
    if (item?.iconUrl) {
      const img = document.createElement("img");
      img.className = "grim-icon";
      img.alt = "";
      img.draggable = false;
      img.src = item.iconUrl;
      img.addEventListener("error", fallback);
      el.appendChild(img);
      return;
    }
    fallback();
  }

  function renderItem(item, kind, extra) {
    const el = document.createElement("div");
    el.className = "grim-item";
    el.dataset.kind = kind;
    el.dataset.uid = item.uid;
    el.dataset.rarity = item.rarity;
    const look = rarityStyle(item.rarity);
    el.style.borderColor = look.color;
    if (item.flask) el.dataset.flask = item.flask;
    if (item.gem) {
      el.dataset.gem = "1";
      el.dataset.gemKind = item.gemKind === "support" ? "support" : "skill";
      const tint = boneTint(item.color);
      if (tint) el.style.setProperty("--gem-tint", tint);
    }
    if (kind === "slot") el.dataset.slot = extra.slot;
    if (kind === "grid") {
      el.dataset.x = String(extra.x);
      el.dataset.y = String(extra.y);
      const size = itemSize(item);
      el.style.left = `${extra.x * (cell + gap)}px`;
      el.style.top = `${extra.y * (cell + gap)}px`;
      el.style.width = `${size.w * cell + (size.w - 1) * gap}px`;
      el.style.height = `${size.h * cell + (size.h - 1) * gap}px`;
    }
    const art = document.createElement("div");
    art.className = "grim-art";
    fillArt(art, item);
    el.appendChild(art);
    const sockets = socketLayer(item, false);
    if (sockets) {
      el.classList.add("has-sockets");
      el.appendChild(sockets);
    }
    const wide = item.w > 1 || item.h > 1 || kind === "slot";
    if (wide) {
      const name = document.createElement("div");
      name.className = "grim-item-name";
      name.textContent = item.name;
      el.appendChild(name);
    }
    if (item.qty > 1) {
      const qty = document.createElement("div");
      qty.className = "grim-qty";
      qty.textContent = String(item.qty);
      el.appendChild(qty);
    }
    return el;
  }

  function draggedItem() {
    if (!drag) return null;
    if (drag.kind === "socket") {
      const host = findHost(model, drag.hostUid);
      return host?.sockets?.[drag.socketIndex]?.gem || null;
    }
    if (drag.kind === "slot") return model.equipment[drag.slot];
    return entryAt(model.inventory, drag.x, drag.y)?.item || null;
  }

  function onPointerDown(ev) {
    if (ev.button !== 0) return;
    const socketEl = ev.target.closest?.(".grim-socket");
    if (socketEl && root.contains(socketEl)) {
      if (socketEl.dataset.filled !== "1") return;
      ev.preventDefault();
      ev.stopPropagation();
      hideTip();
      drag = {
        pointerId: ev.pointerId,
        startX: ev.clientX,
        startY: ev.clientY,
        moved: false,
        kind: "socket",
        hostUid: socketEl.dataset.hostUid,
        socketIndex: Number(socketEl.dataset.socketIndex),
        slot: "",
        x: 0,
        y: 0,
        grabDx: 0,
        grabDy: 0,
        el: socketEl,
      };
      socketEl.setPointerCapture?.(ev.pointerId);
      return;
    }
    const itemEl = ev.target.closest?.(".grim-item");
    if (!itemEl || !root.contains(itemEl)) return;
    ev.preventDefault();
    ev.stopPropagation();
    hideTip();
    const kind = itemEl.dataset.kind;
    const cell = cellFromPoint(ev.clientX, ev.clientY);
    drag = {
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      moved: false,
      kind,
      slot: itemEl.dataset.slot || "",
      x: Number(itemEl.dataset.x),
      y: Number(itemEl.dataset.y),
      grabDx: 0,
      grabDy: 0,
      el: itemEl,
    };
    if (kind === "grid" && cell) {
      drag.grabDx = cell.x - drag.x;
      drag.grabDy = cell.y - drag.y;
    }
    itemEl.setPointerCapture?.(ev.pointerId);
  }

  function onPointerMove(ev) {
    if (!drag || ev.pointerId !== drag.pointerId) return;
    if (!drag.moved && Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY) > 4) {
      drag.moved = true;
      drag.el.dataset.dragging = "1";
      drag.el.style.pointerEvents = "none";
    }
    if (!drag.moved) return;
    const item = draggedItem();
    if (!item) return;
    ghost.classList.remove("hidden");
    ghost.style.left = `${ev.clientX}px`;
    ghost.style.top = `${ev.clientY}px`;
    ghost.style.borderColor = item.gem ? (item.color || "#d23a3a") : rarityStyle(item.rarity).color;
    ghost.style.color = item.gem ? (boneTint(item.color) || "#c8bfb2") : "#c8bfb2";
    fillArt(ghost, item);
    if (item.gem) {
      root.classList.add("gem-drag");
      for (const el of slotEls.values()) el.classList.remove("grim-slot-ok", "grim-slot-no");
    } else {
      root.classList.remove("gem-drag");
      markSlots(item);
    }
    markFootprint(item, ev.clientX, ev.clientY);
  }

  function onPointerUp(ev) {
    if (!drag || ev.pointerId !== drag.pointerId) return;
    const info = drag;
    const item = draggedItem();
    endDrag();
    if (!info.moved) {
      if (info.kind === "socket") return;
      if (info.kind === "grid") activateGrid(info.x, info.y);
      else activateSlot(info.slot);
      return;
    }
    if (!item) return;
    const socketHit = socketFromPoint(ev.clientX, ev.clientY);
    const slotEl = slotFromPoint(ev.clientX, ev.clientY);
    const cell = cellFromPoint(ev.clientX, ev.clientY);
    if (info.kind === "grid" && item.gem && socketHit) {
      const socketIndex = Number(socketHit.dataset.socketIndex);
      const hostUid = socketHit.dataset.hostUid;
      finish(applySocket(model, info.x, info.y, hostUid, socketIndex), socketGemMessage(item.uid, hostUid, socketIndex));
      return;
    }
    if (info.kind === "socket") {
      if (cell && insideGrid(ev.clientX, ev.clientY)) {
        const result = applyUnsocket(model, info.hostUid, info.socketIndex, cell.x, cell.y);
        const placed = result.ok ? result.state.inventory.find((row) => row.item.uid === item.uid) : null;
        finish(result, placed ? unsocketGemMessage(info.hostUid, info.socketIndex, placed.x, placed.y) : null);
        return;
      }
      setNote("Drop the gem in the pack.");
      return;
    }
    if (info.kind === "grid" && item.gem && slotEl) {
      setNote("Drop a gem on a socket.");
      return;
    }
    if (info.kind === "grid" && slotEl) {
      const slot = slotEl.dataset.slot;
      finish(applyEquip(model, info.x, info.y, slot), equipMessage(item.uid, slot));
      return;
    }
    if (info.kind === "slot" && cell && insideGrid(ev.clientX, ev.clientY)) {
      const result = applyUnequip(model, info.slot, cell.x - info.grabDx, cell.y - info.grabDy);
      const placed = result.ok ? result.state.inventory.find((row) => row.item.uid === item.uid) : null;
      finish(result, placed ? unequipMessage(info.slot, placed.x, placed.y) : null);
      return;
    }
    if (info.kind === "grid" && cell && insideGrid(ev.clientX, ev.clientY)) {
      const toX = cell.x - info.grabDx;
      const toY = cell.y - info.grabDy;
      finish(applyMove(model, info.x, info.y, toX, toY), moveMessage(item.uid, toX, toY));
      return;
    }
    if (info.kind === "slot" && slotEl) setNote("Drop it in the pack first.");
  }

  function onContext(ev) {
    const socketEl = ev.target.closest?.(".grim-socket");
    if (socketEl && root.contains(socketEl)) {
      ev.preventDefault();
      ev.stopPropagation();
      if (socketEl.dataset.filled !== "1") return;
      const hostUid = socketEl.dataset.hostUid;
      const socketIndex = Number(socketEl.dataset.socketIndex);
      const gem = findHost(model, hostUid)?.sockets?.[socketIndex]?.gem;
      const result = applyUnsocket(model, hostUid, socketIndex, null, null);
      const placed = result.ok && gem ? result.state.inventory.find((row) => row.item.uid === gem.uid) : null;
      finish(result, placed ? unsocketGemMessage(hostUid, socketIndex, placed.x, placed.y) : null);
      return;
    }
    const itemEl = ev.target.closest?.(".grim-item");
    if (!itemEl || !root.contains(itemEl)) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (itemEl.dataset.kind === "grid") activateGrid(Number(itemEl.dataset.x), Number(itemEl.dataset.y));
    else activateSlot(itemEl.dataset.slot);
  }

  function activateGrid(x, y) {
    const entry = entryAt(model.inventory, x, y);
    if (!entry) return;
    const result = quickEquip(model, entry.x, entry.y);
    let slot = "";
    if (result.ok) {
      for (const id of EQUIPMENT_SLOTS) {
        if (result.state.equipment[id]?.uid === entry.item.uid) slot = id;
      }
    }
    finish(result, slot ? equipMessage(entry.item.uid, slot) : null);
  }

  function activateSlot(slotId) {
    const item = model.equipment[slotId];
    if (!item) return;
    const result = quickUnequip(model, slotId);
    const placed = result.ok ? result.state.inventory.find((row) => row.item.uid === item.uid) : null;
    finish(result, placed ? unequipMessage(slotId, placed.x, placed.y) : null);
  }

  function finish(result, message) {
    if (!result.ok) {
      setNote(result.reason);
      paint();
      return;
    }
    const prev = model;
    if (INVENTORY_SOURCE === "live") {
      if (message) send?.(message);
      setNote("", true);
      return;
    }
    model = result.state;
    if (message) send?.(message);
    legacyWeapon(prev, result.state);
    setNote("", true);
    paint();
  }

  function legacyWeapon(prev, next) {
    const held = next.equipment.mainHand;
    if (!held?.id || held.id === prev.equipment.mainHand?.id) return;
    if (familyOfSlot("mainHand") && !itemFitsSlot(held, "mainHand")) return;
    const you = getYou?.();
    const owned = (you?.inventory || []).find((slot) => slot.itemId === held.id && slot.uid);
    if (owned) send?.({ type: "equip", uid: owned.uid });
  }

  function endDrag() {
    if (drag?.el) {
      drag.el.style.pointerEvents = "";
      delete drag.el.dataset.dragging;
    }
    drag = null;
    ghost.classList.add("hidden");
    footprint.classList.add("hidden");
    root.classList.remove("gem-drag");
    for (const el of slotEls.values()) el.classList.remove("grim-slot-ok", "grim-slot-no");
  }

  function markSlots(item) {
    for (const [id, el] of slotEls) {
      const ok = itemFitsSlot(item, id);
      el.classList.toggle("grim-slot-ok", ok);
      el.classList.toggle("grim-slot-no", !ok);
    }
  }

  function markFootprint(item, clientX, clientY) {
    const cell = insideGrid(clientX, clientY) ? cellFromPoint(clientX, clientY) : null;
    if (!cell) {
      footprint.classList.add("hidden");
      return;
    }
    const toX = cell.x - (drag?.grabDx || 0);
    const toY = cell.y - (drag?.grabDy || 0);
    const size = itemSize(item);
    const ignore = drag?.kind === "grid" ? item.uid : undefined;
    const ok = canPlace(model.inventory, item, toX, toY, ignore);
    footprint.classList.remove("hidden");
    footprint.classList.toggle("bad", !ok);
    footprint.style.left = `${toX * (cell + gap)}px`;
    footprint.style.top = `${toY * (cell + gap)}px`;
    footprint.style.width = `${size.w * cell + (size.w - 1) * gap}px`;
    footprint.style.height = `${size.h * cell + (size.h - 1) * gap}px`;
  }

  function insideGrid(clientX, clientY) {
    const rect = wrap.getBoundingClientRect();
    return clientX >= rect.left && clientY >= rect.top && clientX < rect.right && clientY < rect.bottom;
  }

  function cellFromPoint(clientX, clientY) {
    const rect = wrap.getBoundingClientRect();
    const x = Math.floor((clientX - rect.left) / (cell + gap));
    const y = Math.floor((clientY - rect.top) / (cell + gap));
    if (x < 0 || y < 0 || x >= GRID_COLS || y >= GRID_ROWS) return null;
    return { x, y };
  }

  function socketFromPoint(clientX, clientY) {
    const stack = document.elementsFromPoint(clientX, clientY);
    for (const el of stack) {
      if (el === ghost || el === footprint) continue;
      if (el.dataset?.dragging === "1") continue;
      const socket = el.closest?.(".grim-socket");
      if (socket && root.contains(socket)) return socket;
    }
    return null;
  }

  function slotFromPoint(clientX, clientY) {
    const stack = document.elementsFromPoint(clientX, clientY);
    for (const el of stack) {
      if (el === ghost || el === footprint) continue;
      if (el.dataset?.dragging === "1") continue;
      const slot = el.closest?.("[data-slot]");
      if (slot && root.contains(slot) && !slot.classList.contains("grim-item")) return slot;
    }
    return null;
  }

  function onOver(ev) {
    if (drag?.moved) return;
    const itemEl = ev.target.closest?.(".grim-item");
    if (!itemEl || !root.contains(itemEl)) return;
    const item = itemFromEl(itemEl);
    if (item) showTip(item, ev);
  }

  function onOut(ev) {
    const itemEl = ev.target.closest?.(".grim-item");
    if (!itemEl) return;
    const next = ev.relatedTarget?.closest?.(".grim-item");
    if (next === itemEl) return;
    hideTip();
  }

  function itemFromEl(itemEl) {
    if (itemEl.dataset.kind === "slot") return model.equipment[itemEl.dataset.slot];
    return entryAt(model.inventory, Number(itemEl.dataset.x), Number(itemEl.dataset.y))?.item || null;
  }

  function showTip(item, ev) {
    const info = describeItem(item);
    if (!info) return;
    tip.classList.remove("hidden");
    tip.replaceChildren();
    const name = document.createElement("div");
    name.className = "grim-tip-name";
    name.textContent = info.name;
    name.style.color = info.color;
    const tier = document.createElement("div");
    tier.className = "grim-tip-tier";
    tier.textContent = info.label;
    tier.style.color = info.color;
    tip.append(name, tier);
    if (info.shape) {
      const mark = document.createElement("div");
      mark.className = `grim-tip-gem ${info.shape}`;
      mark.innerHTML = gemArtMarkup(info.gemKind, info.color);
      tip.appendChild(mark);
    }
    if (info.role) {
      const role = document.createElement("p");
      role.className = "grim-tip-role";
      role.textContent = info.role;
      tip.appendChild(role);
    }
    if (info.baseName) {
      const base = document.createElement("div");
      base.className = "grim-tip-base";
      base.textContent = info.baseName;
      tip.appendChild(base);
    }
    if (info.lines.length) {
      const list = document.createElement("ul");
      for (const line of info.lines) {
        const li = document.createElement("li");
        li.textContent = line;
        list.appendChild(li);
      }
      tip.appendChild(list);
    }
    if (info.description) {
      const body = document.createElement("p");
      body.textContent = info.description;
      tip.appendChild(body);
    }
    if (item.sockets?.length) {
      const board = socketLayer(item, true);
      if (board) tip.appendChild(board);
      const caption = linkCaption(item);
      if (caption) {
        const line = document.createElement("div");
        line.className = "grim-tip-links";
        line.textContent = caption;
        tip.appendChild(line);
      }
    }
    const pad = 14;
    const width = 240;
    let left = ev.clientX + 16;
    let top = ev.clientY + 18;
    if (left + width > window.innerWidth - 8) left = ev.clientX - width - pad;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, top)}px`;
  }

  function hideTip() {
    tip.classList.add("hidden");
  }

  function socketLayer(item, large) {
    const layout = socketLayout(item);
    if (!layout.length) return null;
    const cols = socketColumns(item);
    const rows = Math.max(1, Math.ceil(layout.length / cols));
    const layer = document.createElement("div");
    layer.className = large ? "grim-socket-board" : "grim-socket-mini";
    if (large) {
      layer.style.width = `${cols * 52}px`;
      layer.style.height = `${rows * 48}px`;
    } else {
      layer.style.aspectRatio = `${cols} / ${rows}`;
    }
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${cols} ${rows}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("class", "grim-link-svg");
    for (const bar of socketBars(item)) {
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", String(bar.a.col + 0.5));
      line.setAttribute("y1", String(bar.a.row + 0.5));
      line.setAttribute("x2", String(bar.b.col + 0.5));
      line.setAttribute("y2", String(bar.b.row + 0.5));
      const gemA = item.sockets?.[bar.a.index]?.gem;
      const gemB = item.sockets?.[bar.b.index]?.gem;
      if (gemA?.gemKind === "support" || gemB?.gemKind === "support") line.setAttribute("class", "is-support");
      svg.appendChild(line);
    }
    layer.appendChild(svg);
    for (const sock of layout) {
      const dot = document.createElement("button");
      dot.type = "button";
      const gemKind = sock.gem?.gemKind === "support" ? "support" : sock.gem ? "skill" : "";
      dot.className = "grim-socket" + (sock.gem ? ` filled is-${gemKind}` : "");
      dot.dataset.socketIndex = String(sock.index);
      dot.dataset.hostUid = item.uid;
      dot.style.left = `${((sock.col + 0.5) / cols) * 100}%`;
      dot.style.top = `${((sock.row + 0.5) / rows) * 100}%`;
      dot.setAttribute("aria-label", sock.gem ? `${sock.gem.name} in socket ${sock.index + 1}` : `Empty socket ${sock.index + 1}`);
      if (sock.gem) {
        dot.dataset.filled = "1";
        dot.style.background = sock.gem.color || "#d23a3a";
        dot.style.color = sock.gem.color || "#d23a3a";
      }
      layer.appendChild(dot);
    }
    return layer;
  }

  setNote("", true);
  const cssLink = document.getElementById("grim-inventory-css");
  cssLink?.addEventListener("load", fitPanel);
  fitPanel();
  requestAnimationFrame(fitPanel);
  window.addEventListener("resize", fitPanel);
  return {
    setOpen,
    sync,
    isOpen: () => open,
    // Used by nothing in the game. Kept so a test page can read the sample.
    debugLoadout: () => cloneLoadout(model),
  };
}
