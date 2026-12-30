// The walls a line of fire has to get over. Most of what is built stops rounds wherever they meet it (collision.js: shotBlocked, lineOfSight); the walls, housings and gate towers of a fortress let
// them pass, for people shoot from on top of them, and what fires from beside or behind one has to look over it by itself. A gun that stands fast keeps the list of those around it.
import { dist2 } from '../../core/math.js';
import { shapeDist } from '../../core/geom.js';

/** So far around it a gun up on a wall stands on one and the same wall. */
const OWN = 300;
const topOf = (o) => o.base + o.height;

/** The walls within r of a gun at (x, y) that rounds would fly through, but for what it stands on or in. on: height of its feet if it stands on the brow of a wall, whose edge it looks over (sentries.js), or null. */
export function wallsAround(map, x, y, r, on = null) {
  return map.obstacles.filter((o) => o.kind === 'wall' && !o.blocksShots && dist2(o.x, o.y, x, y) < (r + o.hw) ** 2 && shapeDist(o.x, o.y, Math.cos(o.rot), Math.sin(o.rot), o.hw, o.hh, 0, x, y) > 0
    && !(on !== null && topOf(o) <= on + 1 && dist2(o.x, o.y, x, y) < OWN * OWN));
}

/** Does one of `walls` that still stands rise into the straight line from (x0, y0) at height z0 to (x1, y1) at height z1? */
export function wallBetween(walls, x0, y0, z0, x1, y1, z1) {
  return walls.some((o) => {
    if (o.dead || topOf(o) < Math.min(z0, z1)) return false;
    const c = Math.cos(o.rot), s = Math.sin(o.rot), at = [(x0 - o.x) * c + (y0 - o.y) * s, (y0 - o.y) * c - (x0 - o.x) * s], way = [(x1 - x0) * c + (y1 - y0) * s, (y1 - y0) * c - (x1 - x0) * s];
    let from = 0, to = 1;
    for (const [i, half] of [o.hw, o.hh].entries()) {
      const d = Math.abs(way[i]) < 1e-9 ? 1e-9 : way[i], a = (-half - at[i]) / d, b = (half - at[i]) / d;
      from = Math.max(from, Math.min(a, b));
      to = Math.min(to, Math.max(a, b));
    }
    return from < to && Math.min(z0 + (z1 - z0) * from, z0 + (z1 - z0) * to) < topOf(o);
  });
}
