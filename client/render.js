// Draws the world from an angled view, the way Diablo looks down a street.
// Positions still come from the server in flat x,y pixels. This file only
// decides where those pixels sit on the page, then paints them.

import { T, isSolid } from "/shared/tiles.js";
import { RARITY_COLORS } from "/shared/codex.js";
import { createArt } from "./art.js";
import { TILE_W, TILE_H, facingIndex, groundRadii, screenAngle, screenToWorld, worldToScreen } from "./iso.js";

const BEAM = {
  common: { h: 40, a: 0.5, w: 6 },
  uncommon: { h: 58, a: 0.5, w: 6 },
  rare: { h: 92, a: 0.62, w: 8 },
  epic: { h: 128, a: 0.75, w: 9 },
  legendary: { h: 176, a: 0.92, w: 11 },
};

let lightCanvas = null;
let lightCtx = null;

export function buildGround() {
  return { art: createArt() };
}

export function drawTitle(ctx, w, h, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#0c1018");
  sky.addColorStop(0.45, "#141018");
  sky.addColorStop(1, "#07060a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#f4ecd4";
  ctx.beginPath();
  ctx.arc(w * 0.8, h * 0.2, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#141018";
  ctx.beginPath();
  ctx.arc(w * 0.8 + 10, h * 0.2 - 3, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#100c10";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.72);
  ctx.lineTo(w * 0.18, h * 0.58);
  ctx.lineTo(w * 0.36, h * 0.7);
  ctx.lineTo(w * 0.55, h * 0.5);
  ctx.lineTo(w * 0.72, h * 0.66);
  ctx.lineTo(w, h * 0.56);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();

  ctx.fillStyle = "#1a141c";
  for (let i = 0; i < 9; i++) {
    const x = w * 0.08 + i * (w * 0.1);
    const top = h * 0.62 + (i % 3) * 12;
    ctx.beginPath();
    ctx.moveTo(x, top + 70);
    ctx.lineTo(x + 18, top);
    ctx.lineTo(x + 36, top + 70);
    ctx.fill();
    ctx.fillStyle = "#2a242c";
    ctx.fillRect(x + 14, top + 28, 8, 18);
    ctx.fillStyle = "#1a141c";
  }

  ctx.strokeStyle = "rgba(180, 150, 90, 0.25)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const x = w * 0.12 + i * 70;
    const y = h * 0.78 + (i % 2) * 16;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 16, y - 10);
    ctx.lineTo(x + 32, y);
    ctx.lineTo(x + 16, y + 10);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = "#8a8880";
    ctx.fillRect(x + 12, y - 22, 8, 16);
  }

  ctx.fillStyle = "rgba(200, 210, 220, 0.05)";
  for (let i = 0; i < 40; i++) {
    const x = (i * 97 + time * 8) % w;
    const y = (i * 53) % (h * 0.5);
    ctx.fillRect(x, y, 1.5, 1.5);
  }
}

export function drawWorld(ctx, view) {
  const { dpr, viewW, viewH, map, ground, camera, time } = view;
  const camX = camera.x;
  const camY = camera.y;
  const art = ground.art;
  const shake = view.shake || 0;
  const shakeX = shake > 0 ? Math.sin(time * 48) * 5 * Math.min(1, shake / 0.18) : 0;
  const shakeY = shake > 0 ? Math.cos(time * 40) * 3.5 * Math.min(1, shake / 0.18) : 0;

  const project = (wx, wy) => {
    const p = worldToScreen(wx, wy, camX, camY, viewW, viewH);
    p.x += shakeX;
    p.y += shakeY;
    return p;
  };

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#07060a";
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.imageSmoothingEnabled = true;

  const range = visibleRange(map, camX, camY, viewW, viewH);
  const queue = [];
  const waterFrame = Math.floor(time * 2.2) % 4;

  for (let sum = range.minC + range.minR; sum <= range.maxC + range.maxR; sum++) {
    for (let col = range.minC; col <= range.maxC; col++) {
      const row = sum - col;
      if (row < range.minR || row > range.maxR) continue;
      const tile = map.tiles[row * map.cols + col];
      const wx = (col + 0.5) * map.tileSize;
      const wy = (row + 0.5) * map.tileSize;
      const p = project(wx, wy);
      if (tile === T.WALL) {
        const kind = wallKind(map, col, row);
        const south = !isWall(map, col, row + 1);
        const east = !isWall(map, col + 1, row);
        const sprite = art.wall(kind, south, east, 0);
        const depth = wx + wy;
        queue.push({ depth, draw: () => blit(ctx, sprite, p.x, p.y) });
        continue;
      }
      const kind = floorKind(tile);
      const variant = tile === T.WATER ? waterFrame : hash(col, row) % 4;
      blit(ctx, art.floor(kind, variant), p.x, p.y);
      if (tile === T.TREE) {
        const sprite = art.prop(hash(col, row) % 2 ? "tree1" : "tree0");
        queue.push({ depth: wx + wy, draw: () => blit(ctx, sprite, p.x, p.y) });
      } else if (tile === T.GRAVE) {
        const sprite = art.prop(`grave${hash(col, row) % 3}`);
        queue.push({ depth: wx + wy, draw: () => blit(ctx, sprite, p.x, p.y) });
      } else if (tile === T.WELL) {
        const sprite = art.prop("well");
        queue.push({ depth: wx + wy, draw: () => blit(ctx, sprite, p.x, p.y) });
      }
    }
  }

  if (view.cursor) drawMarker(ctx, project, view.cursor, map, "rgba(224, 196, 140, 0.9)", false);
  if (view.moveTo) drawMarker(ctx, project, view.moveTo, map, "rgba(255, 214, 120, 0.95)", true);

  for (const enemy of view.enemies.values()) {
    if (!enemy.windup || !enemy.slamRadius) continue;
    const k = 1 - enemy.windup / (enemy.windupMax || 0.6);
    const p = project(enemy.rx ?? enemy.x, enemy.ry ?? enemy.y);
    const rad = groundRadii(enemy.slamRadius);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rad.rx, rad.ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(150, 24, 24, ${0.1 + k * 0.22})`;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(230, 70, 50, ${0.4 + k * 0.55})`;
    ctx.stroke();
  }

  for (const prop of map.props) {
    const p = project(prop.x, prop.y);
    if (!nearScreen(p, viewW, viewH, 80)) continue;
    const frame = Math.floor(time * 10 + prop.x) % 4;
    let sprite;
    if (prop.kind === "torch") sprite = art.prop(`torch${frame}`);
    else if (prop.kind === "fire") sprite = art.prop(`fire${frame}`);
    else sprite = art.prop(prop.kind);
    queue.push({
      depth: prop.x + prop.y,
      draw: () => {
        blit(ctx, sprite, p.x, p.y);
        if (prop.kind === "torch" || prop.kind === "fire") {
          const ember = (time * 18 + prop.x) % 14;
          ctx.fillStyle = "rgba(255, 180, 80, 0.8)";
          ctx.fillRect(p.x - 1 + Math.sin(time + prop.y) * 3, p.y - 30 - ember, 2, 2);
        }
      },
    });
  }

  for (const npc of map.npcs) {
    const p = project(npc.x, npc.y);
    queue.push({
      depth: npc.x + npc.y,
      draw: () => drawActor(ctx, art, p, `bram:${facingIndex(Math.sin(time * 0.4) * 0.4)}:${Math.floor(time * 2) % 2}`, time, false, 0, false),
    });
  }

  for (const player of view.players.values()) {
    const pos = player.id === view.selfId ? view.ghost : { x: player.rx ?? player.x, y: player.ry ?? player.y };
    const anim = player.id === view.selfId ? view.localAnim : player.anim || 0;
    const p = project(pos.x, pos.y);
    const moving = player.id === view.selfId ? !!view.selfMoving : !!player.moving;
    queue.push({
      depth: pos.x + pos.y,
      draw: () => {
        drawActor(ctx, art, p, `hero:${player.style || "sword"}:${facingIndex(player.facing || 0)}${moving ? Math.floor(time * 8) % 2 : 0}`, time, !!player.dead, player.flash || 0, false);
        if (!player.dead) drawWeapon(ctx, p.x, p.y, player.style || "sword", player.facing || 0, anim, time);
      },
    });
  }

  for (const enemy of view.enemies.values()) {
    const x = enemy.rx ?? enemy.x;
    const y = enemy.ry ?? enemy.y;
    const p = project(x, y);
    const who = enemy.kind === "grave_rat" ? "rat" : enemy.kind === "crypt_warden" ? "warden" : "bandit";
    const frame = Math.floor(time * (who === "rat" ? 10 : 7) + x) % 2;
    queue.push({
      depth: x + y,
      draw: () => {
        drawActor(ctx, art, p, `${who}:${facingIndex(enemy.facing || 0)}:${frame}`, time, false, enemy.flash || 0, enemy.kind === "crypt_warden" && enemy.windup > 0);
        if (enemy.id === view.focusId) {
          ctx.beginPath();
          ctx.strokeStyle = "rgba(255, 214, 120, 0.9)";
          ctx.lineWidth = 1.5;
          diamondPath(ctx, p.x, p.y, 18, 8);
          ctx.stroke();
        }
      },
    });
  }

  for (const minion of view.minions.values()) {
    const x = minion.rx ?? minion.x;
    const y = minion.ry ?? minion.y;
    const p = project(x, y);
    queue.push({
      depth: x + y,
      draw: () => drawActor(ctx, art, p, `skeleton:${facingIndex(minion.facing || 0)}:${Math.floor(time * 8 + x) % 2}`, time, false, 0, false),
    });
  }

  const now = performance.now();
  for (const pr of view.projectiles) {
    const age = Math.min(0.05, (now - (pr.at || now)) / 1000);
    const x = pr.x + pr.vx * age;
    const y = pr.y + pr.vy * age;
    const p = project(x, y);
    queue.push({
      depth: x + y + 2,
      draw: () => drawProjectile(ctx, p, project(x - pr.vx * 0.04, y - pr.vy * 0.04), pr, time),
    });
  }

  queue.sort((a, b) => a.depth - b.depth);
  for (const item of queue) item.draw();

  for (const part of view.particles) {
    if (part.kind === "text" || part.kind === "spark" || part.kind === "slash" || part.kind === "wisp" || part.kind === "blood" || part.kind === "bit") continue;
    drawParticle(ctx, part, project, time);
  }

  paintDarkness(ctx, view, project, camX, camY, time);
  paintColorLights(ctx, view, project, time);

  for (const drop of view.drops) {
    const p = project(drop.x, drop.y);
    if (!nearScreen(p, viewW, viewH, 200)) continue;
    drawDrop(ctx, p, drop, time, view.itemsById);
  }

  for (const part of view.particles) {
    if (part.kind === "text" || part.kind === "spark" || part.kind === "slash" || part.kind === "wisp" || part.kind === "blood" || part.kind === "bit") {
      drawParticle(ctx, part, project, time);
    }
  }

  drawNames(ctx, view, project);

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const vignette = ctx.createRadialGradient(viewW / 2, viewH / 2, viewW * 0.2, viewW / 2, viewH / 2, viewW * 0.72);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, viewW, viewH);
  if (view.showMinimap) drawMinimap(ctx, view, camX, camY);
  drawNearbySign(ctx, view, project);
  ctx.restore();
}

