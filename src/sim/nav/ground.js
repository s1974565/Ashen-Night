// The ground as the flow field sees it: which cells are blocked (obstacles inflated), what a step on each costs, and which
// neighbours one can walk to.
import { NAV, SLICE } from '../../config/index.js';
import { rasterize, rasterizeRegion, changesSince, navCostAt } from '../terrain.js';

// neighbours in angular order (E, SE, S, SW, W, NW, N, NE): odd entries are diagonals, d +- 1 are the adjacent angles
export const DX = [1, 1, 0, -1, -1, -1, 0, 1];
export const DY = [0, 1, 1, 1, 0, -1, -1, -1];
export const STEP = DX.map((x, d) => Math.hypot(x, DY[d]));
const KNOWN = 1 << 8; // bit of a filled links entry
const skip = () => {};

/** Which neighbours of a cell one can walk to: exits(k), and offset: what a step adds to the index of a cell; forget: the ground is another. */
export function createLinks({ cols, rows, blocked }) {
  const links = new Uint16Array(cols * rows), offset = DX.map((x, d) => DY[d] * cols + x); // links: exits() by cell (0: not asked yet)

  /** Neighbours of cell k one can walk to, a bit per direction: free, and for diagonals both orthogonal cells free too. */
  function exits(k) {
    if (links[k]) return links[k];
    const c = k % cols, r = (k - c) / cols;
    const free = (nc, nr) => nc >= 0 && nr >= 0 && nc < cols && nr < rows && !blocked[nr * cols + nc];
    let bits = KNOWN;
    for (let d = 0; d < 8; d++) {
      const nc = c + DX[d], nr = r + DY[d];
      if (free(nc, nr) && (!(d & 1) || (free(nc, r) && free(c, nr)))) bits |= 1 << d;
    }
    return (links[k] = bits);
  }

  return { offset, exits, forget: () => links.fill(0) };
}

/** Step generator: the cells of world.map. */
export function* buildGround(world) {
  const { map } = world;
  const cell = NAV.cell;
  const { grid: blocked, cols, rows } = rasterize(map, cell, NAV.inflate);
  const n = cols * rows;
  const cost = new Float32Array(n);
  const { offset, exits, forget } = createLinks({ cols, rows, blocked });
  yield;
  for (let k = 0; k < n; k++) {
    if (k % SLICE.navCells === 0) yield;
    cost[k] = navCostAt(map, (k % cols + 0.5) * cell, (Math.floor(k / cols) + 0.5) * cell);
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
      seenIndex = map.index;
      cursor = changesSince(map, 0, skip);
    } else {
      cursor = changesSince(map, cursor, (x0, y0, x1, y1) => {
        rasterizeRegion(map, cell, NAV.inflate, blocked, x0 - pad, y0 - pad, x1 + pad, y1 + pad);
      });
    }
    forget();
    seenRev = map.rev ?? 0;
  }

  return { cell, cols, rows, n, blocked, cost, offset, exits, isStale, refresh };
}
