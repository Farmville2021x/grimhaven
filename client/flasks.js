// Minimal flask readout. Keys 1 to 5 drink flask1 to flask5.
// The inventory screen is drawn elsewhere. This only shows charges.

export function mountFlasks({ getState, send }) {
  const hud = document.getElementById("hud");
  const bar = document.createElement("div");
  bar.id = "flask-bar";
  bar.setAttribute("aria-label", "Flasks");
  const slots = [];
  for (let i = 1; i <= 5; i++) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "flask-slot empty";
    cell.innerHTML = `<span class="flask-key">${i}</span><span class="flask-name">Empty</span><span class="flask-charges">—</span>`;
    cell.addEventListener("click", () => sendDrink(i));
    bar.appendChild(cell);
    slots.push(cell);
  }
  const stats = document.getElementById("stats");
  if (stats) stats.appendChild(bar);
  else hud?.appendChild(bar);

  const mana = document.createElement("div");
  mana.id = "mana-readout";
  stats?.appendChild(mana);

  const hint = document.getElementById("hint");
  if (hint && !hint.dataset.flasks) {
    hint.dataset.flasks = "1";
    hint.textContent += " · 1–5 drink flasks";
  }

  function sendDrink(n) {
    send({ type: "useFlask", slot: `flask${n}` });
  }

  function sync() {
    const you = getState()?.you;
    if (!you) return;
    const rows = you.flasks || [];
    slots.forEach((cell, index) => {
      const row = rows[index] || {};
      const name = cell.querySelector(".flask-name");
      const charges = cell.querySelector(".flask-charges");
      const filled = row.maxCharges > 0;
      name.textContent = filled ? shortName(row.name) : "Empty";
      charges.textContent = filled ? `${row.charges}/${row.maxCharges}` : "—";
      cell.classList.toggle("empty", !filled);
      cell.classList.toggle("active", row.active > 0);
      cell.classList.toggle("cooling", row.readyIn > 0.05);
      const full = row.name || "Empty flask";
      cell.title = filled ? `${full}. ${row.charges} of ${row.maxCharges} charges. Press ${index + 1}.` : `Flask ${index + 1} is empty.`;
    });
    if (you.maxMana) mana.textContent = `Mana ${you.mana} / ${you.maxMana}`;
    else mana.textContent = "";
  }

  function onKey(key) {
    if (key < "1" || key > "5") return false;
    sendDrink(Number(key));
    return true;
  }

  return { sync, onKey };
}

function shortName(name) {
  const text = String(name || "");
  if (/hybrid/i.test(text)) return "Mix";
  if (/mana/i.test(text)) return "Mana";
  if (/life/i.test(text)) return "Life";
  const word = text.split(" ")[0];
  return word.length > 10 ? `${word.slice(0, 9)}…` : word || "Flask";
}
