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
        <span><i class="s"></i>Small · Common</span>
        <span><i class="n"></i>Notable · Magic</span>
        <span><i class="c"></i>Class · Rare</span>
        <span><i class="k"></i>Keystone · Unique</span>
      </div>
      <button type="button" data-act="close">Close</button>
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
  let selected = null;
  let status = "";
  const cam = { x: 0, y: 0, z: 1 };
  let drag = null;
  let raf = 0;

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

  // Loot tiers, in order: Common white, Magic blue, Rare yellow, Unique orange.
  const TIER = {
    small: { color: "#f4f4f4", name: "Common" },
    notable: { color: "#4d8dff", name: "Magic" },
    start: { color: "#f0d24a", name: "Rare" },
    keystone: { color: "#ff7a1a", name: "Unique" },
  };

  function colorOf(node) {
    return (TIER[node.type] || TIER.small).color;
  }

  function draw() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(cam.z, cam.z);
    ctx.translate(-cam.x, -cam.y);
    const owned = ownedSet();
    ctx.lineWidth = 2;
    for (const node of tree?.nodes || []) {
      for (const id of node.edges || []) {
        if (id < node.id) continue;
        const other = byId.get(id);
        if (!other) continue;
        const hot = owned.has(node.id) && owned.has(id);
        ctx.strokeStyle = hot ? "rgba(176, 141, 87, 0.95)" : "rgba(90, 74, 52, 0.55)";
        ctx.beginPath();
        ctx.moveTo(node.x, node.y);
        ctx.lineTo(other.x, other.y);
        ctx.stroke();
      }
    }
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 280);
    for (const node of tree?.nodes || []) {
      const on = owned.has(node.id);
      const avail = canTake(node);
      const col = colorOf(node);
      ctx.save();
      ctx.translate(node.x, node.y);
      ctx.globalAlpha = on || avail || node.type !== "small" ? 1 : 0.72;
      if (on || avail) {
        ctx.shadowColor = col;
        ctx.shadowBlur = on ? 16 : 8 + pulse * 8;
      }
      ctx.fillStyle = on ? col : "rgba(13, 11, 10, 0.9)";
      ctx.strokeStyle = avail ? "#e6d7c3" : col;
      ctx.lineWidth = selected === node.id ? 4 : 2;
      if (node.type === "keystone") {
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(11, 0);
        ctx.lineTo(0, 11);
        ctx.lineTo(-11, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        const r = node.type === "start" ? 15 : node.type === "notable" ? 8 : 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#b08d57";
    ctx.font = "600 18px Cinzel, Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const node of tree?.nodes || []) {
      if (node.type !== "start") continue;
      const len = Math.hypot(node.x, node.y) || 1;
      const label = node.name.replace(/ start$/i, "").toUpperCase();
      ctx.fillText(label, (node.x / len) * (len + 78), (node.y / len) * (len + 78));
    }
    ctx.fillStyle = "rgba(176, 141, 87, 0.45)";
    ctx.font = "600 14px Cinzel, Georgia, serif";
    ctx.fillText("HEART", 0, 0);
    ctx.restore();
  }

  function loop() {
    if (!open) return;
    draw();
    raf = requestAnimationFrame(loop);
  }

  function showTip(node, ev) {
    if (!node) {
      tip.classList.add("grim-hidden");
      return;
    }
    const owned = ownedSet();
    const tier = TIER[node.type] || TIER.small;
    const kind = node.type === "small" ? "Small node" : node.type === "notable" ? "Notable" : node.type === "keystone" ? "Keystone" : "Class start";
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
    kindEl.style.color = tier.color;
    kindEl.textContent = `${kind} · ${tier.name}`;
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
    const foot = document.createElement("p");
    foot.textContent = stateText;
    tip.append(foot);
    tip.classList.remove("grim-hidden");
    const x = Math.min(ev.clientX + 16, window.innerWidth - 300);
    const y = Math.min(ev.clientY + 16, window.innerHeight - 180);
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  }

  function costLine(price) {
    if (!price) return "";
    if (price.free) return "free";
    return (price.costs || []).map((cost) => `${cost.qty} ${ITEM_WORDS[cost.itemId] || cost.itemId}`).join(" and ");
  }

  function refreshChrome() {
    const points = you?.points || 0;
    const spent = you?.spent || 0;
    pointsEl.textContent = you?.classId
      ? `${points - spent} points left · ${spent} spent of ${points}`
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
      fit();
      cam.fitted = true;
    }
    refreshChrome();
    cancelAnimationFrame(raf);
    loop();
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
    cam.z = Math.max(0.35, Math.min(2.8, cam.z * (ev.deltaY > 0 ? 0.9 : 1.1)));
    const after = worldPoint(ev);
    cam.x += before.x - after.x;
    cam.y += before.y - after.y;
  }, { passive: false });

  canvas.addEventListener("pointerdown", (ev) => {
    drag = { x: ev.clientX, y: ev.clientY, moved: false, pointer: ev.pointerId };
    canvas.setPointerCapture(ev.pointerId);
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
      if (open) refreshChrome();
    },
    setStatus(text) {
      status = text || "";
      if (open) statusEl.textContent = status;
    },
    isOpen: () => open,
  };
}
