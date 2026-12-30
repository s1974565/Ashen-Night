import type { Context } from './types.ts';
// Rows of overlapping cliffs: the canyon ridges of night 3 and the walls of the defence.
import { MASK, maskAt } from './context.ts';
import { bareRock } from './growth.ts';
import { alongPoly, polyLength } from './grid.ts';
import { commitObstacle, makeObstacle } from './place.ts';

/** One cliff in the country's rock, unless the ground is kept clear. fixed: never removed to open a pocket behind it; least: no lower than this. */
export function cliff(context: Context, positionX: number, positionY: number, row: number, group: number, fixed = false, least = 0) {
  const scenery = makeObstacle(context, 'cliff', { x: positionX, y: positionY, r: row, group, style: bareRock(context, positionX, positionY) ? 'stone' : context.biome.nature.rock });
  if (scenery.height < least) scenery.height = least + (scenery.height % 40);
  if (maskAt(context, positionX, positionY) & MASK.KEEP) return;
  commitObstacle(context, scenery);
  if (fixed) context.fixed.add(scenery);
}

/**
 * Cliffs of radius `radii` [least, most] along a polyline, close enough that nothing slips between them. opts: gaps [[t0, t1], ...]
 * (shares of its length left open), jitter (share of a step a cliff may stand off the line),
 * fixed (it has to hold: see cliff), least (no lower than this).
 */
export function cliffRow(
  context: Context, pts: readonly (readonly number[])[], radii: [number,number],
  { gaps = [], jitter = 0.25, fixed = false, least = 0 }: { gaps?: number[][], jitter?: number, fixed?: boolean, least?: number } = {}
) {
  const { rng } = context, cum = polyLength(pts), total = cum[cum.length - 1], group = context.groupSeq++;
  const step = ((radii[0] + radii[1]) / 2) * 1.24;
  for (let otherStep = 0; otherStep <= total; otherStep += step) {
    const progress = otherStep / total;
    if (gaps.some(([g0, g1]) => progress > g0 && progress < g1)) continue;
    const point = alongPoly(pts, cum, otherStep), offset = rng.range(-jitter, jitter) * step;
    cliff(context, point.x - point.ty * offset, point.y + point.tx * offset, rng.range(...radii), group, fixed, least);
  }
}
