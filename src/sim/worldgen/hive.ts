import type { Context, Placement, Scenery } from './types.ts';
// What the swarm has grown on its own land in place of woods and wrecks: groves of spires, heaps of eggs, arches of ribs over the ways,
// and roots, resin and shed shells on the ground.
import { HIVE, type OVERRUN } from '../../config/world/worldgen.ts';
import { TAU } from '../../core/math.ts';
import { MASK, WATER_CLASS, cellIndex, perArea, perEdge, viewShare } from './context.ts';
import { growthAt } from './growth.ts';
import { addDecor, commitCompound, compound, place, strew } from './place.ts';

const OPEN = { forbid: MASK.WATER | MASK.ROAD | MASK.KEEP | MASK.PAVED | MASK.SITE };

/** A round thing of radius r that leans on `at` ({x, y, r}); near: share of both radii between them. */
function beside(context: Context, at: Scenery, radius: number, near: number) {
  const angle = context.rng.next() * TAU, distance = (at.r! + radius) * near;
  return { x: at.x + Math.cos(angle) * distance, y: at.y + Math.sin(angle) * distance, r: radius };
}

/** Spires that stand against each other, the first one the tallest, with eggs at their feet. */
function grove(context: Context, positionX: number, positionY: number) {
  const { rng } = context, GROVE = HIVE.grove, otherCompound = compound(context), first = otherCompound.add('spire', { x: positionX, y: positionY });
  for (let slot = 1, count = rng.int(...GROVE.spires); slot < count; slot++) {
    const share = rng.range(...GROVE.shrink);
    otherCompound.add('spire', { ...beside(context, first, first.r! * share, GROVE.lean), height: first.height * share });
  }
  for (let slot = 0, count = rng.int(...GROVE.eggs); slot < count; slot++) otherCompound.add('eggs', beside(context, first, rng.range(16, 24), 1));
  otherCompound.deco('root', positionX, positionY, rng.next() * TAU);
  return commitCompound(context, otherCompound, OPEN);
}

/** A heap of eggs with small ones strewn around it. */
export function clutch(context: Context, positionX: number, positionY: number, opts: Placement = OPEN) {
  const { rng } = context, CLUTCH = HIVE.clutch, otherCompound = compound(context), first = otherCompound.add('eggs', { x: positionX, y: positionY });
  for (let slot = 1, count = rng.int(...CLUTCH.eggs); slot < count; slot++) otherCompound.add('eggs', beside(context, first, rng.range(18, 28), CLUTCH.near));
  if (!commitCompound(context, otherCompound, opts)) return false;
  strew(context, ['egg', 'resin'], rng.int(...CLUTCH.strewn), positionX, positionY, 110, 110);
  return true;
}

/** Two ribs that meet over a way running north: `off` is how far beside its middle each one stands. */
export function arch(context: Context, positionX: number, positionY: number, off: number) {
  const otherCompound = compound(context);
  for (const side of [-1, 1]) otherCompound.add('rib', { x: positionX + side * off, y: positionY, rot: side < 0 ? 0 : Math.PI });
  return commitCompound(context, otherCompound, { forbid: 0 });
}

/** Has the swarm's growth come as far as (x, y)? The likelier, the stronger it is there; never where it is below `least`. */
function grows(context: Context, positionX: number, positionY: number, least = 0) {
  const grid = growthAt(context, positionX, positionY);
  return grid >= 1 || (grid >= least && context.rng.chance(grid));
}

/** Call put(x, y) at random points until it has worked n times (or never will). */
type Growth = (context: Context, positionX: number, positionY: number) => boolean;
function scatter(context: Context, count: number, put: Growth, patience = 12) {
  for (let slot = 0, tries = 0; slot < count && tries < count * patience; tries++) {
    if (put(context, context.rng.range(120, context.w - 120), context.rng.range(120, context.h - 120))) slot++;
  }
}

/** Roots, resin, shells and single eggs all over the open ground. */
function creep(context: Context, count: number) {
  const { rng } = context, kinds = Object.entries(HIVE.creep).flatMap(([kind, weight]) => Array(Math.round(weight * 2)).fill(kind));
  for (let slot = 0; slot < count; slot++) {
    const positionX = rng.range(-300, context.w + 300), positionY = rng.range(-300, context.h + 300), index = cellIndex(context, positionX, positionY);
    if (index >= 0 && !(context.mask[index] & (MASK.ROAD | MASK.PAVED)) && context.wclass[index] < WATER_CLASS.SHALLOW && grows(context, positionX, positionY)) addDecor(
      context, rng.pick(kinds), positionX, positionY, rng.next() * TAU
    );
  }
}

/** Tall spires on the slopes around the arena. */
function skyline(context: Context, count: number) {
  const { rng } = context, OUTSIDE = HIVE.outside;
  for (let slot = 0; slot < count; slot++) {
    const side = rng.int(0, 3), progress = rng.next(), off = rng.range(...OUTSIDE.off);
    const positionX = side === 0 ? -off : side === 1 ? context.w + off : progress * context.w, positionY = side === 2 ? -off : side === 3 ? context.h + off : progress * context.h;
    const size = { r: rng.range(...OUTSIDE.r), height: rng.range(...OUTSIDE.h) };
    if (viewShare(context, positionX, positionY, 0) === 1 && grows(context, positionX, positionY, OUTSIDE.least)) place(
      context, 'spire', { x: positionX, y: positionY, ...size },
      { forbid: MASK.WATER | MASK.ROAD | MASK.SITE, outside: true }
    );
  }
}

/** Everything the biome's nature asks the hive for. bare(ctx, x, y): what stands in for its groves and clutches where the swarm has not come yet. */
export function* growHive(context: Context, bare: Growth) {
  const nature = context.biome.nature, or = (grown: Growth) => (_: Context, positionX: number, positionY: number) => (grows(context, positionX, positionY) ? grown : bare)(context, positionX, positionY);
  scatter(context, perArea(context, nature.groves!), or(grove));
  yield;
  scatter(context, perArea(context, nature.clutches!), or(clutch));
  yield;
  skyline(context, perEdge(context, nature.outsideSpires!));
  creep(context, perArea(context, nature.creep!));
}

/** The outposts of its growth in a valley that was somebody else's (OVERRUN): groves and heaps of eggs where it is strong, roots and shells wherever it has come. */
export function growSome(context: Context, { least, groves, clutches, creep: strewn }: typeof OVERRUN) {
  const where = (at: number, put: Growth) => (_: Context, positionX: number, positionY: number) => growthAt(context, positionX, positionY) >= at && grows(context, positionX, positionY) && put(context, positionX, positionY);
  scatter(context, groves, where(least.grove, grove), 40);
  scatter(context, clutches, where(least.clutch, clutch), 40);
  creep(context, perArea(context, strewn));
}
