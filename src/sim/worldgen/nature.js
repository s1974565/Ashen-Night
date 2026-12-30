// Nature: forests from a warped density field with clearings (passable trunks inside the arena, dense framing forest on
// the slopes outside), rock outcrops and boulders, bushes at forest edges, grass and flowers, reeds along the water,
// stumps, logs and puddles.
import { CAPITAL } from '../../config/capital.js';
import { NATURE, WATER } from '../../config/worldgen.js';
import { SURFACE_ID } from '../../config/catalog.js';
import { TAU } from '../../core/math.js';
import { offPlateau } from '../../core/plateau.js';
import { warped, fbm } from '../../core/noise.js';
import { M, W, cellIndex, outside, inArena, perArea, perEdge, viewShare } from './context.js';
import { hAt } from './heightfield.js';
import { bareRock } from './growth.js';
import { growHive } from './hive.js';
import { relic } from './pit.js';
import { wooded } from './valley.js';
import { place, compound, commitCompound, addDecor, strew } from './place.js';
import { polyLength, alongPoly } from './grid.js';

/** Forest density 0..1 at (x, y) (fields avoid where it is high). */
export const forestDensity = (ctx, x, y) => (isFelled(ctx.plateau, x, y) || (ctx.valley && !wooded(ctx, x, y)) ? 0 : warped(
  x / NATURE.densityScale, y / NATURE.densityScale, ctx.seed + 500, NATURE.densityWarp / NATURE.densityScale, 3
));

/** On the open slopes of a plateau, where the woods are felled? */
function isFelled(plateau, x, y) {
  if (!plateau) return false;
  const d = offPlateau(plateau, x, y);
  return d > plateau.felled[0] && d < plateau.felled[1];
}

/** Near a settlement that keeps its own trees? */
const inSettlement = (ctx, x, y) => ctx.sites.some((s) => Math.hypot(x - s.x, y - s.y) < s.r * 0.8 + NATURE.siteFade * 0.5);

/** Tree style for a spot: the biome list indexed by slow noise. */
function treeStyle(ctx, x, y) {
  const list = ctx.biome.nature.trees;
  return list[Math.min(list.length - 1, Math.floor(fbm(x / 400, y / 400, ctx.seed + 9, 2) * list.length * 1.2))];
}

/** Forests inside the arena (gap rule) and outside on the slopes (dense). */
function* forests(ctx) {
  const rng = ctx.rng, N = ctx.biome.nature, S = NATURE, g = ctx.grid;
  const forbid = M.WATER | M.ROAD | M.KEEP | M.FIELD | M.PAVED | M.SITE;
  const accept = 0.55 + 0.45 * N.forest;
  const rowStep = S.treeStep * 0.866;
  for (let y = S.treeStep / 2, row = 0; y < ctx.h; y += rowStep, row++) {
    for (let x = S.treeStep / 2 + (row % 2) * S.treeStep * 0.5; x < ctx.w; x += S.treeStep) {
      const px = x + rng.range(-1, 1) * S.treeJitter * S.treeStep, py = y + rng.range(-1, 1) * S.treeJitter * S.treeStep;
      if (forestDensity(ctx, px, py) < N.forestAt || !rng.chance(accept)) continue;
      if (fbm(px / S.clearingScale, py / S.clearingScale, ctx.seed + 77, 2) > S.clearingAt || inSettlement(ctx, px, py)) continue;
      const o = place(ctx, 'tree', { x: px, y: py, style: treeStyle(ctx, px, py) }, { forbid });
      if (o) ctx.forests.push(o);
    }
    yield;
  }
  const reach = S.outsideReach, step = S.outsideStep;
  for (let y = -reach; y < ctx.h + reach; y += step) {
    for (let x = -reach; x < ctx.w + reach; x += step) {
      if (inArena(ctx, x, y, -step)) continue;
      const px = x + rng.range(-0.45, 0.45) * step, py = y + rng.range(-0.45, 0.45) * step, od = outside(ctx, px, py);
      if (od <= 0 || od > reach || px < g.x0 + 60 || py < g.y0 + 60) continue;
      if (forestDensity(ctx, px, py) < N.forestAt - 0.08 || !rng.chance(N.outside * viewShare(ctx, px, py, CAPITAL.gap.trees))) continue;
      const h = hAt(ctx, px, py);
      const slope = Math.abs(hAt(ctx, px + 20, py) - hAt(ctx, px - 20, py)) / 40 + Math.abs(hAt(ctx, px, py + 20) - hAt(ctx, px, py - 20)) / 40;
      if (h > S.treeline || slope > S.outsideMaxSlope || inSettlement(ctx, px, py)) continue;
      place(ctx, 'tree', { x: px, y: py, style: treeStyle(ctx, px, py) }, { forbid: M.WATER | M.ROAD | M.SITE | M.FIELD, outside: true });
    }
    yield;
  }
}

