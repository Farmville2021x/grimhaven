// Login, the character book, and the first class choice.
// Builds its own screens so the game page underneath can be restyled freely.

import { mountTree } from "./tree.js";

export function bootProgression({ state, connect, ui, unlock }) {
  const tree = mountTree({
    send(msg) {
      if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify(msg));
    },
  });
  const login = mountLogin({
    onSubmit(payload) {
      unlock?.();
      if (state.ws && state.ws.readyState === 1 && !state.welcomed && !state.onRoster) {
        state.ws.send(JSON.stringify(payload));
        return;
      }
      connect(payload);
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
  });
  const roster = mountRoster({
    onPlay(characterId) {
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
      tree.dismiss();
      classList = msg.classes || classList;
      choosing = false;
      classes.hide();
      login.hide();
      create.hide();
      roster.show(msg);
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
  syncMenu();
  return handle;
}

function mountLogin({ onSubmit }) {
  const root = document.createElement("section");
  root.id = "grim-login";
  root.innerHTML = `
    <div class="grim-panel">
      <p class="grim-kicker">A small multiplayer world</p>
      <h1>GRIMHAVEN</h1>
      <p class="grim-lede">The gate remembers the account. After you enter, choose which life walks through.</p>
      <form class="grim-form">
        <label for="grim-user">Account name</label>
        <input id="grim-user" maxlength="16" autocomplete="username" />
        <label for="grim-pass">Password</label>
        <input id="grim-pass" type="password" maxlength="72" autocomplete="current-password" />
        <p class="grim-error"></p>
        <div class="grim-row">
          <button type="submit">Log in</button>
          <button type="button" data-act="register">Create account</button>
        </div>
        <label for="grim-session">Name for one night</label>
        <input id="grim-session" maxlength="16" autocomplete="nickname" placeholder="Wanderer" />
        <button type="button" class="grim-ghost" data-act="guest">Play this session only</button>
      </form>
      <p class="grim-fine">An account holds up to six characters. Each one keeps a level, a class, a tree, and a pack. Without a database, the server remembers them only until it restarts.</p>
    </div>`;
  document.body.appendChild(root);
  const form = root.querySelector("form");
  const user = root.querySelector("#grim-user");
  const pass = root.querySelector("#grim-pass");
  const session = root.querySelector("#grim-session");
  const error = root.querySelector(".grim-error");
  user.value = localStorage.getItem("grimhaven-user") || "";
  session.value = localStorage.getItem("grimhaven-name") || "";

  function payload(type) {
    error.textContent = "";
    const username = user.value.trim();
    const name = session.value.trim();
    if (type !== "join") localStorage.setItem("grimhaven-user", username);
    if (name) localStorage.setItem("grimhaven-name", name);
    if (type === "join") return { type: "join", name: name || username || "Wanderer" };
    return { type, username, password: pass.value };
  }

  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    onSubmit(payload("login"));
  });
  root.querySelector("[data-act=register]").addEventListener("click", () => onSubmit(payload("register")));
  root.querySelector("[data-act=guest]").addEventListener("click", () => onSubmit(payload("join")));

  return {
    showError(text) { error.textContent = text || ""; },
    hide() { root.classList.add("grim-hidden"); },
    show() { root.classList.remove("grim-hidden"); },
    isHidden() { return root.classList.contains("grim-hidden"); },
  };
}

function mountRoster({ onPlay, onCreate, onDelete, onLogout }) {
  const root = document.createElement("section");
  root.id = "grim-roster";
  root.className = "grim-hidden";
  root.innerHTML = `
    <div class="grim-panel book">
      <p class="grim-kicker">The gate's book</p>
      <h2>WHO WALKS</h2>
      <p class="grim-lede">Each name is a separate life. Level, pack, tree, and the ground they stand on stay with that name.</p>
      <div class="grim-lives"></div>
      <p class="grim-empty grim-hidden">The book has no names yet. Create one to step through the gate.</p>
      <p class="grim-count"></p>
      <p class="grim-error"></p>
      <div class="grim-row">
        <button type="button" data-act="create">Create new</button>
        <button type="button" class="grim-ghost" data-act="logout">Log out</button>
      </div>
    </div>`;
  document.body.appendChild(root);
  const lives = root.querySelector(".grim-lives");
  const empty = root.querySelector(".grim-empty");
  const count = root.querySelector(".grim-count");
  const error = root.querySelector(".grim-error");
  const createBtn = root.querySelector("[data-act=create]");
  let pendingDelete = null;
  let last = null;

  function draw(msg) {
    const list = msg?.characters || [];
    const cap = msg?.cap || 6;
    lives.innerHTML = "";
    empty.classList.toggle("grim-hidden", list.length > 0);
    count.textContent = `${list.length} of ${cap}`;
    createBtn.disabled = list.length >= cap;
    for (const character of list) {
      const row = document.createElement("article");
      row.className = "grim-life";
      const text = document.createElement("div");
      const title = document.createElement("h3");
      title.textContent = character.name || "Wanderer";
      const meta = document.createElement("p");
      meta.className = "meta";
      const cls = character.className || "Unchosen";
      const zone = character.zoneName || "Grimhaven";
      meta.textContent = `${cls}  ·  level ${character.level || 1}  ·  ${zone}`;
      text.append(title, meta);
      const actions = document.createElement("div");
      actions.className = "actions";
      if (pendingDelete === character.id) {
        const warn = document.createElement("p");
        warn.className = "confirm";
        warn.textContent = `Erase ${character.name}? This life, and everything it carried, is gone.`;
        const erase = document.createElement("button");
        erase.type = "button";
        erase.className = "grim-danger";
        erase.textContent = "Erase";
        erase.addEventListener("click", () => {
          pendingDelete = null;
          onDelete(character.id);
        });
        const keep = document.createElement("button");
        keep.type = "button";
        keep.textContent = "Keep";
        keep.addEventListener("click", () => {
          pendingDelete = null;
          draw(last);
        });
        actions.append(erase, keep);
        text.append(warn);
      } else {
        const play = document.createElement("button");
        play.type = "button";
        play.textContent = "Play";
        play.addEventListener("click", () => onPlay(character.id));
        const del = document.createElement("button");
        del.type = "button";
        del.textContent = "Delete";
        del.addEventListener("click", () => {
          pendingDelete = character.id;
          error.textContent = "";
          draw(last);
        });
        actions.append(play, del);
      }
      row.append(text, actions);
      lives.appendChild(row);
    }
  }

  createBtn.addEventListener("click", () => onCreate());
  root.querySelector("[data-act=logout]").addEventListener("click", () => onLogout());

  return {
    show(msg) {
      if (msg) last = msg;
      if (msg) pendingDelete = null;
      root.classList.remove("grim-hidden");
      draw(last || { characters: [], cap: 6 });
    },
    hide() { root.classList.add("grim-hidden"); },
    isHidden() { return root.classList.contains("grim-hidden"); },
    showError(text) { error.textContent = text || ""; },
  };
}

function mountCreate({ onBack, onSubmit }) {
  const root = document.createElement("section");
  root.id = "grim-create";
  root.className = "grim-hidden";
  root.innerHTML = `
    <div class="grim-panel book">
      <p class="grim-kicker">A new life</p>
      <h2>CHOOSE A BEGINNING</h2>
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
    </div>`;
  document.body.appendChild(root);
  const form = root.querySelector("form");
  const name = root.querySelector("#grim-new-name");
  const choices = root.querySelector(".grim-choices");
  const error = root.querySelector(".grim-error");
  let classes = [];
  let selected = "";

  function use(list) {
    if (Array.isArray(list) && list.length) classes = list;
  }

  function draw() {
    choices.innerHTML = "";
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
      const title = document.createElement("h3");
      title.textContent = cls.name || cls.id;
      const weapon = document.createElement("p");
      weapon.className = "meta";
      const weaponName = cls.starterWeaponName || cls.weapon || "";
      weapon.textContent = weaponName ? `Starting weapon: ${weaponName}` : "";
      const description = document.createElement("p");
      description.textContent = cls.description || "";
      const style = document.createElement("p");
      style.className = "play";
      style.textContent = cls.playStyle ? `Play style: ${cls.playStyle}` : "";
      btn.append(title, weapon, description, style);
      btn.addEventListener("click", () => {
        selected = cls.id;
        error.textContent = "";
        draw();
      });
      choices.appendChild(btn);
    }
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
