// The bottom of the screen: a life cluster on the left, a mana cluster on the right.
// Nothing joins them across the middle, so the ground stays visible and clickable.
// The globes and trays are hand-painted stone and steel, with warm gold trim.
// No ink outline. See CREDITS.md.

import { iconMarkup } from "./inventory-icons.js";
import { RARITY_COLORS } from "/shared/codex.js";

const FLASK_SLOTS = ["flask1", "flask2", "flask3", "flask4", "flask5"];
const SKILL_SLOTS = 5;
const SKILL_LABELS = ["Q", "R", "T", "G"];
const SKILL_KEY = { q: 0, r: 1, t: 2, g: 3 };
const FOREIGN_BARS = ["flask-bar", "mana-readout", "skill-bar", "gem-bar", "gem-skill-bar", "gem-skillbar", "skillbar"];

const LIQUID = {
  life: {
    foam: "#ffe4dc",
    light: "#ff5c48",
    mid: "#c20e18",
    deep: "#3a0408",
    swirl: "rgba(255, 196, 180, 0.95)",
    empty: "rgba(48, 10, 14, 0.72)",
  },
  mana: {
    foam: "#eaf6ff",
    light: "#7ec4ff",
    mid: "#1658c8",
    deep: "#040c22",
    swirl: "rgba(214, 238, 255, 0.95)",
    empty: "rgba(8, 18, 40, 0.72)",
  },
};

const FRAME = {
  life: {
    hi: "#b89a78",
    mid: "#6a5340",
    deep: "#2e241c",
    carve: "#4a3a2c",
    carveHi: "#c4a888",
    eye: "#ffc2b4",
  },
  mana: {
    hi: "#9aa6b6",
    mid: "#4e5a6a",
    deep: "#242a32",
    carve: "#3a4452",
    carveHi: "#d0d8e2",
    eye: "#e4f2ff",
  },
};

