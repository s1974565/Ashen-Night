// What the swarm has grown on its own land in place of woods and wrecks: groves of spires, heaps of eggs, arches of ribs over the ways,
// and roots, resin and shed shells on the ground.
import { HIVE } from '../../config/worldgen.js';
import { TAU } from '../../core/math.js';
import { M, W, cellIndex, perArea, perEdge, viewShare } from './context.js';
import { growthAt } from './growth.js';
import { addDecor, commitCompound, compound, place, strew } from './place.js';

const OPEN = { forbid: M.WATER | M.ROAD | M.KEEP | M.PAVED | M.SITE };

/** A round thing of radius r that leans on `at` ({x, y, r}); near: share of both radii between them. */
function beside(ctx, at, r, near) {
  const a = ctx.rng.next() * TAU, d = (at.r + r) * near;
  return { x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d, r };
}

/** Spires that stand against each other, the first one the tallest, with eggs at their feet. */
function grove(ctx, x, y) {
  const { rng } = ctx, G = HIVE.grove, c = compound(ctx), first = c.add('spire', { x, y });
  for (let k = 1, n = rng.int(...G.spires); k < n; k++) {
    const share = rng.range(...G.shrink);
    c.add('spire', { ...beside(ctx, first, first.r * share, G.lean), height: first.height * share });
  }
  for (let k = 0, n = rng.int(...G.eggs); k < n; k++) c.add('eggs', beside(ctx, first, rng.range(16, 24), 1));
  c.deco('root', x, y, rng.next() * TAU);
  return commitCompound(ctx, c, OPEN);
}

/** A heap of eggs with small ones strewn around it. */
export function clutch(ctx, x, y, opts = OPEN) {
  const { rng } = ctx, C = HIVE.clutch, c = compound(ctx), first = c.add('eggs', { x, y });
  for (let k = 1, n = rng.int(...C.eggs); k < n; k++) c.add('eggs', beside(ctx, first, rng.range(18, 28), C.near));
  if (!commitCompound(ctx, c, opts)) return false;
  strew(ctx, ['egg', 'resin'], rng.int(...C.strewn), x, y, 110, 110);
  return true;
}

/** Two ribs that meet over a way running north: `off` is how far beside its middle each one stands. */
export function arch(ctx, x, y, off) {
  const c = compound(ctx);
  for (const side of [-1, 1]) c.add('rib', { x: x + side * off, y, rot: side < 0 ? 0 : Math.PI });
  return commitCompound(ctx, c, { forbid: 0 });
}

/** Has the swarm's growth come as far as (x, y)? The likelier, the stronger it is there; never where it is below `least`. */
function grows(ctx, x, y, least = 0) {
  const g = growthAt(ctx, x, y);
  return g >= 1 || (g >= least && ctx.rng.chance(g));
}

/** Call put(x, y) at random points until it has worked n times (or never will). */
function scatter(ctx, n, put, patience = 12) {
  for (let k = 0, tries = 0; k < n && tries < n * patience; tries++) {
    if (put(ctx, ctx.rng.range(120, ctx.w - 120), ctx.rng.range(120, ctx.h - 120))) k++;
  }
}

/** Roots, resin, shells and single eggs all over the open ground. */
function creep(ctx, n) {
  const { rng } = ctx, kinds = Object.entries(HIVE.creep).flatMap(([kind, weight]) => Array(Math.round(weight * 2)).fill(kind));
  for (let k = 0; k < n; k++) {
    const x = rng.range(-300, ctx.w + 300), y = rng.range(-300, ctx.h + 300), i = cellIndex(ctx, x, y);
    if (i >= 0 && !(ctx.mask[i] & (M.ROAD | M.PAVED)) && ctx.wclass[i] < W.SHALLOW && grows(ctx, x, y)) addDecor(ctx, rng.pick(kinds), x, y, rng.next() * TAU);
  }
}

/** Tall spires on the slopes around the arena. */
function skyline(ctx, n) {
  const { rng } = ctx, O = HIVE.outside;
  for (let k = 0; k < n; k++) {
    const side = rng.int(0, 3), t = rng.next(), off = rng.range(...O.off);
    const x = side === 0 ? -off : side === 1 ? ctx.w + off : t * ctx.w, y = side === 2 ? -off : side === 3 ? ctx.h + off : t * ctx.h;
    const size = { r: rng.range(...O.r), height: rng.range(...O.h) };
    if (viewShare(ctx, x, y, 0) === 1 && grows(ctx, x, y, O.least)) place(ctx, 'spire', { x, y, ...size }, { forbid: M.WATER | M.ROAD | M.SITE, outside: true });
  }
}

/** Everything the biome's nature asks the hive for. bare(ctx, x, y): what stands in for its groves and clutches where the swarm has not come yet. */
export function* growHive(ctx, bare) {
  const N = ctx.biome.nature, or = (grown) => (_, x, y) => (grows(ctx, x, y) ? grown : bare)(ctx, x, y);
  scatter(ctx, perArea(ctx, N.groves), or(grove));
  yield;
  scatter(ctx, perArea(ctx, N.clutches), or(clutch));
  yield;
  skyline(ctx, perEdge(ctx, N.outsideSpires));
  creep(ctx, perArea(ctx, N.creep));
}

/** The outposts of its growth in a valley that was somebody else's (OVERRUN): groves and heaps of eggs where it is strong, roots and shells wherever it has come. */
export function growSome(ctx, { least, groves, clutches, creep: strewn }) {
  const where = (at, put) => (_, x, y) => growthAt(ctx, x, y) >= at && grows(ctx, x, y) && put(ctx, x, y);
  scatter(ctx, groves, where(least.grove, grove), 40);
  scatter(ctx, clutches, where(least.clutch, clutch), 40);
  creep(ctx, perArea(ctx, strewn));
}
