// Pictures drawn by the game itself. Nothing here is downloaded.
// Each picture is painted once, then stamped on the map every frame.

const S = 2;

function bake(w, h, ax, ay, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * S);
  canvas.height = Math.ceil(h * S);
  const g = canvas.getContext("2d");
  g.scale(S, S);
  g.lineJoin = "round";
  g.lineCap = "round";
  draw(g);
  return { image: canvas, ax, ay, w, h };
}

function diamond(g, cx, cy, hw, hh) {
  g.beginPath();
  g.moveTo(cx, cy - hh);
  g.lineTo(cx + hw, cy);
  g.lineTo(cx, cy + hh);
  g.lineTo(cx - hw, cy);
  g.closePath();
}

function hash(n, m) {
  return (Math.imul(n + 1, 374761393) ^ Math.imul(m + 3, 668265263)) >>> 0;
}

function floorSprite(kind, variant) {
  const w = 66;
  const h = 34;
  const cx = 33;
  const cy = 17;
  return bake(w, h, cx, cy, (g) => {
    g.save();
    diamond(g, cx, cy, 33, 17);
    g.clip();

    if (kind === "water") {
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, variant % 2 ? "#123848" : "#0e3040");
      grd.addColorStop(1, "#081820");
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(120, 190, 200, 0.28)";
      g.lineWidth = 1.5;
      const shift = variant * 4;
      g.beginPath();
      g.moveTo(8, 12 + (shift % 6));
      g.quadraticCurveTo(24, 8 + (shift % 5), 46, 14);
      g.stroke();
      g.strokeStyle = "rgba(180, 230, 230, 0.18)";
      g.beginPath();
      g.moveTo(14, 22);
      g.quadraticCurveTo(32, 18 + variant, 58, 24);
      g.stroke();
    } else if (kind === "stone") {
      g.fillStyle = variant % 2 ? "#3c3834" : "#45403a";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(18, 14, 12, 0.55)";
      g.lineWidth = 1;
      diamond(g, cx, cy, 16, 8);
      g.stroke();
      g.strokeStyle = "rgba(90, 82, 72, 0.45)";
      g.beginPath();
      g.moveTo(cx, cy - 16);
      g.lineTo(cx, cy + 16);
      g.moveTo(cx - 30, cy);
      g.lineTo(cx + 30, cy);
      g.stroke();
      if (variant === 2) {
        g.fillStyle = "rgba(0,0,0,0.18)";
        g.fillRect(cx - 4, cy + 2, 7, 2);
      }
    } else if (kind === "path") {
      g.fillStyle = variant % 2 ? "#3a2a1e" : "#463226";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(20, 12, 8, 0.35)";
      for (let i = 0; i < 5; i++) {
        const px = 12 + ((variant * 9 + i * 13) % 44);
        const py = 8 + ((variant * 5 + i * 7) % 20);
        g.beginPath();
        g.ellipse(px, py, 4, 2, 0.4, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "rgba(120, 90, 60, 0.35)";
      g.fillRect(cx - 8, cy - 1, 6, 2);
    } else if (kind === "bridge") {
      g.fillStyle = "#5a4030";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#3a2818";
      g.lineWidth = 2;
      for (let i = -2; i <= 2; i++) {
        g.beginPath();
        g.moveTo(cx - 28, cy + i * 4);
        g.lineTo(cx + 28, cy + i * 3);
        g.stroke();
      }
      g.strokeStyle = "#6e5340";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx - 30, cy - 6);
      g.lineTo(cx + 30, cy - 4);
      g.stroke();
    } else if (kind === "crypt") {
      g.fillStyle = variant % 2 ? "#1a1018" : "#22141c";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(60, 30, 50, 0.45)";
      g.lineWidth = 1;
      diamond(g, cx, cy, 22, 11);
      g.stroke();
      g.strokeStyle = "rgba(0,0,0,0.55)";
      g.beginPath();
      g.moveTo(cx - 10, cy + 2);
      g.lineTo(cx + 6, cy + 6);
      g.moveTo(cx + 4, cy - 6);
      g.lineTo(cx + 12, cy - 1);
      g.stroke();
      if (variant === 0) {
        g.strokeStyle = "rgba(140, 80, 160, 0.25)";
        g.beginPath();
        g.arc(cx, cy, 6, 0, Math.PI * 2);
        g.stroke();
      }
    } else if (kind === "wellfloor") {
      g.fillStyle = "#3a3834";
      g.fillRect(0, 0, w, h);
    } else {
      const greens = ["#162216", "#1c2a1c", "#142014", "#1a2818"];
      g.fillStyle = greens[variant % greens.length];
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(10, 20, 12, 0.65)";
      g.lineWidth = 1;
      for (let i = 0; i < 7; i++) {
        const px = 8 + ((hash(variant, i) % 52));
        const py = 6 + ((hash(i, variant) % 24));
        g.beginPath();
        g.moveTo(px, py + 5);
        g.lineTo(px + 1, py);
        g.stroke();
      }
      if (variant === 1) {
        g.fillStyle = "#3a3430";
        g.fillRect(cx + 6, cy + 2, 3, 2);
      }
      if (variant === 3) {
        g.fillStyle = "#6a3038";
        g.beginPath();
        g.arc(cx - 8, cy + 3, 1.4, 0, Math.PI * 2);
        g.fill();
      }
    }

    g.restore();
    g.strokeStyle = "rgba(0,0,0,0.28)";
    g.lineWidth = 1;
    diamond(g, cx, cy, 32, 16);
    g.stroke();
  });
}

