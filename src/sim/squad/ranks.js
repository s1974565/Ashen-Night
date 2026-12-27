// The line of battle that every moving group stands in, the player's followers as much as a company on the push: wide and shallow, so
// that all of it has the enemy in reach. Places fill from the middle outward, all ranks of a file before the next file, whoever holds
// them (ALLY_AI.ranks). Each machine's place is its post; in a fight it steps out from there to get into reach (brain.js).
import { ALLY_AI } from '../../config/index.js';
import { lineOfSight, overlapsObstacle } from '../terrain.js';

const R = ALLY_AI.ranks;

/** The lowest place of its role that no other machine of the group holds: a loss leaves a gap that the next one fills. */
export function freeSlot(allies, group, role, self = null) {
  const taken = new Set();
  for (const a of allies) if (a !== self && !a.dead && a.ai.group === group && a.ai.role === role) taken.add(a.ai.slot);
  let slot = 0;
  while (taken.has(slot)) slot++;
  return slot;
}

/**
 * Work out the post of machine a in the line whose middle is `mid` {x, y, hx, hy (the way it faces)}, with its places `rows` (of
 * ALLY_AI.ranks). Out of a fight the files stand closer (`calm`). Where something stands there, or between there and the middle, the
 * place moves in toward the middle, so a line files through a gate or a street and opens again behind it.
 */
export function takePlace(world, a, mid, rows, calm, dt) {
  const { ai } = a, { deep, wide, gap, rank, ahead, open = 0 } = rows[ai.role], { hx, hy } = mid;
  const block = deep * wide, k = ai.slot % block, file = Math.floor(k / deep), row = (k % deep) + deep * Math.floor(ai.slot / block);
  const out = open + (Math.floor(file / 2) + 0.5 + (row % 2) / 2) * gap; // odd ranks look through the gaps of those before them
  const lat = (file % 2 ? 1 : -1) * out * (calm ? R.calm : 1) + ai.offLat, dep = ahead - row * rank + ai.offDep;
  const stand = (share) => {
    ai.postX = mid.x + hx * dep - hy * lat * share;
    ai.postY = mid.y + hy * dep + hx * lat * share;
  };
  if ((ai.fitT -= dt) > 0) { stand(ai.fit); return; }
  ai.fitT = R.look;
  for (ai.fit of R.fits) {
    stand(ai.fit);
    if (!overlapsObstacle(world.map, ai.postX, ai.postY, a.radius) && lineOfSight(world.map, mid.x, mid.y, ai.postX, ai.postY)) return;
  }
}
