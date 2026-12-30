// Ground height: per-biome relief (warped fbm hills, badlands terraces), mountains framing the arena with passes where roads
// and rivers leave, slag heaps, settlement pads, the slope clamp inside the arena and building pads under footprints.
import { SLICE } from '../../config/game.js';
import { CAPITAL } from '../../config/capital.js';
import { RELIEF, WORLDGEN, PAD, PAD_KINDS } from '../../config/worldgen.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { plateauAt } from '../../core/plateau.js';
import { warped, ridged, fbm } from '../../core/noise.js';
import { eachCellSteps, everyCell, round1, stampObject } from './grid.js';
import { sampleGrid } from '../terrain.js';
import { baseGround, outside, perArea, perEdge, viewShare } from './context.js';
import { pitAt } from './pitwalls.js';
import { valleyAt } from './valley.js';

/** Soft terrace: steps of `step` with transitions of share `sharp` around each half step. */
function terrace(v, step, sharp) {
  const t = v / step, f = Math.floor(t);
  return (f + smoothstep(0.5 - sharp, 0.5 + sharp, t - f)) * step;
}

/** Remaining mountain share near passes (1 far away, RELIEF.passFloor on a pass axis). */
function passFactor(ctx, x, y) {
  let k = 1;
  for (const p of ctx.passes) {
    let t = (x - p.x) * p.dx + (y - p.y) * p.dy;
    t = t < 0 ? 0 : t > RELIEF.passReach ? RELIEF.passReach : t;
    const ex = x - p.x - p.dx * t, ey = y - p.y - p.dy * t, d = Math.sqrt(ex * ex + ey * ey), w = p.half ?? RELIEF.passWidth;
    if (d < w * 2.2) k = Math.min(k, lerp(RELIEF.passFloor, 1, smoothstep(w * 0.5, w * 2.2, d)));
  }
  return k;
}

/** Relief inside and around the arena (hills, terraces). */
function reliefAt(ctx, x, y) {
  const R = ctx.relief, s = R.scale;
  let z = R.amp * (2 * warped(x / s, y / s, ctx.seed, R.warp / s, RELIEF.octaves) - 1);
  if (R.terrace) z = terrace(z + R.amp, R.terrace, RELIEF.terraceSharp) - R.amp;
  for (const list of [ctx.hills, ctx.mounds]) {
    for (const hl of list) {
      const d2 = ((x - hl.x) ** 2 + (y - hl.y) ** 2) / (hl.r * hl.r);
      if (d2 < 9) z += hl.h * Math.exp(-d2 * 1.6);
    }
  }
  for (const c of ctx.craters) {
    const ex = x - c.x, ey = y - c.y, rr = c.r * 1.5;
    if (ex > rr || ex < -rr || ey > rr || ey < -rr) continue;
    const d = Math.sqrt(ex * ex + ey * ey) / c.r;
    if (d < 1) z -= c.depth * (1 - d * d);
    else if (d < 1.5) z += c.depth * RELIEF.crater.rim * (1 - Math.abs(d - 1.2) / 0.3) * (d < 1.2 ? (d - 1) / 0.2 : 1);
  }
  return z;
}

/** Mountain height at an outside distance od (0 inside the arena). */
function mountainAt(ctx, x, y, od) {
  const R = ctx.relief;
  if (od <= R.start) return 0;
  const t = (od - R.start) / R.rise;
  const ramp = smoothstep(0, 1, t) * (1 - RELIEF.foothill) + RELIEF.foothill * smoothstep(0, 0.25, t);
  const ms = R.mscale, base = lerp(R.mountain[0], R.mountain[1], fbm(x / ms, y / ms, ctx.seed + 31, 3));
  const crest = ridged(x / (ms * 0.42), y / (ms * 0.42), ctx.seed + 47, RELIEF.mountainOctaves);
  let z = base * ((1 - R.ridge) + R.ridge * crest) * ramp;
  if (R.mesa) z = terrace(z, R.mesa, RELIEF.mesaSharp);
  return z * passFactor(ctx, x, y) * viewShare(ctx, x, y, CAPITAL.gap.land);
}

/** Slag/spoil heaps (industrial) as gaussian mounds placed outside the arena. */
function heapsAt(ctx, x, y) {
  let z = 0;
  for (const hp of ctx.heaps) {
    const d2 = ((x - hp.x) ** 2 + (y - hp.y) ** 2) / (hp.r * hp.r);
    if (d2 < 4) z += hp.h * Math.max(0, 1 - d2 * 0.25) ** 2;
  }
  return z;
}

