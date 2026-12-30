import type { Context, Placement } from './types.ts';
// The pillars that hold up the swarm's roof over the pit (BREACH.roof): grown of rock and flesh, some two together, some round a mast of the old mine. On the map each is only the stump that outlasts
// the roof, broken off at a height of its own; what joins it to the ceiling belongs to the roof (render/roof/vault.ts) and comes down with it. They stand off the ways to the gates, and what is large walks through them.
import { OBSTACLE_SIZE, PIT } from '../../config/world/worldgen.ts';
import { roofSections, strays } from '../../core/world/roof.ts';
import { MASK } from './context.ts';
import { OFF_ROAD, commitObstacle, canPlace, makeObstacle } from './place.ts';

const PILLARS = PIT.pillars, SIZE = OBSTACLE_SIZE.pillar, BESIDE = { forbid: MASK.WATER | MASK.ROAD, outside: true, gap: 0 };

/** One at (x, y), and maybe another that leans on it. */
function grow(context: Context, positionX: number, positionY: number, opts?: Placement) {
  const { rng } = context, group = context.groupSeq++;
  const stump = (px: number, py: number, radius: number) => makeObstacle(
    context, 'pillar',
    { x: px, y: py, r: radius, height: rng.range(...SIZE.h) * (rng.chance(PILLARS.low) ? 0.5 : 1), group, style: rng.chance(PILLARS.steel) ? 'steel' : 'grown' }
  );
  const first = stump(positionX, positionY, rng.range(...SIZE.r));
  if (!canPlace(context, first, opts)) return false;
  commitObstacle(context, first);
  if (!rng.chance(PILLARS.twin)) return true;
  const angle = rng.next() * Math.PI * 2, radius = first.r! * rng.range(0.55, 0.85), distance = (first.r! + radius) * 0.92, second = stump(
    positionX + Math.cos(angle) * distance, positionY + Math.sin(angle) * distance, radius
  );
  if (canPlace(context, second, opts)) commitObstacle(context, second);
  return true;
}

/** Under every section of the roof: a few in the field, nowhere in a row, and more to either side of it. */
export function placePillars(context: Context) {
  const { stronghold } = context.recipe.special!, { rng, w: width } = context, placed: number[][] = [];
  if (!stronghold?.roof) return;
  for (const { from, to } of roofSections) {
    const low = Math.max(to, 0) + PILLARS.lip, high = from - PILLARS.lip;
    for (let left = rng.int(...PILLARS.field), tries = 0; left > 0 && tries < 80; tries++) {
      const positionX = rng.range(PILLARS.edge, width - PILLARS.edge), positionY = rng.range(low, high) + strays(positionX);
      if (placed.some(([px, py]) => Math.hypot(px - positionX, py - positionY) < PILLARS.apart) || !grow(context, positionX, positionY, OFF_ROAD)) continue;
      placed.push([positionX, positionY]);
      left--;
    }
    for (const side of [-1, 1]) for (let positionY = high - rng.range(0, 160); positionY > low; positionY -= rng.range(...PILLARS.every)) grow(
      context, width / 2 + side * (width / 2 + rng.range(...PILLARS.out)), positionY, BESIDE
    );
  }
}
