// The pillars that hold up the swarm's roof over the pit (BREACH.roof): grown of rock and flesh, some two together, some round a mast of the old mine. On the map each is only the stump that outlasts
// the roof, broken off at a height of its own; what joins it to the ceiling belongs to the roof (render/roof/vault.js) and comes down with it. They stand off the ways to the gates, and what is large walks through them.
import { OBSTACLE_SIZE, PIT } from '../../config/worldgen.js';
import { roofSections, strays } from '../../core/roof.js';
import { M } from './context.js';
import { OFF_ROAD, commitObstacle, canPlace, makeObstacle } from './place.js';

const P = PIT.pillars, SIZE = OBSTACLE_SIZE.pillar, BESIDE = { forbid: M.WATER | M.ROAD, outside: true, gap: 0 };

/** One at (x, y), and maybe another that leans on it. */
function grow(ctx, x, y, opts) {
  const { rng } = ctx, group = ctx.groupSeq++;
  const stump = (px, py, r) => makeObstacle(ctx, 'pillar', { x: px, y: py, r, height: rng.range(...SIZE.h) * (rng.chance(P.low) ? 0.5 : 1), group, style: rng.chance(P.steel) ? 'steel' : 'grown' });
  const first = stump(x, y, rng.range(...SIZE.r));
  if (!canPlace(ctx, first, opts)) return false;
  commitObstacle(ctx, first);
  if (!rng.chance(P.twin)) return true;
  const a = rng.next() * Math.PI * 2, r = first.r * rng.range(0.55, 0.85), d = (first.r + r) * 0.92, second = stump(x + Math.cos(a) * d, y + Math.sin(a) * d, r);
  if (canPlace(ctx, second, opts)) commitObstacle(ctx, second);
  return true;
}

/** Under every section of the roof: a few in the field, nowhere in a row, and more to either side of it. */
export function placePillars(ctx) {
  const { stronghold } = ctx.recipe.special, { rng, w } = ctx, placed = [];
  if (!stronghold?.roof) return;
  for (const { from, to } of roofSections) {
    const low = Math.max(to, 0) + P.lip, high = from - P.lip;
    for (let left = rng.int(...P.field), tries = 0; left > 0 && tries < 80; tries++) {
      const x = rng.range(P.edge, w - P.edge), y = rng.range(low, high) + strays(x);
      if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < P.apart) || !grow(ctx, x, y, OFF_ROAD)) continue;
      placed.push([x, y]);
      left--;
    }
    for (const side of [-1, 1]) for (let y = high - rng.range(0, 160); y > low; y -= rng.range(...P.every)) grow(ctx, w / 2 + side * (w / 2 + rng.range(...P.out)), y, BESIDE);
  }
}
