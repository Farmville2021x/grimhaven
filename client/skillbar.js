// A plain skill bar. client/hud.js can replace renderSkillBar.
// Keys Q, R, T, and G cast slots 0 to 3. The right mouse button casts slot 4.
// Keys 1 to 5 stay on flasks. The bar reads you.skillBar. See docs/skills-protocol.md.

const SKILL_KEYS = ["Q", "R", "T", "G", "RMB"];

// Godot sends slot, x, y, and the aimed angle. clampAim uses that angle when it is present.
export function skillCastPacket(slot, aim = {}, origin = null) {
  const x = Number(aim?.x);
  const y = Number(aim?.y);
  let angle = Number(aim?.angle);
  if (!Number.isFinite(angle) && origin && Number.isFinite(x) && Number.isFinite(y)) {
    angle = Math.atan2(y - Number(origin.y), x - Number(origin.x));
  }
  if (!Number.isFinite(angle)) angle = 0;
  return {
    type: "castSkill",
    slot,
    x: Number.isFinite(x) ? x : 0,
    y: Number.isFinite(y) ? y : 0,
    angle,
  };
}

export function renderSkillBar(buttons, skillBar, { onCast } = {}) {
  const rows = Array.isArray(skillBar) ? skillBar : [];
  buttons.forEach((btn, index) => {
    const row = rows[index] || { key: SKILL_KEYS[index], name: null, gemId: null, usable: false };
    const mark = btn.querySelector(".gem-mark");
    const name = btn.querySelector(".skill-name");
    const key = row.key || SKILL_KEYS[index];
    if (!row.gemId) {
      mark.style.color = "#6a6258";
      name.textContent = `Empty\n${key}`;
      btn.classList.remove("ready", "locked");
      btn.onclick = null;
      return;
    }
    mark.style.color = row.color || "#e0b45a";
    const label = row.name && row.name.length > 12 ? `${row.name.slice(0, 11)}…` : (row.name || "Skill");
    name.textContent = `${label}\n${key}`;
    btn.classList.toggle("ready", !!row.usable);
    btn.classList.toggle("locked", !row.usable);
    btn.onclick = () => onCast?.(index);
  });
}