export function mountHud({ send, getAim, onInventory, onMenu, onTree }) {
  const root = document.createElement("div");
  root.id = "grim-console";
  root.innerHTML = `
    <div class="grim-cluster grim-cluster-life">
      <div class="grim-readout life"></div>
      <div class="grim-orb life" data-globe="life">
        ${frameSvg("life")}
        <canvas class="grim-glass" aria-hidden="true"></canvas>
        ${lipSvg("life")}
        <div class="grim-hovercard"></div>
      </div>
      <div class="grim-tray grim-tray-life">
        <div class="grim-xp" title="Experience"><div class="grim-xp-fill"></div></div>
        <div class="grim-flask-row"></div>
        ${cornerSvg(["tr", "br"])}
        ${endcapSvg("life")}
        <i class="stud a"></i><i class="stud b"></i><i class="stud c"></i>
      </div>
    </div>
    <div class="grim-cluster grim-cluster-mana">
      <div class="grim-readout mana"></div>
      <div class="grim-tray grim-tray-mana">
        <div class="grim-skill-row"></div>
        <div class="grim-tools"></div>
        ${cornerSvg(["tl", "bl"])}
        ${endcapSvg("mana")}
        <i class="stud a"></i><i class="stud b"></i><i class="stud c"></i>
      </div>
      <div class="grim-orb mana" data-globe="mana">
        ${frameSvg("mana")}
        <canvas class="grim-glass" aria-hidden="true"></canvas>
        ${lipSvg("mana")}
        <div class="grim-hovercard"></div>
      </div>
    </div>
  `;
  const hud = document.getElementById("hud");
  hud.appendChild(root);

  const lifeOrb = root.querySelector(".grim-orb.life");
  const manaOrb = root.querySelector(".grim-orb.mana");
  const lifeRead = root.querySelector(".grim-readout.life");
  const manaRead = root.querySelector(".grim-readout.mana");
  const lifeCard = lifeOrb.querySelector(".grim-hovercard");
  const manaCard = manaOrb.querySelector(".grim-hovercard");
  const xpFill = root.querySelector(".grim-xp-fill");
  const xpTrack = root.querySelector(".grim-xp");
  const flaskRowEl = root.querySelector(".grim-flask-row");
  const skillRow = root.querySelector(".grim-skill-row");
  const tools = root.querySelector(".grim-tools");

  const glasses = {
    life: prepGlass(lifeOrb.querySelector("canvas")),
    mana: prepGlass(manaOrb.querySelector("canvas")),
  };
  const fill = { life: 1, mana: 1 };

  const flaskButtons = FLASK_SLOTS.map((slot, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "grim-key empty";
    btn.dataset.slot = slot;
    btn.tabIndex = -1;
    btn.innerHTML = `<span class="key">${index + 1}</span><span class="art"></span><span class="pips"></span><i class="cd"></i>`;
    btn.addEventListener("click", () => {
      if (btn.classList.contains("empty")) return;
      send?.({ type: "useFlask", slot });
    });
    flaskRowEl.appendChild(btn);
    return btn;
  });

  const skillButtons = [];
  for (let i = 0; i < SKILL_SLOTS; i++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "grim-key skill empty";
    btn.tabIndex = -1;
    btn.innerHTML = `<span class="key"></span><span class="art"></span><span class="skill-name"></span><span class="cost"></span><i class="cd"></i>`;
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (btn.dataset.skillSlot != null && btn.dataset.skillSlot !== "") {
        togglePicker(Number(btn.dataset.skillSlot));
        return;
      }
      if (btn.dataset.pack === "1") onInventory?.();
    });
    btn.addEventListener("contextmenu", (ev) => {
      if (btn.dataset.skillSlot == null || btn.dataset.skillSlot === "" || btn.dataset.gem !== "1") return;
      ev.preventDefault();
      send?.({ type: "setSkillSlot", slot: Number(btn.dataset.skillSlot), gemItemId: null });
    });
    skillRow.appendChild(btn);
    skillButtons.push(btn);
  }

  tools.append(
    toolButton("menu", "How to play (H)", menuIcon(), () => onMenu?.()),
    toolButton("bag", "Inventory (I)", bagIcon(), () => onInventory?.()),
    toolButton("tree", "Passive tree (P)", treeIcon(), () => onTree?.()),
  );
  mountSound(tools);

  const picker = document.createElement("div");
  picker.className = "grim-skill-picker hidden";
  picker.setAttribute("role", "dialog");
  picker.setAttribute("aria-label", "Choose a skill gem");
  picker.innerHTML = `<p class="grim-skill-picker-title"></p><div class="grim-skill-picker-list"></div>`;
  picker.addEventListener("click", (ev) => ev.stopPropagation());
  skillRow.appendChild(picker);
  let pickerSlot = null;
  let pickerSig = "";
  let lastYou = null;

  function closePicker() {
    pickerSlot = null;
    pickerSig = "";
    picker.classList.add("hidden");
  }

  function togglePicker(slotIndex) {
    if (pickerSlot === slotIndex && !picker.classList.contains("hidden")) {
      closePicker();
      return;
    }
    pickerSlot = slotIndex;
    paintPicker();
  }

  function paintPicker() {
    if (pickerSlot == null) return;
    const key = SKILL_LABELS[pickerSlot] || "";
    const gems = socketedSkills(lastYou);
    const bound = new Map();
    for (const row of lastYou?.gemBoard?.skills || []) {
      if (row?.gemUid) bound.set(row.gemUid, SKILL_LABELS[(Number(row.slot) || 1) - 1] || "");
    }
    const current = lastYou?.skillBar?.[pickerSlot];
    const sig = `${pickerSlot}|${gems.map((gem) => `${gem.uid}:${bound.get(gem.uid) || ""}`).join(",")}|${current?.gemId || ""}`;
    if (sig === pickerSig) {
      picker.classList.remove("hidden");
      return;
    }
    pickerSig = sig;
    const title = picker.querySelector(".grim-skill-picker-title");
    const list = picker.querySelector(".grim-skill-picker-list");
    title.textContent = `Choose a skill for ${key}`;
    list.replaceChildren();
    if (!gems.length) {
      const empty = document.createElement("p");
      empty.className = "grim-skill-picker-empty";
      empty.textContent = "Socket a skill gem in gear you are wearing.";
      list.appendChild(empty);
    }
    for (const gem of gems) {
      const choice = document.createElement("button");
      choice.type = "button";
      choice.className = "grim-skill-choice";
      const where = bound.get(gem.uid);
      choice.textContent = where ? `${gem.name} · ${where}` : gem.name;
      if (gem.color) choice.style.color = gem.color;
      choice.addEventListener("click", () => {
        send?.({ type: "setSkillSlot", slot: pickerSlot, gemItemId: gem.uid });
        closePicker();
      });
      list.appendChild(choice);
    }
    if (current?.gemId) {
      const clear = document.createElement("button");
      clear.type = "button";
      clear.className = "grim-skill-choice grim-skill-clear";
      clear.textContent = "Take off this key";
      clear.addEventListener("click", () => {
        send?.({ type: "setSkillSlot", slot: pickerSlot, gemItemId: null });
        closePicker();
      });
      list.appendChild(clear);
    }
    picker.classList.remove("hidden");
  }

  document.addEventListener("click", () => {
    if (pickerSlot != null) closePicker();
  });
  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && pickerSlot != null) closePicker();
  });

  let flaskSig = "";
  let skillSig = "";
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  function paintReadouts(you, catalog) {
    const hp = Math.max(0, Math.ceil(Number(you?.hp) || 0));
    const maxHp = Math.max(0, Math.ceil(Number(you?.maxHp) || 0));
    const lifeRatio = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
    fill.life = lifeRatio;
    lifeOrb.classList.toggle("is-low", lifeRatio > 0 && lifeRatio <= 0.35);
    lifeOrb.classList.toggle("is-dead", !!you?.dead || lifeRatio <= 0);
    const lifeLine = maxHp > 0 ? `Life ${hp}/${maxHp}` : "Life";
    lifeRead.textContent = lifeLine;
    const mana = readMana(you);
    if (mana) {
      fill.mana = mana.max > 0 ? Math.max(0, Math.min(1, mana.current / mana.max)) : 0;
      manaRead.textContent = `Mana ${Math.ceil(mana.current)}/${Math.ceil(mana.max)}`;
      manaCard.textContent = `${Math.ceil(mana.current)} / ${Math.ceil(mana.max)}`;
      manaOrb.dataset.tracked = "1";
    } else {
      fill.mana = 1;
      manaRead.textContent = "Mana";
      manaCard.textContent = "Mana";
      manaOrb.dataset.tracked = "0";
    }
    const bits = [maxHp > 0 ? `${hp} / ${maxHp}` : "Life"];
    if ((you?.bulwarkMax || 0) > 0) {
      bits.push(`Bulwark ${Math.round(you.bulwark || 0)} / ${Math.round(you.bulwarkMax)}`);
    }
    lifeCard.textContent = bits.join("  ·  ");
    lifeOrb.setAttribute("aria-label", lifeLine);
    manaOrb.setAttribute("aria-label", manaRead.textContent);

    const xp = Math.max(0, Number(you?.xp) || 0);
    const xpNext = Math.max(0, Number(you?.xpNext) || 0);
    const xpRatio = xpNext > 0 ? Math.max(0, Math.min(1, xp / xpNext)) : 0;
    xpFill.style.width = `${xpRatio * 100}%`;
    xpTrack.title = xpNext > 0 ? `Experience ${xp} / ${xpNext}` : "Experience";

  }

  function paintFlasks(you, catalog) {
    const rows = FLASK_SLOTS.map((slot, index) => describeFlask(you, slot, index, catalog));
    const sig = rows.map((row) => [
      row.filled ? "1" : "0",
      row.name,
      row.kind,
      row.charges ? `${row.charges.current}/${row.charges.max}` : "",
      row.readyIn > 0 ? "cd" : "",
      row.active > 0 ? "on" : "",
    ].join(":")).join("|");
    if (sig !== flaskSig) {
      flaskSig = sig;
      rows.forEach((row, index) => {
        const btn = flaskButtons[index];
        const art = btn.querySelector(".art");
        const pips = btn.querySelector(".pips");
        btn.classList.toggle("empty", !row.filled);
        btn.classList.toggle("is-spent", !!(row.charges && row.charges.current <= 0));
        btn.classList.toggle("cooling", row.readyIn > 0.05);
        if (!row.filled) {
          art.innerHTML = "";
          pips.innerHTML = "";
          btn.removeAttribute("data-kind");
          btn.title = `Flask ${index + 1}. Empty.`;
          btn.setAttribute("aria-label", btn.title);
          return;
        }
        btn.dataset.kind = row.kind;
        art.innerHTML = iconMarkup("flask");
        if (row.charges) pips.innerHTML = pipMarkup(row.charges);
        else pips.innerHTML = `<i class="pip on untracked"></i><i class="pip on untracked"></i><i class="pip on untracked"></i>`;
        const count = row.charges ? ` ${row.charges.current} of ${row.charges.max} charges.` : "";
        btn.title = `${row.name}.${row.effect}${count} Key ${index + 1}.`;
        btn.setAttribute("aria-label", btn.title);
      });
    }
    rows.forEach((row, index) => {
      const veil = flaskButtons[index].querySelector(".cd");
      veil.style.background = row.readyIn > 0.05 ? "rgba(0,0,0,0.45)" : "none";
    });
  }

  let bar = [];

  function paintSkills(you, catalog) {
    const gems = Array.isArray(you?.skillBar) ? you.skillBar : null;
    bar = gems ? gems.slice(0, 4) : null;
    const shown = gems
      ? [weaponAttack(you, catalog), ...[0, 1, 2, 3].map((index) => normalizeGem(gems[index], index))]
      : pad(skillsFrom(you, catalog), SKILL_SLOTS);
    const sig = shown.map((skill) => skill ? `${skill.name}:${skill.key}:${skill.gemId || ""}:${skill.icon || ""}:${skill.usable}:${skill.reason}` : "").join("|");
    if (sig !== skillSig) {
      skillSig = sig;
      skillButtons.forEach((btn, index) => {
        const skill = shown[index];
        const art = btn.querySelector(".art");
        const key = btn.querySelector(".key");
        const cost = btn.querySelector(".cost");
        const openSlot = skill?.skillSlot != null;
        btn.classList.toggle("empty", !skill || (openSlot && !skill.gemId));
        btn.classList.toggle("unusable", !!(skill && skill.gemId && skill.usable === false));
        btn.dataset.pack = skill?.opensPack ? "1" : "0";
        btn.dataset.gem = skill?.gemId ? "1" : "0";
        if (openSlot) btn.dataset.skillSlot = String(skill.skillSlot);
        else delete btn.dataset.skillSlot;
        const label = btn.querySelector(".skill-name");
        if (!skill) {
          art.innerHTML = "";
          key.textContent = "";
          if (label) label.textContent = "";
          cost.textContent = "";
          btn.title = "Empty. No skill is bound here yet.";
          btn.setAttribute("aria-label", btn.title);
          return;
        }
        key.textContent = skill.key || "";
        if (label) label.textContent = skill.gemId ? skill.name : "";
        cost.textContent = skill.manaCost > 0 ? String(skill.manaCost) : "";
        paintSkillArt(art, skill);
        btn.title = skill.title;
        btn.setAttribute("aria-label", skill.title);
      });
    }
    skillButtons.forEach((btn, index) => {
      const skill = shown[index];
      const cd = btn.querySelector(".cd");
      const ratio = skill && skill.cooldown > 0 ? Math.max(0, Math.min(1, skill.remaining / skill.cooldown)) : 0;
      cd.style.background = ratio > 0.02
        ? `conic-gradient(rgba(8,6,6,0.72) ${ratio * 360}deg, transparent 0)`
        : "none";
    });
  }

  function castSlot(slotIndex) {
    const skill = bar?.[slotIndex];
    if (!skill || !skill.gemId || skill.usable === false) return;
    const aim = getAim?.() || { x: 0, y: 0 };
    send?.({ type: "castSkill", slot: slotIndex, x: Number(aim.x) || 0, y: Number(aim.y) || 0 });
  }

  function drinkFlask(n) {
    send?.({ type: "useFlask", slot: `flask${n}` });
  }

  window.addEventListener("keydown", (ev) => {
    if (ev.repeat || ev.defaultPrevented || isTyping()) return;
    const digit = ev.key;
    if (digit >= "1" && digit <= "5") {
      // The flask branch binds these same keys and already sends useFlask.
      if (document.getElementById("flask-bar")) return;
      drinkFlask(Number(digit));
      ev.preventDefault();
      return;
    }
    const slot = SKILL_KEY[ev.key.toLowerCase()];
    if (slot == null || !bar) return;
    castSlot(slot);
    ev.preventDefault();
  });

  hideForeignBars();

  function sync(you, catalog) {
    if (!you) return;
    lastYou = you;
    paintReadouts(you, catalog || {});
    paintFlasks(you, catalog || {});
    paintSkills(you, catalog || {});
    if (pickerSlot != null) paintPicker();
    publishFoot();
  }

  let clock = 0;
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!reduceMotion) clock += dt;
    drawGlobe(glasses.life, fill.life, clock, LIQUID.life);
    drawGlobe(glasses.mana, fill.mana, clock + 1.7, LIQUID.mana);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  const ro = new ResizeObserver(() => {
    resizeGlass(glasses.life);
    resizeGlass(glasses.mana);
    publishFoot();
  });
  ro.observe(lifeOrb);
  window.addEventListener("resize", publishFoot, true);
  publishFoot();

  return { sync, root };
}

