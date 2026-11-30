// main.js — Bricks & Bounce game logic: the sandbox world, mouse building,
// chain-reaction scoring, the golden cup goal, keyboard shortcuts and the game loop.
// The physics engine lives in physics.js; all drawing lives in render.js.

import { makeBall, makeBox, stepWorld, GRAVITY_DEFAULT } from './physics.js';
import { drawWorld } from './render.js';
import { buildShotScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const FLOOR = H; // floor line used by the engine

export const world = {
  bodies: [], width: W, height: FLOOR, gravity: GRAVITY_DEFAULT,
  cup: { x: 1140, y: FLOOR - 58, w: 84, h: 52 },
  ghost: null, bounciness: 0.7, chainActive: false, chainPeak: 0,
};
let nextId = 1;
let score = 0;
let bestChain = 0;
let dominoesDown = 0;
let chainTimer = 0;
let resultShown = false;
let tool = 'brick';
let dragging = false;
let dragStart = null;
let mouse = { x: 0, y: 0 };
let chainMoving = new Set();

const $ = (id) => document.getElementById(id);
const scoreEl = $('score'), bestEl = $('bestChain'), partsEl = $('partCount'), domEl = $('dominoCount');

function addBody(b) { b.id = nextId++; world.bodies.push(b); updateCounts(); return b; }

export function spawnBrick(x, y) {
  return addBody(makeBox(x, y, 74, 30, { kind: 'brick', rest: 0.2 }));
}
export function spawnBall(x, y, opts = {}) {
  return addBody(makeBall(x, y, 20, { rest: world.bounciness, color: opts.color, vx: opts.vx || 0, vy: opts.vy || 0 }));
}
export function spawnDomino(x, y) {
  return addBody(makeBox(x, y, 16, 62, { kind: 'domino', rest: 0.15, color: '#f7c948' }));
}
export function spawnPad(x, y) {
  return addBody(makeBox(x, y, 110, 18, { kind: 'pad', fixed: true, rest: 1.4 }));
}
export function spawnPlank(x, y) {
  return addBody(makeBox(x, y, 150, 16, { kind: 'plank', rest: 0.3, color: '#a4713b' }));
}

/** The starter scene every player sees: a half-built tower, a domino row and the cup. */
function buildStarterScene() {
  world.bodies.length = 0;
  // Brick tower on the left.
  for (let row = 0; row < 4; row++) {
    const y = FLOOR - 15 - row * 31;
    const offset = row % 2 === 0 ? 0 : 38;
    spawnBrick(150 + offset, y);
    spawnBrick(226 + offset, y);
  }
  // A plank bridge and a ball resting on it.
  spawnPlank(430, 470);
  spawnBall(430, 438, { color: '#2a9d8f' });
  // Domino row across the middle.
  for (let i = 0; i < 7; i++) spawnDomino(560 + i * 34, FLOOR - 31);
  // Bounce pad under the cup approach.
  spawnPad(980, FLOOR - 9);
  spawnBall(980, FLOOR - 60, { color: '#e63946' });
  // One ball already rolling toward the dominoes.
  spawnBall(500, 300, { vx: 160, vy: 0, color: '#8338ec' });
}

function updateCounts() {
  partsEl.textContent = String(world.bodies.length);
  domEl.textContent = String(dominoesDown);
  scoreEl.textContent = String(score);
  bestEl.textContent = String(bestChain);
}

function pickAt(x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.shape === 'circle') {
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 4) return b;
    } else {
      const dx = x - b.x, dy = y - b.y;
      const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (Math.abs(lx) <= b.w / 2 + 4 && Math.abs(ly) <= b.h / 2 + 4) return b;
    }
  }
  return null;
}

function placeAt(x, y) {
  if (tool === 'brick') spawnBrick(x, y);
  else if (tool === 'ball') spawnBall(x, y);
  else if (tool === 'domino') spawnDomino(x, y);
  else if (tool === 'pad') spawnPad(x, y);
  else if (tool === 'plank') spawnPlank(x, y);
  else if (tool === 'erase') {
    const hit = pickAt(x, y);
    if (hit) { world.bodies.splice(world.bodies.indexOf(hit), 1); updateCounts(); }
  }
}

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
}

canvas.addEventListener('mousedown', (e) => {
  const p = canvasPos(e);
  mouse = p; dragging = true; dragStart = p;
  if (tool === 'erase') placeAt(p.x, p.y);
  else if (tool !== 'brick') placeAt(p.x, p.y);
});
canvas.addEventListener('mousemove', (e) => {
  mouse = canvasPos(e);
  if (tool === 'brick' || tool === 'domino' || tool === 'plank') {
    world.ghost = tool === 'brick' ? { shape: 'box', x: mouse.x, y: mouse.y, w: 74, h: 30 }
      : tool === 'domino' ? { shape: 'box', x: mouse.x, y: mouse.y, w: 16, h: 62 }
      : { shape: 'box', x: mouse.x, y: mouse.y, w: 150, h: 16 };
  } else if (tool === 'ball') world.ghost = { shape: 'circle', x: mouse.x, y: mouse.y, r: 20 };
  else if (tool === 'pad') world.ghost = { shape: 'box', x: mouse.x, y: mouse.y, w: 110, h: 18 };
  else world.ghost = null;
  if (dragging && tool === 'brick' && dragStart) {
    const d = Math.hypot(mouse.x - dragStart.x, mouse.y - dragStart.y);
    if (d > 60) { placeAt(mouse.x, mouse.y); dragStart = mouse; }
  }
});
window.addEventListener('mouseup', () => { dragging = false; dragStart = null; });
canvas.addEventListener('mouseleave', () => { world.ghost = null; });

