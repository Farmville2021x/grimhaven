// Draws the world. The server already decided where everyone is.
// This file only paints pixels.

import { T } from "/shared/tiles.js";
import { RARITY_COLORS } from "/shared/codex.js";
import {
  drawMonsterBody,
  drawMonsterGround,
  drawMonsterProjectile,
  monsterScale,
  paintAilment,
  paintMonsterName,
  strokeMonster,
} from "./monsterLook.js";

const CLOAK = {
  sword: "#7a3030",
  dual: "#7a4e28",
  bow: "#2c5a38",
  magic: "#3a3270",
  necro: "#1c3a34",
};

export function buildGround(map) {
  const canvas = document.createElement("canvas");
  canvas.width = map.cols * map.tileSize;
  canvas.height = map.rows * map.tileSize;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      paintTile(ctx, map, col, row, map.tiles[row * map.cols + col]);
    }
  }
  const waters = [];
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      if (map.tiles[row * map.cols + col] === T.WATER) {
        waters.push({ x: col * map.tileSize, y: row * map.tileSize, h: hash(col, row) % 32 });
      }
    }
  }
  return { canvas, waters };
}

export function drawTitle(ctx, w, h, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#141820");
  sky.addColorStop(0.55, "#1a140f");
  sky.addColorStop(1, "#070605");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#efe6c8";
  ctx.beginPath();
  ctx.arc(w * 0.78, h * 0.22, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#141820";
  ctx.beginPath();
  ctx.arc(w * 0.78 + 10, h * 0.22 - 4, 24, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#100e0c";
  ctx.fillRect(0, h * 0.62, w, h);
  for (let i = 0; i < 18; i++) {
    const x = (i * 97 + 20) % w;
    const th = 40 + ((i * 37) % 80);
    ctx.fillStyle = i % 2 ? "#101610" : "#0c120e";
    ctx.beginPath();
    ctx.moveTo(x, h * 0.62 + 10);
    ctx.lineTo(x + 18, h * 0.62 - th);
    ctx.lineTo(x + 36, h * 0.62 + 10);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(200,200,210,0.05)";
  for (let i = 0; i < 30; i++) {
    const x = (i * 80 + time * 12) % w;
    const y = (i * 53 + Math.sin(time + i) * 10) % h;
    ctx.fillRect(x, y, 2, 2);
  }
}

export function drawWorld(ctx, view) {
  const { dpr, viewW, viewH, map, ground, camera, time } = view;
  const camX = Math.round(camera.x);
  const camY = Math.round(camera.y);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#070605";
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.setTransform(dpr, 0, 0, dpr, -camX * dpr, -camY * dpr);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(ground.canvas, 0, 0);

  ctx.fillStyle = "rgba(150, 200, 220, 0.09)";
  for (const water of ground.waters) {
    if (!onScreen(water.x, water.y, camX, camY, viewW, viewH, 40)) continue;
    const shift = (time * 16 + water.h) % 32;
    ctx.fillRect(water.x, water.y + shift, 32, 2);
  }

  for (const drop of view.drops) {
    if (!onScreen(drop.x, drop.y, camX, camY, viewW, viewH, 180)) continue;
    drawDrop(ctx, drop, time, view.itemsById);
  }

  for (const enemy of view.enemies.values()) {
    if (!enemy.windup || !enemy.slamRadius) continue;
    const k = 1 - enemy.windup / (enemy.windupMax || 0.6);
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, enemy.slamRadius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(150, 24, 24, ${0.08 + k * 0.18})`;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(230, 70, 50, ${0.35 + k * 0.55})`;
    ctx.stroke();
  }

  drawMonsterGround(ctx, view);

  for (const prop of map.props) {
    if (!onScreen(prop.x, prop.y, camX, camY, viewW, viewH, 40)) continue;
    drawProp(ctx, prop, time);
  }

  const actors = [];
  for (const npc of map.npcs) actors.push({ y: npc.y, draw: () => drawBram(ctx, npc, time, !view.you?.gotKit) });
  for (const p of view.players.values()) {
    const pos = p.id === view.selfId ? view.ghost : { x: p.rx ?? p.x, y: p.ry ?? p.y };
    const anim = p.id === view.selfId ? view.localAnim : p.anim || 0;
    actors.push({
      y: pos.y,
      draw: () => drawHero(ctx, { ...p, x: pos.x, y: pos.y }, anim, time),
    });
  }
  for (const e of view.enemies.values()) {
    actors.push({
      y: e.ry ?? e.y,
      draw: () => drawEnemy(ctx, e, view.enemyDefs[e.kind], time, e.id === view.focusId),
    });
  }
  for (const m of view.minions.values()) {
    actors.push({ y: m.ry ?? m.y, draw: () => drawSkeleton(ctx, m, time) });
  }
  actors.sort((a, b) => a.y - b.y);
  for (const actor of actors) actor.draw();

  const now = performance.now();
  for (const pr of view.projectiles) {
    const age = Math.min(0.05, (now - (pr.at || now)) / 1000);
    drawProjectile(ctx, pr.x + pr.vx * age, pr.y + pr.vy * age, pr, time);
  }

  for (const part of view.particles) drawParticle(ctx, part);

  drawNames(ctx, view);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paintLights(ctx, view, camX, camY);
  const vignette = ctx.createRadialGradient(viewW / 2, viewH / 2, viewW * 0.18, viewW / 2, viewH / 2, viewW * 0.72);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.58)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, viewW, viewH);

  if (view.showMinimap) drawMinimap(ctx, view, camX, camY);
  drawNearbySign(ctx, view, camX, camY);
}

function paintTile(ctx, map, col, row, tile) {
  const x = col * map.tileSize;
  const y = row * map.tileSize;
  const h = hash(col, row);
  const ground = (color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 32, 32);
  };

  if (tile === T.WALL) {
    ground("#241e1a");
    ctx.fillStyle = "#3c342c";
    ctx.fillRect(x, y, 32, 7);
    ctx.fillStyle = "#14110e";
    ctx.fillRect(x, y + 26, 32, 6);
    if ((col + row) % 2 === 0) {
      ctx.fillStyle = "#4a4036";
      ctx.fillRect(x + 4, y + 1, 8, 5);
      ctx.fillRect(x + 20, y + 1, 8, 5);
    }
    return;
  }

  if (tile === T.STONE || tile === T.WELL) {
    ground(h % 2 ? "#3a3834" : "#34322e");
    ctx.fillStyle = "#2a2824";
    ctx.fillRect(x, y, 32, 1);
    ctx.fillRect(x, y, 1, 32);
    ctx.fillStyle = "#4a4842";
    ctx.fillRect(x + 4, y + 6, 10, 1);
    ctx.fillRect(x + 18, y + 18, 8, 1);
    if (tile === T.WELL) {
      ctx.fillStyle = "#5c5148";
      ctx.fillRect(x + 8, y + 8, 16, 16);
      ctx.fillStyle = "#142028";
      ctx.fillRect(x + 11, y + 11, 10, 10);
      ctx.fillStyle = "#6a5844";
      ctx.fillRect(x + 7, y + 7, 18, 3);
    }
    return;
  }

  if (tile === T.PATH || tile === T.BRIDGE) {
    ground(tile === T.BRIDGE ? "#5a4030" : "#4a3828");
    ctx.fillStyle = tile === T.BRIDGE ? "#3a2818" : "#3a2c1c";
    if (tile === T.BRIDGE) {
      for (let i = 0; i < 4; i++) ctx.fillRect(x + 4 + i * 8, y, 2, 32);
      ctx.fillStyle = "#6e5340";
      ctx.fillRect(x, y, 32, 3);
      ctx.fillRect(x, y + 29, 32, 3);
    } else {
      ctx.fillRect(x, y + 14, 32, 3);
      ctx.fillStyle = "#5c4634";
      ctx.fillRect(x + (h % 12), y + (h % 10), 7, 2);
    }
    return;
  }

  if (tile === T.WATER) {
    ground("#122832");
    ctx.fillStyle = "#1c4050";
    ctx.fillRect(x, y + 6 + (h % 8), 32, 2);
    ctx.fillStyle = "#0c1e26";
    ctx.fillRect(x, y + 20, 32, 2);
    return;
  }

  if (tile === T.CRYPT) {
    ground(h % 3 === 0 ? "#1a1016" : "#22141c");
    ctx.fillStyle = "#301820";
    if (h % 2 === 0) ctx.fillRect(x + 6, y + 18, 12, 1);
    return;
  }

  const grasses = ["#1a2618", "#1e2c1b", "#162216", "#21321c"];
  ground(grasses[h % grasses.length]);
  ctx.fillStyle = "#122014";
  if (h % 3 === 0) ctx.fillRect(x + 6, y + 8, 2, 5);
  if (h % 3 === 1) ctx.fillRect(x + 20, y + 18, 2, 4);
  if (h % 7 === 0) {
    ctx.fillStyle = "#3a4034";
    ctx.fillRect(x + 14, y + 22, 2, 2);
  }

  if (tile === T.TREE) {
    ctx.fillStyle = "#3a2a1c";
    ctx.fillRect(x + 14, y + 18, 4, 12);
    ctx.fillStyle = "#101a12";
    ctx.fillRect(x + 6, y + 8, 20, 14);
    ctx.fillRect(x + 10, y + 4, 12, 8);
    ctx.fillStyle = "#1a2e1c";
    ctx.fillRect(x + 8, y + 10, 8, 6);
  } else if (tile === T.GRAVE) {
    ctx.fillStyle = "#8a8884";
    ctx.fillRect(x + 12, y + 8, 8, 14);
    ctx.fillStyle = "#c8c4bc";
    ctx.fillRect(x + 13, y + 9, 6, 3);
    ctx.fillStyle = "#4e4c48";
    ctx.fillRect(x + 9, y + 22, 14, 3);
  }
}