function publishFoot() {
  const orb = document.querySelector("#grim-console .grim-orb");
  const height = orb ? orb.getBoundingClientRect().height : 120;
  const foot = Math.ceil(height + 18);
  document.documentElement.style.setProperty("--hud-foot", `${foot}px`);
}

function prepGlass(canvas) {
  const ctx = canvas.getContext("2d");
  return { canvas, ctx, w: 0, h: 0 };
}

function resizeGlass(glass) {
  const rect = glass.canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(32, Math.round(rect.width * dpr));
  const h = Math.max(32, Math.round(rect.height * dpr));
  if (glass.w === w && glass.h === h) return;
  glass.w = w;
  glass.h = h;
  glass.canvas.width = w;
  glass.canvas.height = h;
}

function drawGlobe(glass, amount, time, palette) {
  resizeGlass(glass);
  const { ctx, w, h } = glass;
  if (!w || !h) return;
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.5 - 1;
  const fill = Math.max(0, Math.min(1, amount));
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const bowl = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.1, cx, cy, r);
  bowl.addColorStop(0, "rgba(255,255,255,0.14)");
  bowl.addColorStop(0.55, palette.empty);
  bowl.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = bowl;
  ctx.fillRect(0, 0, w, h);

  const surface = cy + r - fill * r * 2;
  if (fill > 0.004) {
    const amp = Math.max(1.2, r * 0.035);
    ctx.beginPath();
    ctx.moveTo(0, h + 2);
    ctx.lineTo(0, surface);
    for (let x = 0; x <= w; x += 3) {
      const wave = Math.sin(x / r * 3.1 + time * 2.2) * amp
        + Math.sin(x / r * 5.4 - time * 1.6) * amp * 0.42;
      ctx.lineTo(x, surface + wave);
    }
    ctx.lineTo(w, h + 2);
    ctx.closePath();
    const body = ctx.createLinearGradient(0, surface - r * 0.05, 0, cy + r);
    body.addColorStop(0, palette.foam);
    body.addColorStop(0.07, palette.light);
    body.addColorStop(0.42, palette.mid);
    body.addColorStop(1, palette.deep);
    ctx.fillStyle = body;
    ctx.fill();

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < 3; i++) {
      const ang = time * (0.55 + i * 0.18) + i * 2.2;
      const sx = cx + Math.cos(ang) * r * (0.22 + i * 0.1);
      const sy = Math.max(surface + r * 0.08, cy + Math.sin(ang * 0.85) * r * 0.22);
      if (sy <= surface) continue;
      const blob = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 0.28);
      blob.addColorStop(0, palette.swirl);
      blob.addColorStop(1, "rgba(255,255,255,0)");
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = blob;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 0.24, r * 0.11, ang, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    for (let i = 0; i < 4; i++) {
      const drift = (time * 0.12 + i * 0.23) % 1;
      const bx = cx + Math.sin(i * 3.7 + time * 0.8) * r * 0.38;
      const by = cy + r - drift * (cy + r - surface);
      if (by < surface + r * 0.04) continue;
      const br = r * (0.02 + (i % 3) * 0.01);
      const bubble = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.3, 0, bx, by, br);
      bubble.addColorStop(0, "rgba(255, 248, 236, 0.7)");
      bubble.addColorStop(1, "rgba(255, 248, 236, 0)");
      ctx.fillStyle = bubble;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const shine = ctx.createRadialGradient(cx - r * 0.38, cy - r * 0.46, r * 0.02, cx - r * 0.12, cy - r * 0.16, r * 0.72);
  shine.addColorStop(0, "rgba(255, 246, 224, 0.7)");
  shine.addColorStop(0.18, "rgba(255, 236, 200, 0.16)");
  shine.addColorStop(0.48, "rgba(255, 236, 200, 0)");
  ctx.fillStyle = shine;
  ctx.fillRect(0, 0, w, h);

  const glint = ctx.createRadialGradient(cx - r * 0.22, cy - r * 0.34, r * 0.02, cx - r * 0.05, cy - r * 0.08, r * 0.55);
  glint.addColorStop(0, "rgba(255, 252, 240, 0.28)");
  glint.addColorStop(1, "rgba(255, 252, 240, 0)");
  ctx.fillStyle = glint;
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.16, cy - r * 0.28, r * 0.34, r * 0.16, -0.6, 0, Math.PI * 2);
  ctx.fill();

  const rim = ctx.createRadialGradient(cx, cy, r * 0.62, cx, cy, r);
  rim.addColorStop(0, "rgba(40, 24, 16, 0)");
  rim.addColorStop(1, "rgba(36, 22, 14, 0.42)");
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function describeFlask(you, slot, index, catalog) {
  const item = you?.equipment?.[slot] || null;
  const def = item ? catalog?.[item.baseId || item.itemId] || null : null;
  const listed = Array.isArray(you?.flasks)
    ? (you.flasks.find((row) => row?.slot === slot) || you.flasks[index] || null)
    : null;
  if (listed) {
    const max = Number(listed.maxCharges);
    const filled = max > 0;
    const charges = filled && Number.isFinite(Number(listed.charges))
      ? { current: Math.max(0, Number(listed.charges)), max }
      : null;
    const name = listed.name || item?.name || def?.name || "Flask";
    const kind = flaskKind({ ...item, name, flask: item?.flask || listed.flask }, def);
    const gain = kind === "life" ? (Number(def?.flaskLife) || Number(item?.flaskLife) || 0) : (Number(item?.flaskLife) || 0);
    return {
      filled,
      name,
      kind,
      charges: filled ? (charges || readCharges(item, def)) : null,
      effect: gain > 0 ? ` Restores ${gain} life.` : "",
      readyIn: Number(listed.readyIn) || 0,
      active: Number(listed.active) || 0,
    };
  }
  if (!item) return { filled: false, name: "", kind: "", charges: null, effect: "", readyIn: 0, active: 0 };
  const kind = flaskKind(item, def);
  const gain = kind === "life" ? (Number(def?.flaskLife) || Number(item.flaskLife) || 0) : (Number(item.flaskLife) || 0);
  return {
    filled: true,
    name: item.name || def?.name || "Flask",
    kind,
    charges: readCharges(item, def),
    effect: gain > 0 ? ` Restores ${gain} life.` : "",
    readyIn: 0,
    active: 0,
  };
}