export function mountSkillBar({ getState, getAim, send, onCast }) {
  const style = document.createElement("style");
  style.textContent = `
    #gem-skillbar { position: fixed; left: 50%; bottom: 118px; transform: translateX(-50%);
      display: flex; gap: 6px; z-index: 24; align-items: flex-end; }
    #gem-skillbar button { width: 64px; height: 64px; padding: 4px; cursor: pointer;
      background: #16130f; color: #f0e6d0; border: 1px solid #6a5a40; font: 11px Georgia, serif; }
    #gem-skillbar button.basic { width: 72px; cursor: default; }
    #gem-skillbar button.ready { border-color: #e0b040; }
    #gem-skillbar button.locked { opacity: 0.55; }
    #gem-skillbar .gem-mark { display: block; width: 18px; height: 22px; margin: 0 auto 2px;
      background: currentColor; clip-path: polygon(50% 0, 100% 28%, 82% 100%, 18% 100%, 0 28%); }
    #gem-skillbar .skill-name { display: block; line-height: 1.15; white-space: pre-line; }
    #skill-tip { position: fixed; z-index: 40; max-width: 280px; padding: 8px 10px;
      background: #120f0c; color: #f0e6d0; border: 1px solid #e0b040; font: 13px Georgia, serif;
      pointer-events: none; display: none; }
    #skill-tip strong { color: #f4d78a; }
    #gem-panel { position: fixed; left: 12px; top: 72px; width: 320px; max-height: calc(100vh - 110px);
      overflow: auto; z-index: 26; background: #16130f; color: #f0e6d0; border: 1px solid #6a5a40;
      padding: 10px 12px; font: 13px Georgia, serif; }
    #gem-panel.gem-hidden { display: none; }
    #gem-panel button, #gem-panel .sock { font: inherit; background: #2a241c; color: #f0e6d0;
      border: 1px solid #6a5a40; padding: 3px 6px; cursor: pointer; margin: 2px; }
    #gem-panel .sock.linked { box-shadow: inset 0 0 0 1px #e0b040; }
    #gem-panel .sock.filled { color: #f4d78a; }
    #gem-panel h2 { margin: 0; font-size: 16px; }
    #gem-panel p { margin: 6px 0; color: #c8bba6; }
    #gem-panel .gem-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 0 6px; }
    #gem-panel .gem-close { flex: 0 0 auto; }
  `;
  document.head.appendChild(style);

  const bar = document.createElement("div");
  bar.id = "gem-skillbar";
  bar.setAttribute("aria-label", "Skills");
  const tip = document.createElement("div");
  tip.id = "skill-tip";
  const panel = document.createElement("aside");
  panel.id = "gem-panel";
  panel.className = "gem-hidden";
  panel.setAttribute("aria-label", "Gems");
  document.body.append(bar, tip, panel);

  const basic = document.createElement("button");
  basic.type = "button";
  basic.className = "basic";
  basic.disabled = true;
  basic.innerHTML = `<span class="gem-mark" style="color:#e6d7b8"></span><span class="skill-name">Basic<br>Space</span>`;
  basic.title = "Your weapon's basic attack. It is always there. Socket the basic gem only if you want supports on it.";
  bar.appendChild(basic);

  const buttons = [];
  for (let i = 0; i < SKILL_KEYS.length; i++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.slot = String(i);
    btn.innerHTML = `<span class="gem-mark"></span><span class="skill-name">Empty\n${SKILL_KEYS[i]}</span>`;
    btn.addEventListener("mouseenter", (ev) => showTip(ev, i));
    btn.addEventListener("mousemove", (ev) => moveTip(ev));
    btn.addEventListener("mouseleave", hideTip);
    bar.appendChild(btn);
    buttons.push(btn);
  }

  let open = false;
  let picked = null;
  let painted = "";

  function catalog() {
    const gems = getState()?.gems || { skills: [], supports: [] };
    const map = new Map();
    for (const gem of [...(gems.skills || []), ...(gems.supports || [])]) map.set(gem.id, gem);
    return map;
  }

  function cast(slot) {
    const aim = getAim() || {};
    const row = (getState()?.you?.skillBar || [])[slot];
    onCast?.(row);
    send(skillCastPacket(slot, aim, getState()?.you));
  }

  function showTip(ev, slot) {
    const row = (getState()?.you?.skillBar || [])[slot];
    if (!row) return;
    const supports = (row.supports || []).map((sup) => sup.name).join(", ");
    const skipped = (row.skipped || [])[0] || "";
    tip.innerHTML = "";
    const title = document.createElement("strong");
    title.textContent = row.name || "Empty";
    tip.appendChild(title);
    const body = document.createElement("div");
    const mana = row.manaCost ? `${row.manaCost} mana` : "No mana cost";
    const cd = row.cooldownMs ? `${(row.cooldownMs / 1000).toFixed(1)}s cooldown` : "";
    const tags = (row.tags || []).join(", ");
    const why = row.reason === "weapon" ? "The weapon in your hand cannot use this."
      : row.reason === "mana" ? "Not enough mana."
      : row.reason === "cooldown" ? "Not ready yet."
      : "";
    body.textContent = [
      row.gemLevel ? `Gem level ${row.gemLevel}` : "",
      mana,
      cd,
      tags ? `Tags: ${tags}` : "",
      supports ? `Supports: ${supports}` : "",
      why,
      skipped,
    ].filter(Boolean).join("\n");
    body.style.whiteSpace = "pre-wrap";
    tip.appendChild(body);
    tip.style.display = "block";
    moveTip(ev);
  }

  function moveTip(ev) {
    tip.style.left = `${Math.min(window.innerWidth - 300, ev.clientX + 14)}px`;
    tip.style.top = `${Math.max(8, ev.clientY - 80)}px`;
  }

  function hideTip() {
    tip.style.display = "none";
  }

  function freeCell(you) {
    const taken = new Set();
    for (const entry of you?.inventory || []) {
      const item = entry.item || entry;
      const x = entry.x | 0;
      const y = entry.y | 0;
      const w = item.w || 1;
      const h = item.h || 1;
      for (let yy = y; yy < y + h; yy++) {
        for (let xx = x; xx < x + w; xx++) taken.add(`${xx},${yy}`);
      }
    }
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 12; x++) if (!taken.has(`${x},${y}`)) return { x, y };
    }
    return null;
  }

  function paint() {
    const you = getState()?.you;
    const board = you?.gemBoard;
    if (!open) {
      panel.classList.add("gem-hidden");
      painted = "";
      return;
    }
    panel.classList.remove("gem-hidden");
    const sig = JSON.stringify({ board, vendor: you?.vendor?.offers?.map((offer) => offer.offerId), picked });
    if (sig === painted) return;
    painted = sig;
    panel.replaceChildren();
    const title = document.createElement("h2");
    title.textContent = "Gems";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "gem-close";
    close.textContent = "Close";
    close.setAttribute("aria-label", "Close gems");
    close.addEventListener("click", () => closePanel());
    const head = document.createElement("div");
    head.className = "gem-head";
    head.append(title, close);
    const help = document.createElement("p");
    help.textContent = "Click a gem, then a linked socket (gold edge). Q, R, T, G, and the right mouse button cast the skill bar. Keys 1–5 drink flasks. Space swings your weapon.";
    panel.append(head, help);

    const packHead = document.createElement("p");
    packHead.textContent = picked ? `Selected: ${picked.name}` : "Gems in your pack";
    panel.appendChild(packHead);
    const pack = board?.pack || [];
    if (!pack.length) {
      const empty = document.createElement("p");
      empty.textContent = "No gems in the pack. Mira sells them.";
      panel.appendChild(empty);
    }
    for (const gem of pack) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = `${gem.name} · ${gem.kind === "support" ? "Support Gem" : "Skill Gem"}`;
      btn.style.color = gem.color || "#f0e6d0";
      btn.addEventListener("mouseenter", (ev) => hoverGem(ev, gem));
      btn.addEventListener("mousemove", moveTip);
      btn.addEventListener("mouseleave", hideTip);
      btn.addEventListener("click", () => {
        picked = gem;
        painted = "";
        paint();
      });
      panel.appendChild(btn);
    }

    for (const host of board?.hosts || []) {
      const head = document.createElement("p");
      const linked = (host.links || []).map((group) => group.map((n) => n + 1).join("-")).join(", ");
      head.textContent = `${host.name}${linked ? ` · linked ${linked}` : " · no links"}`;
      panel.appendChild(head);
      const linkSet = new Set((host.links || []).flat());
      for (const sock of host.sockets || []) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `sock${linkSet.has(sock.index) ? " linked" : ""}${sock.gem ? " filled" : ""}`;
        btn.textContent = sock.gem ? sock.gem.name : `Socket ${sock.index + 1}`;
        btn.addEventListener("click", () => {
          if (sock.gem) {
            const spot = freeCell(you);
            if (!spot) return;
            send({ type: "unsocketGem", item: host.uid, socketIndex: sock.index, x: spot.x, y: spot.y });
            return;
          }
          if (!picked) return;
          send({ type: "socketGem", from: picked.uid, item: host.uid, socketIndex: sock.index });
          picked = null;
        });
        if (sock.gem) {
          btn.addEventListener("mouseenter", (ev) => hoverGem(ev, sock.gem));
          btn.addEventListener("mousemove", moveTip);
          btn.addEventListener("mouseleave", hideTip);
        }
        panel.appendChild(btn);
      }
    }

    const barHead = document.createElement("p");
    barHead.textContent = "Put a socketed skill on a key";
    panel.appendChild(barHead);
    for (const gem of (board?.socketed || []).filter((row) => row.kind === "skill")) {
      SKILL_KEYS.forEach((key, slot) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = `${gem.name} → ${key}`;
        btn.addEventListener("click", () => send({ type: "setSkillSlot", slot, gemItemId: gem.uid }));
        panel.appendChild(btn);
      });
    }

    const offers = (you?.vendor?.offers || []).filter((offer) => offer.item?.type === "gem");
    if (offers.length) {
      const shop = document.createElement("p");
      shop.textContent = "Mira's gems";
      panel.appendChild(shop);
      const book = catalog();
      for (const offer of offers) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = `${offer.item.name} · ${offer.price} gold`;
        const info = book.get(offer.item.gemId);
        btn.addEventListener("mouseenter", (ev) => hoverOffer(ev, offer, info));
        btn.addEventListener("mousemove", moveTip);
        btn.addEventListener("mouseleave", hideTip);
        btn.addEventListener("click", () => send({ type: "vendorBuy", offerId: offer.offerId }));
        panel.appendChild(btn);
      }
    }
  }

  function manaLine(gem) {
    if (gem?.kind === "support") return "";
    const cost = Number(gem?.mana);
    if (!Number.isFinite(cost)) return "";
    return cost > 0 ? `${cost} mana` : "No mana cost";
  }

  function hoverGem(ev, gem) {
    tip.innerHTML = "";
    const title = document.createElement("strong");
    title.textContent = gem.name;
    const body = document.createElement("div");
    body.style.whiteSpace = "pre-wrap";
    body.textContent = [
      gem.kind === "support" ? "Support gem" : "Skill gem",
      manaLine(gem),
      gem.description || "",
      gem.downside || "",
      (gem.tags || []).join(", "),
      gem.qualityText || "",
    ].filter(Boolean).join("\n");
    tip.append(title, body);
    tip.style.display = "block";
    moveTip(ev);
  }

  function hoverOffer(ev, offer, info) {
    tip.innerHTML = "";
    const title = document.createElement("strong");
    title.textContent = offer.item.name;
    const body = document.createElement("div");
    body.style.whiteSpace = "pre-wrap";
    const offerMana = offer.item?.mana != null ? offer.item.mana : info?.mana;
    const mana = info?.kind === "support" || offer.item?.gemKind === "support"
      ? (info?.manaMultiplier ? `Mana ×${info.manaMultiplier}` : "")
      : (Number(offerMana) > 0 ? `${offerMana} mana` : "No mana cost");
    body.textContent = [
      `${offer.price} gold`,
      info?.kind === "support" ? "Support gem" : "Skill gem",
      mana,
      info?.description || "",
      info?.downside || "",
      (info?.tags || []).join(", "),
      info?.qualityText || "",
      `Needs level ${offer.item.requiredLevel || 1}`,
    ].filter(Boolean).join("\n");
    tip.append(title, body);
    tip.style.display = "block";
    moveTip(ev);
  }

  function closePanel() {
    open = false;
    picked = null;
    painted = "";
    hideTip();
    paint();
  }

  function sync() {
    renderSkillBar(buttons, getState()?.you?.skillBar, { onCast: cast });
    if (open) paint();
    else panel.classList.add("gem-hidden");
  }

  return {
    sync,
    cast,
    isOpen: () => open && !panel.classList.contains("gem-hidden"),
    close: closePanel,
    toggle() {
      if (open) closePanel();
      else {
        open = true;
        painted = "";
        paint();
      }
    },
    openShop() {
      open = true;
      painted = "";
      paint();
    },
  };
}
