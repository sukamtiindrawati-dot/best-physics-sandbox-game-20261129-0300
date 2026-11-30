// shots.js — deterministic preset scenes for the entry's screenshots.
// ?shot=tower | collapse | toolbar | result builds a scene, runs the physics
// a fixed number of steps synchronously, and leaves it frozen mid-action so a
// headless screenshot captures the exact moment. Interactive play ignores this.

import { stepWorld } from './physics.js';

/** Build a screenshot scene into `world` using the spawners from main.js. */
export function buildShotScene(world, shot, spawn) {
  world.bodies.length = 0;
  const F = world.height;
  // Screenshot scenes hide the hint bar so the board reads cleanly.
  const hint = document.getElementById('hint');
  if (hint) hint.style.display = 'none';
  if (shot === 'tower') {
    // Tall brick tower with balls bouncing around it, mid-motion.
    for (let row = 0; row < 7; row++) {
      const y = F - 15 - row * 31;
      spawn.spawnBrick(300, y);
      spawn.spawnBrick(376, y);
      spawn.spawnBrick(452, y);
    }
    spawn.spawnPlank(376, F - 15 - 7 * 31 - 8);
    spawn.spawnBall(376, F - 260, { color: '#2a9d8f' });
    spawn.spawnBall(700, 120, { vx: -140, color: '#e63946' });
    spawn.spawnBall(820, 60, { vx: -200, color: '#8338ec' });
    spawn.spawnBall(950, 200, { vx: -120, color: '#f4a261' });
    spawn.spawnPad(880, F - 9);
    runSteps(world, 18);
  } else if (shot === 'collapse') {
    // Domino chain mid-collapse: the first dominoes are already falling.
    for (let i = 0; i < 12; i++) spawn.spawnDomino(180 + i * 34, F - 31);
    for (let row = 0; row < 3; row++) {
      spawn.spawnBrick(700 + (row % 2) * 38, F - 15 - row * 31);
      spawn.spawnBrick(776 + (row % 2) * 38, F - 15 - row * 31);
    }
    spawn.spawnPlank(738, F - 110);
    spawn.spawnBall(60, 80, { vx: 420, vy: 40, color: '#111111' });
    // Pre-tip the first three dominoes so the chain is visibly mid-fall.
    const doms = world.bodies.filter((b) => b.kind === 'domino');
    doms[0].angle = 1.1; doms[0].angVel = 2.2;
    doms[1].angle = 0.7; doms[1].angVel = 1.6;
    doms[2].angle = 0.35; doms[2].angVel = 1.0;
    runSteps(world, 40);
  } else if (shot === 'toolbar') {
    // A clean build in progress: tower + domino row + pad, ball hovering.
    for (let row = 0; row < 4; row++) {
      const y = F - 15 - row * 31;
      const off = row % 2 === 0 ? 0 : 38;
      spawn.spawnBrick(180 + off, y);
      spawn.spawnBrick(256 + off, y);
    }
    for (let i = 0; i < 6; i++) spawn.spawnDomino(520 + i * 34, F - 31);
    spawn.spawnPad(900, F - 9);
    spawn.spawnBall(900, F - 90, { color: '#e63946' });
    spawn.spawnBall(640, 300, { color: '#06d6a0' });
    runSteps(world, 25);
  } else if (shot === 'result') {
    // Aftermath of a chain: dominoes flat, tower rubble, a ball in the golden cup.
    for (let i = 0; i < 10; i++) {
      const d = spawn.spawnDomino(200 + i * 34, F - 9);
      d.angle = Math.PI / 2 - 0.06; d.fell = true;
    }
    const r1 = spawn.spawnBrick(700, F - 15); r1.angle = 0.4;
    const r2 = spawn.spawnBrick(760, F - 15); r2.angle = -0.3;
    const r3 = spawn.spawnBrick(730, F - 40); r3.angle = 0.9;
    spawn.spawnPlank(730, F - 70);
    const inCup = spawn.spawnBall(world.cup.x, world.cup.y + 6, { color: '#ffd23f' });
    inCup.vx = 0; inCup.vy = 0;
    spawn.spawnBall(1000, F - 20, { color: '#2a9d8f' });
    runSteps(world, 30);
    // Re-freeze the cup ball exactly in the cup after settling.
    inCup.x = world.cup.x; inCup.y = world.cup.y + 6; inCup.vx = 0; inCup.vy = 0;
    document.getElementById('score').textContent = '875';
    document.getElementById('bestChain').textContent = '18';
    document.getElementById('dominoCount').textContent = '10';
    document.getElementById('partCount').textContent = String(world.bodies.length);
    const panel = document.getElementById('resultPanel');
    const text = document.getElementById('resultText');
    if (panel && text) {
      text.textContent = '18 parts tumbled in one chain, 10 dominoes down — score 875.';
      panel.classList.remove('hidden');
    }
  }
}

function runSteps(world, n) {
  for (let i = 0; i < n; i++) stepWorld(world, 1 / 60);
}
