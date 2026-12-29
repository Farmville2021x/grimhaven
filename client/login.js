// Login, the character book, and the first class choice.
// Builds its own screens so the game page underneath can be restyled freely.

import { RETRY_COPY } from "/shared/reconnect.js";
import { assetUrl } from "./asset-url.js";
import { classIcon } from "./charicons.js";
import { mountCharStage } from "./charstage.js";
import { mountTree } from "./tree.js";

export function bootProgression({ state, connect, ui, unlock, onRetry }) {
  const stage = mountCharStage();
  const tree = mountTree({
    send(msg) {
      if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify(msg));
    },
  });
  const login = mountLogin({
    onSubmit(payload) {
      unlock?.();
      const live = state.ws && state.ws.readyState === 1 && !state.welcomed && !state.onRoster;
      if (live) state.ws.send(JSON.stringify(payload));
      else connect(payload);
      if (!state.ws) {
        login.showError("The link broke. Try again.");
        return;
      }
      login.watch(state.ws);
    },
  });
  const classes = mountClasses((classId) => {
    if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify({ type: "chooseClass", classId }));
  });
  const create = mountCreate({
    onBack() {
      create.hide();
      roster.show();
      syncMenu();
    },
    onSubmit(name, classId) {
      send({ type: "create", name, classId });
    },
    onSelect(classId) {
      stage.setClass(classId);
    },
  });
  stage.attachPreview(create.previewCanvas());
  const roster = mountRoster({
    onRetry() {
      onRetry?.();
    },
    onSelect(character) {
      stage.setClass(character?.classId || null);
    },
    onPlay(characterId) {
      if (!state.ws || state.ws.readyState !== 1) {
        roster.showError(RETRY_COPY);
        roster.showRetry(true);
        return;
      }
      state.characterId = characterId;
      state.resumeWorld = true;
      send({ type: "play", characterId });
    },
    onCreate() {
      roster.hide();
      create.show(classList);
      syncMenu();
    },
    onDelete(characterId) {
      send({ type: "delete", characterId });
    },
    onLogout() {
      state.leaving = true;
      state.hasAccount = false;
      state.onRoster = false;
      state.welcomed = false;
      state.characterId = null;
      state.session = null;
      state.reconnecting = false;
      state.resumeWorld = false;
      if (state.ws) state.ws.close();
      state.ws = null;
      roster.hide();
      create.hide();
      classes.hide();
      login.show();
      syncMenu();
    },
  });
  if (ui?.login) ui.login.classList.add("hidden");

  let classList = [];
  let choosing = false;

  function send(msg) {
    if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify(msg));
  }

  function syncMenu() {
    const open = !login.isHidden() || !roster.isHidden() || !create.isHidden();
    if (open) document.body.dataset.grimMenu = "1";
    else delete document.body.dataset.grimMenu;
    if (!create.isHidden()) stage.setMode("create");
    else if (!roster.isHidden()) stage.setMode("book");
    else stage.setMode("off");
  }

  function handle(msg) {
    if (msg.type === "auth" && msg.ok === false) {
      const text = msg.error || "That did not work.";
      if (!create.isHidden()) create.showError(text);
      else if (!roster.isHidden()) roster.showError(text);
      else login.showError(text);
    }
    if (msg.type === "full") {
      const text = "The town is full. Try again in a little while.";
      if (!roster.isHidden()) roster.showError(text);
      else login.showError(text);
    }
    if (msg.type === "roster") {
      // In-town reconnect signs in, then the server sends the book before
      // the same character is played back in. Stay on the town overlay.
      if (state.reconnecting && state.resumeWorld && state.characterId) return;
      tree.dismiss();
      classList = msg.classes || classList;
      choosing = false;
      classes.hide();
      login.hide();
      create.hide();
      roster.show(msg);
      roster.showError("");
      roster.showRetry(false);
      login.showError("");
      syncMenu();
    }
    if (msg.type === "welcome") {
      classList = msg.passives?.classes || classList;
      tree.setTree(msg.passives);
      login.hide();
      roster.hide();
      create.hide();
      syncMenu();
      choosing = !msg.classId;
      if (choosing) classes.show(classList.length ? classList : msg.passives?.classes || []);
      else classes.hide();
    }
    if (msg.type === "state" && msg.you && !state.onRoster) {
      tree.setYou(msg.you);
      if (msg.you.classId) {
        choosing = false;
        classes.hide();
      } else if (classList.length && !choosing) {
        choosing = true;
        classes.show(classList);
      }
    }
    if (msg.type === "treeResult") {
      if (msg.ok) {
        tree.setStatus("");
        classes.showError("");
      } else if (choosing) classes.showError(msg.error || "That class could not be chosen.");
      else tree.setStatus(msg.error || "");
    }
  }

  handle.showLogin = () => {
    roster.hide();
    create.hide();
    classes.hide();
    login.show();
    syncMenu();
  };
  handle.waking = (text) => {
    if (!login.isHidden()) login.showError(text);
    else if (!roster.isHidden()) {
      roster.showError(text);
      roster.showRetry(true);
    }
  };
  handle.wakeFailed = (text) => {
    if (!login.isHidden()) login.showError(text);
    else if (!roster.isHidden()) {
      roster.showError(text);
      roster.showRetry(true);
    }
  };
  syncMenu();
  return handle;
}

