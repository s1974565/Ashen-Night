// The valleys beyond the passes of a map ({x, y, dx, dy} each: the mouth and the way out): the land lies low along them as far as the horizon. Shared by the simulation, whose giants walk in through them, and what draws the land.
import { RENDER } from '../config/render.js';
import { lerp, smoothstep } from './math.js';

const { half: HALF, side: SIDE } = RENDER.terrain.far.valley;

/** The bounds {x0, y0, x1, y1} of a {x0, y0, cell, cols, rows} grid. */
export const gridBounds = (g) => ({ x0: g.x0, y0: g.y0, x1: g.x0 + (g.cols - 1) * g.cell, y1: g.y0 + (g.rows - 1) * g.cell });

/** Each valley's floor is as high as the edge of the ground where it leaves it (hAt). Returns (x, y, height) -> the height of the land beyond, with the valleys cut into it. */
export function valleyCutter(passes, hAt, { x0, y0, x1, y1 }) {
  const valleys = passes.map(({ x, y, dx, dy }) => {
    const out = Math.min(...[[x0, x1, x, dx], [y0, y1, y, dy]].map(([from, to, at, d]) => (d ? ((d > 0 ? to : from) - at) / d : Infinity)));
    return { x, y, dx, dy, floor: hAt(x + dx * out, y + dy * out) };
  });
  return (x, y, height) => {
    for (const v of valleys) {
      const ex = x - v.x, ey = y - v.y;
      if (ex * v.dx + ey * v.dy > 0) height = lerp(Math.min(v.floor, height), height, smoothstep(HALF, SIDE, Math.abs(ex * v.dy - ey * v.dx)));
    }
    return height;
  };
}
