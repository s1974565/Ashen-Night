// The line of battle that every moving group stands in, the player's followers as much as a company on the push: wide and shallow, so
// that all of it has the enemy in reach. Places fill from the middle outward, all ranks of a file before the next file, whoever holds
// them (ALLY_AI.ranks). Each machine's place is its post; in a fight it steps out from there to get into reach (brain.ts).
import { ALLY_AI } from '../../config/index.ts';
import { lineOfSight, overlapsObstacle } from '../terrain.ts';
import type { Ally, World } from '../types.ts';
import type { Point } from '../../core/math.ts';

const RANKS = ALLY_AI.ranks;

/** The lowest place of its role that no other machine of the group holds: a loss leaves a gap that the next one fills. */
export function freeSlot(allies: Ally[], group: number, role: string, self: Ally | null = null) {
  const taken = new Set<number>();
  for (const ally of allies) if (ally !== self && !ally.dead && ally.ai.group === group && ally.ai.role === role) taken.add(ally.ai.slot);
  let slot = 0;
  while (taken.has(slot)) slot++;
  return slot;
}

/**
 * Work out the post of the machine in the line whose middle is `mid` {x, y, hx, hy (the way it faces)}, with its places `rows` (of
 * ALLY_AI.ranks). Out of a fight the files stand closer (`calm`). Where something stands there, or between there and the middle, the
 * place moves in toward the middle, so a line files through a gate or a street and opens again behind it.
 */
export function takePlace(
  world: World, ally: Ally, mid: Point & { hx: number; hy: number },
  rows: Record<string, { deep: number; wide: number; gap: number; rank: number; ahead: number; open?: number }>,
  calm: boolean, dt: number
) {
  const { ai } = ally, { deep, wide, gap, rank, ahead, open = 0 } = rows[ai.role];
  const block = deep * wide, slot = ai.slot % block, file = Math.floor(slot / deep), row = (slot % deep) + deep * Math.floor(ai.slot / block);
  const out = open + (Math.floor(file / 2) + 0.5 + (row % 2) / 2) * gap; // odd ranks look through the gaps of those before them
  const lateral = (file % 2 ? 1 : -1) * out * (calm ? RANKS.calm : 1) + ai.offLat, depth = ahead - row * rank + ai.offDep;
  fitPost(world, ally, mid, depth, lateral, dt);
}

/** Close in around obstacles, keeping a carrier's hull clear even in the narrowest file. */
export function fitPost(
  world: World, ally: Ally, mid: Point & { hx: number; hy: number },
  depth: number, lateral: number, dt: number, clearance = 0
) {
  const { ai } = ally, { hx, hy } = mid;
  const stand = (share: number) => {
    if (clearance) share = Math.max(share, clearance / Math.abs(lateral));
    ai.postX = mid.x + hx * depth - hy * lateral * share;
    ai.postY = mid.y + hy * depth + hx * lateral * share;
  };
  if ((ai.fitT -= dt) > 0) { stand(ai.fit); return; }
  ai.fitT = RANKS.look;
  for (ai.fit of RANKS.fits) {
    stand(ai.fit);
    if (!overlapsObstacle(world.map, ai.postX, ai.postY, ally.radius) && lineOfSight(world.map, mid.x, mid.y, ai.postX, ai.postY)) return;
  }
}