function drawActor(ctx, art, p, key, time, dead, flash, aura) {
  const sprite = art.body(key);
  ctx.save();
  if (dead) ctx.globalAlpha = 0.55;
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.ellipse(p.x + 7, p.y + 2, sprite.w * 0.28, 6, -0.4, 0, Math.PI * 2);
  ctx.fill();
  if (aura) {
    ctx.fillStyle = `rgba(255, 50, 40, ${0.25 + Math.sin(time * 18) * 0.1})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y - sprite.h * 0.45, 16, 0, Math.PI * 2);
    ctx.fill();
  }
  if (dead) {
    ctx.translate(p.x, p.y);
    ctx.rotate(1.15);
    ctx.drawImage(sprite.image, -sprite.ax, -sprite.ay + 6, sprite.w, sprite.h);
  } else {
    blit(ctx, sprite, p.x, p.y);
  }
  if (flash > 0) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = Math.min(0.85, flash * 5);
    if (dead) ctx.drawImage(sprite.image, -sprite.w * 0.2, -sprite.h * 0.2, sprite.w, sprite.h);
    else blit(ctx, sprite, p.x, p.y);
  }
  ctx.restore();
}

function drawWeapon(ctx, x, y, style, facing, anim, time) {
  const base = screenAngle(facing || 0);
  const swinging = anim > 0;
  const t = swinging ? 1 - anim / 0.12 : 0.2;
  const handX = x + 6;
  const handY = y - 30;
  ctx.save();
  ctx.lineCap = "round";
  if (style === "bow") {
    const side = base + Math.PI / 2;
    ctx.strokeStyle = "#6a4a30";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(handX, handY, 11, side - 1.1, side + 1.1);
    ctx.stroke();
    ctx.strokeStyle = "#e6d8bc";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(handX + Math.cos(side - 1.05) * 11, handY + Math.sin(side - 1.05) * 11);
    ctx.lineTo(handX + Math.cos(side + 1.05) * 11, handY + Math.sin(side + 1.05) * 11);
    ctx.stroke();
    if (swinging) {
      ctx.strokeStyle = "#f0e2c0";
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + Math.cos(base) * 26, handY + Math.sin(base) * 26);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  if (style === "magic" || style === "necro") {
    const ang = base + 0.5;
    const len = 22;
    const tipX = handX + Math.cos(ang) * len;
    const tipY = handY + Math.sin(ang) * len;
    ctx.strokeStyle = style === "necro" ? "#8a9078" : "#3a2870";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    const glow = style === "necro" ? "#b8ffc8" : "#e4d8ff";
    ctx.fillStyle = glow;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 3.5 + Math.sin(time * 8) * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  const sweep = (style === "dual" ? 1.1 : 1.6) * (t - 0.45);
  const reach = style === "dual" ? 20 : 26;
  const ang = base + sweep;
  ctx.strokeStyle = "#d5d8dc";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.lineTo(handX + Math.cos(ang) * reach, handY + Math.sin(ang) * reach);
  ctx.stroke();
  if (style === "dual") {
    const ang2 = base - sweep + 0.2;
    ctx.strokeStyle = "#b8bcc4";
    ctx.beginPath();
    ctx.moveTo(handX - 4, handY + 2);
    ctx.lineTo(handX - 4 + Math.cos(ang2) * (reach - 2), handY + 2 + Math.sin(ang2) * (reach - 2));
    ctx.stroke();
  }
  ctx.restore();
}

function drawProjectile(ctx, p, tail, pr, time) {
  if (pr.style === "magic") {
    ctx.fillStyle = "rgba(190, 160, 255, 0.35)";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 9 + Math.sin(time * 20), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f4e8ff";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (pr.style === "necro") {
    ctx.strokeStyle = "#9ae8b0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.fillStyle = "#e8ffe8";
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    return;
  }
  if (pr.style === "bolt") {
    ctx.fillStyle = "rgba(190, 120, 255, 0.45)";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e0b0ff";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.strokeStyle = "#f0e2c0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tail.x, tail.y);
  ctx.lineTo(p.x, p.y);
  ctx.stroke();
}

function drawDrop(ctx, p, drop, time, items) {
  const color = RARITY_COLORS[drop.rarity] || "#ddd";
  const spec = BEAM[drop.veryRare ? "legendary" : drop.rarity] || BEAM.common;
  const pulse = 1 + Math.sin(time * 4 + p.x) * 0.08;
  const beam = ctx.createLinearGradient(p.x, p.y - spec.h, p.x, p.y);
  beam.addColorStop(0, hexA(color, 0));
  beam.addColorStop(0.72, hexA(color, spec.a * 0.35));
  beam.addColorStop(1, hexA(color, spec.a));
  ctx.fillStyle = beam;
  const w = spec.w * pulse;
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.25, p.y - spec.h);
  ctx.lineTo(p.x + w * 0.25, p.y - spec.h);
  ctx.lineTo(p.x + w, p.y);
  ctx.lineTo(p.x - w, p.y);
  ctx.fill();
  ctx.fillStyle = hexA(color, spec.a * 0.4);
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 2, w * 2.1, w * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  if (spec.h > 40) {
    const mote = (time * 40) % spec.h;
    ctx.fillStyle = hexA("#fff6e0", 0.8);
    ctx.fillRect(p.x - 1, p.y - mote, 2, 5);
  }
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 3, 7, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 14);
  ctx.lineTo(p.x + 7, p.y - 6);
  ctx.lineTo(p.x, p.y + 2);
  ctx.lineTo(p.x - 7, p.y - 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.fillRect(p.x - 2, p.y - 11, 3, 3);

  const showName = drop.veryRare || drop.rarity === "epic" || drop.rarity === "rare" || drop.rarity === "uncommon" || drop.rarity === "legendary";
  if (!showName) return;
  const def = items[drop.itemId];
  const label = def ? def.name : drop.itemId;
  const stagger = (hash(Math.round(drop.x), Math.round(drop.y) + label.length) % 3) * 14;
  ctx.font = "12px Georgia, serif";
  ctx.textAlign = "center";
  const width = ctx.measureText(label).width;
  ctx.fillStyle = "rgba(8, 6, 8, 0.78)";
  ctx.fillRect(p.x - width / 2 - 5, p.y - 32 - stagger, width + 10, 15);
  ctx.fillStyle = color;
  ctx.fillText(label, p.x, p.y - 21 - stagger);
}

function drawParticle(ctx, part, project, time) {
  const p = project(part.x, part.y);
  const k = Math.max(0, part.life / (part.max || part.life || 1));
  if (part.kind === "text") {
    ctx.globalAlpha = k;
    ctx.font = "bold 14px Georgia, serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(0,0,0,0.75)";
    ctx.strokeText(part.text, p.x, p.y - (part.rise || 0) - 28);
    ctx.fillStyle = part.color || "#fff";
    ctx.fillText(part.text, p.x, p.y - (part.rise || 0) - 28);
    ctx.globalAlpha = 1;
    return;
  }
  if (part.kind === "ring") {
    const radius = (part.grow || 40) * (1 - k) + (part.radius || 8);
    const rad = groundRadii(radius);
    ctx.globalAlpha = k;
    ctx.strokeStyle = part.color || "rgba(255,80,60,0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, Math.max(1, rad.rx), Math.max(1, rad.ry), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  if (part.kind === "slash") {
    const ang = screenAngle(part.angle || 0);
    ctx.globalAlpha = k;
    ctx.strokeStyle = part.color || "#f4e6c8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 26, 20, ang - 1.1, ang + 0.45);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  const lift = part.lift || 0;
  ctx.globalAlpha = k * (part.kind === "blood" && lift === 0 ? 0.7 : 1);
  ctx.fillStyle = part.color || "#fff";
  if (part.kind === "wisp" || part.kind === "spark") {
    ctx.shadowColor = part.color || "#fff";
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(p.x, p.y - lift, part.size || 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    ctx.beginPath();
    ctx.arc(p.x, p.y - lift, part.size || 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (time) {
    /* time keeps the signature stable for animated callers */
  }
}

function drawNames(ctx, view, project) {
  ctx.font = "12px Georgia, serif";
  ctx.textAlign = "center";
  for (const npc of view.map.npcs) {
    const p = project(npc.x, npc.y);
    ctx.fillStyle = "#f0e6d0";
    ctx.fillText("Bram", p.x, p.y - 78);
    ctx.fillStyle = "#a89880";
    ctx.font = "10px Georgia, serif";
    ctx.fillText("Quartermaster", p.x, p.y - 66);
    ctx.font = "12px Georgia, serif";
    if (view.you && !view.you.gotKit) {
      const hop = Math.sin(view.time * 4) * 3;
      ctx.fillStyle = "#ffd060";
      ctx.font = "bold 16px Georgia, serif";
      ctx.fillText("!", p.x, p.y - 94 + hop);
      ctx.font = "12px Georgia, serif";
    }
  }
  for (const player of view.players.values()) {
    const pos = player.id === view.selfId ? view.ghost : { x: player.rx ?? player.x, y: player.ry ?? player.y };
    const p = project(pos.x, pos.y);
    const label = `${player.name}  ${player.level}`;
    const width = ctx.measureText(label).width;
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(p.x - width / 2 - 4, p.y - 86, width + 8, 14);
    ctx.fillStyle = player.id === view.selfId ? "#f3e6c8" : "#d5c7a4";
    ctx.fillText(label, p.x, p.y - 75);
    if (player.hp < player.maxHp || player.id === view.selfId) drawBar(ctx, p.x, p.y - 68, 36, player.hp / player.maxHp, "#8d2e2e");
  }
  for (const enemy of view.enemies.values()) {
    const def = view.enemyDefs[enemy.kind];
    const p = project(enemy.rx ?? enemy.x, enemy.ry ?? enemy.y);
    if (!(enemy.boss || enemy.hp < enemy.maxHp || enemy.id === view.focusId)) continue;
    const name = def?.name || enemy.kind;
    const lift = enemy.boss ? 118 : enemy.kind === "grave_rat" ? 36 : 74;
    ctx.fillStyle = enemy.boss ? "#e2c0f0" : "#e4d8c4";
    ctx.fillText(name, p.x, p.y - lift);
    drawBar(ctx, p.x, p.y - lift + 8, enemy.boss ? 52 : 34, enemy.hp / enemy.maxHp, enemy.boss ? "#7a3ea8" : "#8d2e2e");
  }
}

function drawBar(ctx, x, y, w, ratio, color) {
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(x - w / 2, y, w, 4);
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, y, Math.max(0, w * ratio), 4);
}

function paintDarkness(ctx, view, project, camX, camY, time) {
  const { viewW, viewH, dpr } = view;
  if (!lightCanvas || lightCanvas.width !== Math.floor(viewW) || lightCanvas.height !== Math.floor(viewH)) {
    lightCanvas = document.createElement("canvas");
    lightCanvas.width = Math.max(1, Math.floor(viewW));
    lightCanvas.height = Math.max(1, Math.floor(viewH));
    lightCtx = lightCanvas.getContext("2d");
  }
  const tile = tileAt(view.map, camX, camY);
  let darkness = 0.62;
  let rgb = "6, 4, 12";
  if (tile === T.CRYPT) {
    darkness = 0.74;
    rgb = "4, 0, 10";
  } else if (tile === T.STONE) {
    darkness = 0.48;
    rgb = "8, 6, 5";
  }
  const g = lightCtx;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, viewW, viewH);
  g.fillStyle = `rgba(${rgb}, ${darkness})`;
  g.fillRect(0, 0, viewW, viewH);
  g.globalCompositeOperation = "destination-out";
  for (const light of collectLights(view, project, time)) {
    const grad = g.createRadialGradient(light.x, light.y, light.radius * 0.08, light.x, light.y, light.radius);
    grad.addColorStop(0, `rgba(0,0,0,${light.strength})`);
    grad.addColorStop(0.45, `rgba(0,0,0,${light.strength * 0.55})`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(light.x, light.y, light.radius, 0, Math.PI * 2);
    g.fill();
  }
  g.globalCompositeOperation = "source-over";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.drawImage(lightCanvas, 0, 0, viewW, viewH);
}

function paintColorLights(ctx, view, project, time) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const light of collectLights(view, project, time)) {
    if (!light.color) continue;
    const grad = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, light.radius);
    grad.addColorStop(0, light.color);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(light.x, light.y, light.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function collectLights(view, project, time) {
  const lights = [];
  const push = (wx, wy, radius, strength, color) => {
    const p = project(wx, wy);
    if (!nearScreen(p, view.viewW, view.viewH, radius)) return;
    lights.push({ x: p.x, y: p.y, radius, strength, color });
  };
  if (view.ghost && view.ghost.ready) {
    const style = view.you?.style;
    push(view.ghost.x, view.ghost.y, view.you?.dead ? 70 : 168, view.you?.dead ? 0.45 : 0.96, "rgba(255, 214, 170, 0.16)");
    if (style === "magic" || (view.you && view.you.castingTime > 0 && style === "magic")) {
      push(view.ghost.x, view.ghost.y, 90, 0.7, "rgba(190, 160, 255, 0.22)");
    }
    if (style === "necro") push(view.ghost.x, view.ghost.y, 80, 0.55, "rgba(140, 255, 180, 0.16)");
  }
  for (const prop of view.map.props) {
    if (prop.kind === "torch") {
      const flick = 0.86 + Math.sin(time * 14 + prop.x) * 0.08 + Math.sin(time * 23 + prop.y) * 0.05;
      push(prop.x, prop.y - 8, 118 * flick, 0.9, "rgba(255, 150, 60, 0.2)");
    } else if (prop.kind === "fire") {
      const flick = 0.9 + Math.sin(time * 11 + prop.y) * 0.1;
      push(prop.x, prop.y, 140 * flick, 0.95, "rgba(255, 120, 40, 0.22)");
    }
  }
  for (const npc of view.map.npcs) push(npc.x, npc.y, 70, 0.45, "rgba(255, 190, 110, 0.12)");
  for (const pr of view.projectiles) {
    if (pr.style === "magic") push(pr.x, pr.y, 78, 0.8, "rgba(190, 160, 255, 0.28)");
    else if (pr.style === "necro") push(pr.x, pr.y, 48, 0.55, "rgba(150, 255, 180, 0.2)");
    else if (pr.style === "bolt") push(pr.x, pr.y, 56, 0.6, "rgba(180, 110, 255, 0.22)");
  }
  const drops = view.drops.slice().sort((a, b) => {
    const da = (a.x - (view.ghost?.x || 0)) ** 2 + (a.y - (view.ghost?.y || 0)) ** 2;
    const db = (b.x - (view.ghost?.x || 0)) ** 2 + (b.y - (view.ghost?.y || 0)) ** 2;
    return da - db;
  });
  for (const drop of drops.slice(0, 14)) {
    const spec = BEAM[drop.veryRare ? "legendary" : drop.rarity] || BEAM.common;
    const color = RARITY_COLORS[drop.rarity] || "#fff";
    push(drop.x, drop.y, 28 + spec.h * 0.28, Math.min(0.85, spec.a), hexA(color, 0.22));
  }
  return lights;
}

function drawMinimap(ctx, view, camX, camY) {
  const { map, viewW } = view;
  const scale = 3;
  const mw = map.cols * scale;
  const mh = map.rows * scale;
  const ox = viewW - mw - 14;
  const oy = 64;
  ctx.fillStyle = "rgba(8, 6, 10, 0.82)";
  ctx.fillRect(ox - 4, oy - 4, mw + 8, mh + 8);
  ctx.strokeStyle = "#8a7044";
  ctx.strokeRect(ox - 4, oy - 4, mw + 8, mh + 8);
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      ctx.fillStyle = minimapColor(map.tiles[row * map.cols + col]);
      ctx.fillRect(ox + col * scale, oy + row * scale, scale, scale);
    }
  }
  const dot = (wx, wy, color, r) => {
    ctx.fillStyle = color;
    ctx.fillRect(ox + (wx / map.tileSize) * scale - r, oy + (wy / map.tileSize) * scale - r, r * 2, r * 2);
  };
  for (const enemy of view.enemies.values()) dot(enemy.x, enemy.y, enemy.boss ? "#d070ff" : "#c45050", enemy.boss ? 2 : 1);
  for (const player of view.players.values()) {
    const pos = player.id === view.selfId ? view.ghost : player;
    dot(pos.x, pos.y, player.id === view.selfId ? "#ffd060" : "#8ec8ff", 2);
  }
  const corners = [
    [0, 0],
    [view.viewW, 0],
    [view.viewW, view.viewH],
    [0, view.viewH],
  ];
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, mw, mh);
  ctx.clip();
  ctx.beginPath();
  corners.forEach(([sx, sy], index) => {
    const w = screenToWorld(sx, sy, camX, camY, view.viewW, view.viewH);
    const mx = ox + (w.x / map.tileSize) * scale;
    const my = oy + (w.y / map.tileSize) * scale;
    if (index === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.strokeStyle = "rgba(255, 214, 140, 0.55)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawNearbySign(ctx, view, project) {
  if (!view.ghost) return;
  let near = null;
  let best = 78;
  for (const prop of view.map.props) {
    if (prop.kind !== "sign" || !prop.text) continue;
    const d = Math.hypot(prop.x - view.ghost.x, prop.y - view.ghost.y);
    if (d < best) {
      near = prop;
      best = d;
    }
  }
  if (!near) return;
  const p = project(near.x, near.y - 8);
  const lines = near.text.split("\n");
  ctx.font = "13px Georgia, serif";
  const width = Math.max(...lines.map((line) => ctx.measureText(line).width)) + 16;
  const top = p.y - lines.length * 16 - 18;
  ctx.fillStyle = "rgba(12, 8, 10, 0.92)";
  ctx.fillRect(p.x - width / 2, top, width, lines.length * 16 + 12);
  ctx.strokeStyle = "#8a7044";
  ctx.strokeRect(p.x - width / 2, top, width, lines.length * 16 + 12);
  ctx.fillStyle = "#f0e2c8";
  ctx.textAlign = "center";
  lines.forEach((line, i) => ctx.fillText(line, p.x, top + 16 + i * 16));
}

function drawMarker(ctx, project, point, map, color, filled) {
  const col = Math.floor(point.x / map.tileSize);
  const row = Math.floor(point.y / map.tileSize);
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return;
  const solid = isSolid(map.tiles[row * map.cols + col]);
  const p = project((col + 0.5) * map.tileSize, (row + 0.5) * map.tileSize);
  ctx.beginPath();
  diamondPath(ctx, p.x, p.y, TILE_W / 2 - 2, TILE_H / 2 - 1);
  ctx.strokeStyle = solid ? "rgba(180, 50, 40, 0.85)" : color;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (filled && !solid) {
    ctx.fillStyle = "rgba(255, 210, 120, 0.16)";
    ctx.fill();
  }
}

function diamondPath(ctx, x, y, hw, hh) {
  ctx.moveTo(x, y - hh);
  ctx.lineTo(x + hw, y);
  ctx.lineTo(x, y + hh);
  ctx.lineTo(x - hw, y);
  ctx.closePath();
}

function blit(ctx, sprite, sx, sy) {
  ctx.drawImage(sprite.image, sx - sprite.ax, sy - sprite.ay, sprite.w, sprite.h);
}

function visibleRange(map, camX, camY, viewW, viewH) {
  const pts = [
    [-60, -200],
    [viewW + 60, -200],
    [-60, viewH + 80],
    [viewW + 60, viewH + 80],
    [viewW / 2, -220],
  ];
  let minC = map.cols;
  let minR = map.rows;
  let maxC = 0;
  let maxR = 0;
  for (const [sx, sy] of pts) {
    const w = screenToWorld(sx, sy, camX, camY, viewW, viewH);
    minC = Math.min(minC, Math.floor(w.x / map.tileSize) - 2);
    minR = Math.min(minR, Math.floor(w.y / map.tileSize) - 2);
    maxC = Math.max(maxC, Math.ceil(w.x / map.tileSize) + 2);
    maxR = Math.max(maxR, Math.ceil(w.y / map.tileSize) + 2);
  }
  return {
    minC: Math.max(0, minC),
    minR: Math.max(0, minR),
    maxC: Math.min(map.cols - 1, maxC),
    maxR: Math.min(map.rows - 1, maxR),
  };
}

function floorKind(tile) {
  if (tile === T.STONE) return "stone";
  if (tile === T.PATH) return "path";
  if (tile === T.BRIDGE) return "bridge";
  if (tile === T.WATER) return "water";
  if (tile === T.CRYPT) return "crypt";
  if (tile === T.WELL) return "wellfloor";
  return "grass";
}

function wallKind(map, col, row) {
  const around = [tileAt(map, (col + 0.5) * map.tileSize, (row + 1.5) * map.tileSize), tileAt(map, (col + 1.5) * map.tileSize, (row + 0.5) * map.tileSize), tileAt(map, (col - 0.5) * map.tileSize, (row + 0.5) * map.tileSize), tileAt(map, (col + 0.5) * map.tileSize, (row - 0.5) * map.tileSize)];
  if (around.includes(T.CRYPT)) return "crypt";
  if (around.includes(T.STONE)) return "town";
  return "wild";
}

function isWall(map, col, row) {
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return true;
  return map.tiles[row * map.cols + col] === T.WALL;
}

function tileAt(map, x, y) {
  const col = Math.floor(x / map.tileSize);
  const row = Math.floor(y / map.tileSize);
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return null;
  return map.tiles[row * map.cols + col];
}

function nearScreen(p, viewW, viewH, margin) {
  return p.x > -margin && p.y > -margin && p.x < viewW + margin && p.y < viewH + margin;
}

function minimapColor(tile) {
  switch (tile) {
    case T.STONE: return "#5a574e";
    case T.WALL: return "#2a241e";
    case T.WATER: return "#1a3848";
    case T.PATH: return "#6a5040";
    case T.BRIDGE: return "#7a6048";
    case T.CRYPT: return "#3a2430";
    case T.TREE: return "#1a2a1c";
    case T.WELL: return "#3a4a50";
    case T.GRAVE: return "#6a6860";
    default: return "#243222";
  }
}

function hash(col, row) {
  return (Math.imul(col, 374761393) ^ Math.imul(row, 668265263)) >>> 0;
}

function hexA(hex, alpha) {
  const raw = hex.replace("#", "");
  const n = parseInt(raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