function weaponAttack(you, catalog) {
  const weapon = catalog?.[you?.weaponId];
  if (!weapon && !you?.weaponId) return null;
  const style = weapon?.style || "sword";
  const necro = style === "necro" && (you?.summonCooldown || 0) > 0;
  return {
    name: weapon?.name || "Attack",
    key: "RMB",
    icon: iconForStyle(style),
    color: RARITY_COLORS[weapon?.rarity] || "#e6d8c4",
    cooldown: necro ? you.summonCooldown : (you?.cooldown || 0),
    remaining: necro ? (you?.summonCd || 0) : (you?.attackCd || 0),
    opensPack: true,
    manaCost: 0,
    title: weapon
      ? `${weapon.name}. Right mouse or Space. Click to open your pack.`
      : "No weapon. Click to open your pack.",
  };
}

function normalizeGem(raw, index) {
  const key = raw?.key || SKILL_LABELS[index] || "";
  const tags = Array.isArray(raw?.tags) ? raw.tags.map(String) : [];
  const supports = Array.isArray(raw?.supports) ? raw.supports : [];
  const name = raw?.name || "";
  const gemId = raw?.gemId || null;
  const bits = [];
  if (name) bits.push(name);
  else bits.push(`${key}. Empty. Click to bind a socketed skill gem.`);
  if (raw?.gemLevel) bits.push(`Level ${raw.gemLevel}`);
  if (tags.length) bits.push(tags.join(", "));
  if (supports.length) bits.push(`Supports: ${supports.map((row) => row?.name || row?.gemId).filter(Boolean).join(", ")}`);
  if (Number(raw?.manaCost) > 0) bits.push(`Mana ${raw.manaCost}`);
  if (raw?.usable === false) bits.push(reasonText(raw.reason));
  return {
    key,
    name: name || key,
    gemId,
    icon: raw?.icon || null,
    tags,
    skillSlot: index,
    manaCost: Number(raw?.manaCost) || 0,
    cooldown: Number(raw?.cooldownMs) || 0,
    remaining: Number(raw?.cooldownRemainingMs) || 0,
    usable: raw?.usable,
    reason: raw?.reason || null,
    title: bits.join(" · "),
    color: tagColor(tags),
  };
}

