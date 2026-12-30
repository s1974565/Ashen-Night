// Water: meandering rivers that cross the arena and leave through gorges, lakes in basins (frozen in frost), and the carve
// ceiling (ctx.wcone) that cuts beds, shallow rims and banks into the ground. Classes per cell go to ctx.wclass and the mask.
import { WATER, RELIEF } from '../../config/worldgen.js';
import { CONVOY } from '../../config/convoy.js';
import { MAP_RULES } from '../../config/maps.js';
import { lerp, smoothstep, TAU } from '../../core/math.js';
import { valueNoise } from '../../core/noise.js';
import { eachCellSteps, stampSegment, polyDist, resample, round1 } from './grid.js';
import { ANCHOR_CLEAR, anchorCircles, baseGround, M, W, outside, inArena, perArea } from './context.js';
import { hAt } from './heightfield.js';

/** Circles [x, y, r] to keep water away from. */
const waterAvoid = ({ anchors }) => [
  ...anchorCircles(anchors, { ...ANCHOR_CLEAR, allies: WATER.allyClear }), ...baseGround(anchors).map(({ x, y, r }) => [x, y, r]),
];

/** River centreline through (px, py) along angle `ang`; `pin` straightens it near (px, py). */
function riverLine(ctx, px, py, ang, pin) {
  const rng = ctx.rng, A = rng.range(...WATER.meander), lam = rng.range(...WATER.wavelength), f1 = rng.next() * TAU, f2 = rng.next() * TAU;
  const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx, L = Math.hypot(ctx.w, ctx.h) / 2 + 1500, pts = [];
  for (let s = -L; s <= L; s += WATER.step) {
    const bx = px + dx * s, by = py + dy * s;
    const taper = (pin ? smoothstep(0, WATER.pinTaper, Math.abs(s)) : 1) * (1 - 0.6 * smoothstep(0, 600, outside(ctx, bx, by)));
    const off = A * taper * (0.65 * Math.sin((s / lam) * TAU + f1) + 0.35 * Math.sin((s / (lam * 0.47)) * TAU + f2));
    const x = bx + nx * off, y = by + ny * off;
    if (x < ctx.grid.x0 - 200 || y < ctx.grid.y0 - 200 || x > ctx.w + 1600 || y > ctx.h + 1600) continue;
    pts.push([x, y]);
  }
  return pts;
}

/** Where a polyline crosses the arena border: [{x, y, dx, dy}] with the outward direction. */
export function borderCrossings(ctx, pts) {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const a = inArena(ctx, pts[i - 1][0], pts[i - 1][1]), b = inArena(ctx, pts[i][0], pts[i][1]);
    if (a === b) continue;
    const [ox, oy] = a ? pts[i] : pts[i - 1], [ix, iy] = a ? pts[i - 1] : pts[i], l = Math.hypot(ox - ix, oy - iy) || 1;
    out.push({ x: (ox + ix) / 2, y: (oy + iy) / 2, dx: (ox - ix) / l, dy: (oy - iy) / l });
  }
  return out;
}

function riverClear(ctx, pts, half) {
  return waterAvoid(ctx).every(([x, y, r]) => polyDist(pts, x, y) > r + half + 60)
    && ctx.sites.every((s) => s.allowRiver || polyDist(pts, s.x, s.y) > s.r * 0.35 + half);
}

/** The convoy river: through the bridge on the road, of a few courses the one that stays farthest from the start and the squad. */
function* pinnedRiver(ctx, half) {
  const x = ctx.w * CONVOY.bridgeX, [, y] = ctx.anchors.road.pts.find((p) => p[0] >= x), avoid = waterAvoid(ctx);
  let best = null;
  for (let t = 0; t < WATER.courses; t++) {
    yield;
    const pts = riverLine(ctx, x, y, Math.PI / 2 + ctx.rng.range(-0.15, 0.15), true);
    const room = Math.min(...avoid.map(([ax, ay, r]) => polyDist(pts, ax, ay) - r - half));
    if (!best || room > best.room) best = { pts, room };
  }
  return best.pts;
}