/** Plan the extra relief features (inside hills, shell craters, heaps outside) before the base pass. */
export function planRelief(ctx) {
  const R = ctx.relief, rng = ctx.rng, C = RELIEF.crater, [px, py] = ctx.anchors.player;
  for (const [fx, fy, r, h] of ctx.recipe.special?.slag || []) ctx.mounds.push({ x: fx * ctx.w, y: fy * ctx.h, r, h });
  for (let k = 0, t = 0, n = perArea(ctx, R.craters || 0); k < n && t < n * 12; t++) {
    const r = rng.range(...C.r), x = rng.range(r + 80, ctx.w - r - 80), y = rng.range(r + 80, ctx.h - r - 80);
    if (Math.hypot(x - px, y - py) < C.clear + r || ctx.sites.some((s) => Math.hypot(x - s.x, y - s.y) < s.r * 0.7 + r)
      || baseGround(ctx.anchors).some((b) => Math.hypot(x - b.x, y - b.y) < b.r + r)) continue;
    if (ctx.craters.some((c) => Math.hypot(c.x - x, c.y - y) < c.r + r + 40)) continue;
    ctx.craters.push({ x, y, r, depth: r * C.depth });
    k++;
  }
  if (R.amp >= RELIEF.hill.minAmp && !R.terrace) {
    const H = RELIEF.hill;
    for (let k = 0, n = perArea(ctx, rng.int(...H.count)); k < n; k++) {
      ctx.hills.push({ x: rng.range(0.15, 0.85) * ctx.w, y: rng.range(0.15, 0.85) * ctx.h, r: rng.range(...H.r), h: rng.range(...H.h) });
    }
  }
  for (let k = 0; k < perEdge(ctx, R.heaps || 0); k++) {
    const side = rng.int(0, 3), t = rng.range(0.1, 0.9), off = rng.range(...RELIEF.heapOffset);
    const x = side === 0 ? -off : side === 1 ? ctx.w + off : t * ctx.w, y = side === 2 ? -off : side === 3 ? ctx.h + off : t * ctx.h;
    ctx.heaps.push({ x, y, r: rng.range(...RELIEF.heapRadius), h: rng.range(...RELIEF.heapHeight) });
  }
}

/** Fill ctx.height with relief + mountains + heaps, or the pit, the valley or the plateau there is instead of the mountains. */
export function* baseHeights(ctx) {
  const H = ctx.height, { pit } = ctx.recipe.special ?? {}, { plateau } = ctx;
  yield* everyCell(ctx.grid, (i, x, y) => {
    const od = outside(ctx, x, y);
    if (pit) {
      H[i] = reliefAt(ctx, x, y) * (1 - smoothstep(0, 200, od)) + pitAt(ctx, x, y, od, od > 0 ? passFactor(ctx, x, y) : 1);
      return;
    }
    if (ctx.valley) {
      H[i] = reliefAt(ctx, x, y) + valleyAt(ctx, i, x, y);
      return;
    }
    if (plateau) {
      H[i] = reliefAt(ctx, x, y) + plateauAt(plateau, x, y);
      return;
    }
    H[i] = reliefAt(ctx, x, y) + mountainAt(ctx, x, y, od) + (od > 0 ? heapsAt(ctx, x, y) : 0);
  });
}

/** Height at (x, y) from the working grid. */
export const hAt = (ctx, x, y) => sampleGrid(ctx.hgrid, x, y);

/** Pull the ground of settlements and bases toward its mean height (skips water cells; the water carve runs again afterwards). */
export function* flattenSites(ctx) {
  const g = ctx.grid, H = ctx.height, rock = ctx.valley?.def.mesa ? ctx.valley.d : null; // nobody levels the rock of the canyon
  const bases = baseGround(ctx.anchors).map((b) => ({ ...b, blend: 1, level: 1 }));
  for (const { pads } of [...ctx.sites, ctx, { pads: bases }]) {
    for (const p of pads) {
      let sum = 0, n = 0;
      yield* eachCellSteps(g, p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r, (i, x, y) => {
        if (!ctx.wclass[i] && !(rock?.[i] > 0) && (x - p.x) ** 2 + (y - p.y) ** 2 < p.r * p.r) { sum += H[i]; n++; }
      });
      if (!n) continue;
      const target = sum / n, reach = p.r + RELIEF.padSkirt, blend = p.blend ?? RELIEF.padBlend;
      yield* eachCellSteps(g, p.x - reach, p.y - reach, p.x + reach, p.y + reach, (i, x, y) => {
        if (ctx.wclass[i] > 1 || rock?.[i] > 0) return;
        const d = Math.hypot(x - p.x, y - p.y);
        H[i] = lerp(H[i], target, blend * (1 - smoothstep(p.r * (p.level ?? RELIEF.padLevel), reach, d)));
      });
    }
  }
}

