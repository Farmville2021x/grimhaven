// How blue and yellow monsters look: name color, outline, affix names, and the marks
// that show where an attack will land. The server decides the fight. This file only paints.

const POSE = new Set(["corpse", "cage", "statue", "kneel", "burrow", "hole"]);
const LEGACY = new Set(["", "rat", "bandit", "warden"]);

export function monsterScale(enemy) {
  const scale = Number(enemy?.scale) || 1;
  return scale > 0 ? scale : 1;
}

export function drawMonsterGround(ctx, view) {
  for (const hazard of view.hazards || []) {
    const armed = hazard.arm;
    ctx.beginPath();
    ctx.arc(hazard.x, hazard.y, hazard.radius || 16, 0, Math.PI * 2);
    ctx.fillStyle = armed ? "rgba(255,255,255,0.08)" : hexAlpha(hazard.color || "#886644", hazard.blocks ? 0.55 : 0.28);
    ctx.fill();
    ctx.lineWidth = hazard.blocks ? 2 : 1;
    ctx.strokeStyle = hazard.color || "#886644";
    ctx.stroke();
  }

  for (const enemy of view.enemies.values()) {
    drawMark(ctx, enemy.telegraph);
    for (const mark of enemy.marks || []) {
      if (mark.radius) {
        drawMark(ctx, {
          kind: "ring",
          x: mark.x,
          y: mark.y,
          radius: mark.radius,
          color: mark.color || "#d5d8dc",
          progress: enemy.telegraph?.progress ?? 1,
        });
      } else {
        ctx.fillStyle = "rgba(20, 16, 16, 0.45)";
        ctx.beginPath();
        ctx.ellipse(mark.x, mark.y, 14, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (enemy.link) {
      const other = view.enemies.get(enemy.link);
      if (other && other.id > enemy.id) {
        ctx.strokeStyle = "rgba(220, 190, 120, 0.8)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(enemy.x, enemy.y - 8);
        ctx.lineTo(other.x, other.y - 8);
        ctx.stroke();
      }
    }
  }
}

function drawMark(ctx, mark) {
  if (!mark) return;
  const color = mark.color || "#e05040";
  const progress = mark.progress == null ? 1 : mark.progress;
  ctx.save();
  if (mark.kind === "ring" || mark.kind === "shadow" || mark.kind === "puff") {
    const radius = mark.radius || 24;
    ctx.beginPath();
    ctx.arc(mark.x, mark.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = mark.kind === "shadow" ? "rgba(0,0,0,0.35)" : hexAlpha(color, 0.12 + progress * 0.12);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.45 + progress * 0.5;
    ctx.stroke();
  } else if (mark.kind === "line") {
    const length = mark.length || 140;
    const angle = mark.angle || 0;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.4 + progress * 0.55;
    ctx.lineWidth = Math.max(4, (mark.width || 18) / 4);
    ctx.beginPath();
    ctx.moveTo(mark.x, mark.y);
    ctx.lineTo(mark.x + Math.cos(angle) * length, mark.y + Math.sin(angle) * length);
    ctx.stroke();
  } else if (mark.kind === "cone") {
    const length = mark.length || 60;
    const angle = mark.angle || 0;
    const arc = Number(mark.width) > 2 ? 0.7 : mark.width || 0.7;
    ctx.fillStyle = hexAlpha(color, 0.12 + progress * 0.14);
    ctx.beginPath();
    ctx.moveTo(mark.x, mark.y);
    ctx.arc(mark.x, mark.y, length, angle - arc / 2, angle + arc / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.7;
    ctx.stroke();
  }
  ctx.restore();
}

export function strokeMonster(ctx, enemy, x, y) {
  if (enemy.lit) {
    ctx.fillStyle = "rgba(255, 214, 120, 0.28)";
    ctx.beginPath();
    ctx.arc(x, y - 16, 16, 0, Math.PI * 2);
    ctx.fill();
  } else if (enemy.outline && enemy.passivesLantern) {
    /* dim lantern: no extra glow */
  }
  if (enemy.outline && !enemy.lit) {
    ctx.strokeStyle = enemy.outline;
    ctx.globalAlpha = enemy.rarity === "rare" ? 0.9 : 0.55;
    ctx.lineWidth = enemy.rarity === "rare" ? 2 : 1.25;
    ctx.beginPath();
    ctx.ellipse(x, y - 12, (enemy.radius || 12) + 4, (enemy.radius || 12) + 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (enemy.outline && enemy.lit) {
    ctx.strokeStyle = enemy.outline;
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y - 12, (enemy.radius || 12) + 5, (enemy.radius || 12) + 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (enemy.cage) {
    ctx.strokeStyle = "rgba(236, 226, 200, 0.9)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 14, y - 28, 28, 26);
  }
}

export function drawMonsterBody(ctx, enemy, def, time, x, y) {
  const pose = enemy.pose || "";
  const shape = enemy.shape || def?.shape || "";
  if (POSE.has(pose)) {
    drawPose(ctx, pose, enemy.tint || def?.tint, x, y, time);
    return true;
  }
  if (LEGACY.has(shape)) return false;
  drawShape(ctx, shape, enemy.tint || def?.tint || "#888", x, y, time, enemy.facing || 0);
  return true;
}

function drawPose(ctx, pose, tint, x, y, time) {
  ctx.save();
  ctx.translate(x, y);
  if (pose === "corpse" || pose === "kneel") {
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tint || "#6a6058";
    ctx.fillRect(pose === "kneel" ? -4 : -8, pose === "kneel" ? -12 : -6, pose === "kneel" ? 8 : 16, pose === "kneel" ? 10 : 5);
    ctx.fillStyle = "#c4a080";
    ctx.fillRect(-2, pose === "kneel" ? -16 : -8, 4, 4);
  } else if (pose === "cage") {
    ctx.strokeStyle = "#c8ccd0";
    ctx.lineWidth = 2;
    ctx.strokeRect(-10, -26, 20, 24);
    ctx.beginPath();
    ctx.moveTo(-10, -14);
    ctx.lineTo(10, -14);
    ctx.moveTo(0, -26);
    ctx.lineTo(0, -2);
    ctx.stroke();
    ctx.fillStyle = tint || "#8a8078";
    ctx.fillRect(-4, -16, 8, 10);
  } else if (pose === "statue") {
    ctx.fillStyle = "#9aa0a8";
    ctx.fillRect(-8, -28, 16, 22);
    ctx.fillRect(-4, -34, 8, 8);
    ctx.fillStyle = "#d0d4dc";
    ctx.fillRect(-3, -31, 2, 2);
    ctx.fillRect(1, -31, 2, 2);
  } else if (pose === "burrow" || pose === "hole") {
    const pulse = 6 + Math.sin(time * 8) * 2;
    ctx.strokeStyle = "rgba(90, 70, 40, 0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10 + pulse, 5 + pulse * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(40, 28, 16, 0.45)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawShape(ctx, shape, tint, x, y, time, facing) {
  const bob = Math.sin(time * 8 + x) * 0.7;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(0, 2, 8, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  const color = tint || "#888";
  if (shape === "crow") {
    const flap = Math.sin(time * 12) * 4;
    ctx.fillStyle = color;
    ctx.fillRect(-3, -16, 6, 5);
    ctx.fillRect(-9 - flap, -16, 6, 2);
    ctx.fillRect(3 + flap, -16, 6, 2);
    ctx.fillStyle = "#e8d060";
    ctx.fillRect(2, -16, 2, 1);
    ctx.restore();
    return;
  }
  if (shape === "leech") {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, -4, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d8e8a0";
    ctx.fillRect(-2, -6, 2, 2);
    ctx.restore();
    return;
  }
  if (shape === "beast") {
    ctx.fillStyle = color;
    ctx.fillRect(-8, -10, 14, 6);
    ctx.fillRect(4, -14, 5, 5);
    ctx.fillRect(-8, -4, 2, 4);
    ctx.fillRect(2, -4, 2, 4);
    ctx.fillStyle = "#f0e0c0";
    ctx.fillRect(6, -13, 2, 1);
    ctx.restore();
    return;
  }
  if (shape === "crawler") {
    ctx.fillStyle = color;
    ctx.fillRect(-9, -6, 16, 5);
    ctx.fillRect(-10, -4, 2, 4);
    ctx.fillRect(6, -4, 2, 4);
    ctx.restore();
    return;
  }
  if (shape === "tree") {
    ctx.fillStyle = "#5a4030";
    ctx.fillRect(-3, -12, 6, 12);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, -18, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  if (shape === "banner") {
    ctx.fillStyle = "#6a5430";
    ctx.fillRect(-1, -28, 2, 26);
    ctx.fillStyle = color;
    ctx.fillRect(1, -26, 12, 8);
    ctx.restore();
    return;
  }
  if (shape === "wraith") {
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, -14, 7, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#fff";
    ctx.fillRect(-3, -16, 2, 2);
    ctx.fillRect(1, -16, 2, 2);
    ctx.restore();
    return;
  }

  const tall = shape === "brute" || shape === "knight" || shape === "statue" ? 22 : 16;
  const wide = shape === "brute" || shape === "knight" ? 12 : 8;
  ctx.fillStyle = "#1a1412";
  ctx.fillRect(-wide / 2, -6, 3, 6);
  ctx.fillRect(wide / 2 - 3, -6, 3, 6);
  ctx.fillStyle = color;
  ctx.fillRect(-wide / 2, -6 - tall + 8, wide, tall - 6);
  ctx.fillStyle = shape === "statue" || shape === "gargoyle" ? "#d0d4dc" : "#c4a080";
  ctx.fillRect(-3, -6 - tall + 2, 6, 6);
  if (shape === "shield" || shape === "knight") {
    ctx.fillStyle = "#b8bcc4";
    ctx.fillRect(-wide / 2 - 4, -18, 4, 10);
  }
  if (shape === "archer") {
    ctx.strokeStyle = "#d8c8a0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(6, -14, 5, -1.2, 1.2);
    ctx.stroke();
  }
  if (shape === "caster" || shape === "doctor" || shape === "bell") {
    ctx.fillStyle = shape === "doctor" ? "#e8e4d8" : "#2a2418";
    ctx.fillRect(-4, -6 - tall + 1, 8, 3);
  }
  if (shape === "ghoul" || shape === "rogue") {
    ctx.fillStyle = "#e8e0d0";
    ctx.fillRect(wide / 2 - 1, -10, 6, 1);
  }
  if (shape === "miner") {
    ctx.strokeStyle = "#c8ccd0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, -12);
    ctx.lineTo(12, -4);
    ctx.stroke();
  }
  ctx.restore();
  if (shape === "knight" || shape === "brute") {
    const ang = facing || 0;
    ctx.strokeStyle = "#c8ccd0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 4, y - 16);
    ctx.lineTo(x + 4 + Math.cos(ang) * 16, y - 16 + Math.sin(ang) * 16);
    ctx.stroke();
  }
}

export function paintMonsterName(ctx, enemy, def, x, y, detailed) {
  const rarity = enemy.rarity || "common";
  const showBar = enemy.boss || detailed || (enemy.maxHp && enemy.hp < enemy.maxHp);
  const affixes = enemy.boss || detailed ? enemy.affixes || [] : [];
  const lines = [];
  for (let i = 0; i < affixes.length; i += 2) lines.push(affixes.slice(i, i + 2).join("  ·  "));
  const lift = (enemy.boss ? 78 : 28) + (showBar ? 10 : 0) + lines.length * 11;
  ctx.font = "bold 12px Georgia, serif";
  ctx.textAlign = "center";
  const name = `${enemy.name || def?.name || enemy.kind || "Monster"}  Lv. ${Math.max(1, enemy.level || 1)}`;
  const labelW = ctx.measureText(name).width;
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(x - labelW / 2 - 4, y - lift - 11, labelW + 8, 14);
  ctx.fillStyle = enemy.trivial ? "#8a8478" : enemy.boss ? "#e2c0f0" : enemy.nameColor || "#f4f1ea";
  ctx.fillText(name, x, y - lift);
  if (!showBar) return;
  const barY = y - lift + 6;
  const barW = enemy.boss ? 48 : rarity === "rare" ? 44 : 34;
  const barColor = enemy.boss ? "#7a3ea8" : rarity === "rare" ? "#c8962e" : rarity === "magic" ? "#3a6ea8" : "#8d2e2e";
  drawBar(ctx, x, barY, barW, enemy.maxHp ? enemy.hp / enemy.maxHp : 0, barColor);
  ctx.font = "10px Georgia, serif";
  ctx.fillStyle = enemy.nameColor || "#d5c7a4";
  lines.forEach((line, index) => {
    ctx.fillText(line, x, barY + 14 + index * 11);
  });
}

export function paintAilment(ctx, player, x, y) {
  if (!player?.ailment) return;
  const color = {
    poison: "#7dff9a",
    bleed: "#e05050",
    curse: "#c080ff",
    slow: "#9fd4ff",
  }[player.ailment] || "#fff";
  ctx.fillStyle = color;
  ctx.fillRect(x - 4, y, 8, 3);
}

export function drawMonsterProjectile(ctx, x, y, pr) {
  if (!pr || pr.team !== "enemy") return false;
  if (pr.style === "lightning") {
    ctx.fillStyle = "rgba(140, 190, 255, 0.35)";
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f4f8ff";
    ctx.fillRect(x - 2, y - 2, 4, 4);
    return true;
  }
  if (pr.style === "ash") {
    ctx.fillStyle = "rgba(180, 170, 150, 0.35)";
    ctx.beginPath();
    ctx.arc(x, y, pr.radius || 8, 0, Math.PI * 2);
    ctx.fill();
    return true;
  }
  if (pr.style === "curse") {
    ctx.fillStyle = "#c080ff";
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    return true;
  }
  if (pr.style === "arrow") {
    const ang = Math.atan2(pr.vy, pr.vx);
    ctx.strokeStyle = "#e6d2a8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - Math.cos(ang) * 10, y - Math.sin(ang) * 10);
    ctx.stroke();
    return true;
  }
  return false;
}

function drawBar(ctx, x, y, w, ratio, color) {
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(x - w / 2, y, w, 4);
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, y, Math.max(0, w * ratio), 4);
}

function hexAlpha(color, alpha) {
  if (!color || color[0] !== "#" || (color.length !== 7 && color.length !== 4)) {
    return color || `rgba(200,80,60,${alpha})`;
  }
  const hex = color.length === 4
    ? color.slice(1).split("").map((ch) => ch + ch).join("")
    : color.slice(1);
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
