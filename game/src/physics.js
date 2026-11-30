// physics.js — a small, original 2D rigid-body engine written for Bricks & Bounce.
// Bodies are circles or rotated rectangles. Gravity, restitution (bounce), friction,
// SAT box-vs-box, circle-vs-box and circle-vs-circle impulses with positional correction.
// No external library: everything here is hand-written for this game.

export const GRAVITY_DEFAULT = 800;

/** Create a circle body. kind: 'ball' | 'trigger' */
export function makeBall(x, y, r, opts = {}) {
  return {
    shape: 'circle', kind: opts.kind || 'ball', x, y, vx: opts.vx || 0, vy: opts.vy || 0,
    r, angle: 0, angVel: 0, rest: opts.rest ?? 0.7, friction: 0.15,
    density: 1, color: opts.color || pickBallColor(), fixed: false, asleep: false,
    id: opts.id ?? 0, moved: false, counted: false,
  };
}

/** Create a rectangle body. kind: 'brick' | 'domino' | 'plank' | 'pad' | 'ground' | 'cup' */
export function makeBox(x, y, w, h, opts = {}) {
  const density = opts.kind === 'pad' ? 0 : 1;
  return {
    shape: 'box', kind: opts.kind || 'brick', x, y, vx: 0, vy: 0,
    w, h, angle: opts.angle || 0, angVel: 0, rest: opts.rest ?? 0.25, friction: 0.5,
    density, color: opts.color || pickBrickColor(), fixed: !!opts.fixed, asleep: false,
    id: opts.id ?? 0, moved: false, counted: false, fell: false,
  };
}

const BALL_COLORS = ['#e63946', '#2a9d8f', '#f4a261', '#8338ec', '#06d6a0', '#ef476f'];
const BRICK_COLORS = ['#c1440e', '#b5651d', '#8d5524', '#a0522d', '#cd5c5c', '#d2691e'];
let colorTick = 0;
export function pickBallColor() { return BALL_COLORS[(colorTick++) % BALL_COLORS.length]; }
export function pickBrickColor() { return BRICK_COLORS[(colorTick++) % BRICK_COLORS.length]; }

export function bodyMass(b) {
  if (b.fixed || b.density === 0) return 0;
  return b.shape === 'circle' ? Math.PI * b.r * b.r * b.density : b.w * b.h * b.density;
}

export function bodyInertia(b) {
  const m = bodyMass(b);
  if (m === 0) return 0;
  if (b.shape === 'circle') return 0.5 * m * b.r * b.r;
  return (m * (b.w * b.w + b.h * b.h)) / 12;
}

/** Corners of a rotated box in world space. */
export function boxCorners(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  const local = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return local.map(([lx, ly]) => ({ x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c }));
}

function project(corners, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const p of corners) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

/** SAT overlap between two boxes; returns {nx, ny, depth} or null. */
function boxBoxOverlap(a, b) {
  const ca = boxCorners(a), cb = boxCorners(b);
  const axes = [];
  for (const deg of [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]) {
    axes.push({ x: Math.cos(deg), y: Math.sin(deg) });
  }
  let minDepth = Infinity, best = null;
  for (const ax of axes) {
    const pa = project(ca, ax.x, ax.y), pb = project(cb, ax.x, ax.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return null;
    if (overlap < minDepth) { minDepth = overlap; best = ax; }
  }
  // Normal should point from a to b.
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * best.x + dy * best.y < 0) { best = { x: -best.x, y: -best.y }; }
  return { nx: best.x, ny: best.y, depth: minDepth };
}

/** Closest point on a box to a circle centre, in world space. */
function closestOnBox(box, px, py) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = px - box.x, dy = py - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const cx = Math.max(-box.w / 2, Math.min(box.w / 2, lx));
  const cy = Math.max(-box.h / 2, Math.min(box.h / 2, ly));
  const cc = Math.cos(box.angle), ss = Math.sin(box.angle);
  return { x: box.x + cx * cc - cy * ss, y: box.y + cx * ss + cy * cc, inside: lx === cx && ly === cy };
}

function applyImpulse(a, b, nx, ny, depth, contactX, contactY) {
  const ma = bodyMass(a), mb = bodyMass(b);
  const ia = bodyInertia(a), ib = bodyInertia(b);
  const invMa = ma === 0 ? 0 : 1 / ma, invMb = mb === 0 ? 0 : 1 / mb;
  const invIa = ia === 0 ? 0 : 1 / ia, invIb = ib === 0 ? 0 : 1 / ib;
  if (invMa + invMb === 0) return;
  const rax = contactX - a.x, ray = contactY - a.y;
  const rbx = contactX - b.x, rby = contactY - b.y;
  const vaX = a.vx - a.angVel * ray, vaY = a.vy + a.angVel * rax;
  const vbX = b.vx - b.angVel * rby, vbY = b.vy + b.angVel * rbx;
  const rvx = vbX - vaX, rvy = vbY - vaY;
  const vn = rvx * nx + rvy * ny;
  const rest = Math.max(a.rest, b.rest);
  const rnA = rax * ny - ray * nx, rnB = rbx * ny - rby * nx;
  const kn = invMa + invMb + rnA * rnA * invIa + rnB * rnB * invIb;
  if (vn < 0) {
    const j = (-(1 + rest) * vn) / kn;
    const ix = j * nx, iy = j * ny;
    a.vx -= ix * invMa; a.vy -= iy * invMa; a.angVel -= invIa * (rax * iy - ray * ix);
    b.vx += ix * invMb; b.vy += iy * invMb; b.angVel += invIb * (rbx * iy - rby * ix);
    // Friction (tangential).
    const tx = -ny, ty = nx;
    const vt = rvx * tx + rvy * ty;
    const mu = Math.sqrt(a.friction * b.friction);
    const jt = Math.max(-mu * j, Math.min(mu * j, -vt / kn));
    a.vx -= jt * tx * invMa; a.vy -= jt * ty * invMa; a.angVel -= invIa * (rax * jt * ty - ray * jt * tx);
    b.vx += jt * tx * invMb; b.vy += jt * ty * invMb; b.angVel += invIb * (rbx * jt * ty - rby * jt * tx);
  }
  // Positional correction (split by inverse mass).
  const percent = 0.35, slop = 1.0;
  const corr = (Math.max(depth - slop, 0) / (invMa + invMb)) * percent;
  a.x -= nx * corr * invMa; a.y -= ny * corr * invMa;
  b.x += nx * corr * invMb; b.y += ny * corr * invMb;
}

