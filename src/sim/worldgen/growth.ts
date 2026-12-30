import type { Context } from './types.ts';
import type { Creep } from '../terrain.ts';
// How far the swarm has taken over the land (recipe.special.pit.growth, or .overrun in a valley): one value from 0, bare ground, to 1, hardly any rock left. It rises with
// the depth of the pit, is higher around what the swarm holds and climbs the walls only where it is strong. Ground, colours, glow and props
// all follow it. A map that says nothing of it is its own land throughout, or none of it, as its biome has it.
import { GROWTH } from '../../config/world/worldgen.ts';
import { NESTS } from '../../config/missions/nests.ts';
import { creepDepth, along } from '../../core/world/growth.ts';
import { clamp, lerp, smoothstep } from '../../core/math.ts';
import { fbm } from '../../core/noise.ts';

/** The carpet around the highest nest of the map, or null: {x, y, r, turn, lobes} (core/world/growth.ts). */
export function creepOf(context: Context) {
  const at = context.anchors.nests?.find(([, , grade]) => NESTS[grade as keyof typeof NESTS]?.creep);
  return at ? { x: at[0], y: at[1], turn: (context.seed % 628) / 100, ...NESTS[at[2] as keyof typeof NESTS].creep! } : null;
}

/** How a map in the making is overgrown: {depth: [[y, value], ...], spots: [[x, y, r, how much more], ...], creep?}, or null. */
function growthOf(context: Context): { depth: number[][]; spots: number[][]; creep?: Creep | null } | null {
  const { pit, overrun } = context.recipe.special ?? {};
  if (!overrun) return pit?.growth ?? null;
  if (context.overrun) return context.overrun;
  const [baseR, baseMore] = overrun.bases, nests = context.anchors.nests!.map(([positionX, positionY, grade]) => [positionX, positionY, ...NESTS[grade as keyof typeof NESTS].growth]);
  return (context.overrun = {
    depth: [[0, overrun.least]],
    spots: [...nests, ...context.anchors.bases.map(([positionX, positionY]) => [positionX, positionY, baseR, baseMore])],
    creep: creepOf(context)
  });
}

/** The value at (x, y) of a map in the making; up: how high above the floor of the pit that is. */
export function growthAt(context: Context, positionX: number, positionY: number, up = 0) {
  const def = growthOf(context);
  if (!def) return 1;
  let grid = along(def.depth, clamp(positionY, 0, context.h));
  for (const [sx, sy, radius, more] of def.spots) grid += more * (1 - smoothstep(radius * 0.4, radius, Math.hypot(positionX - sx, positionY - sy)));
  grid += (fbm(positionX / GROWTH.wander.scale, positionY / GROWTH.wander.scale, context.seed + 91, 2) - 0.5) * GROWTH.wander.amount * (1 - Math.abs(2 * clamp(grid, 0, 1) - 1));
  if ('creep' in def && def.creep) grid = Math.max(grid, smoothstep(-26, 16, creepDepth(def.creep, positionX, positionY)));
  return clamp(grid - Math.max(0, up - GROWTH.climb.from) / lerp(...GROWTH.climb.per, clamp(grid, 0, 1)), 0, 1);
}

/** Is stone still stone here, on a map that the swarm takes over by and by? */
export const bareRock = (context: Context, positionX: number, positionY: number) => !!context.recipe.special?.pit?.growth && growthAt(context, positionX, positionY) < GROWTH.rock;

/** The values of a finished map on a coarse grid (map.growth, for what draws its ground). */
export function* growthGrid(context: Context) {
  if (!growthOf(context)) return undefined;
  const { x0, y0, cell, cols, rows } = context.grid, slot = GROWTH.coarse, coarseCols = Math.ceil((cols - 1) / slot) + 1, coarseRows = Math.ceil((rows - 1) / slot) + 1;
  const data = new Float32Array(coarseCols * coarseRows), floor = context.recipe.special!.pit?.floor ?? [[0, 0]];
  for (let row = 0; row < coarseRows; row++) {
    for (let column = 0; column < coarseCols; column++) {
      const index = Math.min(rows - 1, row * slot) * cols + Math.min(cols - 1, column * slot), positionY = y0 + row * slot * cell;
      data[row * coarseCols + column] = growthAt(context, x0 + column * slot * cell, positionY, context.height[index] - along(floor, clamp(positionY, 0, context.h)));
    }
    yield;
  }
  return { x0, y0, cell: cell * slot, cols: coarseCols, rows: coarseRows, data };
}
