import type { GameMap } from '../terrain.ts';
import type { Context, Settlement } from './types.ts';
// Supply caches tucked against buildings in settlements (behind houses, in yards and compounds), then checked against the
// finished nav grid: a cache in a blocked or sealed cell moves to the nearest reachable cell, or is dropped.
import { CACHES, WORLDGEN } from '../../config/world/worldgen.ts';
import { NAV, MAP_RULES } from '../../config/world/maps.ts';
import { TAU } from '../../core/math.ts';
import { objDist } from '../../core/geom.ts';
import { MASK, maskAt, inArena, perArea } from './context.ts';
import { occNear } from './occupancy.ts';
import { reachable } from '../terrain.ts';
import { onRock } from './valley.ts';

/** Distance from (x, y) to the nearest placed obstacle within `r` (Infinity if none). */
function nearestObstacle(context: Context, positionX: number, positionY: number, radius: number) {
  let best = Infinity;
  occNear(context.occ, { shape: 'circle', x: positionX, y: positionY, r: radius }, 0, (scenery) => { best = Math.min(best, objDist(scenery, positionX, positionY)); });
  return best;
}

/** An embedded district draws from the same citywide supply as the surrounding blocks. */
function cachesOf(context: Context, site: Settlement) {
  const count = CACHES.perSite[site.type as keyof typeof CACHES.perSite] ?? 1;
  if (!site.metro) return count;
  return perArea(context, count) - (site.inner ? context.caches.length : 0);
}

/** Hide caches in every settlement (ctx.caches), unless the recipe says that it `hidesNothing`. */
export function* hideCaches(context: Context) {
  const rng = context.rng, [px, py] = context.anchors.player;
  if (context.recipe.hidesNothing) return;
  let id = 0;
  for (const settlement of context.sites) {
    yield;
    for (let slot = 0, count = cachesOf(context, settlement), step = 0; slot < count && step < CACHES.tries * count; step++) {
      const angle = rng.next() * TAU, distance = Math.sqrt(rng.next()) * settlement.r * 0.9, positionX = settlement.x + Math.cos(angle) * distance, positionY = settlement.y + Math.sin(angle) * distance;
      if (!inArena(context, positionX, positionY, 80) || maskAt(context, positionX, positionY) & (MASK.WATER | MASK.ROAD)) continue;
      if (Math.hypot(positionX - px, positionY - py) < MAP_RULES.startClear || onRock(context, positionX, positionY)) continue;
      const near = nearestObstacle(context, positionX, positionY, 140);
      if (near < CACHES.clear || near > CACHES.tuck) continue;
      if (context.caches.some((cache) => Math.hypot(cache.x - positionX, cache.y - positionY) < CACHES.spacing)) continue;
      context.caches.push({ id: id++, kind: rng.weighted(CACHES.kinds), x: Math.round(positionX), y: Math.round(positionY), taken: false });
      slot++;
    }
  }
}

/** Move caches off blocked or sealed nav cells (or drop them); returns the number moved or dropped. */
export function settleCaches(map: GameMap) {
  const { mark, cols, rows } = reachable(map), cell = NAV.cell, reach = Math.ceil(WORLDGEN.cacheReach / cell);
  let fixed = 0;
  map.caches = map.caches.filter((cache) => {
    const c0 = Math.floor(cache.x / cell), r0 = Math.floor(cache.y / cell);
    if (c0 >= 0 && r0 >= 0 && c0 < cols && r0 < rows && mark[r0 * cols + c0]) return true;
    fixed++;
    for (let direction = 1; direction <= reach; direction++) {
      for (let dr = -direction; dr <= direction; dr++) {
        for (let dc = -direction; dc <= direction; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== direction) continue;
          const cc = c0 + dc, rr = r0 + dr;
          if (cc < 0 || rr < 0 || cc >= cols || rr >= rows || !mark[rr * cols + cc]) continue;
          cache.x = (cc + 0.5) * cell; cache.y = (rr + 0.5) * cell;
          return true;
        }
      }
    }
    return false;
  });
  return fixed;
}
