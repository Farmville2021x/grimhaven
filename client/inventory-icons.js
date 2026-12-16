// Original ink drawings for the equipment screen. No third-party art.

const FLASK_LIQUID = {
  life: "#c43232",
  mana: "#3c78e6",
  utility: "#d7c15a",
  hybrid: "#c46bd4",
};

function svg(body) {
  return `<svg viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`;
}

export function iconMarkup(name, flask, color) {
  switch (name) {
    case "sword":
      return svg(`<path d="M15 2h2l1 16h-4z" fill="#e6e2da"/><path d="M14 18h4l1 3h-6z" fill="#8a7044"/><path d="M12 21h8v2h-8z" fill="#c4a46a"/><path d="M15 23h2v7h-2z" fill="#6a5438"/>`);
    case "daggers":
      return svg(`<path d="M10 3l2 14h-2z" fill="#e6e2da"/><path d="M20 3l2 14h-2z" fill="#d0d4dc"/><path d="M8 17h6v2H8zM18 17h6v2h-6z" fill="#c4a46a"/><path d="M10 19h2v8h-2zM20 19h2v8h-2z" fill="#6a5438"/>`);
    case "bow":
      return svg(`<path d="M9 4c8 4 8 20 0 24" fill="none" stroke="#c4a46a" stroke-width="2"/><path d="M9 4c6 4 6 20 0 24" fill="none" stroke="#8a6840" stroke-width="1"/><path d="M9 5 L22 16 L9 27" fill="none" stroke="#e6e2da" stroke-width="1"/>`);
    case "staff":
      return svg(`<path d="M15 8h2v20h-2z" fill="#6a5438"/><circle cx="16" cy="7" r="4" fill="#b9a6ff"/><circle cx="16" cy="7" r="2" fill="#efe8ff"/>`);
    case "charm":
      return svg(`<circle cx="16" cy="12" r="6" fill="#d8d0c0"/><circle cx="14" cy="11" r="1" fill="#1a1410"/><circle cx="18" cy="11" r="1" fill="#1a1410"/><path d="M13 18h6l2 8H11z" fill="#3a342c"/><path d="M8 14h4M20 14h4" stroke="#c4a46a" stroke-width="1"/>`);
    case "lantern":
      return svg(`<path d="M13 4h6v3h-6z" fill="#8a7044"/><rect x="10" y="7" width="12" height="16" rx="2" fill="#1c1814" stroke="#c4a46a"/><rect x="12" y="10" width="8" height="10" fill="#ffb020"/><path d="M14 25h4v3h-4z" fill="#6a5438"/>`);
    case "helmet":
      return svg(`<path d="M6 16c0-7 4-12 10-12s10 5 10 12v6H6z" fill="#8d97a3"/><path d="M6 20h20v3H6z" fill="#5c656e"/><path d="M12 16h8v3h-8z" fill="#1a1410"/><path d="M8 14h3M21 14h3" stroke="#c4a46a" stroke-width="1"/>`);
    case "body":
      return svg(`<path d="M11 4h10l3 4v18H8V8z" fill="#6e5a68"/><path d="M8 8l8-4 8 4" fill="none" stroke="#c4a46a"/><path d="M14 12h4v8h-4z" fill="#2a2228"/><path d="M10 26h12v2H10z" fill="#c4a46a"/>`);
    case "gloves":
      return svg(`<path d="M7 14l3-6 2 4 2-6 2 6 2-5 2 5 3 2v10H7z" fill="#8a6848"/><path d="M7 20h18" stroke="#c4a46a" stroke-width="1"/>`);
    case "boots":
      return svg(`<path d="M9 4h5v12l8 3v5H6V16z" fill="#5c4636"/><path d="M18 4h5v12H18z" fill="#6a5438"/><path d="M6 22h20v3H6z" fill="#c4a46a"/>`);
    case "belt":
      return svg(`<rect x="4" y="13" width="24" height="6" rx="1" fill="#6a5438"/><rect x="13" y="12" width="6" height="8" fill="#c4a46a"/><circle cx="16" cy="16" r="1.4" fill="#1a1410"/>`);
    case "amulet":
      return svg(`<path d="M8 8c4 4 12 4 16 0" fill="none" stroke="#c4a46a" stroke-width="1.5"/><path d="M16 12l5 4-5 8-5-8z" fill="#ff7a18" stroke="#f0d090"/>`);
    case "ring":
      return svg(`<circle cx="16" cy="16" r="7" fill="none" stroke="#e6c56a" stroke-width="3"/><circle cx="16" cy="16" r="3" fill="none" stroke="#8a7044" stroke-width="1"/><path d="M16 7l1.2 2.4h-2.4z" fill="#f4f4f4"/>`);
    case "flask": {
      const liquid = FLASK_LIQUID[flask] || "#8a3038";
      return svg(`<path d="M13 2h6v4l4 4v16H9V10l4-4z" fill="#14110f" stroke="#c4a46a"/><path d="M11 14h10v10H11z" fill="${liquid}"/><path d="M13 2h6v3h-6z" fill="#8a7044"/>`);
    }
    case "gem": {
      const fill = color || "#d23a3a";
      return svg(`<path d="M16 3l9 9-9 17L7 12z" fill="${fill}" stroke="#f6f1e6" stroke-width="1.2"/><path d="M7 12h18" stroke="rgba(255,255,255,0.45)" stroke-width="1"/>`);
    }
    case "coin":
      return svg(`<circle cx="16" cy="16" r="8" fill="#c4a46a"/><circle cx="16" cy="16" r="5" fill="none" stroke="#6a5430"/><path d="M15 12h2v8h-2z" fill="#6a5430"/>`);
    case "stack":
      return svg(`<path d="M8 20l3-8 2 5 3-9 2 8 3-4 2 8z" fill="#d8d0c4"/><rect x="7" y="21" width="18" height="3" fill="#6a5438"/>`);
    default:
      return svg(`<rect x="8" y="8" width="16" height="16" fill="#6a6258" stroke="#c4a46a"/>`);
  }
}