function reasonText(reason) {
  if (reason === "mana") return "Not enough mana";
  if (reason === "weapon") return "This weapon cannot cast it";
  if (reason === "cooldown") return "Cooling down";
  return "Cannot cast";
}

function pad(list, count) {
  const out = list.slice(0, count);
  while (out.length < count) out.push(null);
  return out;
}

function paintSkillArt(art, skill) {
  art.replaceChildren();
  art.style.color = skill.color || tagColor(skill.tags);
  const src = skillIconSrc(skill);
  if (!src) {
    if (skill.gemId || skill.tags?.length) art.innerHTML = iconMarkup("gem");
    else if (skill.icon) art.innerHTML = iconMarkup(skill.icon);
    return;
  }
  const img = document.createElement("img");
  img.alt = "";
  img.src = src;
  img.addEventListener("error", () => {
    art.innerHTML = iconMarkup(skill.gemId ? "gem" : (skill.icon || "gem"));
  });
  art.appendChild(img);
}

function skillIconSrc(skill) {
  const icon = skill?.icon;
  if (typeof icon === "string" && (icon.includes("/") || icon.endsWith(".svg"))) return icon;
  if (!icon && skill?.gemId) return `/icons/gems/${encodeURIComponent(skill.gemId)}.svg`;
  return "";
}

function tagColor(tags) {
  for (const tag of tags || []) {
    const key = String(tag).toLowerCase();
    if (key === "fire") return "#e05840";
    if (key === "cold" || key === "ice") return "#6eb4e8";
    if (key === "lightning") return "#e6d15a";
    if (key === "chaos") return "#c060d0";
    if (key === "physical") return "#e4d8c4";
  }
  return "#d5cbb8";
}

function hideForeignBars() {
  const hide = () => {
    for (const id of FOREIGN_BARS) {
      const el = document.getElementById(id);
      if (el) el.style.setProperty("display", "none", "important");
    }
  };
  hide();
  const watch = new MutationObserver(hide);
  watch.observe(document.body, { childList: true, subtree: true });
}

function socketedSkills(you) {
  const listed = you?.gemBoard?.socketed;
  if (Array.isArray(listed)) return listed.filter((gem) => gem && gem.kind === "skill" && gem.uid);
  const out = [];
  for (const slot of ["mainHand", "offHand", "helmet", "body", "gloves", "boots"]) {
    for (const sock of you?.equipment?.[slot]?.sockets || []) {
      const gem = sock?.gem;
      if (gem?.uid && gem.gemKind === "skill") out.push(gem);
    }
  }
  return out;
}

function isTyping() {
  const el = document.activeElement;
  return !!(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA"));
}

function readMana(you) {
  if (!you) return null;
  const cap = Number(you.maxMana);
  const cur = Number(you.mana);
  if (Number.isFinite(cap) && cap > 0 && Number.isFinite(cur)) {
    return { current: cur, max: cap };
  }
  return null;
}

function readCharges(item, def) {
  const sources = [item, def].filter(Boolean);
  const num = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  };
  for (const src of sources) {
    const max = num(src.maxCharges ?? src.chargesMax ?? src.chargeMax ?? src.flaskCharges);
    const current = num(src.charges ?? src.chargesLeft ?? src.charge);
    if (max != null && max > 0 && current != null) {
      return { current: Math.max(0, Math.min(max, current)), max };
    }
  }
  return null;
}

function pipMarkup(charges) {
  const shown = Math.max(1, Math.min(8, Math.round(charges.max)));
  const lit = charges.max > shown
    ? Math.round((charges.current / charges.max) * shown)
    : Math.round(Math.max(0, Math.min(shown, charges.current)) * (shown / charges.max));
  let html = "";
  for (let i = 0; i < shown; i++) html += `<i class="pip${i < lit ? " on" : ""}"></i>`;
  if (charges.max > 8) html += `<b class="frac">${Math.round(charges.current)}</b>`;
  return html;
}