/**
 * Limit slopes inside the arena to WORLDGEN.maxSlope by lowering (two chamfer passes of h = min(h, h_n + s*d)).
 * Locked cells (bridge decks) are kept.
 */
export function* clampSlopes(ctx) {
  const g = ctx.grid, H = ctx.height, L = ctx.lock, cols = g.cols, s = WORLDGEN.maxSlope * g.cell, sd = s * Math.SQRT2;
  const c0 = Math.max(1, Math.floor((-g.x0) / g.cell) - 2), c1 = Math.min(cols - 2, Math.ceil((ctx.w - g.x0) / g.cell) + 2);
  const r0 = Math.max(1, Math.floor((-g.y0) / g.cell) - 2), r1 = Math.min(g.rows - 2, Math.ceil((ctx.h - g.y0) / g.cell) + 2);
  for (let pass = 0; pass < 2; pass++) {
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * cols + c;
        if (L[i]) continue;
        let v = H[i];
        v = Math.min(v, H[i - 1] + s, H[i - cols] + s, H[i - cols - 1] + sd, H[i - cols + 1] + sd);
        H[i] = v;
      }
      if (r % SLICE.rows === 0) yield;
    }
    for (let r = r1; r >= r0; r--) {
      for (let c = c1; c >= c0; c--) {
        const i = r * cols + c;
        if (L[i]) continue;
        H[i] = Math.min(H[i], H[i + 1] + s, H[i + cols] + s, H[i + cols + 1] + sd, H[i + cols - 1] + sd);
      }
      if (r % SLICE.rows === 0) yield;
    }
  }
}

/** Flatten a pad under every building-like obstacle (PAD_KINDS), blending back over a skirt sized to the height change. */
export function* flattenPads(ctx) {
  const g = ctx.grid, H = ctx.height;
  for (const o of ctx.obstacles) {
    if (!PAD_KINDS.includes(o.kind) || o.fixedPad) continue;
    yield;
    let sum = 0, n = 0, lo = Infinity, hi = -Infinity;
    stampObject(g, o, PAD.border, (i) => { if (!ctx.lock[i]) { sum += H[i]; n++; lo = Math.min(lo, H[i]); hi = Math.max(hi, H[i]); } });
    if (!n) continue;
    const target = sum / n, skirt = Math.max(PAD.skirt, (1.5 * Math.max(hi - target, target - lo)) / PAD.skirtSlope);
    stampObject(g, o, PAD.border + skirt, (i, sd) => {
      if (ctx.lock[i] || ctx.wclass[i] > 1) return;
      H[i] = lerp(target, H[i], smoothstep(PAD.border, PAD.border + skirt, sd));
    });
  }
}

/** Set o.base: the lowest ground under the footprint (so nothing floats), or the level it was built to (`level`). */
export function setBase(ctx, o) {
  if (o.level !== undefined) { o.base = o.level; return; }
  let lo = hAt(ctx, o.x, o.y);
  if (o.shape === 'circle') {
    for (let k = 0; k < 4; k++) lo = Math.min(lo, hAt(ctx, o.x + Math.cos(k * 1.571) * o.r * 0.8, o.y + Math.sin(k * 1.571) * o.r * 0.8));
  } else {
    const c = Math.cos(o.rot), s = Math.sin(o.rot);
    for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      lo = Math.min(lo, hAt(ctx, o.x + c * u * o.hw - s * v * o.hh, o.y + s * u * o.hw + c * v * o.hh));
    }
  }
  o.base = clamp(round1(lo), -1e4, 1e4);
}

export function* setBases(ctx) {
  for (const [n, o] of ctx.obstacles.entries()) {
    if (n % SLICE.obstacles === 0) yield;
    if (!o.baseSet) setBase(ctx, o);
  }
}
