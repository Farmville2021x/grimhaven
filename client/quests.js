import { assetUrl } from "./asset-url.js";

// Quest tracker, the talk panel, and the gem reward chest.
// The chest, frame, slot marks, and gem crystals are drawn here with CSS and SVG.
// They are original. Cinzel (SIL Open Font License) is the title face.
// The server decides what is true. This file only shows it and sends the choice back.

const GEMS = {
  heavy_cleave: { name: "Heavy Cleave", style: "Sword", color: "red", tags: ["Attack", "Melee", "Area"], blurb: "A heavy sword swing that cuts a wide arc." },
  shadow_step: { name: "Shadow Step", style: "Dual blades", color: "green", tags: ["Attack", "Dual blades", "Movement"], blurb: "Step through the dark and strike with both blades." },
  split_shot: { name: "Split Shot", style: "Bow", color: "green", tags: ["Attack", "Bow", "Projectile"], blurb: "Loose an arrow that splits toward a second foe." },
  emberburst: { name: "Emberburst", style: "Magic", color: "blue", tags: ["Spell", "Fire", "Area"], blurb: "A slow spell that bursts into fire around the target." },
  bone_volley: { name: "Bone Volley", style: "Necromancy", color: "blue", tags: ["Spell", "Necromancy", "Projectile"], blurb: "Hurl a handful of bone bolts." },
  whirling_reap: { name: "Whirling Reap", style: "Sword", color: "red", tags: ["Attack", "Melee", "Area"], blurb: "Spin the blade and cut everything close to you." },
  fan_of_knives: { name: "Fan of Knives", style: "Dual blades", color: "green", tags: ["Attack", "Dual blades", "Projectile"], blurb: "Throw a fan of knives in front of you." },
  skewer_shot: { name: "Skewer Shot", style: "Bow", color: "green", tags: ["Attack", "Bow", "Projectile"], blurb: "A heavy arrow that punches straight through." },
  rime_ring: { name: "Rime Ring", style: "Magic", color: "blue", tags: ["Spell", "Cold", "Area"], blurb: "A ring of freezing air around you." },
  charnel_detonation: { name: "Charnel Detonation", style: "Necromancy", color: "blue", tags: ["Spell", "Necromancy", "Area"], blurb: "The dead burst when they fall." },
  ram_charge: { name: "Ram Charge", style: "Sword", color: "red", tags: ["Attack", "Melee", "Movement"], blurb: "Charge in a straight line and smash what you hit." },
  serrated_dance: { name: "Serrated Dance", style: "Dual blades", color: "green", tags: ["Attack", "Dual blades"], blurb: "A flurry of close cuts with both blades." },
  arrow_rain: { name: "Arrow Rain", style: "Bow", color: "green", tags: ["Attack", "Bow", "Area"], blurb: "Arrows fall across a patch of ground." },
  storm_chain: { name: "Storm Chain", style: "Magic", color: "blue", tags: ["Spell", "Lightning", "Chain"], blurb: "Lightning jumps from one foe to the next." },
  raise_archer: { name: "Raise Archer", style: "Necromancy", color: "blue", tags: ["Spell", "Necromancy", "Minion"], blurb: "Call up a skeletal archer to fight for you." },
  splintering_volley: { name: "Splintering Volley", style: "Support", color: "green", support: true, tags: ["Support", "Projectile"], blurb: "Supported projectiles split toward another foe." },
  widening_blight: { name: "Widening Blight", style: "Support", color: "blue", support: true, tags: ["Support", "Area"], blurb: "Supported area effects spread farther." },
  ember_touch: { name: "Ember Touch", style: "Support", color: "blue", support: true, tags: ["Support", "Fire"], blurb: "Supported hits leave a scorch." },
  bone_tithe: { name: "Bone Tithe", style: "Support", color: "blue", support: true, tags: ["Support", "Minion"], blurb: "Supported minions leave a little more behind." },
  ragged_edge: { name: "Ragged Edge", style: "Support", color: "red", support: true, tags: ["Support", "Melee"], blurb: "Supported melee hits cut a little deeper." },
};

const GEM_STOPS = {
  red: ["#ffd0c4", "#e45448", "#8d1c18", "#4a0c0c"],
  green: ["#e4ffd0", "#5ed484", "#1c6e3c", "#083018"],
  blue: ["#d8ecff", "#5aa6e4", "#1a4e90", "#081830"],
};

