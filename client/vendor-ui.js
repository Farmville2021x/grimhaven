// A plain shop panel. The Graphics agent owns the final look.
// This file draws itself and does not restyle the rest of the page.

import { gemArtMarkup } from "./inventory-icons.js";
import { gemManaLine, gemPresentation } from "./inventory-model.js";

export function mountVendor({ getState, send, onClose } = {}) {
  const style = document.createElement("style");
  style.textContent = `
    .vendor-panel { position: fixed; top: 72px; right: 16px; width: 380px; max-height: calc(100vh - 96px); overflow: auto;
      background: #16130f; color: #f0e6d0; border: 1px solid #6a5a40; padding: 12px 14px; z-index: 30; font: 14px Georgia, serif; }
    .vendor-panel.vendor-hidden { display: none; }
    .vendor-panel h2 { margin: 0; font-size: 18px; }
    .vendor-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 0 4px; }
    .vendor-close { float: none; }
    .vendor-panel .vendor-sub { margin: 0 0 8px; color: #a89880; }
    .vendor-panel button { font: inherit; background: #2a241c; color: #f0e6d0; border: 1px solid #6a5a40; padding: 4px 8px; cursor: pointer; }
    .vendor-panel .vendor-row { display: flex; justify-content: space-between; gap: 8px; align-items: center; margin: 6px 0; }
    .vendor-panel .vendor-name { text-align: left; display: flex; align-items: center; gap: 8px; min-width: 0; }
    .vendor-panel .vendor-gem { width: 22px; height: 22px; flex: 0 0 auto; }
    .vendor-panel .vendor-gem svg { width: 100%; height: 100%; display: block; }
    .vendor-panel .vendor-kind { display: block; font-size: 11px; letter-spacing: 0.04em; text-transform: uppercase; color: #c8bba6; }
    .vendor-panel .vendor-kind.support { color: #d5dde6; }
    .vendor-panel .vendor-kind.skill { color: #f0d090; }
    .vendor-panel .vendor-copy { min-width: 0; }
    #vendor-tip { position: fixed; z-index: 40; max-width: 260px; padding: 8px 10px;
      background: #120f0c; color: #f0e6d0; border: 1px solid #e0b040; font: 13px Georgia, serif;
      pointer-events: none; display: none; }
    #vendor-tip strong { color: #f4d78a; }
    #vendor-tip .vendor-tip-kind { display: block; margin-top: 2px; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; }
    .vendor-close { position: relative; z-index: 1; }
  `;
  document.head.appendChild(style);

  const root = document.createElement("aside");
  root.id = "vendor-panel";
  root.className = "vendor-panel vendor-hidden";
  root.setAttribute("aria-label", "Vendor");
  const tip = document.createElement("div");
  tip.id = "vendor-tip";
  document.body.append(root, tip);

  let open = false;
  let painted = "";
  // True once this visit has actually drawn her stock. A vendor-less snapshot
  // before that is the open event racing the next state, not "she walked off".
  let revealed = false;
  // How many empty snapshots to ignore after an open that has not drawn yet.
  let hold = 0;

  function paint() {
    const vendor = getState()?.you?.vendor;
    if (!open) {
      root.classList.add("vendor-hidden");
      hideGemTip();
      painted = "";
      return;
    }
    // The open event can arrive a moment before the snapshot that carries her stock.
    if (!vendor) return;
    revealed = true;
    hold = 0;
    const next = JSON.stringify({
      name: vendor.name,
      gold: vendor.gold,
      offers: (vendor.offers || []).map((offer) => [offer.offerId, offer.price, offer.item?.name]),
      sell: (vendor.sell || []).map((row) => [row.uid, row.qty, row.price]),
    });
    root.classList.remove("vendor-hidden");
    if (next === painted) return;
    painted = next;
    root.replaceChildren();
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "vendor-close";
    closeBtn.textContent = "Close";
    closeBtn.addEventListener("click", () => close());
    const title = document.createElement("h2");
    title.textContent = vendor.name || "Vendor";
    const sub = document.createElement("p");
    sub.className = "vendor-sub";
    sub.textContent = `${vendor.title || "Shop"} · ${vendor.gold || 0} gold`;
    const head = document.createElement("div");
    head.className = "vendor-head";
    head.append(title, closeBtn);
    root.append(head, sub);

    const buyHead = document.createElement("p");
    buyHead.textContent = "For sale";
    root.appendChild(buyHead);
    for (const offer of vendor.offers || []) {
      const row = document.createElement("div");
      row.className = "vendor-row";
      const name = document.createElement("span");
      name.className = "vendor-name";
      const item = offer.item || {};
      const gem = item.type === "gem" || item.gemId ? gemPresentation(item.gemKind) : null;
      if (gem) {
        const info = gemInfo(item.gemId);
        const tint = item.color || info?.color || (gem.kind === "support" ? "#b7c4d0" : "#e0b45a");
        const mark = document.createElement("span");
        mark.className = `vendor-gem ${gem.kind}`;
        mark.innerHTML = gemArtMarkup(gem.kind, tint);
        const copy = document.createElement("span");
        copy.className = "vendor-copy";
        const title = document.createElement("span");
        title.textContent = item.name || "Gem";
        title.style.color = tint;
        const kind = document.createElement("span");
        kind.className = `vendor-kind ${gem.kind}`;
        kind.textContent = gem.label;
        copy.append(title, kind);
        name.append(mark, copy);
        row.dataset.gemKind = gem.kind;
        if (item.gemId) row.dataset.gemId = item.gemId;
        row.addEventListener("mouseenter", (ev) => showGemTip(ev, item, gem, info, offer.price, tint));
        row.addEventListener("mousemove", moveGemTip);
        row.addEventListener("mouseleave", hideGemTip);
      } else {
        name.textContent = `${item.name || "Item"} · ${offer.price} gold`;
        name.style.color = colorFor(item.rarity);
      }
      const buy = document.createElement("button");
      buy.type = "button";
      buy.textContent = gem ? `${offer.price} gold` : "Buy";
      buy.addEventListener("click", () => send({ type: "vendorBuy", offerId: offer.offerId }));
      row.append(name, buy);
      root.appendChild(row);
    }

    const sellHead = document.createElement("p");
    sellHead.textContent = "Your pack";
    root.appendChild(sellHead);
    const sellRows = vendor.sell || [];
    if (!sellRows.length) {
      const empty = document.createElement("p");
      empty.className = "vendor-sub";
      empty.textContent = "Nothing this vendor will buy.";
      root.appendChild(empty);
    }
    for (const row of sellRows) {
      const line = document.createElement("div");
      line.className = "vendor-row";
      const name = document.createElement("span");
      name.className = "vendor-name";
      const soldGem = row.gemKind === "skill" || row.gemKind === "support" ? gemPresentation(row.gemKind) : null;
      if (soldGem) {
        const info = gemInfo(row.gemId);
        const tint = info?.color || (soldGem.kind === "support" ? "#b7c4d0" : "#e0b45a");
        const mark = document.createElement("span");
        mark.className = `vendor-gem ${soldGem.kind}`;
        mark.innerHTML = gemArtMarkup(soldGem.kind, tint);
        const copy = document.createElement("span");
        copy.className = "vendor-copy";
        const title = document.createElement("span");
        title.textContent = `${row.name}${row.qty > 1 ? ` ×${row.qty}` : ""}`;
        title.style.color = tint;
        const kind = document.createElement("span");
        kind.className = `vendor-kind ${soldGem.kind}`;
        kind.textContent = soldGem.label;
        copy.append(title, kind);
        name.append(mark, copy);
        line.dataset.gemKind = soldGem.kind;
        line.addEventListener("mouseenter", (ev) => showGemTip(ev, row, soldGem, info, row.price, tint));
        line.addEventListener("mousemove", moveGemTip);
        line.addEventListener("mouseleave", hideGemTip);
      } else {
        name.textContent = `${row.name}${row.qty > 1 ? ` ×${row.qty}` : ""} · ${row.price} gold`;
        name.style.color = colorFor(row.rarity);
      }
      const sell = document.createElement("button");
      sell.type = "button";
      sell.textContent = soldGem ? `${row.price} gold` : "Sell";
      sell.addEventListener("click", () => send({ type: "vendorSell", uid: row.uid }));
      line.append(name, sell);
      root.appendChild(line);
    }
  }

  function gemInfo(gemId) {
    const book = getState()?.gems || { skills: [], supports: [] };
    return [...(book.skills || []), ...(book.supports || [])].find((row) => row.id === gemId) || null;
  }

  function showGemTip(ev, item, gem, info, price, tint) {
    tip.replaceChildren();
    const title = document.createElement("strong");
    title.textContent = item.name || "Gem";
    title.style.color = tint || item.color || "#f4d78a";
    const kind = document.createElement("span");
    kind.className = "vendor-tip-kind";
    kind.textContent = gem.label;
    kind.style.color = gem.kind === "support" ? "#d5dde6" : "#f0d090";
    const body = document.createElement("div");
    body.style.whiteSpace = "pre-wrap";
    body.textContent = [
      gem.role,
      info?.description || "",
      info?.downside || "",
      gem.kind === "support" ? "" : gemManaLine(item.mana != null ? item.mana : info?.mana),
      `${price} gold`,
    ].filter(Boolean).join("\n");
    tip.append(title, kind, body);
    tip.style.display = "block";
    moveGemTip(ev);
  }

  function moveGemTip(ev) {
    tip.style.left = `${Math.min(window.innerWidth - 280, ev.clientX + 14)}px`;
    tip.style.top = `${Math.max(8, ev.clientY - 72)}px`;
  }

  function hideGemTip() {
    tip.style.display = "none";
  }

  function close() {
    const wasOpen = open;
    open = false;
    revealed = false;
    hold = 0;
    paint();
    if (wasOpen) onClose?.();
  }

  return {
    onMessage(msg) {
      const opening = msg?.type === "events" && msg.events?.some((event) => event.kind === "vendor" && event.open);
      if (opening) {
        open = true;
        painted = "";
        revealed = false;
        // Stock already on the client draws in paint(). An open that races
        // ahead of her stock ignores a couple of empty snapshots instead of closing.
        hold = getState()?.you?.vendor ? 0 : 2;
      }
      if (msg?.type === "state" && open && !getState()?.you?.vendor) {
        if (hold > 0) {
          hold -= 1;
          return;
        }
        close();
        return;
      }
      if (msg?.type === "state" || msg?.type === "events") paint();
    },
    close,
    isOpen: () => open && !root.classList.contains("vendor-hidden"),
  };
}

function colorFor(rarity) {
  if (rarity === "magic") return "#3d8bff";
  if (rarity === "rare") return "#f2d230";
  if (rarity === "unique") return "#ff7a18";
  return "#f4f4f4";
}
