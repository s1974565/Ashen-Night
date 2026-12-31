// How many machines of the player's side the field takes, in three kinds that take no room from each other: squads that the player calls (ALLY_AI.called of them), those that something counts already as it sends
// them (crews, convoy escorts, those the last night begins with, the squads on the push in the breakthrough), and all others together (ALLY_AI.maxAlive, × the player's setting of the numbers).
import { ALLY_AI } from '../../config/index.ts';
import { scaled, scaledForce } from '../../core/battle/heads.ts';
import type { Mix, AllyOptions, Beacon, World } from '../types.ts';

/** How many machines a squad {type: n} is. */
export const strengthOf = (force: Mix) => Object.values(force).reduce((sum, count) => sum + count, 0);
/** A `squad` {force: {type: n}, ..} as it comes at the player's setting of the numbers. */
export const squadNow = <Spec extends { force: Mix; mode?: string; pods?: number }>(world: World, squad: Spec) => ({ ...squad, force: scaledForce(squad.force, world.swarm) });
/** The squad that the player calls, at that setting: {type: n}. */
export const calledForce = ({ arsenal, squadBonus, swarm }: World) => {
  const squad = arsenal.squad;
  if (!squad.force) throw new Error('The squad call needs a force');
  return scaledForce({ ...squad.force, trooper: squad.force.trooper + squadBonus }, swarm);
};
const stillUp = (world: World, beacon: Beacon) => (beacon.pods ? beacon.pods.reduce(
  (count, pod) => count + (pod.landed || !pod.crew ? 0 : pod.crew.length), 0
) : strengthOf(beacon.brings?.force ?? calledForce(world)));
/** Machines of the squads that `fits` (of their beacon) takes and that have not come down yet. */
export const onTheWay = (world: World, fits: (beacon: Beacon) => boolean) => world.beacons.reduce((count, beacon) => count + (beacon.id === 'squad' && fits(beacon) ? stillUp(world, beacon) : 0), 0);

/** Do as many of the squads the player called stand, or come down, as may? With one machine less a whole squad can be called, and then there are more for a while. */
export const squadsFull = (world: World) => world.allies.reduce(
  (count, ally) => count + Number(ally.called && !ally.dead), 0
) + onTheWay(world, (beacon) => !beacon.brings) >= ALLY_AI.called * strengthOf(calledForce(world));

/** A convoy has its own fixed roster even at the lowest population setting. */
const countedApart = ({ called, crew, returned, mode }: AllyOptions) => called || crew || returned || mode === 'escort';

/** Is there room for one more machine? Machines the player wakes have a little more room (ALLY_AI.spare). */
export function hasRoom(world: World, opts: AllyOptions) {
  if (world.breach || countedApart(opts)) return true;
  const { woken } = opts;
  const limit = scaled(ALLY_AI.maxAlive + (woken ? ALLY_AI.spare : 0), world.swarm);
  const alive = world.allies.reduce((count, ally) => count + Number(!ally.dead && !countedApart(ally)), 0);
  return alive < limit;
}