const SLOT_MARK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'>
    <g fill='none' stroke='#3a3228' stroke-width='1'>
      <circle cx='16' cy='16' r='3.2'/>
      <path d='M16 5 L18.2 13.2 L16 16 L13.8 13.2 Z'/>
      <path d='M27 16 L18.8 18.2 L16 16 L18.8 13.8 Z'/>
      <path d='M16 27 L13.8 18.8 L16 16 L18.2 18.8 Z'/>
      <path d='M5 16 L13.2 13.8 L16 16 L13.2 18.2 Z'/>
      <path d='M23.5 8.5 L18.4 14.2 L16 16 L18.6 13.4 Z'/>
      <path d='M23.5 23.5 L14.2 18.4 L16 16 L18.6 18.6 Z'/>
      <path d='M8.5 23.5 L13.6 17.8 L16 16 L13.4 18.6 Z'/>
      <path d='M8.5 8.5 L17.8 13.6 L16 16 L13.4 13.4 Z'/>
    </g>
  </svg>`,
)}")`;

function gemSvg(info) {
  const stops = GEM_STOPS[info.color] || GEM_STOPS.blue;
  const [hi, mid, deep, shade] = stops;
  if (info.support) {
    return `<svg viewBox="0 0 32 32" aria-hidden="true">
      <polygon points="16,2 30,16 16,30 2,16" fill="${shade}"/>
      <polygon points="16,5 27,16 16,27 5,16" fill="${mid}"/>
      <polygon points="16,5 27,16 16,16" fill="${hi}" opacity="0.85"/>
      <polygon points="16,16 5,16 16,27" fill="${deep}" opacity="0.9"/>
      <polygon points="16,9 20,16 16,15 12,16" fill="#fff8ea" opacity="0.75"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="14" fill="${shade}"/>
    <circle cx="16" cy="16" r="12" fill="${mid}"/>
    <circle cx="16" cy="16" r="12" fill="${deep}" opacity="0.35"/>
    <ellipse cx="12" cy="11" rx="4.2" ry="2.4" fill="${hi}" opacity="0.85"/>
    <ellipse cx="16" cy="19" rx="6" ry="3" fill="${shade}" opacity="0.28"/>
  </svg>`;
}

function describe(choice) {
  if (choice.gemId && GEMS[choice.gemId]) return { id: choice.gemId, ...GEMS[choice.gemId] };
  const name = String(choice.label || "").split(" (")[0].trim();
  const found = Object.entries(GEMS).find(([, gem]) => gem.name === name);
  if (found) return { id: found[0], ...found[1] };
  return {
    id: choice.gemId || "",
    name: name || "Gem",
    style: "Gem",
    color: "blue",
    tags: [],
    blurb: "A skill gem.",
  };
}

function gemEntries(dialogue) {
  const order = [];
  const byKey = new Map();
  for (const choice of dialogue.choices || []) {
    if (choice.action !== "choose" && choice.action !== "buy") continue;
    if (!choice.gemId && !choice.gemUid) continue;
    const key = choice.gemUid || choice.gemId;
    if (!byKey.has(key)) {
      const entry = { key, info: describe(choice), choice, pays: [] };
      byKey.set(key, entry);
      order.push(entry);
    }
    const entry = byKey.get(key);
    if (choice.action === "buy") entry.pays.push(choice);
    else entry.choice = choice;
  }
  return order;
}

function priceText(entry) {
  return entry.pays
    .map((pay) => {
      const parts = String(pay.label || "").split("—");
      return (parts[1] || pay.label || "").trim();
    })
    .filter(Boolean)
    .join("  or  ");
}

function qualityNote(choice) {
  const match = String(choice?.label || "").match(/add (\d+)%/i);
  return match ? `Adds ${match[1]}% quality to this gem.` : "";
}

export function mountQuests({ send }) {
  const style = document.createElement("style");
  style.textContent = `
    @font-face {
      font-family: "Cinzel";
      src: url("${assetUrl("/fonts/Cinzel-wght.ttf")}") format("truetype");
      font-weight: 400 900;
      font-style: normal;
      font-display: swap;
    }
    #quest-tracker {
      position: fixed;
      top: 168px;
      left: 14px;
      width: min(280px, calc(100% - 28px));
      z-index: 5;
      pointer-events: none;
      background: rgba(10, 8, 12, 0.9);
      border: 1px solid #6a5030;
      box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.65), 0 10px 28px rgba(0, 0, 0, 0.45);
      padding: 8px 12px 10px;
      color: #f0e2c8;
      font-family: Georgia, "Palatino Linotype", Palatino, serif;
    }
    #quest-tracker h2 {
      margin: 0 0 6px;
      font-size: 13px;
      letter-spacing: 0.14em;
      color: #e0b45a;
      font-weight: normal;
    }
    #quest-tracker ul { list-style: none; margin: 0; padding: 0; }
    #quest-tracker li { margin: 0 0 8px; }
    #quest-tracker .q-name { font-size: 15px; }
    #quest-tracker .q-prog { font-size: 13px; color: #b4a48c; }
    #quest-tracker .q-prog.ready { color: #9dffb0; }
    #quest-dialogue {
      position: fixed;
      inset: 0;
      z-index: 8;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 28px 16px 16px;
      background: rgba(0, 0, 0, 0.45);
    }
    #quest-dialogue .q-panel {
      width: min(480px, 100%);
      max-height: min(72vh, 640px);
      overflow: auto;
      background: rgba(10, 8, 12, 0.96);
      border: 1px solid #8a6838;
      box-shadow: inset 0 0 0 1px rgba(224, 180, 90, 0.18), 0 24px 70px rgba(0, 0, 0, 0.7);
      padding: 22px 22px 16px;
      color: #f0e2c8;
      font-family: Georgia, "Palatino Linotype", Palatino, serif;
    }
    #quest-dialogue .q-kicker {
      margin: 0;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      font-size: 12px;
      color: #e0b45a;
    }
    #quest-dialogue h2 { margin: 4px 0 12px; font-size: 28px; font-weight: normal; }
    #quest-dialogue .q-lines p { margin: 0 0 10px; line-height: 1.4; }
    #quest-dialogue .q-choices { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
    #quest-dialogue .q-panel button {
      text-align: left;
      background: #1a1410;
      border: 1px solid #6a5030;
      padding: 8px 12px;
      cursor: pointer;
      color: inherit;
      font: inherit;
    }
    #quest-dialogue .q-panel button:hover { border-color: #e0b45a; color: #fff6df; }
    .q-chest {
      position: relative;
      width: min(760px, 100%);
      margin-top: 28px;
      padding: 28px 18px 16px;
      color: #f0e2c8;
      font-family: Cinzel, Palatino, "Palatino Linotype", Georgia, serif;
      background:
        radial-gradient(circle at 50% 0%, rgba(180, 140, 70, 0.18), transparent 28%),
        repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.18) 0 1px, transparent 1px 5px),
        linear-gradient(180deg, #3a2c1c 0%, #1a140e 12%, #100e0c 100%);
      border: 3px solid #a68442;
      box-shadow:
        inset 0 0 0 1px #5a4320,
        inset 0 0 0 7px #1a140e,
        inset 0 0 0 8px #6e5428,
        0 0 0 1px #2a1c0c,
        0 22px 50px rgba(0, 0, 0, 0.72);
    }
    .q-plaque {
      position: absolute;
      top: -22px;
      left: 50%;
      transform: translateX(-50%);
      min-width: 210px;
      margin: 0;
      padding: 7px 36px 8px;
      text-align: center;
      font-size: 26px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: #f3dc9a;
      background:
        radial-gradient(circle at 50% 0%, rgba(255, 220, 140, 0.35), transparent 55%),
        linear-gradient(180deg, #7a5a30, #3e2c16 46%, #2a1c0e);
      border: 2px solid #e0c07a;
      border-radius: 2px;
      box-shadow: 0 3px 0 #1a1208, inset 0 1px 0 rgba(255, 230, 170, 0.45);
    }
    .q-plaque::before,
    .q-plaque::after {
      content: "";
      position: absolute;
      top: 50%;
      width: 18px;
      height: 18px;
      border: 2px solid #c4a15a;
      transform: translateY(-50%) rotate(45deg);
      background: #3a2a14;
    }
    .q-plaque::before { left: -12px; }
    .q-plaque::after { right: -12px; }
    .q-orb {
      position: absolute;
      top: -48px;
      left: 50%;
      width: 36px;
      height: 36px;
      transform: translateX(-50%);
      border-radius: 50%;
      border: 2px solid #e0c07a;
      background: radial-gradient(circle at 40% 35%, #fff1c4, #e0b45a 28%, #6a4018 70%, #2a1808);
      box-shadow: 0 0 0 4px #3a2a14, 0 0 0 6px #8a6838;
      pointer-events: none;
    }
    .q-x {
      position: absolute;
      top: 8px;
      right: 10px;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      border: 2px solid #e0c07a;
      background: radial-gradient(circle at 38% 32%, #c46a4a, #8a2c1c 58%, #3a100c);
      color: #f8e0c0;
      font-family: Cinzel, Georgia, serif;
      font-size: 18px;
      line-height: 1;
      cursor: pointer;
      box-shadow: inset 0 0 0 2px rgba(40, 10, 8, 0.65), 0 1px 0 #f0d8a0;
    }
    .q-flourish {
      position: absolute;
      top: 6px;
      width: 54px;
      height: 28px;
      pointer-events: none;
      opacity: 0.9;
    }
    .q-flourish.left { left: 18px; }
    .q-flourish.right { right: 52px; transform: scaleX(-1); }
    .q-sub {
      margin: 8px 8px 10px;
      text-align: left;
      color: #b89a58;
      font-size: 18px;
      letter-spacing: 0.01em;
    }
    .q-note {
      margin: -4px 8px 8px;
      color: #e0b080;
      font-family: Palatino, Georgia, serif;
      font-size: 14px;
    }
    .q-grid {
      display: grid;
      grid-template-columns: repeat(10, minmax(0, 1fr));
      gap: 3px;
      padding: 4px;
      background: #070605;
      border: 1px solid #4a3c28;
      box-shadow: inset 0 0 0 1px #1a140e;
    }
    .q-slot {
      aspect-ratio: 1;
      background-color: #0c0b0a;
      background-image: ${SLOT_MARK};
      background-repeat: no-repeat;
      background-position: center;
      background-size: 68%;
      box-shadow: inset 0 0 0 1px #2c261c;
      padding: 0;
    }
    .q-slot.filled {
      background-color: #14325e;
      background-image: none;
      box-shadow: inset 0 0 0 1px #2a5a92, inset 0 0 14px rgba(30, 70, 140, 0.55);
      cursor: pointer;
    }
    .q-slot.filled.picked {
      box-shadow: inset 0 0 0 2px #f0d78a, inset 0 0 16px rgba(80, 140, 220, 0.7);
    }
    .q-slot svg { width: 78%; height: 78%; display: block; margin: 0 auto; }
    .q-tip {
      position: fixed;
      z-index: 9;
      width: min(260px, 70vw);
      padding: 10px 12px 12px;
      pointer-events: none;
      background: rgba(12, 9, 7, 0.97);
      border: 1px solid #a68442;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.65), inset 0 0 0 1px #3a2c18;
      font-family: Cinzel, Palatino, Georgia, serif;
    }
    .q-tip .nm { margin: 0 0 2px; color: #f3dc9a; font-size: 18px; }
    .q-tip .st { margin: 0 0 6px; color: #d0a85a; font-size: 13px; }
    .q-tip .bl { margin: 0 0 6px; color: #f0e2c8; font-family: Palatino, Georgia, serif; font-size: 14px; line-height: 1.35; }
    .q-tip .tg { margin: 0; color: #8d8478; font-size: 12px; }
    .q-tip .pr { margin: 6px 0 0; color: #e0c48a; font-size: 13px; }
    .q-confirm {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px solid #5a4320;
    }
    .q-confirm p { margin: 0 8px 0 0; color: #f3dc9a; font-size: 16px; }
    .q-confirm button, .q-back {
      font-family: Cinzel, Palatino, Georgia, serif;
      color: #f3dc9a;
      background: linear-gradient(180deg, #4a3820, #24180e);
      border: 1px solid #c4a15a;
      padding: 6px 12px;
      cursor: pointer;
    }
    .q-confirm button:hover, .q-back:hover { border-color: #f0d78a; color: #fff6df; }
    .q-hidden { display: none !important; }
  `;
  document.head.appendChild(style);

  const tracker = document.createElement("aside");
  tracker.id = "quest-tracker";
  tracker.className = "q-hidden";
  tracker.innerHTML = `<h2>Quests</h2><ul></ul>`;
  document.body.appendChild(tracker);
  const heading = tracker.querySelector("h2");
  const list = tracker.querySelector("ul");

  const root = document.createElement("section");
  root.id = "quest-dialogue";
  root.className = "q-hidden";
  root.innerHTML = `
    <div class="q-panel" role="dialog" aria-modal="true">
      <p class="q-kicker"></p>
      <h2></h2>
      <div class="q-lines"></div>
      <div class="q-choices"></div>
    </div>
    <div class="q-chest q-hidden" role="dialog" aria-modal="true" aria-label="Reward">
      <div class="q-orb"></div>
      <h2 class="q-plaque">Reward</h2>
      <button type="button" class="q-x" aria-label="Close">×</button>
      <div class="q-flourish left"></div>
      <div class="q-flourish right"></div>
      <p class="q-sub">Select One Reward</p>
      <p class="q-note q-hidden"></p>
      <div class="q-grid"></div>
      <div class="q-confirm q-hidden"></div>
    </div>`;
  document.body.appendChild(root);

  const flourish = `<svg viewBox="0 0 54 28" aria-hidden="true">
    <path d="M2 20 C10 20 14 8 24 8 C30 8 32 14 40 12" fill="none" stroke="#c4a15a" stroke-width="1.4"/>
    <path d="M18 8 C16 2 22 2 24 8" fill="#8a6838" stroke="#e0c07a" stroke-width="0.6"/>
    <path d="M34 12 C38 6 46 8 48 14 C42 12 38 16 34 12Z" fill="#6a4e28" stroke="#e0c07a" stroke-width="0.6"/>
  </svg>`;
  root.querySelectorAll(".q-flourish").forEach((node) => {
    node.innerHTML = flourish;
  });

  const talk = root.querySelector(".q-panel");
  const kicker = talk.querySelector(".q-kicker");
  const title = talk.querySelector("h2");
  const lines = talk.querySelector(".q-lines");
  const choices = talk.querySelector(".q-choices");
  const chest = root.querySelector(".q-chest");
  const plaque = chest.querySelector(".q-plaque");
  const note = chest.querySelector(".q-note");
  const grid = chest.querySelector(".q-grid");
  const confirmBox = chest.querySelector(".q-confirm");
  const tip = document.createElement("div");
  tip.className = "q-tip q-hidden";
  document.body.appendChild(tip);

  chest.querySelector(".q-x").addEventListener("click", () => close());

  let npcId = null;

  function hideTip() {
    tip.classList.add("q-hidden");
  }

  function close() {
    npcId = null;
    root.classList.add("q-hidden");
    choices.innerHTML = "";
    grid.innerHTML = "";
    confirmBox.innerHTML = "";
    confirmBox.classList.add("q-hidden");
    hideTip();
  }

  function deliver(choice) {
    if (!choice || choice.action === "close") {
      close();
      return;
    }
    hideTip();
    send({
      type: "quest",
      action: choice.action,
      questId: choice.questId || "",
      gemId: choice.gemId || "",
      gemUid: choice.gemUid || "",
      pay: choice.pay || "",
    });
  }

  function showTip(entry, anchor) {
    tip.innerHTML = "";
    const name = document.createElement("p");
    name.className = "nm";
    name.textContent = entry.info.name;
    const styleLine = document.createElement("p");
    styleLine.className = "st";
    styleLine.textContent = entry.info.style;
    const blurb = document.createElement("p");
    blurb.className = "bl";
    const extra = qualityNote(entry.choice);
    blurb.textContent = extra ? `${entry.info.blurb} ${extra}` : entry.info.blurb;
    tip.append(name, styleLine, blurb);
    if (entry.info.tags?.length) {
      const tags = document.createElement("p");
      tags.className = "tg";
      tags.textContent = entry.info.tags.join(" · ");
      tip.append(tags);
    }
    const price = priceText(entry);
    if (price) {
      const cost = document.createElement("p");
      cost.className = "pr";
      cost.textContent = price;
      tip.append(cost);
    }
    const rect = anchor.getBoundingClientRect();
    const width = 260;
    let left = rect.right + 10;
    if (left + width > window.innerWidth - 8) left = Math.max(8, rect.left - width - 10);
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(8, Math.min(rect.top, window.innerHeight - 180))}px`;
    tip.classList.remove("q-hidden");
  }

  function askConfirm(entry, cell) {
    grid.querySelectorAll(".q-slot").forEach((slot) => slot.classList.remove("picked"));
    cell.classList.add("picked");
    confirmBox.innerHTML = "";
    const text = document.createElement("p");
    text.textContent = entry.pays.length ? `Buy ${entry.info.name}?` : `Take ${entry.info.name}?`;
    confirmBox.append(text);
    if (entry.pays.length) {
      for (const pay of entry.pays) {
        const button = document.createElement("button");
        button.type = "button";
        const parts = String(pay.label || "").split("—");
        button.textContent = (parts[1] || "Buy").trim();
        button.addEventListener("click", () => deliver(pay));
        confirmBox.append(button);
      }
    } else {
      const take = document.createElement("button");
      take.type = "button";
      take.textContent = "Take it";
      take.addEventListener("click", () => deliver(entry.choice));
      confirmBox.append(take);
    }
    const back = document.createElement("button");
    back.type = "button";
    back.className = "q-back";
    back.textContent = "Back";
    back.addEventListener("click", () => {
      cell.classList.remove("picked");
      confirmBox.classList.add("q-hidden");
    });
    confirmBox.append(back);
    confirmBox.classList.remove("q-hidden");
  }

  function showTalk(dialogue) {
    chest.classList.add("q-hidden");
    talk.classList.remove("q-hidden");
    kicker.textContent = dialogue.title || "Quest";
    title.textContent = dialogue.name || "Someone";
    lines.innerHTML = "";
    for (const line of dialogue.lines || []) {
      const p = document.createElement("p");
      p.textContent = line;
      lines.appendChild(p);
    }
    choices.innerHTML = "";
    for (const choice of dialogue.choices || []) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = choice.label || "Continue";
      button.addEventListener("click", () => deliver(choice));
      choices.appendChild(button);
    }
  }

  function showReward(dialogue, entries) {
    talk.classList.add("q-hidden");
    chest.classList.remove("q-hidden");
    const trading = entries.some((entry) => entry.pays.length);
    plaque.textContent = trading ? "Gem Trade" : "Reward";
    chest.setAttribute("aria-label", plaque.textContent);
    const problem = (dialogue.lines || []).find((line) => /need|full|free gem|not real|pack is full/i.test(line));
    note.textContent = problem || "";
    note.classList.toggle("q-hidden", !problem);
    confirmBox.classList.add("q-hidden");
    confirmBox.innerHTML = "";
    grid.innerHTML = "";
    const cells = [];
    for (let i = 0; i < 60; i++) {
      const cell = document.createElement("div");
      cell.className = "q-slot";
      grid.appendChild(cell);
      cells.push(cell);
    }
    entries.forEach((entry, index) => {
      const row = index % 6;
      const col = Math.floor(index / 6);
      const cell = cells[row * 10 + col];
      if (!cell || col > 9) return;
      cell.classList.add("filled");
      cell.setAttribute("role", "button");
      cell.tabIndex = 0;
      cell.setAttribute("aria-label", entry.info.name);
      cell.innerHTML = gemSvg(entry.info);
      cell.addEventListener("mouseenter", () => showTip(entry, cell));
      cell.addEventListener("mouseleave", hideTip);
      cell.addEventListener("focus", () => showTip(entry, cell));
      cell.addEventListener("blur", hideTip);
      const pick = () => askConfirm(entry, cell);
      cell.addEventListener("click", pick);
      cell.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          pick();
        }
      });
    });
  }

  function show(dialogue) {
    if (!dialogue) return;
    npcId = dialogue.npcId || null;
    hideTip();
    const entries = gemEntries(dialogue);
    if (entries.length) showReward(dialogue, entries);
    else showTalk(dialogue);
    root.classList.remove("q-hidden");
  }

  function sync(you) {
    const rows = you?.questTracker || [];
    if (!rows.length) {
      tracker.classList.add("q-hidden");
      list.innerHTML = "";
      return;
    }
    const name = you.difficulty && you.difficulty !== "normal"
      ? `Quests · ${you.difficulty.charAt(0).toUpperCase()}${you.difficulty.slice(1)}`
      : "Quests";
    heading.textContent = name;
    list.innerHTML = "";
    for (const row of rows) {
      const item = document.createElement("li");
      const questName = document.createElement("div");
      questName.className = "q-name";
      questName.textContent = row.name || "Quest";
      const prog = document.createElement("div");
      prog.className = row.ready ? "q-prog ready" : "q-prog";
      prog.textContent = row.text || "";
      item.append(questName, prog);
      list.appendChild(item);
    }
    tracker.classList.remove("q-hidden");
  }

  return {
    show,
    sync,
    close,
    isOpen: () => !root.classList.contains("q-hidden"),
    npcId: () => npcId,
  };
}