/** Plan rivers: the convoy's river (pinned at CONVOY.bridgeX on its road) or random crossings for the biome. */
export function* planRivers(ctx) {
  const rng = ctx.rng, B = ctx.biome.water, n = ctx.recipe.water?.rivers ?? rng.int(...B.rivers);
  const pinned = ctx.recipe.special?.convoyRiver && ctx.anchors.road;
  for (let k = 0; k < n; k++) {
    const half = rng.range(...B.half);
    let pts = null;
    if (pinned && k === 0) pts = yield* pinnedRiver(ctx, half);
    for (let t = 0; t < 30 && !pts; t++) {
      const cand = riverLine(ctx, rng.range(0.25, 0.75) * ctx.w, rng.range(0.25, 0.75) * ctx.h, rng.next() * Math.PI, false);
      if (riverClear(ctx, cand, half)) pts = cand;
      yield;
    }
    if (!pts) continue;
    const river = { kind: 'river', half, pts, level: 0, frozen: B.frozen };
    ctx.rivers.push(river);
    for (const c of borderCrossings(ctx, pts)) ctx.passes.push({ ...c, half: half + RELIEF.passWidth * 0.6 });
  }
}

/** Lake outline radius at angle a (periodic noise lobes). */
function lakeRadius(lake, a) {
  const L = WATER.lakeLobes, k = 1.6;
  return lake.r * (1 + L * (2 * valueNoise(Math.cos(a) * k + 5, Math.sin(a) * k + 5, lake.seed) - 1) + 0.12 * Math.sin(a * 3 + lake.seed));
}

/** Plan lakes away from anchors, sites and rivers. */
export function planLakes(ctx) {
  const rng = ctx.rng, B = ctx.biome.water, n = ctx.recipe.water?.lakes ?? perArea(ctx, rng.int(...B.lakes)), avoid = waterAvoid(ctx);
  for (let k = 0; k < n; k++) {
    for (let t = 0; t < 60; t++) {
      const r = rng.range(...WATER.lakeRadius) * (t > 30 ? WATER.pondShrink : 1), m = r * (1 + WATER.lakeLobes) + 150;
      if (ctx.w < 2 * m + 200) break;
      const x = rng.range(m, ctx.w - m), y = rng.range(m, ctx.h - m);
      if (avoid.some(([ax, ay, ar]) => Math.hypot(x - ax, y - ay) < ar + m)) continue;
      if (ctx.sites.some((s) => Math.hypot(x - s.x, y - s.y) < s.r * 0.6 + m * 0.8)) continue;
      if (ctx.rivers.some((rv) => polyDist(rv.pts, x, y) < m + rv.half + 200)) continue;
      if (ctx.lakes.some((l) => Math.hypot(x - l.x, y - l.y) < l.r + m + 200)) continue;
      if (ctx.anchors.road && polyDist(ctx.anchors.road.pts, x, y) < m + MAP_RULES.roadClear) continue;
      const lake = { kind: 'lake', x, y, r, seed: rng.int(1, 1e6), level: 0, frozen: B.frozen };
      lake.poly = Array.from({ length: WATER.lakePoints }, (_, i) => {
        const a = (i / WATER.lakePoints) * TAU, rr = lakeRadius(lake, a);
        return [x + Math.cos(a) * rr, y + Math.sin(a) * rr];
      });
      ctx.lakes.push(lake);
      break;
    }
  }
}

/** Bank-to-bed ceiling at distance d outside the water edge (d <= 0 inside: depth below the level). */
function coneAt(level, d, depth, slope, frozen) {
  if (d <= 0) return frozen ? level : level - 1 - Math.min(depth, -d * WATER.innerSlope);
  return level + WATER.bankRise * smoothstep(0, 24, d) + Math.max(0, d - 24) * slope;
}

/** ford: shallow all the way across. */
function classify(ctx, i, d, bank, ford = false) {
  const c = d <= -WATER.rim && !ford ? W.DEEP : d <= 0 ? W.SHALLOW : d <= bank ? W.BANK : W.NONE;
  if (c > ctx.wclass[i]) ctx.wclass[i] = c;
}