function mountLogin({ onSubmit }) {
  const root = document.createElement("section");
  root.id = "grim-login";
  root.innerHTML = `
    <div class="grim-login-frame">
      <img class="grim-login-frame-art" alt="" width="768" height="870" draggable="false" />
      <div class="grim-panel">
        <p class="grim-kicker">A small multiplayer world</p>
        <h1>GRIMHAVEN</h1>
        <p class="grim-lede">The gate remembers the account. After you enter, choose which life walks through.</p>
        <div class="grim-tabs" role="tablist" aria-label="Account">
          <button type="button" class="grim-tab is-active" role="tab" id="grim-tab-login" aria-selected="true" aria-controls="grim-account-form" data-mode="login" tabindex="0">Sign In</button>
          <button type="button" class="grim-tab" role="tab" id="grim-tab-register" aria-selected="false" aria-controls="grim-account-form" data-mode="register" tabindex="-1">Create Account</button>
        </div>
        <form class="grim-form" id="grim-account-form">
          <label for="grim-user">Account name</label>
          <input id="grim-user" maxlength="16" autocomplete="username" />
          <label for="grim-pass">Password</label>
          <input id="grim-pass" type="password" maxlength="72" autocomplete="current-password" />
          <p class="grim-error" role="alert"></p>
          <button type="submit" class="grim-submit">Sign In</button>
          <label for="grim-session">Name for one night</label>
          <input id="grim-session" maxlength="16" autocomplete="nickname" placeholder="Wanderer" />
          <button type="button" class="grim-ghost" data-act="guest">Play this session only</button>
        </form>
        <p class="grim-fine">An account holds up to six characters. Each one keeps a level, a class, a tree, and a pack. Without a database, the server remembers them only until it restarts.</p>
      </div>
    </div>`;
  const art = root.querySelector(".grim-login-frame-art");
  art.src = assetUrl("/textures/login-frame.png");
  document.body.appendChild(root);
  const form = root.querySelector("form");
  const user = root.querySelector("#grim-user");
  const pass = root.querySelector("#grim-pass");
  const session = root.querySelector("#grim-session");
  const error = root.querySelector(".grim-error");
  const submit = root.querySelector(".grim-submit");
  const guest = root.querySelector("[data-act=guest]");
  const tabs = [...root.querySelectorAll(".grim-tab")];
  const watched = new WeakSet();
  let mode = "login";
  let pending = false;
  user.value = localStorage.getItem("grimhaven-user") || "";
  session.value = localStorage.getItem("grimhaven-name") || "";

  function setMode(next) {
    mode = next === "register" ? "register" : "login";
    for (const tab of tabs) {
      const on = tab.dataset.mode === mode;
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
    }
    pass.autocomplete = mode === "register" ? "new-password" : "current-password";
    if (!pending) submit.textContent = mode === "register" ? "Create Account" : "Sign In";
    error.textContent = "";
  }

  function setBusy(on, kind) {
    pending = on;
    submit.disabled = on;
    guest.disabled = on;
    for (const tab of tabs) tab.disabled = on;
    root.setAttribute("aria-busy", on ? "true" : "false");
    submit.classList.toggle("is-busy", on && kind !== "join");
    guest.classList.toggle("is-busy", on && kind === "join");
    guest.textContent = on && kind === "join" ? "Opening…" : "Play this session only";
    if (on && kind === "register") submit.textContent = "Creating…";
    else if (on && kind === "login") submit.textContent = "Entering…";
    else submit.textContent = mode === "register" ? "Create Account" : "Sign In";
  }

  function showError(text) {
    setBusy(false);
    error.textContent = text || "";
  }

  function payload(type) {
    error.textContent = "";
    const username = user.value.trim();
    const name = session.value.trim();
    if (type !== "join") localStorage.setItem("grimhaven-user", username);
    if (name) localStorage.setItem("grimhaven-name", name);
    if (type === "join") return { type: "join", name: name || username || "Wanderer" };
    return { type, username, password: pass.value };
  }

  function start(type) {
    if (pending) return;
    setBusy(true, type);
    onSubmit(payload(type));
  }

  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    start(mode);
  });
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      if (pending) return;
      setMode(tab.dataset.mode);
    });
  }
  root.querySelector(".grim-tabs").addEventListener("keydown", (ev) => {
    if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
    ev.preventDefault();
    if (pending) return;
    setMode(mode === "login" ? "register" : "login");
    const active = root.querySelector(".grim-tab.is-active");
    if (active) active.focus();
  });
  guest.addEventListener("click", () => start("join"));

  return {
    showError,
    hide() {
      root.classList.add("grim-hidden");
      setBusy(false);
    },
    show() {
      root.classList.remove("grim-hidden");
      setMode("login");
      setBusy(false);
      error.textContent = "";
    },
    isHidden() { return root.classList.contains("grim-hidden"); },
    watch(ws) {
      if (!ws || watched.has(ws)) return;
      watched.add(ws);
      ws.addEventListener("close", () => {
        if (!pending) return;
        if (root.classList.contains("grim-hidden")) {
          setBusy(false);
          return;
        }
        // The page overlay explains a wake-up. Keep the form from flashing a
        // generic "link broke" while reconnect is still trying.
        setBusy(false);
      });
    },
  };
}

