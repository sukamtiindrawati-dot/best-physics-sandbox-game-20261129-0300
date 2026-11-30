// render.js — draws the Bricks & Bounce world on a 2D canvas: sky, hills, ground,
// brick towers, dominoes, bouncy balls, bounce pads, the golden cup and HUD text.
// All art is drawn with canvas paths (no image files), so the game loads offline.

import { boxCorners } from './physics.js';

export function drawWorld(ctx, world) {
  const { width, height } = world;
  drawSky(ctx, width, height);
  drawGround(ctx, width, height);
  drawCup(ctx, world.cup);
  for (const b of world.bodies) {
    if (b.shape === 'circle') drawBall(ctx, b);
    else drawBox(ctx, b);
  }
  drawGhost(ctx, world);
}

function drawSky(ctx, w, h) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#7ec3ee');
  sky.addColorStop(0.65, '#a8d8f0');
  sky.addColorStop(1, '#d9eeb8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Sun
  ctx.fillStyle = '#ffd93b';
  ctx.beginPath(); ctx.arc(1120, 84, 46, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,59,.5)'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(1120, 84, 60, 0, Math.PI * 2); ctx.stroke();
  // Clouds
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  for (const [cx, cy, s] of [[220, 90, 1], [520, 60, 0.7], [820, 120, 0.85]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 26 * s, 0, Math.PI * 2);
    ctx.arc(cx + 28 * s, cy - 8 * s, 20 * s, 0, Math.PI * 2);
    ctx.arc(cx + 56 * s, cy, 24 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills
  ctx.fillStyle = '#8fbf7f';
  ctx.beginPath(); ctx.moveTo(0, 560);
  ctx.quadraticCurveTo(240, 470, 480, 545);
  ctx.quadraticCurveTo(760, 480, 1040, 550);
  ctx.quadraticCurveTo(1180, 520, 1280, 555);
  ctx.lineTo(1280, 640); ctx.lineTo(0, 640); ctx.closePath(); ctx.fill();
}

function drawGround(ctx, w, h) {
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, h - 26, w, 26);
  ctx.fillStyle = '#5fae4e';
  ctx.fillRect(0, h - 32, w, 8);
  ctx.fillStyle = 'rgba(0,0,0,.12)';
  for (let x = 24; x < w; x += 90) ctx.fillRect(x, h - 18, 34, 4);
}

export function drawCup(ctx, cup) {
  if (!cup) return;
  ctx.save();
  ctx.translate(cup.x, cup.y);
  ctx.fillStyle = '#ffd23f';
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-42, -26); ctx.lineTo(42, -26); ctx.lineTo(32, 26); ctx.lineTo(-32, 26);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff3b0';
  ctx.font = 'bold 15px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★ CUP ★', 0, -32);
  ctx.restore();
}

function drawBall(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  const g = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.4, b.r * 0.1, 0, 0, b.r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.25, b.color);
  g.addColorStop(1, shade(b.color, -40));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}

function drawBox(ctx, b) {
  if (b.kind === 'pad') {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    ctx.fillStyle = '#2ec4e6';
    roundRect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 8); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('BOUNCE!', 0, 5);
    ctx.strokeStyle = '#0b7ea6'; ctx.lineWidth = 3;
    roundRect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 8); ctx.stroke();
    ctx.restore();
    return;
  }
  const corners = boxCorners(b);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath();
  ctx.fillStyle = b.color; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 2; ctx.stroke();
  // Brick mortar lines / domino dots / plank grain.
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
  if (b.kind === 'brick') {
    ctx.beginPath(); ctx.moveTo(b.x - b.w / 2, b.y); ctx.lineTo(b.x + b.w / 2, b.y); ctx.stroke();
  } else if (b.kind === 'domino') {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(b.x, b.y - 6, 3, 0, Math.PI * 2); ctx.arc(b.x, b.y + 6, 3, 0, Math.PI * 2); ctx.fill();
  } else if (b.kind === 'plank') {
    ctx.beginPath(); ctx.moveTo(b.x - b.w / 2 + 6, b.y - 4); ctx.lineTo(b.x + b.w / 2 - 6, b.y - 4); ctx.stroke();
  }
  ctx.restore();
}

function drawGhost(ctx, world) {
  const g = world.ghost;
  if (!g) return;
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#123';
  ctx.lineWidth = 2;
  if (g.shape === 'circle') {
    ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillRect(g.x - g.w / 2, g.y - g.h / 2, g.w, g.h);
    ctx.strokeRect(g.x - g.w / 2, g.y - g.h / 2, g.w, g.h);
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}
