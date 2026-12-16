// Quest tracker, the talk panel, and the gem pick list.
// The server decides what is true. This file only shows it and sends the choice back.

export function mountQuests({ send }) {
  const style = document.createElement("style");
  style.textContent = `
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
      padding: 24px;
      background: rgba(0, 0, 0, 0.35);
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
    #quest-dialogue p { margin: 0 0 10px; line-height: 1.4; }
    #quest-dialogue .q-choices { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
    #quest-dialogue button {
      text-align: left;
      background: #1a1410;
      border: 1px solid #6a5030;
      padding: 8px 12px;
      cursor: pointer;
    }
    #quest-dialogue button:hover { border-color: #e0b45a; color: #fff6df; }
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
    </div>`;
  document.body.appendChild(root);
  const kicker = root.querySelector(".q-kicker");
  const title = root.querySelector("h2");
  const lines = root.querySelector(".q-lines");
  const choices = root.querySelector(".q-choices");

  function close() {
    root.classList.add("q-hidden");
    choices.innerHTML = "";
  }

  function show(dialogue) {
    if (!dialogue) return;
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
      button.addEventListener("click", () => {
        if (choice.action === "close") {
          close();
          return;
        }
        send({
          type: "quest",
          action: choice.action,
          questId: choice.questId || "",
          gemId: choice.gemId || "",
          gemUid: choice.gemUid || "",
          pay: choice.pay || "",
        });
      });
      choices.appendChild(button);
    }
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
  };
}