function flaskKind(item, def) {
  const tagged = String(item?.flask || def?.flask || "").toLowerCase();
  if (tagged === "mana" || tagged === "utility" || tagged === "hybrid" || tagged === "life") return tagged;
  const blob = `${item?.baseId || ""} ${item?.name || ""} ${def?.id || ""} ${def?.name || ""}`.toLowerCase();
  if (blob.includes("mana")) return "mana";
  if (blob.includes("quick") || blob.includes("utility") || blob.includes("speed")) return "utility";
  if (blob.includes("hybrid")) return "hybrid";
  if ((Number(def?.flaskLife) || Number(item?.flaskLife) || 0) > 0 || blob.includes("life") || blob.includes("health")) return "life";
  return "utility";
}

function skillsFrom(you, catalog) {
  const out = [];
  const lists = [];
  if (Array.isArray(you?.skills)) lists.push(...you.skills);
  if (Array.isArray(you?.abilities)) lists.push(...you.abilities);
  for (const raw of lists) {
    if (!raw || typeof raw !== "object") continue;
    const name = raw.name || raw.id || "Skill";
    out.push({
      name,
      key: raw.key || raw.hotkey || "",
      icon: raw.icon || iconForStyle(raw.style),
      color: RARITY_COLORS[raw.rarity] || "#e6d8c4",
      cooldown: Number(raw.cooldown) || 0,
      remaining: Number(raw.remaining ?? raw.cd) || 0,
      opensPack: false,
      title: raw.key ? `${name}. Key ${raw.key}.` : name,
    });
  }
  if (out.length) return out.slice(0, SKILL_SLOTS);
  const weapon = catalog?.[you?.weaponId];
  if (!weapon && !you?.weaponId) return [];
  const style = weapon?.style || "sword";
  const necro = style === "necro" && (you?.summonCooldown || 0) > 0;
  return [{
    name: weapon?.name || "Attack",
    key: "RMB",
    icon: iconForStyle(style),
    color: RARITY_COLORS[weapon?.rarity] || "#e6d8c4",
    cooldown: necro ? you.summonCooldown : (you?.cooldown || 0),
    remaining: necro ? (you?.summonCd || 0) : (you?.attackCd || 0),
    opensPack: true,
    title: weapon
      ? `${weapon.name}. Right mouse or Space. Click to open your pack.`
      : "No weapon. Click to open your pack.",
  }];
}

function iconForStyle(style) {
  if (style === "bow") return "bow";
  if (style === "magic") return "staff";
  if (style === "necro") return "charm";
  if (style === "dual") return "daggers";
  return "sword";
}

function toolButton(name, title, icon, onClick) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `grim-tool grim-tool-${name}`;
  btn.tabIndex = -1;
  btn.title = title;
  btn.setAttribute("aria-label", title);
  btn.innerHTML = icon;
  btn.addEventListener("click", onClick);
  return btn;
}

function mountSound(tools) {
  const mute = document.getElementById("btn-mute");
  if (!mute) return;
  mute.classList.add("grim-tool", "grim-tool-sound");
  mute.tabIndex = -1;
  mute.title = "Sound on";
  mute.setAttribute("aria-label", "Sound on");
  mute.innerHTML = speakerIcon(false);
  mute.addEventListener("click", () => {
    const off = mute.dataset.muted === "1";
    mute.title = off ? "Sound off" : "Sound on";
    mute.setAttribute("aria-label", mute.title);
    mute.innerHTML = speakerIcon(off);
  });
  tools.appendChild(mute);
}

function menuIcon() {
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M6 8h20v3H6zm0 6.5h20v3H6zM6 21h14v3H6z"/></svg>`;
}
function bagIcon() {
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M11 8c0-3 2-5 5-5s5 2 5 5v2h4l2 16H5L7 10h4V8zm3 0v2h4V8c0-1.2-.8-2-2-2s-2 .8-2 2z"/></svg>`;
}
function treeIcon() {
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="6" r="3.2" fill="currentColor"/><circle cx="7" cy="18" r="3.2" fill="currentColor"/><circle cx="25" cy="18" r="3.2" fill="currentColor"/><circle cx="16" cy="26" r="3.2" fill="currentColor"/><path fill="currentColor" d="M14.2 8h3.6v16h-3.6zM9 15.2l6.2-3.6 1.6 2.8-6.2 3.6zM16.2 11.6l6.2 3.6-1.6 2.8-6.2-3.6z"/></svg>`;
}
function speakerIcon(off) {
  const cross = off
    ? `<path fill="currentColor" d="M21.2 12.2l1.8-1.8 6.6 6.6-1.8 1.8zm6.6 0l1.8 1.8-6.6 6.6-1.8-1.8z"/>`
    : `<path fill="currentColor" d="M22 12c2 1.4 2 6.6 0 8v-2.2c1-.7 1-2.9 0-3.6z"/>`;
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M6 12h5l7-5v18l-7-5H6z"/>${cross}</svg>`;
}

function endcapSvg(kind) {
  const id = `grim-end-${kind}`;
  return `<svg class="grim-endcap" viewBox="0 0 40 72" aria-hidden="true">
    <defs>
      <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fff6d4"/>
        <stop offset="0.45" stop-color="#e0b45a"/>
        <stop offset="1" stop-color="#6a4420"/>
      </linearGradient>
    </defs>
    <path d="M6 8 C18 10 30 20 32 36 C30 52 18 62 6 64 C14 54 16 46 16 36 C16 26 14 18 6 8 Z" fill="url(#${id})" stroke="#3a2814" stroke-width="1"/>
    <path d="M10 16 C18 20 22 28 22 36 C22 44 18 52 10 56" fill="none" stroke="#fff6d4" stroke-width="1.2" opacity="0.8"/>
    <circle cx="14" cy="36" r="3.2" fill="#fff1c2" stroke="#6a4420" stroke-width="0.8"/>
    <path d="M28 28 C34 30 36 36 34 42" fill="none" stroke="#f0d090" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`;
}

