// A plain shop panel. The Graphics agent owns the final look.
// This file draws itself and does not restyle the rest of the page.

export function mountVendor({ getState, send }) {
  const style = document.createElement("style");
  style.textContent = `
    .vendor-panel { position: fixed; top: 72px; right: 16px; width: 320px; max-height: calc(100vh - 96px); overflow: auto;
      background: #16130f; color: #f0e6d0; border: 1px solid #6a5a40; padding: 12px 14px; z-index: 30; font: 14px Georgia, serif; }
    .vendor-panel.vendor-hidden { display: none; }
    .vendor-panel h2 { margin: 0 0 4px; font-size: 18px; }
    .vendor-panel .vendor-sub { margin: 0 0 8px; color: #a89880; }
    .vendor-panel button { font: inherit; background: #2a241c; color: #f0e6d0; border: 1px solid #6a5a40; padding: 4px 8px; cursor: pointer; }
    .vendor-panel .vendor-row { display: flex; justify-content: space-between; gap: 8px; align-items: center; margin: 6px 0; }
    .vendor-panel .vendor-name { text-align: left; }
    .vendor-close { float: right; }
  `;
  document.head.appendChild(style);

  const root = document.createElement("aside");
  root.id = "vendor-panel";
  root.className = "vendor-panel vendor-hidden";
  root.setAttribute("aria-label", "Vendor");
  document.body.appendChild(root);

  let open = false;
  let painted = "";

  function paint() {
    const vendor = getState()?.you?.vendor;
    if (!open || !vendor) {
      root.classList.add("vendor-hidden");
      if (!vendor) open = false;
      painted = "";
      return;
    }
    const next = JSON.stringify({
      name: vendor.name,
      gold: vendor.gold,
      offers: (vendor.offers || []).map((offer) => [offer.offerId, offer.price, offer.item?.name]),
      sell: (vendor.sell || []).map((row) => [row.uid, row.qty, row.price]),
    });
    if (next === painted && !root.classList.contains("vendor-hidden")) return;
    painted = next;
    root.classList.remove("vendor-hidden");
    root.replaceChildren();
    const close = document.createElement("button");
    close.type = "button";
    close.className = "vendor-close";
    close.textContent = "Close";
    close.addEventListener("click", () => {
      open = false;
      paint();
    });
    const title = document.createElement("h2");
    title.textContent = vendor.name || "Vendor";
    const sub = document.createElement("p");
    sub.className = "vendor-sub";
    sub.textContent = `${vendor.title || "Shop"} · ${vendor.gold || 0} gold`;
    root.append(close, title, sub);

    const buyHead = document.createElement("p");
    buyHead.textContent = "For sale";
    root.appendChild(buyHead);
    for (const offer of vendor.offers || []) {
      const row = document.createElement("div");
      row.className = "vendor-row";
      const name = document.createElement("span");
      name.className = "vendor-name";
      const item = offer.item || {};
      name.textContent = `${item.name || "Item"} · ${offer.price} gold`;
      name.style.color = colorFor(item.rarity);
      const buy = document.createElement("button");
      buy.type = "button";
      buy.textContent = "Buy";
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
      name.textContent = `${row.name}${row.qty > 1 ? ` ×${row.qty}` : ""} · ${row.price} gold`;
      name.style.color = colorFor(row.rarity);
      const sell = document.createElement("button");
      sell.type = "button";
      sell.textContent = "Sell";
      sell.addEventListener("click", () => send({ type: "vendorSell", uid: row.uid }));
      line.append(name, sell);
      root.appendChild(line);
    }
  }

  return {
    onMessage(msg) {
      if (msg?.type === "events" && msg.events?.some((event) => event.kind === "vendor" && event.open)) open = true;
      if (msg?.type === "state" || msg?.type === "events") paint();
    },
    isOpen: () => open && !root.classList.contains("vendor-hidden"),
  };
}

function colorFor(rarity) {
  if (rarity === "magic") return "#3d8bff";
  if (rarity === "rare") return "#f2d230";
  if (rarity === "unique") return "#ff7a18";
  return "#f4f4f4";
}
