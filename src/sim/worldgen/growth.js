// How far the swarm has taken over the land (recipe.special.pit.growth, or .overrun in a valley): one value from 0, bare ground, to 1, hardly any rock left. It rises with
// the depth of the pit, is higher around what the swarm holds and climbs the walls only where it is strong. Ground, colours, glow and props
// all follow it. A map that says nothing of it is its own land throughout, or none of it, as its biome has it.
import { GROWTH } from '../../config/worldgen.js';
import { NESTS } from '../../config/nests.js';
import { creepDepth } from '../../core/creep.js';
import { along } from '../../core/growth.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { fbm } from '../../core/noise.js';

/** The carpet around the highest nest of the map, or null: {x, y, r, turn, lobes} (core/creep.js). */
export function creepOf(ctx) {
  const at = ctx.anchors.nests?.find(([, , grade]) => NESTS[grade]?.creep);
  return at ? { x: at[0], y: at[1], turn: (ctx.seed % 628) / 100, ...NESTS[at[2]].creep } : null;
}

/** How a map in the making is overgrown: {depth: [[y, value], ...], spots: [[x, y, r, how much more], ...], creep?}, or null. */
function growthOf(ctx) {
  const { pit, overrun } = ctx.recipe.special ?? {};
  if (!overrun) return pit?.growth ?? null;
  if (ctx.overrun) return ctx.overrun;
  const [baseR, baseMore] = overrun.bases, nests = ctx.anchors.nests.map(([x, y, grade]) => [x, y, ...NESTS[grade].growth]);
  return (ctx.overrun = { depth: [[0, overrun.least]], spots: [...nests, ...ctx.anchors.bases.map(([x, y]) => [x, y, baseR, baseMore])], creep: creepOf(ctx) });
}

/** The value at (x, y) of a map in the making; up: how high above the floor of the pit that is. */
export function growthAt(ctx, x, y, up = 0) {
  const def = growthOf(ctx);
  if (!def) return 1;
  let g = along(def.depth, clamp(y, 0, ctx.h));
  for (const [sx, sy, r, more] of def.spots) g += more * (1 - smoothstep(r * 0.4, r, Math.hypot(x - sx, y - sy)));
  g += (fbm(x / GROWTH.wander.scale, y / GROWTH.wander.scale, ctx.seed + 91, 2) - 0.5) * GROWTH.wander.amount * (1 - Math.abs(2 * clamp(g, 0, 1) - 1));
  if (def.creep) g = Math.max(g, smoothstep(-26, 16, creepDepth(def.creep, x, y)));
  return clamp(g - Math.max(0, up - GROWTH.climb.from) / lerp(...GROWTH.climb.per, clamp(g, 0, 1)), 0, 1);
}

/** Is stone still stone here, on a map that the swarm takes over by and by? */
export const bareRock = (ctx, x, y) => !!ctx.recipe.special?.pit?.growth && growthAt(ctx, x, y) < GROWTH.rock;

/** The values of a finished map on a coarse grid (map.growth, for what draws its ground). */
export function* growthGrid(ctx) {
  if (!growthOf(ctx)) return undefined;
  const { x0, y0, cell, cols, rows } = ctx.grid, k = GROWTH.coarse, C = Math.ceil((cols - 1) / k) + 1, R = Math.ceil((rows - 1) / k) + 1;
  const data = new Float32Array(C * R), floor = ctx.recipe.special.pit?.floor ?? [[0, 0]];
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      const i = Math.min(rows - 1, r * k) * cols + Math.min(cols - 1, c * k), y = y0 + r * k * cell;
      data[r * C + c] = growthAt(ctx, x0 + c * k * cell, y, ctx.height[i] - along(floor, clamp(y, 0, ctx.h)));
    }
    yield;
  }
  return { x0, y0, cell: cell * k, cols: C, rows: R, data };
}