/** Rock outcrops (overlapping rocks in one group) inside, bigger scattered rocks outside, single boulders. */
function* rocks(ctx) {
  const rng = ctx.rng, N = ctx.biome.nature, S = NATURE, forbid = M.WATER | M.ROAD | M.KEEP | M.FIELD | M.PAVED | M.SITE;
  const outcrops = perArea(ctx, N.outcrops), boulders = perArea(ctx, N.boulders);
  for (let k = 0, tries = 0; k < outcrops && tries < outcrops * 10; tries++) {
    const x = rng.range(100, ctx.w - 100), y = rng.range(100, ctx.h - 100);
    if (inSettlement(ctx, x, y)) continue;
    const c = compound(ctx);
    for (let j = 0, n = rng.int(...S.outcropRocks); j < n; j++) {
      const a = rng.next() * TAU, d = j ? rng.range(0.5, 1) * S.outcropSpread : 0, r = rng.range(26, 60) * (j ? 0.8 : 1);
      c.add('rock', { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, r, style: bareRock(ctx, x, y) ? 'red' : N.rock, height: r * rng.range(1.2, 1.9) });
    }
    if (commitCompound(ctx, c, { forbid })) k++;
    yield;
  }
  for (let k = 0, tries = 0; k < boulders && tries < boulders * 10; tries++) {
    const x = rng.range(80, ctx.w - 80), y = rng.range(80, ctx.h - 80);
    if (!inSettlement(ctx, x, y) && place(ctx, 'boulder', { x, y, r: rng.range(...S.boulderR), style: bareRock(ctx, x, y) ? 'stone' : undefined }, { forbid })) k++;
  }
  for (let k = 0, n = perEdge(ctx, N.outsideRocks); k < n; k++) {
    const side = rng.int(0, 3), t = rng.next(), off = rng.range(80, 700);
    const x = side === 0 ? -off : side === 1 ? ctx.w + off : t * ctx.w, y = side === 2 ? -off : side === 3 ? ctx.h + off : t * ctx.h;
    const r = rng.range(...S.outsideRockR);
    if (viewShare(ctx, x, y, 0) < 1) continue;
    place(ctx, 'rock', { x, y, r, style: bareRock(ctx, x, y) ? 'red' : N.rock, height: r * rng.range(1.2, 2.2) }, { forbid: M.WATER | M.ROAD | M.SITE, outside: true });
  }
}

/** Bushes along forest edges and here and there in the open. */
function* bushes(ctx) {
  const rng = ctx.rng, N = ctx.biome.nature, S = NATURE, forbid = M.WATER | M.ROAD | M.KEEP | M.FIELD | M.PAVED | M.SITE;
  for (let y = S.bushStep / 2; y < ctx.h; y += S.bushStep) {
    for (let x = S.bushStep / 2; x < ctx.w; x += S.bushStep) {
      const px = x + rng.range(-0.4, 0.4) * S.bushStep, py = y + rng.range(-0.4, 0.4) * S.bushStep, d = forestDensity(ctx, px, py);
      const edge = d > N.forestAt - 0.07 && d < N.forestAt + 0.02;
      if (!(edge ? rng.chance(N.bushes) : rng.chance(N.bushes * 0.08)) || inSettlement(ctx, px, py)) continue;
      place(ctx, 'bush', { x: px, y: py, style: N.bush }, { forbid });
    }
    yield;
  }
}

const GRASSY = new Set([SURFACE_ID.grass, SURFACE_ID.field, SURFACE_ID.dirt, SURFACE_ID.ash, SURFACE_ID.sand, SURFACE_ID.snow, SURFACE_ID.mud]);

/** Grass tufts, flowers, stumps and logs, puddles in wet weather. */
function* groundCover(ctx) {
  const rng = ctx.rng, N = ctx.biome.nature, S = NATURE, wet = ['rain', 'storm'].includes(ctx.weather.kind);
  for (let y = -200; y < ctx.h + 200; y += S.grassStep) {
    for (let x = -200; x < ctx.w + 200; x += S.grassStep) {
      const px = x + rng.range(-0.5, 0.5) * S.grassStep, py = y + rng.range(-0.5, 0.5) * S.grassStep, k = cellIndex(ctx, px, py);
      if (k < 0 || ctx.mask[k] & (M.ROAD | M.PAVED) || ctx.wclass[k] >= W.SHALLOW) continue;
      const s = ctx.surface[k], n = fbm(px / 260, py / 260, ctx.seed + 41, 2), d = forestDensity(ctx, px, py);
      if (wet && (s === SURFACE_ID.mud || s === SURFACE_ID.dirt) && rng.chance(S.puddleChance)) addDecor(ctx, 'puddle', px, py, rng.next() * TAU);
      if (d > N.forestAt && rng.chance(S.stumpChance * 0.4)) addDecor(ctx, rng.chance(0.5) ? 'stump' : 'log', px, py, rng.next() * TAU);
      if (!GRASSY.has(s) || n < S.grassAt || !rng.chance(Math.min(1, N.grass * 0.7))) continue;
      const flower = s === SURFACE_ID.grass && n > S.flowersAt && rng.chance(0.5);
      addDecor(ctx, flower ? 'flowers' : 'grass', px, py, rng.next() * TAU);
    }
    yield;
  }
}