function mountRoster({ onPlay, onCreate, onDelete, onLogout, onSelect, onRetry }) {
  const root = document.createElement("section");
  root.id = "grim-roster";
  root.className = "grim-hidden";
  root.innerHTML = `
    <div class="grim-book">
      <div class="grim-page">
        <p class="grim-kicker">The gate's book</p>
        <h2>Who Walks</h2>
        <p class="grim-lede">Each name is a separate life. Level, pack, tree, and the ground they stand on stay with that name.</p>
        <div class="grim-lives"></div>
        <p class="grim-empty grim-hidden">The book has no names yet. Create one to step through the gate.</p>
        <p class="grim-count"></p>
        <p class="grim-error"></p>
        <div class="grim-row">
          <button type="button" id="grim-roster-retry" class="grim-hidden" data-act="retry">Retry</button>
          <button type="button" data-act="create">Create new</button>
          <button type="button" class="grim-ghost" data-act="logout">Log out</button>
        </div>
      </div>
    </div>
    <div class="grim-erase grim-hidden" role="dialog" aria-modal="true" aria-labelledby="grim-erase-title">
      <div class="grim-erase-card">
        <p class="grim-kicker">The book closes</p>
        <h3 id="grim-erase-title">Erase this life?</h3>
        <p class="grim-erase-name"></p>
        <p class="grim-erase-copy">This life, and everything it carried, is gone. The gate does not give it back.</p>
        <div class="grim-row">
          <button type="button" class="grim-danger" data-act="erase">Erase</button>
          <button type="button" data-act="keep">Keep</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(root);
  const lives = root.querySelector(".grim-lives");
  const empty = root.querySelector(".grim-empty");
  const count = root.querySelector(".grim-count");
  const error = root.querySelector(".grim-error");
  const retryBtn = root.querySelector("[data-act=retry]");
  const createBtn = root.querySelector("[data-act=create]");
  const erase = root.querySelector(".grim-erase");
  const eraseName = root.querySelector(".grim-erase-name");
  let pendingDelete = null;
  let selectedId = null;
  let last = null;

  function closeErase() {
    pendingDelete = null;
    erase.classList.add("grim-hidden");
  }

  function openErase(character) {
    pendingDelete = character.id;
    selectedId = character.id;
    eraseName.textContent = character.name || "Wanderer";
    error.textContent = "";
    erase.classList.remove("grim-hidden");
    erase.querySelector("[data-act=keep]").focus();
    draw(last);
  }

  function draw(msg) {
    const list = msg?.characters || [];
    const cap = msg?.cap || 6;
    if (selectedId == null || !list.some((character) => character.id === selectedId)) {
      selectedId = list[0] ? list[0].id : null;
    }
    lives.innerHTML = "";
    empty.classList.toggle("grim-hidden", list.length > 0);
    count.textContent = `${list.length} of ${cap}`;
    createBtn.disabled = list.length >= cap;
    const selected = list.find((character) => character.id === selectedId) || null;
    if (onSelect) onSelect(selected);
    for (const character of list) {
      const row = document.createElement("article");
      row.className = "grim-life";
      if (character.id === selectedId) row.classList.add("is-selected");
      row.setAttribute("aria-pressed", character.id === selectedId ? "true" : "false");
      const seal = document.createElement("span");
      seal.className = "grim-seal";
      seal.innerHTML = classIcon(character.classId);
      const text = document.createElement("div");
      const title = document.createElement("h3");
      title.textContent = character.name || "Wanderer";
      const meta = document.createElement("p");
      meta.className = "meta";
      const cls = character.className || "Unchosen";
      meta.textContent = `Level ${character.level || 1}  ·  ${cls}`;
      const where = document.createElement("p");
      where.className = "where";
      where.textContent = character.zoneName || "Grimhaven";
      text.append(title, meta, where);
      const actions = document.createElement("div");
      actions.className = "actions";
      const play = document.createElement("button");
      play.type = "button";
      play.className = "is-play";
      play.textContent = "Play";
      play.addEventListener("click", (ev) => {
        ev.stopPropagation();
        onPlay(character.id);
      });
      const del = document.createElement("button");
      del.type = "button";
      del.className = "is-delete";
      del.textContent = "Delete";
      del.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openErase(character);
      });
      actions.append(play, del);
      row.append(seal, text, actions);
      row.addEventListener("click", () => {
        selectedId = character.id;
        draw(last);
      });
      lives.appendChild(row);
    }
    for (let i = list.length; i < cap; i++) {
      const blank = document.createElement("article");
      blank.className = "grim-life is-blank";
      const seal = document.createElement("span");
      seal.className = "grim-seal is-empty";
      seal.setAttribute("aria-hidden", "true");
      const text = document.createElement("div");
      const title = document.createElement("h3");
      title.textContent = "Blank page";
      const meta = document.createElement("p");
      meta.className = "meta";
      meta.textContent = "An unwritten life";
      text.append(title, meta);
      blank.append(seal, text);
      lives.appendChild(blank);
    }
  }

  retryBtn.addEventListener("click", () => onRetry?.());
  createBtn.addEventListener("click", () => onCreate());
  root.querySelector("[data-act=logout]").addEventListener("click", () => onLogout());
  erase.querySelector("[data-act=erase]").addEventListener("click", () => {
    const id = pendingDelete;
    closeErase();
    if (id != null) onDelete(id);
  });
  erase.querySelector("[data-act=keep]").addEventListener("click", () => closeErase());
  erase.addEventListener("click", (ev) => {
    if (ev.target === erase) closeErase();
  });
  root.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && !erase.classList.contains("grim-hidden")) closeErase();
  });

  return {
    show(msg) {
      if (msg) last = msg;
      if (msg) closeErase();
      if (msg) error.textContent = "";
      if (msg) retryBtn.classList.add("grim-hidden");
      root.classList.remove("grim-hidden");
      draw(last || { characters: [], cap: 6 });
    },
    hide() { root.classList.add("grim-hidden"); },
    isHidden() { return root.classList.contains("grim-hidden"); },
    showError(text) { error.textContent = text || ""; },
    showRetry(on) { retryBtn.classList.toggle("grim-hidden", !on); },
  };
}

function mountCreate({ onBack, onSubmit, onSelect }) {
  const root = document.createElement("section");
  root.id = "grim-create";
  root.className = "grim-hidden";
  root.innerHTML = `
    <div class="grim-stage-layout">
      <div class="grim-book">
        <div class="grim-page">
          <p class="grim-kicker">A new life</p>
          <h2>Choose a Beginning</h2>
          <p class="grim-lede">A class is where you start on the passive tree, and the weapon in your hand when you arrive.</p>
          <form class="grim-form">
            <label for="grim-new-name">Character name</label>
            <input id="grim-new-name" maxlength="16" autocomplete="off" placeholder="3 to 16 letters or numbers" />
            <div class="grim-choices"></div>
            <p class="grim-error"></p>
            <div class="grim-row">
              <button type="submit">Create</button>
              <button type="button" class="grim-ghost" data-act="back">Back</button>
            </div>
          </form>
        </div>
      </div>
      <div class="grim-preview" role="region" aria-label="Class preview">
        <div class="grim-preview-frame">
          <canvas class="grim-preview-canvas" aria-hidden="true"></canvas>
          <p class="grim-preview-name"></p>
          <p class="grim-preview-weapon"></p>
        </div>
      </div>
    </div>`;
  document.body.appendChild(root);
  const form = root.querySelector("form");
  const name = root.querySelector("#grim-new-name");
  const choices = root.querySelector(".grim-choices");
  const error = root.querySelector(".grim-error");
  const previewName = root.querySelector(".grim-preview-name");
  const previewWeapon = root.querySelector(".grim-preview-weapon");
  const previewCanvas = root.querySelector(".grim-preview-canvas");
  let classes = [];
  let selected = "";

  function use(list) {
    if (Array.isArray(list) && list.length) classes = list;
  }

  function leadSentence(text) {
    const clean = String(text || "").trim();
    if (!clean) return "";
    const match = clean.match(/^.*?[.!?](?=\s|$)/);
    return match ? match[0] : clean;
  }

  function draw() {
    choices.innerHTML = "";
    if (!selected && classes[0]) selected = classes[0].id;
    const current = classes.find((cls) => cls.id === selected) || null;
    previewName.textContent = current ? (current.name || current.id) : "";
    const weaponName = current ? (current.starterWeaponName || current.weapon || "") : "";
    previewWeapon.textContent = weaponName ? `Starting weapon · ${weaponName}` : "";
    if (onSelect) onSelect(selected);
    if (!classes.length) {
      const note = document.createElement("p");
      note.className = "grim-empty";
      note.textContent = "The class book could not be opened.";
      choices.appendChild(note);
      return;
    }
    for (const cls of classes) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "grim-choice";
      if (cls.id === selected) btn.classList.add("selected");
      btn.setAttribute("aria-pressed", cls.id === selected ? "true" : "false");
      const head = document.createElement("div");
      head.className = "grim-choice-head";
      const seal = document.createElement("span");
      seal.className = "grim-seal";
      seal.innerHTML = classIcon(cls.id);
      const titles = document.createElement("div");
      const title = document.createElement("h3");
      title.textContent = cls.name || cls.id;
      const tags = document.createElement("div");
      tags.className = "grim-tags";
      const weaponLabel = cls.starterWeaponName || cls.weapon || "";
      if (weaponLabel) tags.appendChild(tag(weaponLabel, "is-weapon"));
      const styleLead = leadSentence(cls.playStyle);
      if (styleLead) tags.appendChild(tag(styleLead, ""));
      titles.append(title, tags);
      head.append(seal, titles);
      const description = document.createElement("p");
      description.className = "lore";
      description.textContent = cls.description || "";
      const style = document.createElement("p");
      style.className = "play";
      if (cls.playStyle) {
        const label = document.createElement("b");
        label.textContent = "Play style ";
        style.append(label, document.createTextNode(cls.playStyle));
      }
      btn.append(head, description, style);
      btn.addEventListener("click", () => {
        selected = cls.id;
        error.textContent = "";
        draw();
      });
      choices.appendChild(btn);
    }
  }

  function tag(text, extra) {
    const chip = document.createElement("span");
    chip.className = extra ? `grim-tag ${extra}` : "grim-tag";
    chip.textContent = text;
    return chip;
  }

  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    error.textContent = "";
    const picked = name.value.trim();
    if (!/^[A-Za-z0-9]{3,16}$/.test(picked)) {
      error.textContent = "Use a name of 3 to 16 letters or numbers.";
      return;
    }
    if (!selected) {
      error.textContent = "Choose a class first.";
      return;
    }
    onSubmit(picked, selected);
  });
  root.querySelector("[data-act=back]").addEventListener("click", () => onBack());

  return {
    show(list) {
      use(list);
      root.classList.remove("grim-hidden");
      name.focus();
      draw();
    },
    hide() { root.classList.add("grim-hidden"); },
    isHidden() { return root.classList.contains("grim-hidden"); },
    showError(text) { error.textContent = text || ""; },
    setClasses(list) { classes = list || []; },
    previewCanvas() { return previewCanvas; },
  };
}

function mountClasses(onChoose) {
  const root = document.createElement("section");
  root.id = "grim-class";
  root.className = "grim-hidden";
  root.innerHTML = `
    <div class="grim-panel">
      <p class="grim-kicker">Choose a beginning</p>
      <h2>WHERE YOU START</h2>
      <p class="grim-lede">A class is where you start on the passive tree. You begin with that path's weapon only. Mira sells the rest for gold.</p>
      <div class="grim-cards"></div>
      <p class="grim-error"></p>
    </div>`;
  document.body.appendChild(root);
  const cards = root.querySelector(".grim-cards");
  const error = root.querySelector(".grim-error");

  return {
    show(list) {
      document.body.dataset.grimClass = "1";
      root.classList.remove("grim-hidden");
      cards.innerHTML = "";
      for (const cls of list || []) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "grim-card";
        const title = document.createElement("h3");
        title.textContent = cls.name;
        const weapon = document.createElement("div");
        weapon.className = "weapon";
        weapon.textContent = cls.weapon || "";
        const blurb = document.createElement("p");
        blurb.textContent = cls.blurb || cls.description || "";
        const gift = document.createElement("p");
        gift.className = "gift";
        gift.textContent = cls.gift || "";
        btn.append(title, weapon, blurb, gift);
        btn.addEventListener("click", () => onChoose(cls.id));
        cards.appendChild(btn);
      }
    },
    hide() {
      delete document.body.dataset.grimClass;
      root.classList.add("grim-hidden");
    },
    showError(text) { error.textContent = text || ""; },
  };
}