function wallSprite(kind, south, east) {
  const H = kind === "crypt" ? 58 : kind === "wild" ? 46 : 44;
  const w = 68;
  const h = 36 + H;
  const topY = 18;
  const ax = 34;
  const ay = topY + H;
  const pal = kind === "crypt"
    ? { top: "#3a2c40", topLit: "#4e3c58", left: "#2a2030", leftLit: "#3a3044", right: "#140e18", edge: "#1a1018", moss: "#243028" }
    : kind === "wild"
      ? { top: "#3e4a40", topLit: "#556458", left: "#2c3830", leftLit: "#3a4840", right: "#161c18", edge: "#101410", moss: "#1e3024" }
      : { top: "#6a6056", topLit: "#8a7c6c", left: "#4a4038", leftLit: "#5c5148", right: "#2a2420", edge: "#1a1612", moss: "#3a4034" };

  return bake(w, h, ax, ay, (g) => {
    const top = [34, topY - 16];
    const right = [66, topY];
    const bottom = [34, topY + 16];
    const left = [2, topY];
    const down = (p) => [p[0], p[1] + H];

    if (south) {
      g.beginPath();
      g.moveTo(...left);
      g.lineTo(...bottom);
      g.lineTo(...down(bottom));
      g.lineTo(...down(left));
      g.closePath();
      const grd = g.createLinearGradient(0, topY, 0, topY + H);
      grd.addColorStop(0, pal.leftLit);
      grd.addColorStop(1, pal.left);
      g.fillStyle = grd;
      g.fill();
      g.strokeStyle = pal.edge;
      g.lineWidth = 1;
      for (let i = 1; i <= 3; i++) {
        const y = topY + 6 + i * (H / 4);
        g.beginPath();
        g.moveTo(6, y);
        g.lineTo(32, y + 8);
        g.stroke();
      }
      if (kind === "crypt") {
        g.fillStyle = pal.moss;
        g.fillRect(14, topY + H * 0.55, 8, 3);
        g.fillStyle = "#d8d0c4";
        g.beginPath();
        g.arc(22, topY + 18, 3.2, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#1a1218";
        g.fillRect(20, topY + 17, 4, 2);
      }
    }

    if (east) {
      g.beginPath();
      g.moveTo(...bottom);
      g.lineTo(...right);
      g.lineTo(...down(right));
      g.lineTo(...down(bottom));
      g.closePath();
      g.fillStyle = pal.right;
      g.fill();
      g.strokeStyle = "rgba(0,0,0,0.35)";
      g.lineWidth = 1;
      for (let i = 1; i <= 3; i++) {
        const y = topY + 8 + i * (H / 4);
        g.beginPath();
        g.moveTo(36, y);
        g.lineTo(62, y - 6);
        g.stroke();
      }
    }

    g.beginPath();
    g.moveTo(...top);
    g.lineTo(...right);
    g.lineTo(...bottom);
    g.lineTo(...left);
    g.closePath();
    const roof = g.createLinearGradient(left[0], top[1], right[0], bottom[1]);
    roof.addColorStop(0, pal.topLit);
    roof.addColorStop(1, pal.top);
    g.fillStyle = roof;
    g.fill();
    g.strokeStyle = "rgba(0,0,0,0.45)";
    g.lineWidth = 1;
    g.stroke();

    if (kind === "town") {
      g.fillStyle = "rgba(255,255,255,0.08)";
      g.fillRect(top[0] - 3, top[1] + 2, 6, 4);
    }
  });
}

function propSprite(kind) {
  if (kind.startsWith("torch")) return torchSprite(Number(kind.slice(6)) || 0);
  if (kind.startsWith("fire")) return fireSprite(Number(kind.slice(5)) || 0);
  if (kind.startsWith("grave")) return graveSprite(Number(kind.slice(6)) || 0);
  if (kind.startsWith("tree")) return treeSprite(Number(kind.slice(5)) || 0);
  if (kind === "well") return wellSprite();
  if (kind === "stall") return stallSprite();
  if (kind === "banner") return bannerSprite();
  if (kind === "sign") return signSprite();
  return bake(4, 4, 2, 2, () => {});
}

function torchSprite(frame) {
  const flick = [0, -2, 1, -1][frame % 4];
  return bake(32, 56, 16, 52, (g) => {
    g.fillStyle = "#2a2118";
    g.fillRect(14, 24, 4, 28);
    g.fillStyle = "#4a3a28";
    g.fillRect(10, 22, 12, 4);
    g.fillStyle = "#e07020";
    g.beginPath();
    g.ellipse(16, 16 + flick, 6, 10, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ffd090";
    g.beginPath();
    g.ellipse(16, 18 + flick, 3, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(255, 200, 120, 0.35)";
    g.beginPath();
    g.arc(16, 18, 10, 0, Math.PI * 2);
    g.fill();
  });
}

function fireSprite(frame) {
  const flick = [0, -3, 1, -1][frame % 4];
  return bake(48, 48, 24, 44, (g) => {
    g.fillStyle = "#2a241c";
    g.beginPath();
    g.ellipse(24, 40, 16, 5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#5a4636";
    g.fillRect(10, 34, 6, 6);
    g.fillRect(30, 33, 7, 7);
    g.fillStyle = "#c84818";
    g.beginPath();
    g.ellipse(24, 24 + flick, 10, 14, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ffb060";
    g.beginPath();
    g.ellipse(24, 28 + flick, 5, 8, 0, 0, Math.PI * 2);
    g.fill();
  });
}

function graveSprite(variant) {
  return bake(48, 52, 24, 48, (g) => {
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.beginPath();
    g.ellipse(24, 46, 14, 5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#2a241c";
    g.beginPath();
    g.ellipse(24, 44, 12, 4, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = variant === 2 ? "#6a6864" : "#8e8c86";
    if (variant === 1) {
      g.beginPath();
      g.moveTo(24, 8);
      g.lineTo(34, 18);
      g.lineTo(34, 40);
      g.lineTo(14, 40);
      g.lineTo(14, 18);
      g.closePath();
      g.fill();
    } else {
      g.fillRect(16, 16, 16, 26);
      g.beginPath();
      g.arc(24, 16, 8, Math.PI, 0);
      g.fill();
    }
    g.fillStyle = "rgba(255,255,255,0.18)";
    g.fillRect(18, 18, 3, 10);
    if (variant === 2) {
      g.strokeStyle = "#3a3834";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(20, 14);
      g.lineTo(28, 28);
      g.stroke();
    }
    g.fillStyle = "#1c1814";
    g.fillRect(12, 40, 24, 4);
  });
}

function treeSprite(variant) {
  return bake(78, 96, 39, 90, (g) => {
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.beginPath();
    g.ellipse(44, 88, 22, 7, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#3a2a1c";
    g.fillRect(35, 62, 8, 28);
    g.fillStyle = "#2a1c12";
    g.fillRect(33, 78, 4, 8);
    const blobs = variant === 0
      ? [[39, 48, 26, 22], [30, 40, 16, 14], [50, 38, 18, 16], [39, 28, 14, 12]]
      : [[39, 50, 24, 20], [24, 44, 14, 16], [54, 42, 16, 14], [40, 26, 12, 14]];
    for (const [x, y, rx, ry] of blobs) {
      g.fillStyle = "#101810";
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "rgba(70, 110, 70, 0.35)";
    g.beginPath();
    g.ellipse(30, 36, 8, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(20, 40, 24, 0.8)";
    g.beginPath();
    g.ellipse(48, 52, 10, 7, 0, 0, Math.PI * 2);
    g.fill();
  });
}

function wellSprite() {
  return bake(54, 58, 27, 52, (g) => {
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.beginPath();
    g.ellipse(27, 50, 18, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#5c564e";
    g.beginPath();
    g.ellipse(27, 36, 16, 8, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#3a342e";
    g.fillRect(11, 28, 32, 10);
    g.fillStyle = "#0c181c";
    g.beginPath();
    g.ellipse(27, 30, 10, 5, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#7a7064";
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(27, 28, 16, 7, 0, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = "#4a4038";
    g.beginPath();
    g.moveTo(14, 28);
    g.lineTo(14, 12);
    g.lineTo(40, 12);
    g.lineTo(40, 28);
    g.stroke();
    g.fillStyle = "#6a3030";
    g.fillRect(16, 10, 22, 4);
  });
}

function stallSprite() {
  return bake(64, 58, 32, 54, (g) => {
    g.fillStyle = "rgba(0,0,0,0.3)";
    g.beginPath();
    g.ellipse(32, 52, 22, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#5a4030";
    g.fillRect(12, 30, 40, 16);
    g.fillStyle = "#3a281c";
    g.fillRect(12, 42, 4, 10);
    g.fillRect(48, 42, 4, 10);
    g.fillStyle = "#8a3030";
    g.beginPath();
    g.moveTo(8, 30);
    g.lineTo(32, 14);
    g.lineTo(56, 30);
    g.closePath();
    g.fill();
    g.fillStyle = "#c4a46a";
    g.fillRect(28, 34, 8, 6);
  });
}

function bannerSprite() {
  return bake(36, 64, 10, 60, (g) => {
    g.fillStyle = "#3a2a20";
    g.fillRect(8, 8, 3, 52);
    g.fillStyle = "#7a2428";
    g.beginPath();
    g.moveTo(11, 10);
    g.lineTo(30, 14);
    g.lineTo(26, 32);
    g.lineTo(11, 28);
    g.closePath();
    g.fill();
    g.fillStyle = "#e0b040";
    g.beginPath();
    g.moveTo(20, 16);
    g.lineTo(23, 20);
    g.lineTo(20, 24);
    g.lineTo(17, 20);
    g.closePath();
    g.fill();
  });
}

function signSprite() {
  return bake(46, 48, 23, 46, (g) => {
    g.fillStyle = "#4a3424";
    g.fillRect(21, 22, 4, 24);
    g.fillStyle = "#6a5038";
    g.fillRect(6, 8, 34, 18);
    g.strokeStyle = "#2a1c12";
    g.lineWidth = 1;
    g.strokeRect(6, 8, 34, 18);
    g.fillStyle = "#2a1c12";
    g.fillRect(10, 12, 22, 2);
    g.fillRect(10, 17, 16, 2);
    g.fillRect(10, 21, 18, 2);
  });
}

function bodySprite(key) {
  const [who, a, b] = key.split(":");
  if (who === "hero") return humanoidSprite(heroSpec(a), Number(b[0]), Number(b[1]));
  if (who === "bandit") return humanoidSprite(banditSpec(), Number(a), Number(b));
  if (who === "warden") return humanoidSprite(wardenSpec(), Number(a), Number(b));
  if (who === "bram") return humanoidSprite(bramSpec(), Number(a), Number(b));
  if (who === "skeleton") return skeletonSprite(Number(a), Number(b));
  if (who === "rat") return ratSprite(Number(a), Number(b));
  return bake(4, 4, 2, 2, () => {});
}

function heroSpec(style) {
  const table = {
    sword: { cloak: "#7a3030", dark: "#4a1818", trim: "#c4a46a", skin: "#e0b090", hair: "#2a1810", hood: false },
    dual: { cloak: "#7a4e28", dark: "#4a3018", trim: "#d8d0c4", skin: "#e0b090", hair: "#1a120c", hood: false },
    bow: { cloak: "#2c5a38", dark: "#163222", trim: "#c8b48a", skin: "#d8a888", hair: "#24180e", hood: true },
    magic: { cloak: "#3a3278", dark: "#221848", trim: "#d2c4ff", skin: "#e4c0a4", hair: "#1a1430", hood: true, gem: "#c8b6ff" },
    necro: { cloak: "#1c3a34", dark: "#0e2420", trim: "#9dffb8", skin: "#c8b8a4", hair: "#101410", hood: true, gem: "#7dff9a" },
  };
  return table[style] || table.sword;
}

function banditSpec() {
  return { cloak: "#6a2430", dark: "#3a121c", trim: "#1a1014", skin: "#c4a080", hair: "#140c10", hood: true, mask: true, bulk: 1, blade: true };
}

function wardenSpec() {
  return {
    cloak: "#2a1844",
    dark: "#140c22",
    trim: "#c8ccd4",
    skin: "#1a1420",
    hair: "#0c0810",
    hood: true,
    horns: true,
    eyes: "#e060ff",
    bulk: 1.35,
    tall: 1.28,
    polearm: true,
  };
}

function bramSpec() {
  return { cloak: "#6a5438", dark: "#3e3220", trim: "#c4a46a", skin: "#d8b090", hair: "#8a8a8a", beard: true, bulk: 1.05 };
}

function humanoidSprite(spec, dir, frame) {
  const tall = spec.tall || 1;
  const bulk = spec.bulk || 1;
  const w = Math.round(56 * bulk + 16);
  const h = Math.round(78 * tall + 8);
  const ax = w / 2;
  const ay = h - 4;
  return bake(w, h, ax, ay, (g) => {
    const facing = dir === 3 ? 1 : dir;
    if (dir === 3) {
      g.translate(w, 0);
      g.scale(-1, 1);
    }
    paintHuman(g, spec, facing, frame, ax, ay);
  });
}

function paintHuman(g, spec, dir, frame, cx, foot) {
  const step = frame ? 4 : -3;
  const bulk = spec.bulk || 1;
  const tall = spec.tall || 1;
  const hip = foot - 22;
  const shoulder = foot - Math.round(40 * tall);
  const headY = foot - Math.round(52 * tall);

  g.fillStyle = "#140e0c";
  const leg = (x, shift) => {
    g.fillStyle = "#1a1412";
    g.fillRect(x - 3, hip - 2, 6, foot - hip - 2 + (shift > 0 ? 0 : 1));
    g.fillStyle = "#2a2118";
    g.fillRect(x - 4, foot - 5, 8, 4);
  };
  if (dir === 1) {
    leg(cx - 2, -step);
    leg(cx + 3, step);
  } else {
    leg(cx - 6, step);
    leg(cx + 4, -step);
  }

  g.fillStyle = spec.dark;
  g.beginPath();
  if (dir === 2) {
    g.moveTo(cx - 14 * bulk, shoulder + 4);
    g.lineTo(cx - 16 * bulk, hip + 4);
    g.lineTo(cx + 16 * bulk, hip + 4);
    g.lineTo(cx + 14 * bulk, shoulder + 4);
  } else if (dir === 1) {
    g.moveTo(cx - 6, shoulder);
    g.lineTo(cx - 8, hip + 2);
    g.lineTo(cx + 12 * bulk, hip + 2);
    g.lineTo(cx + 10 * bulk, shoulder);
  } else {
    g.moveTo(cx - 15 * bulk, shoulder);
    g.lineTo(cx - 17 * bulk, hip + 3);
    g.lineTo(cx + 17 * bulk, hip + 3);
    g.lineTo(cx + 15 * bulk, shoulder);
  }
  g.closePath();
  g.fill();

  g.fillStyle = spec.cloak;
  g.beginPath();
  if (dir === 1) {
    g.moveTo(cx - 5, shoulder + 2);
    g.lineTo(cx - 6, hip);
    g.lineTo(cx + 11 * bulk, hip);
    g.lineTo(cx + 9 * bulk, shoulder + 2);
  } else {
    g.moveTo(cx - 13 * bulk, shoulder + 2);
    g.lineTo(cx - 15 * bulk, hip);
    g.lineTo(cx + 15 * bulk, hip);
    g.lineTo(cx + 13 * bulk, shoulder + 2);
  }
  g.closePath();
  g.fill();

  g.strokeStyle = "rgba(255,255,255,0.14)";
  g.lineWidth = 1.25;
  g.beginPath();
  g.moveTo(cx - 8 * bulk, shoulder + 6);
  g.lineTo(cx - 10 * bulk, hip - 2);
  g.stroke();

  g.fillStyle = spec.trim;
  g.fillRect(cx - 8 * bulk, hip - 4, dir === 1 ? 14 : 16 * bulk, 3);

  if (spec.hood && dir !== 0) {
    g.fillStyle = spec.dark;
    g.beginPath();
    g.arc(cx + (dir === 1 ? 2 : 0), headY + 2, 11 * Math.min(bulk, 1.15), Math.PI, 0);
    g.fill();
  }

  g.fillStyle = spec.skin;
  g.beginPath();
  g.arc(cx + (dir === 1 ? 3 : 0), headY, 8.5, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = spec.hair;
  if (dir === 2) {
    g.beginPath();
    g.arc(cx, headY, 9, Math.PI, 0);
    g.fill();
    g.fillRect(cx - 9, headY - 2, 18, 8);
  } else if (spec.hood) {
    g.beginPath();
    g.arc(cx + (dir === 1 ? 2 : 0), headY - 1, 9.5, Math.PI * 1.05, Math.PI * 1.95);
    g.fill();
  } else {
    g.fillRect(cx - 8, headY - 9, 16, 5);
  }

  if (spec.horns) {
    g.strokeStyle = "#d8d4cc";
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(cx - 6, headY - 6);
    g.quadraticCurveTo(cx - 14, headY - 18, cx - 8, headY - 22);
    g.moveTo(cx + 6, headY - 6);
    g.quadraticCurveTo(cx + 16, headY - 16, cx + 8, headY - 24);
    g.stroke();
  }

  if (spec.beard && dir !== 2) {
    g.fillStyle = "#9a9a9a";
    g.beginPath();
    g.ellipse(cx, headY + 8, 6, 7, 0, 0, Math.PI);
    g.fill();
  }

  if (dir !== 2) {
    const eye = spec.eyes || "#1a120e";
    g.fillStyle = eye;
    if (dir === 1) {
      g.fillRect(cx + 6, headY - 1, 2.4, 2.4);
    } else if (!spec.mask) {
      g.fillRect(cx - 4, headY - 1, 2.2, 2.2);
      g.fillRect(cx + 2, headY - 1, 2.2, 2.2);
    } else {
      g.fillStyle = "#f0d060";
      g.fillRect(cx - 5, headY - 1, 3, 2);
      g.fillRect(cx + 2, headY - 1, 3, 2);
    }
    if (spec.eyes) {
      g.fillStyle = spec.eyes;
      g.shadowColor = spec.eyes;
      g.shadowBlur = 6;
      g.fillRect(cx - 4, headY - 1, 2.4, 2.4);
      g.fillRect(cx + 3, headY - 1, 2.4, 2.4);
      g.shadowBlur = 0;
    }
  }

  if (spec.gem && dir !== 2) {
    g.fillStyle = spec.gem;
    g.beginPath();
    g.arc(cx, shoulder + 8, 2.4, 0, Math.PI * 2);
    g.fill();
  }

  if (spec.mask && dir === 0) {
    g.fillStyle = "#14080c";
    g.fillRect(cx - 7, headY + 2, 14, 5);
  }

  if (spec.blade) {
    g.strokeStyle = "#e4e8ee";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx + 10 * bulk, shoulder + 8);
    g.lineTo(cx + 22 * bulk, hip + 2);
    g.stroke();
  }
  if (spec.polearm) {
    g.strokeStyle = "#8a8498";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx + 6, shoulder - 6);
    g.lineTo(cx + 28, foot - 10);
    g.stroke();
    g.fillStyle = "#b8b4c0";
    g.beginPath();
    g.moveTo(cx + 22, foot - 20);
    g.lineTo(cx + 36, foot - 12);
    g.lineTo(cx + 24, foot - 6);
    g.closePath();
    g.fill();
  }
}

function skeletonSprite(dir, frame) {
  const w = 48;
  const h = 72;
  return bake(w, h, 24, 68, (g) => {
    const facing = dir === 3 ? 1 : dir;
    if (dir === 3) {
      g.translate(w, 0);
      g.scale(-1, 1);
    }
    const cx = 24;
    const foot = 68;
    const step = frame ? 3 : -3;
    g.strokeStyle = "#e6e0d4";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx - 5, foot);
    g.lineTo(cx - 4, foot - 16 + step);
    g.lineTo(cx, foot - 22);
    g.lineTo(cx + 4, foot - 16 - step);
    g.lineTo(cx + 5, foot);
    g.moveTo(cx, foot - 22);
    g.lineTo(cx, foot - 40);
    g.moveTo(cx, foot - 36);
    g.lineTo(cx - 10, foot - 30 + (frame ? 2 : 0));
    g.moveTo(cx, foot - 36);
    g.lineTo(cx + 11, foot - 28);
    g.stroke();
    g.fillStyle = "#efeae0";
    g.beginPath();
    g.arc(cx + (facing === 1 ? 2 : 0), foot - 50, 7, 0, Math.PI * 2);
    g.fill();
    if (facing !== 2) {
      g.fillStyle = "#7dff9a";
      g.fillRect(cx - 3, foot - 52, 2, 2);
      g.fillRect(cx + 2, foot - 52, 2, 2);
      g.fillStyle = "#1a1814";
      g.fillRect(cx - 3, foot - 46, 7, 2);
    }
    g.strokeStyle = "rgba(180, 255, 190, 0.35)";
    g.strokeRect(cx - 4, foot - 34, 8, 6);
  });
}

function ratSprite(dir, frame) {
  const w = 56;
  const h = 36;
  return bake(w, h, 28, 32, (g) => {
    const facing = dir === 3 ? 1 : dir;
    if (dir === 3 || dir === 2) {
      g.translate(w, 0);
      g.scale(-1, 1);
    }
    const bob = frame ? -1 : 1;
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.beginPath();
    g.ellipse(28, 30, 16, 4, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#5a3e30";
    g.beginPath();
    g.ellipse(26, 22 + bob, 16, 7, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#6e4e3c";
    g.beginPath();
    g.ellipse(38, 20 + bob, 8, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#3a2a22";
    g.beginPath();
    g.moveTo(40, 16 + bob);
    g.lineTo(46, 10 + bob);
    g.lineTo(42, 18 + bob);
    g.fill();
    g.fillStyle = "#e02020";
    g.beginPath();
    g.arc(42, 19 + bob, 1.6, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#3a2a24";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(14, 22);
    g.quadraticCurveTo(6, 28, 4, 18 + (frame ? 2 : -2));
    g.stroke();
    g.strokeStyle = "#2a2018";
    g.beginPath();
    const paw = frame ? 2 : 0;
    g.moveTo(18, 28);
    g.lineTo(18, 32 - paw);
    g.moveTo(28, 28);
    g.lineTo(28, 32);
    g.moveTo(34, 27);
    g.lineTo(34, 31 - paw);
    g.stroke();
    if (facing === 2) {
      /* tail side still reads when flipped */
    }
  });
}

export function createArt() {
  const cache = new Map();
  const take = (key, build) => {
    let sprite = cache.get(key);
    if (!sprite) {
      sprite = build();
      cache.set(key, sprite);
    }
    return sprite;
  };

  const art = {
    floor(kind, variant) {
      return take(`floor:${kind}:${variant}`, () => floorSprite(kind, variant));
    },
    wall(kind, south, east, variant) {
      return take(`wall:${kind}:${south ? 1 : 0}:${east ? 1 : 0}:${variant}`, () => wallSprite(kind, south, east));
    },
    prop(kind) {
      return take(`prop:${kind}`, () => propSprite(kind));
    },
    body(kind) {
      return take(`body:${kind}`, () => bodySprite(kind));
    },
  };

  for (const kind of ["grass", "stone", "path", "crypt", "bridge", "water", "wellfloor"]) {
    for (let v = 0; v < 4; v++) art.floor(kind, v);
  }
  for (const kind of ["town", "crypt", "wild"]) {
    for (const south of [false, true]) {
      for (const east of [false, true]) art.wall(kind, south, east, 0);
    }
  }
  for (let f = 0; f < 4; f++) {
    art.prop(`torch${f}`);
    art.prop(`fire${f}`);
  }
  for (let v = 0; v < 3; v++) art.prop(`grave${v}`);
  art.prop("tree0");
  art.prop("tree1");
  art.prop("well");
  art.prop("stall");
  art.prop("banner");
  art.prop("sign");
  for (const style of ["sword", "dual", "bow", "magic", "necro"]) {
    for (let d = 0; d < 4; d++) for (let f = 0; f < 2; f++) art.body(`hero:${style}:${d}${f}`);
  }
  for (const who of ["bandit", "warden", "bram", "skeleton", "rat"]) {
    for (let d = 0; d < 4; d++) for (let f = 0; f < 2; f++) art.body(`${who}:${d}:${f}`);
  }
  return art;
}
