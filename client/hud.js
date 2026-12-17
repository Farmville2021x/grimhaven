// The bottom of the screen: life globe, mana globe, flasks, and the weapon.
// The globes and the bar are hand-painted stone and steel, with warm gold trim.
// No ink outline. See CREDITS.md.

import { gemArtMarkup, iconMarkup, mouseArtMarkup } from "./inventory-icons.js";
import { RARITY_COLORS } from "/shared/codex.js";

const FLASK_SLOTS = ["flask1", "flask2", "flask3", "flask4", "flask5"];
const SKILL_LABELS = ["Q", "R", "T", "G", "RMB"];
const SKILL_SLOTS = SKILL_LABELS.length + 1;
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
    <div class="grim-orb life" data-globe="life">
      ${frameSvg("life")}
      <canvas class="grim-glass" aria-hidden="true"></canvas>
      ${lipSvg("life")}
      <div class="grim-hovercard"></div>
    </div>
    <div class="grim-dock">
      <div class="grim-xp" title="Experience"><div class="grim-xp-fill"></div></div>
      <div class="grim-dock-row">
        <div class="grim-flask-row"></div>
        <div class="grim-held" aria-hidden="true"></div>
        <div class="grim-skill-row"></div>
        <div class="grim-tools"></div>
      </div>
      ${cornerSvg()}
    </div>
    <div class="grim-orb mana" data-globe="mana">
      ${frameSvg("mana")}
      <canvas class="grim-glass" aria-hidden="true"></canvas>
      ${lipSvg("mana")}
      <div class="grim-hovercard"></div>
    </div>
    <div class="grim-readout life"></div>
    <div class="grim-readout mana"></div>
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
      ev.preventDefault();
      if (btn.dataset.skillSlot == null || btn.dataset.skillSlot === "" || btn.dataset.gem !== "1") return;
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
    const keyName = key === "RMB" ? "the right mouse button" : key;
    const gems = socketedSkills(lastYou);
    const supports = socketedSupports(lastYou);
    const bound = new Map();
    for (const row of lastYou?.gemBoard?.skills || []) {
      if (row?.gemUid) bound.set(row.gemUid, SKILL_LABELS[(Number(row.slot) || 1) - 1] || "");
    }
    const current = lastYou?.skillBar?.[pickerSlot];
    const sig = `${pickerSlot}|${gems.map((gem) => `${gem.uid}:${bound.get(gem.uid) || ""}`).join(",")}|${supports.length}|${current?.gemId || ""}`;
    if (sig === pickerSig) {
      picker.classList.remove("hidden");
      return;
    }
    pickerSig = sig;
    const title = picker.querySelector(".grim-skill-picker-title");
    const list = picker.querySelector(".grim-skill-picker-list");
    title.textContent = `Choose a skill gem for ${keyName}`;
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
      const pip = document.createElement("span");
      pip.className = "grim-gem-pip skill";
      pip.style.setProperty("--pip", gem.color || "#e0b45a");
      pip.innerHTML = gemArtMarkup("skill", gem.color || "#e0b45a");
      const label = document.createElement("span");
      label.className = "grim-skill-choice-name";
      const where = bound.get(gem.uid);
      label.textContent = where ? `${gem.name} · ${where}` : gem.name;
      const kind = document.createElement("span");
      kind.className = "grim-skill-choice-kind";
      kind.textContent = "Skill Gem";
      choice.append(pip, label, kind);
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
      clear.textContent = pickerSlot === 4 ? "Clear the right mouse button" : "Take off this key";
      clear.addEventListener("click", () => {
        send?.({ type: "setSkillSlot", slot: pickerSlot, gemItemId: null });
        closePicker();
      });
      list.appendChild(clear);
    }
    if (supports.length) {
      const note = document.createElement("p");
      note.className = "grim-skill-picker-note";
      note.textContent = supports.length === 1
        ? `${supports[0].name} is a support gem. It stays in its socket and changes the skill it is linked to.`
        : "Support gems stay in their sockets. They change the skill they are linked to, and they are not cast from this bar.";
      list.appendChild(note);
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
    bar = gems ? gems.slice(0, SKILL_LABELS.length) : null;
    const shown = gems
      ? [weaponAttack(you, catalog), ...SKILL_LABELS.map((_, index) => normalizeGem(gems[index], index))]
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
        btn.classList.toggle("is-mouse", skill?.key === "RMB");
        btn.dataset.key = skill?.key || "";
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
    key: "Space",
    icon: iconForStyle(style),
    color: RARITY_COLORS[weapon?.rarity] || "#e6d8c4",
    cooldown: necro ? you.summonCooldown : (you?.cooldown || 0),
    remaining: necro ? (you?.summonCd || 0) : (you?.attackCd || 0),
    opensPack: true,
    manaCost: 0,
    title: weapon
      ? `${weapon.name}. Hold Space to swing. Click to open your pack.`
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
  else if (key === "RMB") bits.push("Right mouse. Empty. Click to bind a socketed skill gem. Until you bind one, right-click swings your weapon.");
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
    if (skill.key === "RMB" && !skill.gemId) art.innerHTML = mouseArtMarkup();
    else if (skill.gemId || skill.tags?.length) art.innerHTML = gemArtMarkup("skill", skill.color);
    else if (skill.icon) art.innerHTML = iconMarkup(skill.icon);
    return;
  }
  const img = document.createElement("img");
  img.alt = "";
  img.src = src;
  img.addEventListener("error", () => {
    art.innerHTML = skill.gemId ? gemArtMarkup("skill", skill.color) : (skill.key === "RMB" ? mouseArtMarkup() : iconMarkup(skill.icon || "gem"));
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

function socketedByKind(you, kind) {
  const listed = you?.gemBoard?.socketed;
  if (Array.isArray(listed)) return listed.filter((gem) => gem && gem.kind === kind && gem.uid);
  const out = [];
  for (const slot of ["mainHand", "offHand", "helmet", "body", "gloves", "boots"]) {
    for (const sock of you?.equipment?.[slot]?.sockets || []) {
      const gem = sock?.gem;
      if (gem?.uid && gem.gemKind === kind) out.push(gem);
    }
  }
  return out;
}

function socketedSkills(you) {
  return socketedByKind(you, "skill");
}

function socketedSupports(you) {
  return socketedByKind(you, "support");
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
      key: "Space",
      icon: iconForStyle(style),
      color: RARITY_COLORS[weapon?.rarity] || "#e6d8c4",
      cooldown: necro ? you.summonCooldown : (you?.cooldown || 0),
      remaining: necro ? (you?.summonCd || 0) : (you?.attackCd || 0),
      opensPack: true,
      title: weapon
        ? `${weapon.name}. Hold Space to swing. Click to open your pack.`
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

function cornerSvg() {
  const one = (cls, body) => `<svg class="c ${cls}" viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
  const tl = `<path d="M4 60V6h16v10H14v34h40v10z" fill="#8a6230"/><path d="M8 50V12h8v30h30v8z" fill="#f0d090"/><path d="M10 16h22v4H14v16h-4z" fill="#fff6d4"/>`;
  const tr = `<path d="M60 60V6H44v10h6v34H10v10z" fill="#8a6230"/><path d="M56 50V12h-8v30H18v8z" fill="#f0d090"/><path d="M54 16H32v4h18v16h4z" fill="#fff6d4"/>`;
  const bl = `<path d="M4 4v54h16V48H14V14h40V4z" fill="#8a6230"/><path d="M8 14v38h8V22h30v-8z" fill="#f0d090"/>`;
  const br = `<path d="M60 4v54H44V48h6V14H10V4z" fill="#8a6230"/><path d="M56 14v38h-8V22H18v-8z" fill="#f0d090"/>`;
  return `<div class="grim-dock-corners" aria-hidden="true">${one("tl", tl)}${one("tr", tr)}${one("bl", bl)}${one("br", br)}</div>`;
}

function frameSvg(kind) {
  const tone = FRAME[kind];
  const stone = `grim-stone-${kind}`;
  const gold = `grim-gold-${kind}`;
  const hole = `grim-hole-${kind}`;
  const band = `grim-band-${kind}`;
  return `<svg class="grim-frame" viewBox="0 0 200 200" aria-hidden="true">
    <defs>
      <radialGradient id="${stone}" cx="32%" cy="28%" r="75%">
        <stop offset="0" stop-color="${tone.hi}"/>
        <stop offset="0.42" stop-color="${tone.mid}"/>
        <stop offset="1" stop-color="${tone.deep}"/>
      </radialGradient>
      <linearGradient id="${gold}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff6d2"/>
        <stop offset="0.42" stop-color="#e0b45a"/>
        <stop offset="1" stop-color="#7a5424"/>
      </linearGradient>
      <mask id="${hole}">
        <rect width="200" height="200" fill="#fff"/>
        <circle cx="100" cy="100" r="66" fill="#000"/>
      </mask>
      <mask id="${band}">
        <circle cx="100" cy="100" r="84" fill="#fff"/>
        <circle cx="100" cy="100" r="72" fill="#000"/>
      </mask>
    </defs>
    <g mask="url(#${hole})">
      <circle cx="100" cy="100" r="98" fill="${tone.deep}"/>
      <circle cx="100" cy="100" r="94" fill="url(#${stone})"/>
      ${blocks(100, 100, 86, 98, 10, tone.mid, tone.hi)}
      <g mask="url(#${band})">
        <circle cx="100" cy="100" r="84" fill="url(#${gold})"/>
        <ellipse cx="78" cy="36" rx="26" ry="9" fill="rgba(255, 248, 220, 0.55)"/>
      </g>
      <circle cx="100" cy="100" r="71" fill="${tone.deep}"/>
      <ellipse cx="72" cy="46" rx="34" ry="14" fill="rgba(255, 236, 200, 0.16)"/>
    </g>
  </svg>`;
}

function lipSvg(kind) {
  const tone = FRAME[kind];
  const beast = kind === "life" ? lifeBeast(tone) : manaBeast(tone);
  const lip = `grim-lipgold-${kind}`;
  const mask = `grim-lipmask-${kind}`;
  return `<svg class="grim-lip" viewBox="0 0 200 200" aria-hidden="true">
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
    </defs>
    ${beast}
    <g mask="url(#${mask})">
      <circle cx="100" cy="100" r="74" fill="url(#${lip})"/>
      <ellipse cx="74" cy="44" rx="20" ry="7" fill="rgba(255, 250, 230, 0.7)"/>
    </g>
  </svg>`;
}

function blocks(cx, cy, inner, outer, count, fill, hi) {
  const parts = [];
  const lights = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    const span = (Math.PI * 2) / count;
    const a0 = a + span * 0.22;
    const a1 = a + span * 0.78;
    const p = (ang, r) => `${(cx + Math.cos(ang) * r).toFixed(1)} ${(cy + Math.sin(ang) * r).toFixed(1)}`;
    parts.push(`M ${p(a0, inner)} L ${p(a0, outer)} L ${p(a1, outer)} L ${p(a1, inner)} Z`);
    const mid = a + span * 0.5;
    lights.push(`M ${p(mid - 0.08, inner + 1)} L ${p(mid - 0.05, outer - 1)} L ${p(mid + 0.05, outer - 1)} L ${p(mid + 0.08, inner + 1)} Z`);
  }
  return `<path fill="${fill}" d="${parts.join(" ")}"/><path fill="${hi}" opacity="0.55" d="${lights.join(" ")}"/>`;
}

function lifeBeast(tone) {
  // Painted stone on the rim. The glass stays clear.
  const body = `
    <path d="M64 112 C34 104 10 80 14 52 C26 36 48 32 58 48 C44 58 40 82 56 102 C60 108 64 112 70 118 Z"/>
    <path d="M50 70 C36 54 22 42 18 28 C34 26 48 40 56 58 Z"/>
    <path d="M28 150 C16 166 20 190 48 196 L78 194 C70 176 62 160 50 152 Z"/>
    <ellipse cx="38" cy="146" rx="14" ry="12"/>
    <path d="M30 138 L14 116 L36 134 Z"/>
    <path d="M44 134 L58 112 L52 140 Z"/>
    <path d="M62 176 L78 168 L72 188 Z"/>
    <path d="M76 184 L96 176 L86 196 Z"/>`;
  return `
    <g fill="${tone.carve}">${body}</g>
    <g fill="${tone.carveHi}" opacity="0.42">
      <path d="M58 96 C36 86 20 68 24 50 C34 42 46 46 52 58 C44 68 46 84 56 98 Z"/>
      <ellipse cx="34" cy="140" rx="8" ry="6"/>
    </g>
    <circle cx="44" cy="144" r="2.2" fill="${tone.eye}"/>
    <circle cx="33" cy="146" r="1.5" fill="${tone.eye}"/>
  `;
}

function manaBeast(tone) {
  const body = `
    <path d="M136 112 C166 104 190 80 186 52 C174 36 152 32 142 48 C156 58 160 82 144 102 C140 108 136 112 130 118 Z"/>
    <path d="M150 70 C164 54 178 42 182 28 C166 26 152 40 144 58 Z"/>
    <path d="M172 150 C184 166 180 190 152 196 L122 194 C130 176 138 160 150 152 Z"/>
    <path d="M156 148 C170 128 184 122 190 140 C180 158 166 164 154 156 Z"/>
    <path d="M138 176 L122 168 L128 188 Z"/>
    <path d="M124 184 L104 176 L114 196 Z"/>`;
  return `
    <g fill="${tone.carve}">${body}</g>
    <g fill="${tone.carveHi}" opacity="0.45">
      <path d="M148 98 C168 88 182 70 178 54 C168 46 156 52 150 64 C156 76 154 90 146 100 Z"/>
      <path d="M164 140 C174 132 184 134 186 146 C180 154 168 154 160 148 Z"/>
    </g>
    <circle cx="166" cy="132" r="1.8" fill="${tone.eye}"/>
  `;
}