/** Compute levels and the carve ceiling ctx.wcone and classes for every river and lake (call after baseHeights). */
export function* planCarve(ctx) {
  const g = ctx.grid, bank = ctx.biome.water.bank;
  for (const rv of ctx.rivers) {
    const inside = rv.pts.filter(([x, y]) => inArena(ctx, x, y));
    rv.level ??= Math.min(...(inside.length ? inside : rv.pts).map(([x, y]) => hAt(ctx, x, y))) - WATER.levelDrop;
    const pts = rv.ford ? rv.pts : resample(rv.pts, WATER.carveStep), last = pts.length - 1;
    for (let i = 1; i <= last; i++) {
      const [ax, ay, ah = rv.half] = pts[i - 1], [bx, by, bh = rv.half] = pts[i], od = Math.min(outside(ctx, ax, ay), outside(ctx, bx, by));
      const reach = Math.max(ah, bh) + (od > 0 ? WATER.reachOut : WATER.reachIn), dx = bx - ax, dy = by - ay;
      stampSegment(g, ax, ay, bx, by, reach, (k, d, _qx, _qy, t) => {
        const x = g.x0 + (k % g.cols) * g.cell, y = g.y0 + ((k / g.cols) | 0) * g.cell;
        if (rv.ends && ((i === 1 && rv.ends[0] && (x - ax) * dx + (y - ay) * dy < 0) || (i === last && rv.ends[1] && (x - bx) * dx + (y - by) * dy > 0))) return; // it ends straight at a door
        const slope = lerp(WATER.innerSlope, WATER.outerSlope, smoothstep(0, 300, outside(ctx, x, y))), off = d - lerp(ah, bh, t);
        const v = coneAt(rv.level, off, rv.depth ?? WATER.depth, slope, rv.frozen);
        if (v < ctx.wcone[k]) ctx.wcone[k] = v;
        if (off >= bank) return;
        classify(ctx, k, off, bank, rv.ford);
        if (!rv.frozen) ctx.top[k] = Math.max(ctx.top[k], rv.level);
      });
      if (i % 8 === 0) yield;
    }
  }
  for (const lk of ctx.lakes) {
    lk.level = Math.min(...lk.poly.map(([x, y]) => hAt(ctx, x, y))) - WATER.levelDrop;
    const reach = lk.r * (1 + WATER.lakeLobes) + 320;
    yield* eachCellSteps(g, lk.x - reach, lk.y - reach, lk.x + reach, lk.y + reach, (k, x, y) => {
      const ex = x - lk.x, ey = y - lk.y, dist = Math.sqrt(ex * ex + ey * ey), d = dist - lakeRadius(lk, Math.atan2(ey, ex));
      if (d > reach - lk.r) return;
      const v = coneAt(lk.level, d, WATER.lakeDepth, WATER.innerSlope, lk.frozen);
      if (v < ctx.wcone[k]) ctx.wcone[k] = v;
      classify(ctx, k, d, bank);
      if (d < bank && !lk.frozen) ctx.top[k] = Math.max(ctx.top[k], lk.level);
    });
  }
  for (let i = 0; i < ctx.mask.length; i++) {
    const c = ctx.wclass[i];
    if (c >= W.SHALLOW) ctx.mask[i] |= M.WATER;
    if (c === W.DEEP) ctx.mask[i] |= M.DEEP;
    if (c === W.BANK) ctx.mask[i] |= M.BANK;
  }
}

/** Cut the ground down to the water ceiling (idempotent; run again after pads and roads). */
export function applyCarve(ctx) {
  const H = ctx.height, C = ctx.wcone, L = ctx.lock;
  for (let i = 0; i < H.length; i++) if (C[i] < H[i] && !L[i]) H[i] = C[i];
}

/** Map water records: lakes as polygons, rivers as centrelines (resampled) with half width. */
export function waterRecords(ctx) {
  return [
    ...ctx.lakes.map((l) => ({ kind: 'lake', level: round1(l.level), poly: l.poly.map(roundPt), ...(l.frozen ? { frozen: true } : {}) })),
    ...ctx.rivers.map((r) => ({
      kind: 'river', level: round1(r.level), half: round1(r.half), pts: (r.ford ? r.pts : resample(r.pts, WATER.step * 2)).map(roundPt), ...(r.wild && { wild: r.wild }), ...(r.ends?.[1] && { sluice: true }), // sluice: a door stands at its last point, and it comes out below that
      ...(r.frozen ? { frozen: true } : {}),
    })),
  ];
}

const roundPt = (p) => p.map(round1);
