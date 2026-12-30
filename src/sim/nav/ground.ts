import type { World } from '../types.ts';
import type { Cells } from './types.ts';
// The ground as the flow field sees it: which cells are blocked (obstacles inflated), what a step on each costs, and which
// neighbours one can walk to.
import { NAV, SLICE } from '../../config/index.ts';
import { rasterize, rasterizeRegion, changesSince, navCostAt } from '../terrain.ts';

// neighbours in angular order (E, SE, S, SW, W, NW, N, NE): odd entries are diagonals, d +- 1 are the adjacent angles
export const DX = [1, 1, 0, -1, -1, -1, 0, 1];
export const DY = [0, 1, 1, 1, 0, -1, -1, -1];
export const STEP = DX.map((positionX, index) => Math.hypot(positionX, DY[index]));
const KNOWN = 1 << 8; // bit of a filled links entry
const skip = () => {};

/** Which neighbours of a cell one can walk to: exits(k), and offset: what a step adds to the index of a cell; forget: the ground is another. */
export function createLinks({ cols, rows, blocked }: Cells) {
  const links = new Uint16Array(cols * rows), offset = DX.map((positionX, index) => DY[index] * cols + positionX); // links: exits() by cell (0: not asked yet)

  /** Neighbours of cell k one can walk to, a bit per direction: free, and for diagonals both orthogonal cells free too. */
  function exits(cellIndex: number) {
    if (links[cellIndex]) return links[cellIndex];
    const column = cellIndex % cols, row = (cellIndex - column) / cols;
    const free = (nc: number, nr: number) => nc >= 0 && nr >= 0 && nc < cols && nr < rows && !blocked[nr * cols + nc];
    let bits = KNOWN;
    for (let direction = 0; direction < 8; direction++) {
      const nc = column + DX[direction], nr = row + DY[direction];
      if (free(nc, nr) && (!(direction & 1) || (free(nc, row) && free(column, nr)))) bits |= 1 << direction;
    }
    return (links[cellIndex] = bits);
  }

  return { offset, exits, forget: (start = 0, end = links.length) => links.fill(0, start, end) };
}

/** Step generator: the cells of world.map. */
export function* buildGround(world: World) {
  const { map } = world;
  const cell = NAV.cell;
  const { grid: blocked, cols, rows } = rasterize(map, cell, NAV.inflate);
  const count = cols * rows;
  const cost = new Float32Array(count);
  const { offset, exits, forget } = createLinks({ cols, rows, blocked });
  yield;
  for (let cellIndex = 0; cellIndex < count; cellIndex++) {
    if (cellIndex % SLICE.navCells === 0) yield;
    cost[cellIndex] = navCostAt(map, (cellIndex % cols + 0.5) * cell, (Math.floor(cellIndex / cols) + 0.5) * cell);
  }
  let seenRev = map.rev ?? 0, seenIndex = map.index, cursor = changesSince(map, 0, skip);
  const pad = NAV.inflate + cell;

  /** Have obstacles been destroyed since the last refresh? */
  const isStale = () => (world.map.rev ?? 0) !== seenRev || world.map.index !== seenIndex;

  /** Patch the blocked grid after destruction: only around removed footprints, or in full if the map was re-indexed. */
  function refresh() {
    const { map } = world;
    if (map.index !== seenIndex) {
      rasterize(map, cell, NAV.inflate, blocked);
      forget();
      seenIndex = map.index;
      cursor = changesSince(map, 0, skip);
    } else {
      cursor = changesSince(map, cursor, (x0, y0, x1, y1) => {
        const left = x0 - pad, top = y0 - pad, right = x1 + pad, bottom = y1 + pad;
        rasterizeRegion(map, cell, NAV.inflate, blocked, left, top, right, bottom);
        // An exit depends only on the eight neighbours. Keep the cached links beyond that extra ring.
        const first = Math.max(0, Math.floor(left / cell) - 1), end = Math.min(cols, Math.floor(right / cell) + 2);
        const last = Math.min(rows - 1, Math.floor(bottom / cell) + 1);
        if (first < end) for (let row = Math.max(0, Math.floor(top / cell) - 1); row <= last; row++) forget(row * cols + first, row * cols + end);
      });
    }
    seenRev = map.rev ?? 0;
  }

  return { cell, cols, rows, n: count, blocked, cost, offset, exits, isStale, refresh };
}
