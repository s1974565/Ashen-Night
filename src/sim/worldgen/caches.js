// Supply caches tucked against buildings in settlements (behind houses, in yards and compounds), then checked against the
// finished nav grid: a cache in a blocked or sealed cell moves to the nearest reachable cell, or is dropped.
import { CACHES, WORLDGEN } from '../../config/worldgen.js';
import { NAV, MAP_RULES } from '../../config/maps.js';
import { TAU } from '../../core/math.js';
import { objDist } from '../../core/geom.js';
import { M, maskAt, inArena, perArea } from './context.js';
import { occNear } from './occupancy.js';
import { reachable } from '../terrain.js';
import { onRock } from './valley.js';

/** Distance from (x, y) to the nearest placed obstacle within `r` (Infinity if none). */
function nearestObstacle(ctx, x, y, r) {
  let best = Infinity;
  occNear(ctx.occ, { shape: 'circle', x, y, r }, 0, (p) => { best = Math.min(best, objDist(p, x, y)); });
  return best;
}

/** How many caches a settlement hides (a city that fills the arena: by its area). */
function cachesOf(ctx, site) {
  const n = CACHES.perSite[site.type] ?? 1;
  return site.metro ? perArea(ctx, n) : n;
}

/** Hide caches in every settlement (ctx.caches), unless the recipe says that it `hidesNothing`. */
export function* hideCaches(ctx) {
  const rng = ctx.rng, C = CACHES, [px, py] = ctx.anchors.player;
  if (ctx.recipe.hidesNothing) return;
  let id = 0;
  for (const s of ctx.sites) {
    yield;
    for (let k = 0, n = cachesOf(ctx, s), t = 0; k < n && t < C.tries * n; t++) {
      const a = rng.next() * TAU, d = Math.sqrt(rng.next()) * s.r * 0.9, x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
      if (!inArena(ctx, x, y, 80) || maskAt(ctx, x, y) & (M.WATER | M.ROAD)) continue;
      if (Math.hypot(x - px, y - py) < MAP_RULES.startClear || onRock(ctx, x, y)) continue;
      const near = nearestObstacle(ctx, x, y, 140);
      if (near < C.clear || near > C.tuck) continue;
      if (ctx.caches.some((c) => Math.hypot(c.x - x, c.y - y) < C.spacing)) continue;
      ctx.caches.push({ id: id++, kind: rng.weighted(C.kinds), x: Math.round(x), y: Math.round(y), taken: false });
      k++;
    }
  }
}

/** Move caches off blocked or sealed nav cells (or drop them); returns the number moved or dropped. */
export function settleCaches(map) {
  const { mark, cols, rows } = reachable(map), cell = NAV.cell, reach = Math.ceil(WORLDGEN.cacheReach / cell);
  let fixed = 0;
  map.caches = map.caches.filter((c) => {
    const c0 = Math.floor(c.x / cell), r0 = Math.floor(c.y / cell);
    if (c0 >= 0 && r0 >= 0 && c0 < cols && r0 < rows && mark[r0 * cols + c0]) return true;
    fixed++;
    for (let d = 1; d <= reach; d++) {
      for (let dr = -d; dr <= d; dr++) {
        for (let dc = -d; dc <= d; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== d) continue;
          const cc = c0 + dc, rr = r0 + dr;
          if (cc < 0 || rr < 0 || cc >= cols || rr >= rows || !mark[rr * cols + cc]) continue;
          c.x = (cc + 0.5) * cell; c.y = (rr + 0.5) * cell;
          return true;
        }
      }
    }
    return false;
  });
  return fixed;
}