function collidePair(a, b) {
  if (a.fixed && b.fixed) return false;
  if (a.shape === 'circle' && b.shape === 'circle') {
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy), min = a.r + b.r;
    if (dist >= min || dist === 0) return false;
    const nx = dx / dist, ny = dy / dist;
    applyImpulse(a, b, nx, ny, min - dist, a.x + nx * a.r, a.y + ny * a.r);
    return true;
  }
  if (a.shape === 'circle' && b.shape === 'box') return collideCircleBox(a, b);
  if (a.shape === 'box' && b.shape === 'circle') return collideCircleBox(b, a);
  const ov = boxBoxOverlap(a, b);
  if (!ov) return false;
  // Contact point: midpoint of the two centres pulled toward the overlap.
  applyImpulse(a, b, ov.nx, ov.ny, ov.depth, (a.x + b.x) / 2, (a.y + b.y) / 2);
  return true;
}

function collideCircleBox(circle, box) {
  const cp = closestOnBox(box, circle.x, circle.y);
  const dx = circle.x - cp.x, dy = circle.y - cp.y;
  const dist = Math.hypot(dx, dy);
  if (!cp.inside && dist >= circle.r) return false;
  let nx, ny, depth;
  if (cp.inside) {
    // Circle centre inside the box: push out along the smallest penetration axis.
    const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
    const lx = (circle.x - box.x) * c - (circle.y - box.y) * s;
    const ly = (circle.x - box.x) * s + (circle.y - box.y) * c;
    const px = box.w / 2 - Math.abs(lx), py = box.h / 2 - Math.abs(ly);
    if (px < py) { nx = Math.sign(lx) || 1; ny = 0; depth = px + circle.r; }
    else { nx = 0; ny = Math.sign(ly) || 1; depth = py + circle.r; }
    const cc = Math.cos(box.angle), ss = Math.sin(box.angle);
    const wx = nx * cc - ny * ss, wy = nx * ss + ny * cc;
    nx = wx; ny = wy;
  } else {
    nx = dx / dist; ny = dy / dist; depth = circle.r - dist;
  }
  // Impulse direction: from box to circle.
  applyImpulse(box, circle, nx, ny, depth, cp.x, cp.y);
  return true;
}

/** One physics step for the whole world. dt in seconds. */
export function stepWorld(world, dt) {
  const { bodies, width, height } = world;
  const g = world.gravity;
  for (const b of bodies) {
    if (b.fixed) continue;
    b.vy += g * dt;
    b.vx *= (1 - 0.02 * dt * 60 * 0.05);
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.angle += b.angVel * dt;
    b.angVel *= 0.98;
    // Sleep tiny jitter so stacked towers stay still.
    if (Math.abs(b.vx) < 6 && Math.abs(b.vy) < 6 && Math.abs(b.angVel) < 0.08) {
      b.vx *= 0.8; b.vy *= 0.8; b.angVel *= 0.8;
    }
    if (Math.abs(b.vx) > 0.5 || Math.abs(b.vy) > 0.5 || Math.abs(b.angVel) > 0.05) b.moved = true;
  }
  // Broad-phase: simple O(n^2) is fine for a sandbox of a few hundred parts.
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      collidePair(bodies[i], bodies[j]);
    }
  }
  // Walls and floor.
  for (const b of bodies) {
    if (b.fixed) continue;
    const r = b.shape === 'circle' ? b.r : Math.max(b.w, b.h) / 2;
    if (b.shape === 'circle') {
      if (b.x - b.r < 0) { b.x = b.r; b.vx = Math.abs(b.vx) * b.rest; }
      if (b.x + b.r > width) { b.x = width - b.r; b.vx = -Math.abs(b.vx) * b.rest; }
      if (b.y - b.r < 0) { b.y = b.r; b.vy = Math.abs(b.vy) * b.rest; }
      if (b.y + b.r > height) {
        b.y = height - b.r;
        if (Math.abs(b.vy) > 60) b.vy = -Math.abs(b.vy) * b.rest; else { b.vy = 0; b.vx *= 0.9; }
        b.angVel *= 0.9;
      }
    } else {
      // Keep boxes on the floor whatever their angle: lift by the lowest corner.
      const corners = boxCorners(b);
      const lowest = Math.max(...corners.map((c) => c.y));
      if (lowest > height) {
        b.y -= lowest - height;
        if (b.vy > 0) b.vy = 0;
        b.vx *= 0.9; b.angVel *= 0.9;
      }
    }
  }
}