/** Reeds along shallow river and lake edges (not on ice). */
function reeds(ctx) {
  if (ctx.biome.water.frozen) return;
  const rng = ctx.rng, S = NATURE;
  const edgeWalk = (pts, offset) => {
    const cum = polyLength(pts), total = cum[cum.length - 1];
    for (let s = 0; s < total; s += S.reedsStep) {
      const p = alongPoly(pts, cum, s);
      if (!inArena(ctx, p.x, p.y, -300) || fbm(p.x / 200, p.y / 200, ctx.seed + 61, 2) < 0.45) continue;
      for (const side of offset ? [-1, 1] : [1]) {
        const d = (offset || 0) + rng.range(-S.reedsBand, S.reedsBand * 0.6), x = p.x - p.ty * side * d, y = p.y + p.tx * side * d, k = cellIndex(ctx, x, y);
        if (k >= 0 && (ctx.wclass[k] === W.SHALLOW || ctx.wclass[k] === W.BANK) && !(ctx.mask[k] & M.ROAD)) addDecor(ctx, 'reeds', x, y, rng.next() * TAU);
      }
    }
  };
  for (const rv of ctx.rivers) edgeWalk(rv.pts, rv.half - 8);
  for (const lk of ctx.lakes) edgeWalk([...lk.poly, lk.poly[0]], 0);
}

/** Pressure ridges of ice along frozen lake shores. */
function iceRidges(ctx) {
  const rng = ctx.rng;
  for (const lk of ctx.lakes) {
    if (!lk.frozen) continue;
    for (let k = 0, n = rng.int(...WATER.iceRidges); k < n; k++) {
      const i = rng.int(0, lk.poly.length - 1), [x, y] = lk.poly[i], [nx, ny] = lk.poly[(i + 1) % lk.poly.length];
      const ang = Math.atan2(ny - y, nx - x), out = rng.range(...WATER.iceRidgeOff), ox = -Math.sin(ang) * out, oy = Math.cos(ang) * out;
      const cx = (x + nx) / 2, cy = (y + ny) / 2, dir = Math.hypot(cx + ox - lk.x, cy + oy - lk.y) > Math.hypot(cx - lk.x, cy - lk.y) ? -1 : 1;
      place(ctx, 'icewall', { x: cx + ox * dir, y: cy + oy * dir, rot: ang + rng.range(-0.3, 0.3) }, { forbid: M.ROAD | M.KEEP });
    }
  }
}

/** Battlefield leftovers: burned-out wrecks in the open and debris thrown around the shell craters. */
function leftovers(ctx) {
  const rng = ctx.rng, S = NATURE.wreck, forbid = M.WATER | M.ROAD | M.KEEP | M.FIELD | M.PAVED | M.SITE;
  for (let k = 0, t = 0, n = perArea(ctx, ctx.biome.nature.wrecks || 0); k < n && t < n * 10; t++) {
    const x = rng.range(150, ctx.w - 150), y = rng.range(150, ctx.h - 150);
    if (inSettlement(ctx, x, y)) continue;
    const o = place(ctx, 'wreck', { x, y, rot: rng.next() * TAU, hw: rng.range(...S.hw), hh: rng.range(...S.hh), height: rng.range(...S.h) }, { forbid });
    if (!o) continue;
    k++;
    strew(ctx, ['debris', 'tire', 'rubble'], 3, x, y, o.hw + 40, o.hh + 40);
    if (rng.chance(0.3)) addDecor(ctx, 'skeleton', x + rng.range(-60, 60), y + rng.range(-60, 60), rng.next() * TAU);
  }
  for (const c of ctx.craters) {
    for (let j = 0, n = rng.int(...NATURE.craterDebris); j < n; j++) {
      const a = rng.next() * TAU, d = c.r * rng.range(0.9, 1.4);
      addDecor(ctx, rng.pick(['rubble', 'debris', 'rubble']), c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, rng.next() * TAU);
    }
  }
}

/** Grow all nature (after settlements and set pieces so they keep their space). */
export function* growNature(ctx) {
  leftovers(ctx);
  iceRidges(ctx);
  yield* rocks(ctx);
  if (ctx.biomeId === 'hive') yield* growHive(ctx, relic);
  yield* forests(ctx);
  yield* bushes(ctx);
  yield* groundCover(ctx);
  reeds(ctx);
}