function setTool(t) {
  tool = t;
  document.querySelectorAll('.tool').forEach((b) => b.classList.toggle('active', b.dataset.tool === t));
}
document.querySelectorAll('.tool').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));

export function dropBall() {
  spawnBall(120 + Math.random() * 900, 40, { vx: (Math.random() - 0.5) * 120 });
}
export function triggerChain() {
  world.chainActive = true; chainTimer = 0; chainMoving.clear();
  $('chainBanner').classList.remove('hidden');
  // A heavy trigger ball smashes in from the top-left.
  spawnBall(90, 60, { vx: 320, vy: 60, color: '#111111' });
  const b = world.bodies[world.bodies.length - 1];
  b.r = 26;
  beep(220, 0.15);
}
export function clearBoard() {
  world.bodies.length = 0;
  score = 0; dominoesDown = 0; bestChain = 0; resultShown = false;
  $('resultPanel').classList.add('hidden');
  $('chainBanner').classList.add('hidden');
  buildStarterScene();
  updateCounts();
}
$('dropBall').addEventListener('click', dropBall);
$('trigger').addEventListener('click', triggerChain);
$('clearBtn').addEventListener('click', clearBoard);
$('againBtn').addEventListener('click', clearBoard);
$('gravity').addEventListener('input', (e) => { world.gravity = Number(e.target.value); $('gravVal').textContent = e.target.value; });
$('bounciness').addEventListener('input', (e) => {
  world.bounciness = Number(e.target.value) / 100;
  $('bounceVal').textContent = world.bounciness.toFixed(2);
  for (const b of world.bodies) if (b.shape === 'circle') b.rest = world.bounciness;
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') { e.preventDefault(); dropBall(); }
  else if (e.key === 't' || e.key === 'T') triggerChain();
  else if (e.key === 'c' || e.key === 'C') clearBoard();
  else if (e.key >= '1' && e.key <= '6') setTool(['brick', 'ball', 'domino', 'pad', 'plank', 'erase'][Number(e.key) - 1]);
});

// Tiny WebAudio blips (no audio files needed).
let audioCtx = null;
export function beep(freq, dur = 0.08) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = freq; g.gain.value = 0.06;
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch { /* audio is optional */ }
}

let lastChainScore = 0;
function scoreStep(dt) {
  if (!world.chainActive) return;
  chainTimer += dt;
  let moving = 0;
  for (const b of world.bodies) {
    const speed = Math.hypot(b.vx, b.vy) + Math.abs(b.angVel) * 40;
    const isDomino = b.kind === 'domino';
    if (isDomino && !b.fell && Math.abs(b.angle) > 0.7) {
      b.fell = true; dominoesDown++; score += 25; beep(520 + dominoesDown * 30, 0.06);
    }
    if (speed > 40) { moving++; chainMoving.add(b.id); }
    // Ball in the golden cup: +500, once per ball.
    if (b.shape === 'circle' && !b.counted) {
      const cup = world.cup;
      if (Math.abs(b.x - cup.x) < 34 && b.y > cup.y - 30 && b.y < cup.y + 26) {
        b.counted = true; score += 500; beep(880, 0.3); beep(1320, 0.3);
      }
    }
  }
  world.chainPeak = Math.max(world.chainPeak, chainMoving.size);
  if (moving > 0) lastChainScore = chainMoving.size;
  // Live chain counter in the banner so the player sees the reaction grow.
  const bannerLen = document.getElementById('chainLen');
  if (bannerLen) bannerLen.textContent = String(chainMoving.size);
  // Chain ends when everything settles (or after 12 s).
  if ((moving === 0 && chainTimer > 1.5) || chainTimer > 12) {
    world.chainActive = false;
    $('chainBanner').classList.add('hidden');
    const chainLen = chainMoving.size;
    if (chainLen > bestChain) bestChain = chainLen;
    score += chainLen * 10;
    if (chainLen >= 5 && !resultShown) {
      resultShown = true;
      $('resultText').textContent = `${chainLen} parts tumbled in one chain, ${dominoesDown} dominoes down — score ${score}.`;
      $('resultPanel').classList.remove('hidden');
    }
    updateCounts();
  }
  updateCounts();
}

// ---- boot ----
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  buildShotScene(world, shot, { spawnBrick, spawnBall, spawnDomino, spawnPad, spawnPlank, addBody });
} else {
  buildStarterScene();
  updateCounts();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 1 / 30);
  last = now;
  if (!shot) {
    // Two substeps keep fast balls from tunnelling through thin bricks.
    stepWorld(world, dt / 2);
    stepWorld(world, dt / 2);
    scoreStep(dt);
  }
  drawWorld(ctx, world);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
