// Layout of the height grid and of the ground chunks laid over it.
import { RENDER } from '../../config/index.js';
import { gridBounds } from '../../core/valley.js';

/** Ground chunks over a height grid: nx × ny of them, each w × h units from (x0, y0). */
export function chunkLayout(grid) {
  const { x0, y0, x1, y1 } = gridBounds(grid);
  const nx = Math.max(1, Math.round((x1 - x0) / RENDER.terrain.chunk)), ny = Math.max(1, Math.round((y1 - y0) / RENDER.terrain.chunk));
  return { x0, y0, nx, ny, w: (x1 - x0) / nx, h: (y1 - y0) / ny };
}
