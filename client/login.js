// Login, account creation, and the first class choice.
// Builds its own screen so the game page underneath can be restyled freely.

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
      if (state.ws && state.ws.readyState === 1 && !state.welcomed) {
        state.ws.send(JSON.stringify(payload));
        return;
      }
      connect(payload);
    },
  });
  const classes = mountClasses((classId) => {
    if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify({ type: "chooseClass", classId }));
  });
  if (ui?.login) ui.login.classList.add("hidden");

  let classList = [];
  let choosing = false;

  return function handle(msg) {
    if (msg.type === "auth" && msg.ok === false) login.showError(msg.error || "That did not work.");
    if (msg.type === "full") login.showError("The town is full. Try again in a little while.");
    if (msg.type === "welcome") {
      classList = msg.passives?.classes || [];
      tree.setTree(msg.passives);
      login.hide();
      choosing = !msg.classId;
      if (choosing) classes.show(classList);
      else classes.hide();
    }
    if (msg.type === "state" && msg.you) {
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
  };
}

function mountLogin({ onSubmit }) {
  const root = document.createElement("section");
  root.id = "grim-login";
  root.innerHTML = `
    <div class="grim-panel">
      <p class="grim-kicker">A small multiplayer world</p>
      <h1>GRIMHAVEN</h1>
      <p class="grim-lede">The gate remembers you. Make an account, or step through for one night only.</p>
      <form class="grim-form">
        <label for="grim-user">Account name</label>
        <input id="grim-user" maxlength="16" autocomplete="username" />
        <label for="grim-pass">Password</label>
        <input id="grim-pass" type="password" maxlength="72" autocomplete="current-password" />
        <label for="grim-char">Character name</label>
        <input id="grim-char" maxlength="16" autocomplete="nickname" placeholder="Used when you create an account" />
        <p class="grim-error"></p>
        <div class="grim-row">
          <button type="submit">Log in</button>
          <button type="button" data-act="register">Create account</button>
        </div>
        <button type="button" class="grim-ghost" data-act="guest">Play this session only</button>
      </form>
      <p class="grim-fine">An account keeps your level, class, tree, and pack. Without a database, the server remembers you only until it restarts.</p>
    </div>`;
  document.body.appendChild(root);
  const form = root.querySelector("form");
  const user = root.querySelector("#grim-user");
  const pass = root.querySelector("#grim-pass");
  const character = root.querySelector("#grim-char");
  const error = root.querySelector(".grim-error");
  user.value = localStorage.getItem("grimhaven-user") || "";
  character.value = localStorage.getItem("grimhaven-name") || "";

  function payload(type) {
    error.textContent = "";
    const username = user.value.trim();
    const name = character.value.trim();
    if (type !== "join") localStorage.setItem("grimhaven-user", username);
    if (name) localStorage.setItem("grimhaven-name", name);
    if (type === "join") return { type: "join", name: name || username || "Wanderer" };
    return { type, username, password: pass.value, name: name || username || "Wanderer" };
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
      <p class="grim-lede">A class is where you start on the passive tree. You hold one weapon. Bram can give you others, and you equip one from your pack.</p>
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
        blurb.textContent = cls.blurb || "";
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