function cornerSvg(which) {
  const paths = {
    tl: `<path d="M6 58 C6 20 8 8 40 6" fill="none" stroke="#8a6230" stroke-width="7" stroke-linecap="round"/><path d="M8 52 C10 22 16 12 36 10" fill="none" stroke="#f0d090" stroke-width="2.4" stroke-linecap="round"/><path d="M14 28 C22 18 30 16 38 18" fill="none" stroke="#fff6d4" stroke-width="1.4" stroke-linecap="round"/><circle cx="16" cy="18" r="2.4" fill="#fff1c4"/>`,
    tr: `<path d="M58 58 C58 20 56 8 24 6" fill="none" stroke="#8a6230" stroke-width="7" stroke-linecap="round"/><path d="M56 52 C54 22 48 12 28 10" fill="none" stroke="#f0d090" stroke-width="2.4" stroke-linecap="round"/><path d="M50 28 C42 18 34 16 26 18" fill="none" stroke="#fff6d4" stroke-width="1.4" stroke-linecap="round"/><circle cx="48" cy="18" r="2.4" fill="#fff1c4"/>`,
    bl: `<path d="M6 6 C6 44 8 56 40 58" fill="none" stroke="#8a6230" stroke-width="7" stroke-linecap="round"/><path d="M8 12 C10 42 16 52 36 54" fill="none" stroke="#f0d090" stroke-width="2.4" stroke-linecap="round"/><circle cx="16" cy="46" r="2.4" fill="#fff1c4"/>`,
    br: `<path d="M58 6 C58 44 56 56 24 58" fill="none" stroke="#8a6230" stroke-width="7" stroke-linecap="round"/><path d="M56 12 C54 42 48 52 28 54" fill="none" stroke="#f0d090" stroke-width="2.4" stroke-linecap="round"/><circle cx="48" cy="46" r="2.4" fill="#fff1c4"/>`,
  };
  const marks = (which || ["tl", "tr", "bl", "br"])
    .filter((cls) => paths[cls])
    .map((cls) => `<svg class="c ${cls}" viewBox="0 0 64 64" aria-hidden="true">${paths[cls]}</svg>`)
    .join("");
  return `<div class="grim-tray-corners" aria-hidden="true">${marks}</div>`;
}

function frameSvg(kind) {
  const tone = FRAME[kind];
  const stone = `grim-stone-${kind}`;
  const gold = `grim-gold-${kind}`;
  const hole = `grim-hole-${kind}`;
  return `<svg class="grim-frame" viewBox="0 0 200 200" aria-hidden="true" pointer-events="none">
    <defs>
      <radialGradient id="${stone}" cx="32%" cy="26%" r="78%">
        <stop offset="0" stop-color="${tone.hi}"/>
        <stop offset="0.4" stop-color="${tone.mid}"/>
        <stop offset="1" stop-color="${tone.deep}"/>
      </radialGradient>
      <linearGradient id="${gold}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff6d2"/>
        <stop offset="0.38" stop-color="#e0b45a"/>
        <stop offset="1" stop-color="#6a4420"/>
      </linearGradient>
      <mask id="${hole}">
        <rect width="200" height="200" fill="#fff"/>
        <circle cx="100" cy="100" r="66" fill="#000"/>
      </mask>
    </defs>
    <g mask="url(#${hole})">
      <circle cx="100" cy="100" r="98" fill="${tone.deep}"/>
      <circle cx="100" cy="100" r="93" fill="url(#${stone})"/>
      <circle cx="100" cy="100" r="84" fill="none" stroke="url(#${gold})" stroke-width="9"/>
      <circle cx="100" cy="100" r="79.2" fill="none" stroke="#fff3c8" stroke-width="1.1" opacity="0.7"/>
      <circle cx="100" cy="100" r="88.6" fill="none" stroke="#3a2816" stroke-width="1" opacity="0.55"/>
      <circle cx="100" cy="100" r="71" fill="${tone.deep}"/>
      <ellipse cx="72" cy="44" rx="28" ry="11" fill="rgba(255, 244, 214, 0.18)"/>
    </g>
  </svg>`;
}

function lipSvg(kind) {
  const lip = `grim-lipgold-${kind}`;
  const mask = `grim-lipmask-${kind}`;
  return `<svg class="grim-lip" viewBox="0 0 200 200" aria-hidden="true" pointer-events="none">
    <defs>
      <linearGradient id="${lip}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff6d4"/>
        <stop offset="0.5" stop-color="#e2b65c"/>
        <stop offset="1" stop-color="#8a5c28"/>
      </linearGradient>
      <mask id="${mask}">
        <circle cx="100" cy="100" r="73" fill="#fff"/>
        <circle cx="100" cy="100" r="65" fill="#000"/>
      </mask>
      ${dragonDefs(kind)}
    </defs>
    <g mask="url(#${mask})">
      <circle cx="100" cy="100" r="74" fill="url(#${lip})"/>
      <ellipse cx="74" cy="44" rx="20" ry="7" fill="rgba(255, 250, 230, 0.7)"/>
    </g>
    ${dragonSvg(kind)}
  </svg>`;
}

function dragonDefs(kind) {
  const bronze = `grim-bronze-${kind}`;
  const wing = `grim-wing-${kind}`;
  const cast = `grim-cast-${kind}`;
  const keep = `grim-keep-${kind}`;
  return `
    <radialGradient id="${bronze}" cx="30%" cy="24%" r="80%">
      <stop offset="0" stop-color="#fff4c8"/>
      <stop offset="0.2" stop-color="#efd088"/>
      <stop offset="0.48" stop-color="#b8883c"/>
      <stop offset="0.75" stop-color="#6e4820"/>
      <stop offset="1" stop-color="#24160e"/>
    </radialGradient>
    <linearGradient id="${wing}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffe9b0"/>
      <stop offset="0.4" stop-color="#c89642"/>
      <stop offset="1" stop-color="#4a3018"/>
    </linearGradient>
    <filter id="${cast}" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0.6" dy="1.6" stdDeviation="1.1" flood-color="#100c08" flood-opacity="0.7"/>
    </filter>
    <mask id="${keep}">
      <rect width="200" height="200" fill="#fff"/>
      <circle cx="100" cy="100" r="66" fill="#000"/>
    </mask>`;
}

