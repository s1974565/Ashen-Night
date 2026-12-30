// The squads the two new ships drop beside the player as they get there (ARMADA.squads).
import { ARMADA } from '../../config/index.js';
import { strikeAt } from '../../core/arsenal.js';
import { launchStrike } from '../calls.js';
import { squadNow, strengthOf } from '../squad/room.js';

const { ships: SHIPS, squads: Q } = ARMADA, SQUAD = strikeAt('squad', Q.level);

/** One after the other, from one ship and from the other in turn. */
export function dropGuards(world, dt) {
  const { fleet } = world;
  if (!fleet?.firing || fleet.squads >= SHIPS * Q.each || (fleet.squadT -= dt) > 0) return;
  const n = fleet.squads++, [east, north] = Q.at[n % Q.at.length], { x, y } = world.player, { force } = squadNow(world, SQUAD);
  fleet.squadT = Q.every;
  if (!n) world.events.emit('allyDrop', { x, y, n: SHIPS * Q.each * strengthOf(force) });
  launchStrike(world, 'squad', x + east, y - north, 0, -1, { force, pods: SQUAD.pods, mode: 'follow', returned: true, guard: true, ship: (n % SHIPS) + 1 });
}
