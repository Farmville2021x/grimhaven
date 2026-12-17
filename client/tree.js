// Passive tree panel. Pan, zoom, click to spend a point. Respec buttons talk to Bram's rules.
// This file builds its own DOM so the rest of the page can be restyled around it.

const STYLE_WORDS = {
  sword: "a sword",
  dual: "dual blades",
  bow: "a bow",
  magic: "a staff",
  necro: "a grave charm",
};

const ITEM_WORDS = {
  bandit_token: "Bandit Token",
  warden_crest: "Warden Crest",
  ancient_coin: "Ancient Coin",
};

export function mountTree({ send }) {
  const root = document.createElement("section");
  root.id = "grim-tree";
  root.className = "grim-hidden";
  root.innerHTML = `
    <canvas></canvas>
    <header>
      <div>
        <h2>PASSIVE TREE</h2>
        <p class="points"></p>
      </div>
      <div class="legend">
        <span><i class="s"></i>Small</span>
        <span><i class="n"></i>Notable</span>
        <span><i class="k"></i>Keystone</span>
        <span><i class="c"></i>Class</span>
      </div>
      <div class="view-tools">
        <button type="button" data-act="zoom-out">−</button>
        <button type="button" data-act="zoom-in">+</button>
        <button type="button" data-act="center">My class</button>
        <button type="button" data-act="close">Close</button>
      </div>
    </header>
    <div id="grim-tip" class="grim-hidden"></div>
    <div id="grim-classes" class="grim-hidden"></div>
    <footer>
      <p class="note"></p>
      <p class="status"></p>
      <button type="button" data-act="refund">Refund point</button>
      <button type="button" data-act="reset">Reset tree</button>
      <button type="button" data-act="class">Change class</button>
    </footer>`;
  document.body.appendChild(root);

  const canvas = root.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const pointsEl = root.querySelector(".points");
  const noteEl = root.querySelector(".note");
  const statusEl = root.querySelector(".status");
  const tip = root.querySelector("#grim-tip");
  const classRow = root.querySelector("#grim-classes");
  const refundBtn = root.querySelector("[data-act=refund]");
  const resetBtn = root.querySelector("[data-act=reset]");
  const classBtn = root.querySelector("[data-act=class]");

  let tree = null;
  let byId = new Map();
  let you = null;
  let open = false;
  let active = false;
  let hover = null;
  let lastTip = null;
  let selected = null;
  let status = "";
  const cam = { x: 0, y: 0, z: 1 };
  let drag = null;
  let raf = 0;
  let aim = null;

  function ownedSet() {
    return new Set(you?.passives || []);
  }

  function canTake(node) {
    if (!you?.classId || !node) return false;
    const owned = ownedSet();
    if (owned.has(node.id)) return false;
    if ((you.spent || 0) >= (you.points || 0)) return false;
    return (node.edges || []).some((id) => owned.has(id));
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function fit() {
    cam.x = 0;
    cam.y = 0;
    cam.z = Math.min(window.innerWidth, window.innerHeight) / 1280;
  }

  function worldPoint(ev) {
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left - rect.width / 2;
    const sy = ev.clientY - rect.top - rect.height / 2;
    return { x: cam.x + sx / cam.z, y: cam.y + sy / cam.z };
  }

  function pick(ev) {
    const p = worldPoint(ev);
    let best = null;
    let bestD = 18;
    for (const node of tree?.nodes || []) {
      const reach = node.type === "start" ? 22 : node.type === "keystone" ? 16 : node.type === "notable" ? 14 : 12;
      const d = Math.hypot(node.x - p.x, node.y - p.y);
      if (d < Math.min(bestD, reach)) {
        best = node;
        bestD = d;
      }
    }
    return best;
  }

  function colorOf(node) {
    if (node.type === "keystone") return "#8b1e1e";
    if (node.type === "notable") return "#b08d57";
    if (node.type === "start") return "#6a3d8f";
    return "#8a7f70";
  }

  function viewBounds() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pad = 30 / cam.z;
    return {
      minX: cam.x - w / (2 * cam.z) - pad,
      maxX: cam.x + w / (2 * cam.z) + pad,
      minY: cam.y - h / (2 * cam.z) - pad,
      maxY: cam.y + h / (2 * cam.z) + pad,
    };
  }

  function onScreen(node, box) {
    return node.x >= box.minX && node.x <= box.maxX && node.y >= box.minY && node.y <= box.maxY;
  }

  function draw() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const dpr = canvas.width / Math.max(1, w);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(cam.z, cam.z);
    ctx.translate(-cam.x, -cam.y);
    const owned = ownedSet();
    const box = viewBounds();
    const visible = [];
    for (const node of tree?.nodes || []) if (onScreen(node, box)) visible.push(node);
    const medallion = tree?.medallion || 0;
    if (medallion) {
      ctx.beginPath();
      ctx.arc(0, 0, medallion, 0, Math.PI * 2);
      ctx.fillStyle = "#120e10";
      ctx.fill();
      ctx.lineWidth = 16;
      ctx.strokeStyle = "#b08d57";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, medallion - 26, 0, Math.PI * 2);
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#6a3d8f";
      ctx.stroke();
    }
    const arcOf = new Map();
    for (const arc of tree?.arcs || []) arcOf.set([arc.a, arc.b].sort().join("|"), arc);
    const trace = (node, other) => {
      const arc = arcOf.get([node.id, other.id].sort().join("|"));
      ctx.moveTo(node.x, node.y);
      if (!arc) {
        ctx.lineTo(other.x, other.y);
        return;
      }
      const a0 = Math.atan2(node.y - arc.cy, node.x - arc.cx);
      let sweep = Math.atan2(other.y - arc.cy, other.x - arc.cx) - a0;
      while (sweep > Math.PI) sweep -= Math.PI * 2;
      while (sweep < -Math.PI) sweep += Math.PI * 2;
      ctx.arc(arc.cx, arc.cy, arc.r, a0, a0 + sweep, sweep < 0);
    };
    ctx.lineWidth = 2 / Math.max(0.35, cam.z);
    ctx.beginPath();
    ctx.strokeStyle = "rgba(90, 74, 52, 0.7)";
    for (const node of visible) {
      for (const id of node.edges) {
        if (id < node.id) continue;
        const other = byId.get(id);
        if (!other) continue;
        if (owned.has(node.id) && owned.has(other.id)) continue;
        trace(node, other);
      }
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.strokeStyle = "rgba(176, 141, 87, 0.95)";
    for (const node of visible) {
      if (!owned.has(node.id)) continue;
      for (const id of node.edges) {
        if (id < node.id || !owned.has(id)) continue;
        const other = byId.get(id);
        if (!other) continue;
        trace(node, other);
      }
    }
    ctx.stroke();
    const buckets = { small: [], leaf: [], notable: [], keystone: [], start: [] };
    for (const node of visible) {
      if (node.type === "small" && node.edges.length <= 1) buckets.leaf.push(node);
      else (buckets[node.type] || buckets.small).push(node);
    }
    const paint = (list, radius, fillOwned) => {
      if (!list.length) return;
      ctx.beginPath();
      for (const node of list) {
        if (fillOwned && !owned.has(node.id)) continue;
        if (!fillOwned && owned.has(node.id)) continue;
        ctx.moveTo(node.x + radius, node.y);
        ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
      }
      ctx.fill();
    };
    ctx.fillStyle = "#161210";
    paint(buckets.small, 4.2, false);
    paint(buckets.leaf, 3.3, false);
    paint(buckets.notable, 9, false);
    ctx.fillStyle = "#8a7f70";
    paint(buckets.small, 4.2, true);
    paint(buckets.leaf, 3.3, true);
    ctx.fillStyle = "#b08d57";
    paint(buckets.notable, 9, true);
    ctx.strokeStyle = "#8a7f70";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (const node of buckets.small) if (!owned.has(node.id)) {
      ctx.moveTo(node.x + 4.2, node.y);
      ctx.arc(node.x, node.y, 4.2, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.beginPath();
    for (const node of buckets.leaf) if (!owned.has(node.id)) {
      ctx.moveTo(node.x + 3.3, node.y);
      ctx.arc(node.x, node.y, 3.3, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.strokeStyle = "#e6d7c3";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (const node of buckets.notable) {
      ctx.moveTo(node.x + 9, node.y);
      ctx.arc(node.x, node.y, 9, 0, Math.PI * 2);
    }
    ctx.stroke();
    for (const node of buckets.keystone) {
      const arm = 15;
      if (owned.has(node.id)) {
        ctx.beginPath();
        ctx.fillStyle = "rgba(139, 30, 30, 0.45)";
        ctx.arc(node.x, node.y, 24, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(node.x, node.y - arm);
      ctx.lineTo(node.x + arm, node.y);
      ctx.lineTo(node.x, node.y + arm);
      ctx.lineTo(node.x - arm, node.y);
      ctx.closePath();
      ctx.fillStyle = owned.has(node.id) ? "#8b1e1e" : "#161210";
      ctx.strokeStyle = "#b08d57";
      ctx.lineWidth = selected === node.id ? 3.2 : 2.2;
      ctx.fill();
      ctx.stroke();
    }
    for (const node of buckets.start) {
      if (owned.has(node.id)) {
        ctx.beginPath();
        ctx.fillStyle = "rgba(106, 61, 143, 0.4)";
        ctx.arc(node.x, node.y, 24, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(node.x, node.y, 16, 0, Math.PI * 2);
      ctx.fillStyle = owned.has(node.id) ? "#6a3d8f" : "#161210";
      ctx.strokeStyle = "#6a3d8f";
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#e6d7c3";
      ctx.font = "600 22px Cinzel, Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(node.name.replace(/ start$/i, "").toUpperCase(), node.x, node.y - 34);
    }
    ctx.restore();
  }

  function frameTree() {
    const nodes = tree?.nodes || [];
    if (!nodes.length) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const node of nodes) {
      minX = Math.min(minX, node.x);
      maxX = Math.max(maxX, node.x);
      minY = Math.min(minY, node.y);
      maxY = Math.max(maxY, node.y);
    }
    aim = {
      x: (minX + maxX) / 2,
      y: (minY + maxY) / 2,
      z: Math.max(0.08, Math.min((window.innerWidth - 40) / (maxX - minX + 80), (window.innerHeight - 150) / (maxY - minY + 80))),
    };
  }

  function centerClass() {
    const node = byId.get(you?.classId ? `start_${you.classId}` : "");
    if (!node) {
      frameTree();
      return;
    }
    aim = { x: node.x, y: node.y, z: 0.9 };
  }

  function loop() {
    if (!open) return;
    if (aim) {
      cam.x += (aim.x - cam.x) * 0.18;
      cam.y += (aim.y - cam.y) * 0.18;
      cam.z += (aim.z - cam.z) * 0.18;
      if (Math.hypot(aim.x - cam.x, aim.y - cam.y) < 1 && Math.abs(aim.z - cam.z) < 0.01) {
        cam.x = aim.x;
        cam.y = aim.y;
        cam.z = aim.z;
        aim = null;
      }
    }
    draw();
    if (aim || drag) raf = requestAnimationFrame(loop);
    else raf = 0;
  }

  function poke() {
    if (!open) return;
    if (!raf) raf = requestAnimationFrame(loop);
  }

  function showTip(node, ev) {
    if (!node) {
      tip.classList.add("grim-hidden");
      return;
    }
    const owned = ownedSet();
    const kind = node.travel ? "Path" : node.type === "small" ? "Small node" : node.type === "notable" ? "Notable" : node.type === "keystone" ? "Keystone" : "Class start";
    const styles = node.weaponStyle == null ? [] : Array.isArray(node.weaponStyle) ? node.weaponStyle : [node.weaponStyle];
    const gate = styles.length ? `Only while you hold ${styles.map((s) => STYLE_WORDS[s] || s).join(" or ")}.` : "";
    const stateText = node.type === "start" && you?.classId && node.id === `start_${you.classId}`
      ? "Your starting point. It costs nothing."
      : owned.has(node.id)
        ? "Taken."
        : canTake(node)
          ? "Click to spend 1 point."
          : "Out of reach.";
    tip.innerHTML = "";
    const title = document.createElement("strong");
    title.textContent = node.name || "Node";
    const kindEl = document.createElement("div");
    kindEl.className = "kind";
    kindEl.textContent = kind;
    tip.append(title, kindEl);
    if (node.text) {
      const p = document.createElement("p");
      p.textContent = node.text;
      tip.append(p);
    }
    if (node.drawback) {
      const p = document.createElement("p");
      p.className = "bad";
      p.textContent = node.drawback;
      tip.append(p);
    }
    if (gate) {
      const p = document.createElement("p");
      p.textContent = gate;
      tip.append(p);
    }
    const live = liveLine(node);
    if (live) {
      const p = document.createElement("p");
      p.className = "live";
      p.textContent = live;
      tip.append(p);
    }
    const foot = document.createElement("p");
    foot.textContent = stateText;
    tip.append(foot);
    if (ev && ev.clientX != null) lastTip = { clientX: ev.clientX, clientY: ev.clientY };
    tip.classList.remove("grim-hidden");
    const x = Math.min((ev.clientX || 0) + 16, window.innerWidth - 300);
    const y = Math.min((ev.clientY || 0) + 16, window.innerHeight - 180);
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  }

  function liveLine(node) {
    const stats = node?.stats;
    if (!stats || !you) return "";
    if (stats.soulMax) return `Right now: ${you.souls || 0} / ${you.soulsMax || stats.soulMax} Souls.`;
    if (stats.momentum) return `Right now: Momentum +${Math.round((you.momentum || 0) * 100)}%.`;
    if (stats.witherStack) {
      const max = you.targetWitherMax || stats.witherMax || 10;
      return `Right now: your target has ${you.targetWither || 0} / ${max} wither stacks.`;
    }
    if (stats.painStore) return `Right now: ${Math.round(you.painStored || 0)} damage stored, up to your maximum life.`;
    if (stats.killFrenzy) return `Right now: Frenzy ${you.frenzy || 0} / ${you.frenzyMax || stats.killFrenzyMax || 10}.`;
    return "";
  }

  function costLine(price) {
    if (!price) return "";
    if (price.free) return "free";
    return (price.costs || []).map((cost) => `${cost.qty} ${ITEM_WORDS[cost.itemId] || cost.itemId}`).join(" and ");
  }

  function refreshChrome() {
    const points = you?.points || 0;
    const spent = you?.spent || 0;
    const bonus = you?.bonusPoints || 0;
    const extra = bonus > 0 ? ` · ${bonus} extra` : "";
    pointsEl.textContent = you?.classId
      ? `${points - spent} points left · ${spent} spent of ${points}${extra}`
      : "Choose a class to start the tree.";
    const near = !!you?.nearBram;
    if (!you?.classId) noteEl.textContent = "Your class is only where you start. Any weapon still works.";
    else if (!near) noteEl.textContent = "You can spend points anywhere. Refunds, resets, and class changes happen beside Bram.";
    else if (you.respec?.refund?.free) noteEl.textContent = "Bram will change your tree for free through level 10.";
    else noteEl.textContent = `Beside Bram: refund ${costLine(you.respec?.refund)}, reset ${costLine(you.respec?.reset)}, change class ${costLine(you.respec?.classChange)}.`;
    statusEl.textContent = status;
    const owned = ownedSet();
    refundBtn.disabled = !near || !selected || !owned.has(selected) || selected === `start_${you?.classId}`;
    resetBtn.disabled = !near || !you?.classId;
    classBtn.disabled = !near || !you?.classId;
  }

  function openPanel() {
    if (!active || document.body.dataset.grimClass === "1") return;
    open = true;
    root.classList.remove("grim-hidden");
    resize();
    if (!cam.fitted) {
      frameTree();
      if (aim) {
        cam.x = aim.x;
        cam.y = aim.y;
        cam.z = aim.z;
        aim = null;
      }
      cam.fitted = true;
    }
    refreshChrome();
    cancelAnimationFrame(raf);
    raf = 0;
    poke();
  }

  function close() {
    open = false;
    classRow.classList.add("grim-hidden");
    tip.classList.add("grim-hidden");
    root.classList.add("grim-hidden");
    cancelAnimationFrame(raf);
  }

  root.addEventListener("click", (ev) => {
    const act = ev.target?.dataset?.act;
    if (act === "close") close();
    if (act === "zoom-in") { cam.z = Math.min(2.6, cam.z * 1.25); poke(); }
    if (act === "zoom-out") { cam.z = Math.max(0.08, cam.z / 1.25); poke(); }
    if (act === "center") { centerClass(); poke(); }
    if (act === "refund" && selected) send({ type: "respec", mode: "refund", nodeId: selected });
    if (act === "reset") send({ type: "respec", mode: "reset" });
    if (act === "class") {
      classRow.classList.toggle("grim-hidden");
      if (!classRow.classList.contains("grim-hidden")) fillClasses();
    }
  });

  function fillClasses() {
    classRow.innerHTML = "";
    for (const cls of tree?.classes || []) {
      if (cls.id === you?.classId) continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = cls.name;
      btn.addEventListener("click", () => {
        send({ type: "respec", mode: "class", classId: cls.id });
        classRow.classList.add("grim-hidden");
      });
      classRow.appendChild(btn);
    }
  }

  canvas.addEventListener("wheel", (ev) => {
    if (!open) return;
    ev.preventDefault();
    const before = worldPoint(ev);
    cam.z = Math.max(0.08, Math.min(2.6, cam.z * (ev.deltaY > 0 ? 0.9 : 1.1)));
    poke();
    const after = worldPoint(ev);
    cam.x += before.x - after.x;
    cam.y += before.y - after.y;
  }, { passive: false });

  canvas.addEventListener("pointerdown", (ev) => {
    aim = null;
    drag = { x: ev.clientX, y: ev.clientY, moved: false, pointer: ev.pointerId };
    canvas.setPointerCapture(ev.pointerId);
    poke();
  });
  canvas.addEventListener("pointermove", (ev) => {
    const node = pick(ev);
    hover = node?.id || null;
    showTip(node, ev);
    if (!drag) return;
    const dx = ev.clientX - drag.x;
    const dy = ev.clientY - drag.y;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (drag.moved) {
      cam.x -= dx / cam.z;
      cam.y -= dy / cam.z;
      drag.x = ev.clientX;
      drag.y = ev.clientY;
      canvas.style.cursor = "grabbing";
    }
  });
  canvas.addEventListener("pointerup", (ev) => {
    const moved = drag?.moved;
    drag = null;
    canvas.style.cursor = "grab";
    if (moved) return;
    const node = pick(ev);
    if (!node) return;
    if (canTake(node)) {
      selected = node.id;
      send({ type: "allocate", nodeId: node.id });
      return;
    }
    selected = node.id;
    refreshChrome();
  });
  canvas.addEventListener("pointerleave", () => tip.classList.add("grim-hidden"));

  window.addEventListener("resize", () => { if (open) resize(); });

  window.addEventListener("keydown", (ev) => {
    if (document.body.dataset.grimClass === "1") {
      ev.stopImmediatePropagation();
      return;
    }
    if (document.body.dataset.grimMenu === "1") {
      const field = document.activeElement;
      const typing = !!(field && (field.tagName === "INPUT" || field.tagName === "TEXTAREA"));
      if (!typing) ev.stopImmediatePropagation();
      return;
    }
    const key = ev.key.toLowerCase();
    const field = document.activeElement;
    const typing = !!(field && (field.tagName === "INPUT" || field.tagName === "TEXTAREA"));
    if (open) {
      if (!typing && (key === "p" || key === "escape")) {
        ev.preventDefault();
        close();
      }
      ev.stopImmediatePropagation();
      return;
    }
    if (key === "p" && active && !typing) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      openPanel();
    }
  }, true);

  return {
    setTree(passives) {
      tree = passives || null;
      byId = new Map((tree?.nodes || []).map((node) => [node.id, node]));
      active = !!tree;
    },
    setYou(next) {
      you = next || null;
      if (open) {
        refreshChrome();
        poke();
        if (hover && !tip.classList.contains("grim-hidden")) showTip(byId.get(hover), lastTip || { clientX: 24, clientY: 24 });
      }
    },
    setStatus(text) {
      status = text || "";
      if (open) statusEl.textContent = status;
    },
    isOpen: () => open,
    dismiss() {
      if (open) close();
    },
  };
}
