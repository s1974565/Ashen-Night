// Rows of overlapping cliffs: the canyon ridges of night 3 and the walls of the defence.
import { M, maskAt } from './context.js';
import { bareRock } from './growth.js';
import { alongPoly, polyLength } from './grid.js';
import { commitObstacle, makeObstacle } from './place.js';

/** One cliff in the country's rock, unless the ground is kept clear. fixed: never removed to open a pocket behind it; least: no lower than this. */
export function cliff(ctx, x, y, r, group, fixed = false, least = 0) {
  const o = makeObstacle(ctx, 'cliff', { x, y, r, group, style: bareRock(ctx, x, y) ? 'stone' : ctx.biome.nature.rock });
  if (o.height < least) o.height = least + (o.height % 40);
  if (maskAt(ctx, x, y) & M.KEEP) return;
  commitObstacle(ctx, o);
  if (fixed) ctx.fixed.add(o);
}

/**
 * Cliffs of radius `radii` [least, most] along a polyline, close enough that nothing slips between them. opts: gaps [[t0, t1], ...]
 * (shares of its length left open), jitter (share of a step a cliff may stand off the line),
 * fixed (it has to hold: see cliff), least (no lower than this).
 */
export function cliffRow(ctx, pts, radii, { gaps = [], jitter = 0.25, fixed = false, least = 0 } = {}) {
  const { rng } = ctx, cum = polyLength(pts), total = cum[cum.length - 1], group = ctx.groupSeq++;
  const step = ((radii[0] + radii[1]) / 2) * 1.24;
  for (let s = 0; s <= total; s += step) {
    const t = s / total;
    if (gaps.some(([g0, g1]) => t > g0 && t < g1)) continue;
    const p = alongPoly(pts, cum, s), j = rng.range(-jitter, jitter) * step;
    cliff(ctx, p.x - p.ty * j, p.y + p.tx * j, rng.range(...radii), group, fixed, least);
  }
}
