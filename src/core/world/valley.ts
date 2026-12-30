// The valleys beyond the passes of a map ({x, y, dx, dy} each: the mouth and the way out): the land lies low along them as far as the horizon. Shared by the simulation, whose giants walk in through them, and what draws the land.
import { RENDER } from '../../config/presentation/render.ts';
import { lerp, smoothstep } from '../math.ts';

const { half: HALF, side: SIDE } = RENDER.terrain.far.valley;

/** The bounds {x0, y0, x1, y1} of a {x0, y0, cell, cols, rows} grid. */
export const gridBounds = (grid: { x0: number; y0: number; cols: number; rows: number; cell: number }) => ({
  x0: grid.x0, y0: grid.y0, x1: grid.x0 + (grid.cols - 1) * grid.cell, y1: grid.y0 + (grid.rows - 1) * grid.cell
});

/** Each valley's floor is as high as the edge of the ground where it leaves it (hAt). Returns (x, y, height) -> the height of the land beyond, with the valleys cut into it. */
export function valleyCutter(
  passes: readonly { x: number; y: number; dx: number; dy: number }[], hAt: (x: number, y: number) => number,
  { x0, y0, x1, y1 }: { x0: number; y0: number; x1: number; y1: number }
) {
  const valleys = passes.map(({ x, y, dx, dy }) => {
    const out = Math.min(...[[x0, x1, x, dx], [y0, y1, y, dy]].map(([from, to, at, direction]) => (direction ? ((direction > 0 ? to : from) - at) / direction : Infinity)));
    return { x, y, dx, dy, floor: hAt(x + dx * out, y + dy * out) };
  });
  return (x: number, y: number, height: number) => {
    for (const valley of valleys) {
      const ex = x - valley.x, ey = y - valley.y;
      if (ex * valley.dx + ey * valley.dy > 0) height = lerp(Math.min(valley.floor, height), height, smoothstep(HALF, SIDE, Math.abs(ex * valley.dy - ey * valley.dx)));
    }
    return height;
  };
}