function drawDrop(ctx, drop, time, items) {
  const color = RARITY_COLORS[drop.rarity] || "#ddd";
  const def = items[drop.itemId];
  if (drop.veryRare) {
    const pulse = 10 + Math.sin(time * 5) * 4;
    const beam = ctx.createLinearGradient(drop.x, drop.y - 190, drop.x, drop.y);
    beam.addColorStop(0, "rgba(255, 210, 90, 0)");
    beam.addColorStop(0.7, "rgba(255, 190, 60, 0.28)");
    beam.addColorStop(1, "rgba(255, 170, 40, 0.5)");
    ctx.fillStyle = beam;
    ctx.fillRect(drop.x - pulse / 2, drop.y - 190, pulse, 190);
    ctx.fillStyle = "rgba(255, 220, 140, 0.85)";
    ctx.fillRect(drop.x - 2, drop.y - 190 - (time * 40) % 40, 2, 8);
  }
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(drop.x, drop.y + 2, 6, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#120e0c";
  ctx.fillRect(drop.x - 8, drop.y - 16, 16, 16);
  ctx.fillStyle = color;
  ctx.fillRect(drop.x - 6, drop.y - 14, 12, 12);
  ctx.fillStyle = "#fff6e0";
  ctx.fillRect(drop.x - 2, drop.y - 16, 4, 3);
  const showName = drop.veryRare || drop.rarity === "epic" || drop.rarity === "rare" || drop.rarity === "uncommon";
  if (showName) {
    ctx.font = "11px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    const label = def ? def.name : drop.itemId;
    const w = ctx.measureText(label).width;
    ctx.fillRect(drop.x - w / 2 - 3, drop.y - 26, w + 6, 13);
    ctx.fillStyle = color;
    ctx.fillText(label, drop.x, drop.y - 16);
  }
}

function drawProp(ctx, prop, time) {
  if (prop.kind === "torch" || prop.kind === "fire") {
    const flicker = 1 + Math.sin(time * 14 + prop.x) * 0.15;
    ctx.fillStyle = "#3a2a1c";
    ctx.fillRect(prop.x - 2, prop.y - 10, 4, 12);
    ctx.fillStyle = "#e07028";
    ctx.fillRect(prop.x - 3, prop.y - 16, 6, 6 * flicker);
    ctx.fillStyle = "#ffd090";
    ctx.fillRect(prop.x - 1, prop.y - 14, 2, 3);
    return;
  }
  if (prop.kind === "stall") {
    ctx.fillStyle = "#5a4030";
    ctx.fillRect(prop.x - 12, prop.y - 8, 24, 10);
    ctx.fillStyle = "#3a2818";
    ctx.fillRect(prop.x - 12, prop.y + 2, 3, 8);
    ctx.fillRect(prop.x + 9, prop.y + 2, 3, 8);
    ctx.fillStyle = "#8a3030";
    ctx.fillRect(prop.x - 10, prop.y - 16, 20, 8);
    return;
  }
  if (prop.kind === "banner") {
    ctx.fillStyle = "#4a2828";
    ctx.fillRect(prop.x - 1, prop.y - 22, 2, 22);
    ctx.fillStyle = "#7a3030";
    ctx.fillRect(prop.x, prop.y - 20, 10, 14);
    ctx.fillStyle = "#e0b040";
    ctx.fillRect(prop.x + 3, prop.y - 16, 4, 4);
    return;
  }
  if (prop.kind === "sign") {
    ctx.fillStyle = "#4a3424";
    ctx.fillRect(prop.x - 1, prop.y - 4, 3, 12);
    ctx.fillStyle = "#6a5038";
    ctx.fillRect(prop.x - 10, prop.y - 16, 20, 12);
    ctx.fillStyle = "#2a1c12";
    ctx.fillRect(prop.x - 7, prop.y - 13, 14, 2);
    ctx.fillRect(prop.x - 7, prop.y - 9, 10, 2);
    return;
  }
  if (prop.kind === "exit") {
    const glow = 0.35 + Math.sin(time * 3 + prop.x) * 0.15;
    ctx.fillStyle = "#e0b040";
    ctx.fillRect(prop.x - 12, prop.y - 26, 4, 26);
    ctx.fillRect(prop.x + 8, prop.y - 26, 4, 26);
    ctx.fillRect(prop.x - 12, prop.y - 26, 24, 4);
    ctx.fillStyle = `rgba(224, 176, 64, ${glow})`;
    ctx.fillRect(prop.x - 8, prop.y - 8, 16, 14);
    return;
  }
  if (prop.kind === "rope") {
    const swing = Math.sin(time * 1.3 + prop.x * 0.02) * 8;
    ctx.strokeStyle = "#6a5840";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(prop.x, prop.y - 30);
    ctx.lineTo(prop.x + swing, prop.y + 6);
    ctx.stroke();
    ctx.fillStyle = "#c8ccd0";
    ctx.fillRect(prop.x + swing - 3, prop.y + 2, 6, 8);
    return;
  }
  if (prop.kind === "gibbet") {
    ctx.strokeStyle = "#8a9098";
    ctx.lineWidth = 2;
    ctx.strokeRect(prop.x - 8, prop.y - 22, 16, 20);
    ctx.beginPath();
    ctx.moveTo(prop.x, prop.y - 30);
    ctx.lineTo(prop.x, prop.y - 22);
    ctx.stroke();
    ctx.fillStyle = "#6a6058";
    ctx.fillRect(prop.x - 3, prop.y - 16, 6, 10);
  }
}

function drawHero(ctx, p, anim, time) {
  const x = Math.round(p.x);
  const y = Math.round(p.y);
  ctx.save();
  if (p.dead) ctx.globalAlpha = 0.55;
  shadow(ctx, x, y, 8, 4);
  const bob = p.moving && !p.dead ? Math.sin(time * 10 + x) * 1 : 0;
  ctx.translate(x, y + bob);
  ctx.scale(3, 3);
  const cloak = CLOAK[p.style] || CLOAK.sword;
  const leg = p.moving && !p.dead ? Math.sin(time * 10) : 0;
  px(ctx, -3, -7, 2, 6, "#1c1612");
  px(ctx, 1, -7 - leg, 2, 6, "#1c1612");
  px(ctx, -4, -15, 8, 8, cloak);
  px(ctx, -3, -14, 6, 2, "#00000022");
  px(ctx, -4, -9, 8, 2, "#241c14");
  px(ctx, -3, -21, 6, 6, "#e0b080");
  const dir = facingDir(p.facing);
  if (dir === "up") px(ctx, -3, -21, 6, 5, "#1a1410");
  else {
    px(ctx, -2, -22, 4, 3, "#1a1410");
    if (dir !== "left") px(ctx, 1, -19, 1, 1, "#1a120e");
    if (dir !== "right") px(ctx, -2, -19, 1, 1, "#1a120e");
  }
  if (p.casting) {
    px(ctx, -5, -16, 1, 1, "#d2c4ff");
    px(ctx, 4, -16, 1, 1, "#d2c4ff");
  }
  ctx.restore();
  if (!p.dead) drawHeldWeapon(ctx, x, y + bob, p.style, p.facing || 0, anim);
}

function drawHeldWeapon(ctx, x, y, style, facing, anim) {
  const hipX = x + 4;
  const hipY = y - 28;
  const swinging = anim > 0;
  const t = swinging ? 1 - anim / 0.12 : 0.35;
  if (style === "bow") {
    const left = facing + Math.PI / 2;
    line(ctx, hipX + Math.cos(left) * 7, hipY + Math.sin(left) * 7, hipX - Math.cos(left) * 7, hipY - Math.sin(left) * 7, "#6a4a30", 2);
    line(ctx, hipX + Math.cos(left) * 7, hipY + Math.sin(left) * 7, hipX - Math.cos(left) * 7, hipY - Math.sin(left) * 7, "#d8c8a8", 1);
    if (swinging) {
      line(ctx, hipX, hipY, hipX + Math.cos(facing) * 18, hipY + Math.sin(facing) * 18, "#e6d2a4", 1);
    }
    return;
  }
  if (style === "magic" || style === "necro") {
    const ang = facing + 0.5;
    const len = 16;
    const color = style === "magic" ? "#c8b6ff" : "#d8d0c0";
    line(ctx, hipX, hipY, hipX + Math.cos(ang) * len, hipY + Math.sin(ang) * len, style === "necro" ? "#8a8070" : "#4a3878", 3);
    ctx.fillStyle = color;
    ctx.fillRect(hipX + Math.cos(ang) * len - 2, hipY + Math.sin(ang) * len - 2, 4, 4);
    return;
  }
  const arc = style === "dual" ? 1.15 : 1.7;
    const reach = style === "dual" ? 18 : 22;
  const ang = facing + (t - 0.5) * arc;
  line(ctx, hipX, hipY, hipX + Math.cos(ang) * reach, hipY + Math.sin(ang) * reach, "#d5d8dc", 2);
  if (style === "dual") {
    const ang2 = facing + (0.5 - t) * arc + 0.15;
    line(ctx, hipX, hipY, hipX + Math.cos(ang2) * (reach - 1), hipY + Math.sin(ang2) * (reach - 1), "#b8bcc2", 2);
  }
}

function drawEnemy(ctx, e, def, time, focused) {
  const x = Math.round(e.rx ?? e.x);
  const y = Math.round(e.ry ?? e.y);
  const scale = monsterScale(e);
  if (scale !== 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.translate(-x, -y);
  }
  if (e.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.7, e.flash * 4)})`;
    ctx.beginPath();
    ctx.arc(x, y - 8, e.radius || 10, 0, Math.PI * 2);
    ctx.fill();
  }
  strokeMonster(ctx, e, x, y);
  if (!drawMonsterBody(ctx, e, def, time, x, y)) {
    if (e.kind === "grave_rat") drawRat(ctx, x, y, time, e.facing);
    else if (e.kind === "crypt_warden") drawWarden(ctx, x, y, time, e);
    else drawBandit(ctx, x, y, time, e.facing, e.tint || def?.tint);
  }
  if (scale !== 1) ctx.restore();
  if (focused) {
    ctx.strokeStyle = "rgba(224, 176, 64, 0.8)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 12, y - 28, 24, 30);
  }
}

function drawRat(ctx, x, y, time, facing) {
  shadow(ctx, x, y, 8, 3);
  const bob = Math.sin(time * 14 + x) * 0.6;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(2, 2);
  px(ctx, -6, -5, 10, 4, "#6a4a38");
  px(ctx, -7, -4, 3, 2, "#5a3c2c");
  px(ctx, 3, -4, 2, 2, "#e8d8c8");
  px(ctx, 4, -4, 1, 1, "#a81818");
  px(ctx, -8, -3, 3, 1, "#4a3428");
  const leg = Math.sin(time * 16);
  px(ctx, -4, -1, 1, 2, "#3a2a22");
  px(ctx, -1, -1 - leg * 0.4, 1, 2, "#3a2a22");
  px(ctx, 1, -1, 1, 2, "#3a2a22");
  ctx.restore();
  if (facing) {
    /* facing reserved for a future snout flip */
  }
}

function drawBandit(ctx, x, y, time, facing, tint) {
  shadow(ctx, x, y, 8, 4);
  const bob = Math.sin(time * 8 + y) * 0.8;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(3, 3);
  const dir = facingDir(facing);
  const leg = Math.sin(time * 9);
  px(ctx, -3, -7, 2, 6, "#1a1412");
  px(ctx, 1, -7 - leg, 2, 6, "#1a1412");
  px(ctx, -4, -16, 8, 9, tint || "#6a2434");
  px(ctx, -3, -20, 6, 5, "#241820");
  px(ctx, -4, -22, 8, 3, "#1a1014");
  if (dir !== "up") {
    px(ctx, -2, -18, 4, 2, "#c4a080");
    px(ctx, -1, -18, 2, 1, "#1a120e");
  }
  ctx.restore();
  const ang = facing || 0;
  line(ctx, x + 6, y - 28, x + 6 + Math.cos(ang) * 16, y - 28 + Math.sin(ang) * 16, "#c8ccd0", 2);
}

function drawWarden(ctx, x, y, time, e) {
  shadow(ctx, x, y, 12, 5);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(3, 3);
  px(ctx, -5, -8, 3, 7, "#1a1418");
  px(ctx, 2, -8, 3, 7, "#1a1418");
  px(ctx, -7, -20, 14, 12, "#2a2038");
  px(ctx, -6, -19, 12, 3, "#3a2850");
  px(ctx, -5, -27, 10, 8, "#241c30");
  px(ctx, -7, -26, 3, 5, "#c8ccd0");
  px(ctx, 4, -26, 3, 5, "#c8ccd0");
  const glow = e.windup > 0 ? "#ff6060" : "#d070ff";
  px(ctx, -3, -24, 2, 2, glow);
  px(ctx, 1, -24, 2, 2, glow);
  ctx.restore();
  const ang = e.facing || 0;
  line(ctx, x, y - 30, x + Math.cos(ang) * 26, y - 30 + Math.sin(ang) * 22, "#8a8098", 4);
  ctx.fillStyle = "#6a6078";
  ctx.fillRect(x + Math.cos(ang) * 24 - 5, y - 30 + Math.sin(ang) * 20 - 3, 10, 6);
  if (e.windup > 0) {
    ctx.fillStyle = `rgba(255, 80, 60, ${0.25 + Math.sin(time * 20) * 0.1})`;
    ctx.beginPath();
    ctx.arc(x, y - 18, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSkeleton(ctx, m, time) {
  const x = Math.round(m.rx ?? m.x);
  const y = Math.round(m.ry ?? m.y);
  shadow(ctx, x, y, 6, 3);
  const bob = Math.sin(time * 10 + x) * 0.7;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(2, 2);
  px(ctx, -2, -6, 1, 5, "#d8d4cc");
  px(ctx, 1, -6, 1, 5, "#d8d4cc");
  px(ctx, -3, -12, 6, 6, "#e4e0d8");
  px(ctx, -2, -10, 4, 1, "#1a1814");
  px(ctx, -2, -16, 4, 4, "#ece8e0");
  px(ctx, -1, -15, 1, 1, "#7dff9a");
  px(ctx, 1, -15, 1, 1, "#7dff9a");
  ctx.restore();
}

function drawBram(ctx, npc, time, showMark) {
  const x = Math.round(npc.x);
  const y = Math.round(npc.y);
  shadow(ctx, x, y, 8, 4);
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 2) * 0.4);
  ctx.scale(3, 3);
  px(ctx, -3, -6, 2, 5, "#2a2218");
  px(ctx, 1, -6, 2, 5, "#2a2218");
  px(ctx, -5, -15, 10, 9, "#6a5438");
  px(ctx, -4, -14, 8, 3, "#8a7048");
  px(ctx, -3, -21, 6, 6, "#d8b090");
  px(ctx, -3, -21, 6, 3, "#8a8a8a");
  px(ctx, -4, -18, 2, 3, "#c8c8c8");
  px(ctx, 2, -18, 2, 3, "#c8c8c8");
  ctx.restore();
  ctx.font = "12px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#f0e6d0";
  ctx.fillText("Bram", x, y - 58);
  ctx.fillStyle = "#a89880";
  ctx.font = "10px Georgia, serif";
  ctx.fillText("Quartermaster", x, y - 46);
  if (showMark) {
    const hop = Math.sin(time * 4) * 3;
    ctx.fillStyle = "#ffd060";
    ctx.font = "bold 16px Georgia, serif";
    ctx.fillText("!", x, y - 74 + hop);
  }
}

function drawProjectile(ctx, x, y, pr, time) {
  if (drawMonsterProjectile(ctx, x, y, pr)) return;
  const ang = Math.atan2(pr.vy, pr.vx);
  if (pr.style === "magic") {
    ctx.fillStyle = "rgba(180, 150, 255, 0.35)";
    ctx.beginPath();
    ctx.arc(x, y, 8 + Math.sin(time * 20) * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f4e8ff";
    ctx.fillRect(x - 2, y - 2, 4, 4);
    return;
  }
  if (pr.style === "necro") {
    ctx.fillStyle = "#b8ffc8";
    line(ctx, x, y, x - Math.cos(ang) * 8, y - Math.sin(ang) * 8, "#9ae8b0", 2);
    return;
  }
  if (pr.style === "bolt") {
    ctx.fillStyle = "#c080ff";
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  line(ctx, x, y, x - Math.cos(ang) * 10, y - Math.sin(ang) * 10, "#e6d2a8", 2);
}

function drawParticle(ctx, part) {
  const k = Math.max(0, part.life / part.max);
  if (part.kind === "text") {
    ctx.globalAlpha = k;
    ctx.font = "bold 13px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillStyle = part.color || "#fff";
    ctx.fillText(part.text, part.x, part.y);
    ctx.globalAlpha = 1;
    return;
  }
  if (part.kind === "ring") {
    ctx.strokeStyle = part.color || "rgba(255,80,60,0.8)";
    ctx.globalAlpha = k;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(part.x, part.y, part.radius * (1 - k) + (part.grow || 10) * (1 - k), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  ctx.globalAlpha = k;
  ctx.fillStyle = part.color || "#fff";
  ctx.fillRect(part.x, part.y, part.size || 2, part.size || 2);
  ctx.globalAlpha = 1;
}

function drawNames(ctx, view) {
  ctx.font = "12px Georgia, serif";
  ctx.textAlign = "center";
  for (const p of view.players.values()) {
    const pos = p.id === view.selfId ? view.ghost : { x: p.rx ?? p.x, y: p.ry ?? p.y };
    const label = `${p.name}  ${p.level}`;
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    const w = ctx.measureText(label).width;
    ctx.fillRect(pos.x - w / 2 - 4, pos.y - 78, w + 8, 14);
    ctx.fillStyle = p.id === view.selfId ? "#f3e6c8" : "#d5c7a4";
    ctx.fillText(label, pos.x, pos.y - 67);
    if (p.hp < p.maxHp || p.id === view.selfId) drawBar(ctx, pos.x, pos.y - 60, 36, p.hp / p.maxHp, "#8d2e2e");
    paintAilment(ctx, p, pos.x, pos.y - 90);
  }
  for (const e of view.enemies.values()) {
    const def = view.enemyDefs[e.kind];
    const x = e.rx ?? e.x;
    const y = e.ry ?? e.y;
    const camX = view.camera.x + view.viewW / 2;
    const camY = view.camera.y + view.viewH / 2;
    if (Math.hypot(x - camX, y - camY) > Math.max(view.viewW, view.viewH) * 0.62) continue;
    const detailed = e.boss || e.id === view.focusId || e.id === nearestDetailedId(view);
    paintMonsterName(ctx, e, def, x, y, detailed);
  }
}

function nearestDetailedId(view) {
  const px = view.ghost?.x;
  const py = view.ghost?.y;
  if (px == null) return null;
  let best = null;
  let bestD = 190;
  for (const enemy of view.enemies.values()) {
    if (enemy.rarity !== "magic" && enemy.rarity !== "rare") continue;
    const d = Math.hypot((enemy.rx ?? enemy.x) - px, (enemy.ry ?? enemy.y) - py);
    if (d < bestD) {
      bestD = d;
      best = enemy.id;
    }
  }
  return best;
}

function drawBar(ctx, x, y, w, ratio, color) {
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(x - w / 2, y, w, 4);
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, y, Math.max(0, w * ratio), 4);
}

function paintLights(ctx, view, camX, camY) {
  ctx.globalCompositeOperation = "lighter";
  const glow = (wx, wy, radius, color) => {
    const x = wx - camX;
    const y = wy - camY;
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  if (view.ghost) glow(view.ghost.x, view.ghost.y, 110, "rgba(255, 214, 170, 0.05)");
  for (const prop of view.map.props) {
    if (prop.kind === "torch") glow(prop.x, prop.y - 8, 78, "rgba(255, 150, 60, 0.18)");
    if (prop.kind === "fire") glow(prop.x, prop.y, 96, "rgba(255, 120, 40, 0.2)");
  }
  ctx.globalCompositeOperation = "source-over";
}

function drawMinimap(ctx, view, camX, camY) {
  const { map, viewW } = view;
  const fit = Math.max(map.cols, map.rows);
  const scale = Math.max(1, Math.min(4, Math.floor(168 / fit)));
  const mw = map.cols * scale;
  const mh = map.rows * scale;
  const ox = viewW - mw - 14;
  const oy = 64;
  if (view.zoneName) {
    ctx.font = "12px Georgia, serif";
    ctx.textAlign = "right";
    ctx.fillStyle = "#f3e6c8";
    ctx.fillText(view.zoneName, ox + mw, oy - 8);
  }
  ctx.fillStyle = "rgba(8,6,5,0.8)";
  ctx.fillRect(ox - 4, oy - 4, mw + 8, mh + 8);
  ctx.strokeStyle = "#6e5a38";
  ctx.strokeRect(ox - 4, oy - 4, mw + 8, mh + 8);
  const step = map.cols > 80 ? 2 : 1;
  for (let row = 0; row < map.rows; row += step) {
    for (let col = 0; col < map.cols; col += step) {
      const tile = map.tiles[row * map.cols + col];
      ctx.fillStyle = minimapColor(tile);
      ctx.fillRect(ox + col * scale, oy + row * scale, scale * step, scale * step);
    }
  }
  const dot = (wx, wy, color, r) => {
    ctx.fillStyle = color;
    ctx.fillRect(ox + (wx / map.tileSize) * scale - r, oy + (wy / map.tileSize) * scale - r, r * 2, r * 2);
  };
  for (const prop of map.props || []) {
    if (prop.kind === "exit") dot(prop.x, prop.y, "#e0b040", 2);
  }
  for (const e of view.enemies.values()) dot(e.x, e.y, e.boss ? "#d070ff" : "#c45050", e.boss ? 2 : 1);
  for (const p of view.players.values()) {
    const pos = p.id === view.selfId ? view.ghost : p;
    dot(pos.x, pos.y, p.id === view.selfId ? "#ffd060" : "#8ec8ff", 2);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.strokeRect(
    ox + (camX / map.tileSize) * scale,
    oy + (camY / map.tileSize) * scale,
    (view.viewW / map.tileSize) * scale,
    (view.viewH / map.tileSize) * scale,
  );
}

function drawNearbySign(ctx, view, camX, camY) {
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
  const x = near.x - camX;
  const y = near.y - camY - 28;
  const lines = near.text.split("\n");
  ctx.font = "13px Georgia, serif";
  const width = Math.max(...lines.map((line) => ctx.measureText(line).width)) + 16;
  ctx.fillStyle = "rgba(16, 12, 10, 0.92)";
  ctx.fillRect(x - width / 2, y - lines.length * 16 - 8, width, lines.length * 16 + 10);
  ctx.strokeStyle = "#6e5a38";
  ctx.strokeRect(x - width / 2, y - lines.length * 16 - 8, width, lines.length * 16 + 10);
  ctx.fillStyle = "#f0e2c8";
  ctx.textAlign = "center";
  lines.forEach((line, i) => {
    ctx.fillText(line, x, y - (lines.length - 1 - i) * 16);
  });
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
    default: return "#243222";
  }
}

function shadow(ctx, x, y, rx, ry) {
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function line(ctx, x1, y1, x2, y2, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function facingDir(angle) {
  const a = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  if (a > Math.PI * 0.25 && a < Math.PI * 0.75) return "down";
  if (a >= Math.PI * 0.75 && a <= Math.PI * 1.25) return "left";
  if (a > Math.PI * 1.25 && a < Math.PI * 1.75) return "up";
  return "right";
}

function onScreen(x, y, camX, camY, viewW, viewH, margin) {
  return x > camX - margin && y > camY - margin && x < camX + viewW + margin && y < camY + viewH + margin;
}

function hash(col, row) {
  return (Math.imul(col, 374761393) ^ Math.imul(row, 668265263)) >>> 0;
}
