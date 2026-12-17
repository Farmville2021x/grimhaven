// Painted class seals for the character book and the create screen.
// Original shapes. No borrowed art, and no ink outline.

const STYLES = {
  knight: "sword",
  warrior: "sword",
  reaver: "dual",
  ranger: "bow",
  mage: "magic",
  necromancer: "necro",
};

const ICONS = {
  knight: svg(`
    <path fill="#d5dee6" d="M27 4h10l3 34H24z"/>
    <path fill="#f7fbff" d="M30 6.5h4l1.4 29h-6.8z"/>
    <path fill="#e8c56a" d="M12 36h40l-3 7H15z"/>
    <path fill="#a87430" d="M16 40h32v2.2H16z"/>
    <path fill="#6b3c24" d="M28.5 43h7v12h-7z"/>
    <circle cx="32" cy="57.2" r="3.6" fill="#e8c56a"/>
  `),
  reaver: svg(`
    <path fill="#d5dee6" d="M11 8 42 46l-8 3.2L7 16z"/>
    <path fill="#f7fbff" d="M16 11 37 41l-2.4 1.3L14 14z"/>
    <path fill="#d5dee6" d="M53 8 22 46l8 3.2 21-32z"/>
    <path fill="#f7fbff" d="M48 11 27 41l2.4 1.3L50 14z"/>
    <path fill="#e8c56a" d="M8 42h16l-1.6 5.2H10z"/>
    <path fill="#e8c56a" d="M40 42h16l-2 5.2H38.4z"/>
    <path fill="#6b3c24" d="M12 47h8l-1.4 9H13z"/>
    <path fill="#6b3c24" d="M44 47h8l-1.2 9h-6z"/>
  `),
  ranger: svg(`
    <path fill="#e6c56a" d="M14 6c24 11 24 41 0 52 6-6 16-16 16-26S20 12 14 6z"/>
    <path fill="#7a4a22" d="M20 13c15 9 15 29 0 38 3-4 9-12 9-19S23 17 20 13z"/>
    <path fill="#f4f0e6" d="M26 29h28l-9-3.2L54 29l-9 3.2z"/>
    <path fill="#c4553a" d="M49 29 57 24.5v9z"/>
  `),
  mage: svg(`
    <path fill="#6b3c24" d="M29 24h6v30h-6z"/>
    <path fill="#a87430" d="M24 48h16v4H24z"/>
    <circle cx="32" cy="16" r="11" fill="#f0a050"/>
    <circle cx="32" cy="16" r="7" fill="#ffe0a8"/>
    <circle cx="29.5" cy="13.5" r="2.6" fill="#fff6e4"/>
    <path fill="#e8c56a" d="M20 22h24v3.2H20z"/>
  `),
  necromancer: svg(`
    <ellipse cx="32" cy="28" rx="14" ry="15" fill="#e4d8c4"/>
    <ellipse cx="32" cy="30" rx="11" ry="12" fill="#f3ead8"/>
    <ellipse cx="26" cy="27" rx="3.4" ry="4" fill="#2a241c"/>
    <ellipse cx="38" cy="27" rx="3.4" ry="4" fill="#2a241c"/>
    <circle cx="26" cy="27.4" r="1.3" fill="#b7e2a8"/>
    <circle cx="38" cy="27.4" r="1.3" fill="#b7e2a8"/>
    <path fill="#2a241c" d="M32 30.5 34.2 36H29.8z"/>
    <path fill="#d8ccb6" d="M22 40c2 6 18 6 20 0-3 3-17 3-20 0z"/>
    <path fill="#2a241c" d="M25 41h2.2v3H25zm5.6 0H33v3h-2.4zm5.8 0h2.2v3h-2.2z"/>
  `),
};

function svg(body) {
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
}

export function previewWeaponStyle(classId) {
  return STYLES[classId] || null;
}

export function classIcon(classId) {
  if (ICONS[classId]) return ICONS[classId];
  return svg(`
    <circle cx="32" cy="32" r="12" fill="#e8c56a"/>
    <circle cx="32" cy="32" r="7" fill="#6a4420"/>
  `);
}
