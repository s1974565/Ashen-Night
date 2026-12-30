// How many machines of the player's side the field takes, in three kinds that take no room from each other: squads that the player calls (ALLY_AI.called of them), those that something counts already as it sends
// them (crews, those the last night begins with, the squads on the push in the breakthrough), and all others together (ALLY_AI.maxAlive, × the player's setting of the numbers).
import { ALLY_AI } from '../../config/index.js';
import { scaled, scaledForce } from '../../core/heads.js';

/** How many machines a squad {type: n} is. */
export const strengthOf = (force) => Object.values(force).reduce((sum, n) => sum + n, 0);
/** A `squad` {force: {type: n}, ..} as it comes at the player's setting of the numbers. */
export const squadNow = (world, squad) => ({ ...squad, force: scaledForce(squad.force, world.swarm) });
/** The squad that the player calls, at that setting: {type: n}. */
export const calledForce = ({ arsenal: { squad: { force } }, squadBonus, swarm }) => scaledForce({ ...force, trooper: force.trooper + squadBonus }, swarm);
const stillUp = (world, b) => (b.pods ? b.pods.reduce((n, p) => n + (p.landed ? 0 : p.crew.length), 0) : strengthOf(b.brings?.force ?? calledForce(world)));
/** Machines of the squads that `fits` (of their beacon) takes and that have not come down yet. */
export const onTheWay = (world, fits) => world.beacons.reduce((n, b) => n + (b.id === 'squad' && fits(b) ? stillUp(world, b) : 0), 0);

/** Do as many of the squads the player called stand, or come down, as may? With one machine less a whole squad can be called, and then there are more for a while. */
export const squadsFull = (world) => world.allies.reduce((n, a) => n + (a.called && !a.dead), 0) + onTheWay(world, (b) => !b.brings) >= ALLY_AI.called * strengthOf(calledForce(world));

/** Is there room for one more machine? The opts of spawnAlly. woken: of the stopped machines the player wakes, which find a little more (ALLY_AI.spare). */
export function hasRoom(world, { called, crew, returned, woken }) {
  if (called || crew || returned || world.breach) return true;
  return world.allies.reduce((n, a) => n + !(a.dead || a.called || a.crew || a.returned), 0) < scaled(ALLY_AI.maxAlive + (woken ? ALLY_AI.spare : 0), world.swarm);
}