function dragonSvg(kind) {
  const bronze = `url(#grim-bronze-${kind})`;
  const wingFill = `url(#grim-wing-${kind})`;
  const eye = kind === "mana" ? "#3c9bff" : "#ff2a24";
  const eyeWell = kind === "mana" ? "#061428" : "#140606";
  const mirror = kind === "mana" ? `translate(200 0) scale(-1 1)` : "";
  const head = `
    <path d="M8 26 C2 18 6 8 18 8 C14 0 6 -2 4 6 C12 4 18 8 22 12 C30 6 42 8 50 16 L64 18 L62 26 L50 28 C46 36 34 40 24 36 C14 40 6 34 8 26 Z" fill="${bronze}" stroke="#3a2410" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M20 12 L8 -2 L18 10 Z" fill="${bronze}" stroke="#3a2410" stroke-width="0.5"/>
    <path d="M16 16 L-2 8 L14 18 Z" fill="${bronze}" stroke="#3a2410" stroke-width="0.5"/>
    <path d="M22 14 C30 12 40 14 46 18" fill="none" stroke="#fff1c2" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M48 24 C56 28 60 32 50 34" fill="none" stroke="#2a160c" stroke-width="0.9"/>
    <path d="M54 22 L56 27 L58 22 M58 23 L60 28 L62 23" fill="none" stroke="#fff6dc" stroke-width="0.8" stroke-linecap="round"/>
    <circle cx="34" cy="20" r="3.4" fill="${eyeWell}"/>
    <circle cx="34.3" cy="20.2" r="1.9" fill="${eye}"/>
    <circle cx="33.4" cy="19.3" r="0.75" fill="#fff6e0"/>
    <ellipse cx="60" cy="22" rx="1.4" ry="0.9" fill="#2a140c"/>`;
  const wing = `
    <path d="M8 18 C20 4 34 2 42 10 C34 12 28 18 30 26 C42 20 52 22 56 32 C44 30 36 36 34 44 C24 36 14 34 8 40 C6 30 4 24 8 18 Z" fill="${wingFill}" stroke="#4a3016" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M12 20 C24 14 36 14 44 18 M14 24 C26 22 40 26 52 34 M12 30 C22 32 30 38 36 44" fill="none" stroke="#fff0c4" stroke-width="1.05" stroke-linecap="round" opacity="0.85"/>
    <path d="M12 20 C24 16 34 18 40 24 M14 26 C24 28 34 34 40 42" fill="none" stroke="#3a2412" stroke-width="1.3" stroke-linecap="round" opacity="0.55"/>`;
  const leg = `
    <path d="M6 8 C0 20 4 32 14 36 C8 26 10 16 18 8 C12 14 8 10 6 8 Z" fill="${bronze}" stroke="#3a2410" stroke-width="0.6"/>
    <path d="M14 32 C24 28 32 30 36 36 L30 34 L28 40 L20 36 Z" fill="#f2d7a0" stroke="#5a3c16" stroke-width="0.5"/>
    <path d="M16 34 C22 36 28 40 30 46 L24 40 L22 46 L16 40 Z" fill="#f2d7a0" stroke="#5a3c16" stroke-width="0.5"/>
    <path d="M12 36 C16 42 18 48 16 54 L18 46 L12 50 L12 40 Z" fill="#f2d7a0" stroke="#5a3c16" stroke-width="0.5"/>`;
  return `<g class="grim-dragon" pointer-events="none" transform="${mirror}" filter="url(#grim-cast-${kind})">
    <g mask="url(#grim-keep-${kind})">
      <path d="${dragonBodyPath()}" fill="${bronze}"/>
      <path d="${dragonBodyPath()}" fill="none" stroke="#fff4cc" stroke-width="1.2" opacity="0.5"/>
      <g fill="#fff1c4" opacity="0.78"><path d="${dragonScales()}"/></g>
      <g fill="#f6e0a8" stroke="#5c3c16" stroke-width="0.35"><path d="${dragonSpikes()}"/></g>
      <g transform="translate(4 62) rotate(-8)">${wing}</g>
      <g transform="translate(18 124) rotate(18)">${leg}</g>
      <g transform="translate(6 2) rotate(38 30 24)">${head}</g>
    </g>
  </g>`;
}

function dragonPolar(r, a) {
  return [+(100 + Math.cos(a) * r).toFixed(1), +(100 + Math.sin(a) * r).toFixed(1)];
}

function dragonBodyPath() {
  const a0 = -2.55;
  const a1 = -5.05;
  const steps = 42;
  const seq = (at) => {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      pts.push(dragonPolar(at(t), a0 + (a1 - a0) * t));
    }
    return pts;
  };
  const outer = seq((t) => 98 - t * 8);
  const inner = seq((t) => 80 - Math.sin(t * Math.PI) * 2);
  const f = (p) => `${p[0]} ${p[1]}`;
  let d = `M ${f(outer[0])}`;
  for (let i = 1; i < outer.length; i++) d += ` L ${f(outer[i])}`;
  for (let i = inner.length - 1; i >= 0; i--) d += ` L ${f(inner[i])}`;
  return `${d} Z`;
}

function dragonScales() {
  const a0 = -2.55;
  const a1 = -5.05;
  let d = "";
  const count = 12;
  for (let i = 0; i < count; i++) {
    const t = (i + 0.35) / count;
    const a = a0 + (a1 - a0) * t;
    const r = 94 - t * 6;
    const span = Math.abs(a1 - a0) / count * 0.62;
    const q = (rr, aa) => dragonPolar(rr, aa).join(" ");
    d += `M ${q(r - 8, a - span)} Q ${q(r + 2, a)} ${q(r - 8, a + span)} L ${q(r - 5, a)} Z `;
  }
  return d;
}

function dragonSpikes() {
  const a0 = -2.55;
  const a1 = -5.05;
  let d = "";
  for (let i = 0; i < 6; i++) {
    const t = 0.55 + i * 0.07;
    const a = a0 + (a1 - a0) * t;
    const q = (rr, aa) => dragonPolar(rr, aa).join(" ");
    d += `M ${q(94 - t * 6, a - 0.05)} L ${q(104 - t * 4, a)} L ${q(92 - t * 6, a + 0.06)} Z `;
  }
  return d;
}
