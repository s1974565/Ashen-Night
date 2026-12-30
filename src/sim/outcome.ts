import type { World } from './types.ts';
// Whether a night can still be lost. Once it is won (world.after, director/lift.ts) nothing takes that back any more.

import { GAME } from '../config/index.ts';

/**
 * The night is lost with `what`, the pilot or the place that was to be held, unless it has been won already; true if it is. What comes after it changes nothing about
 * that. With a place the battle goes on around the player for a while (stepWorld).
 */
export function loseNight(world: World, what: string) {
  if (world.after || world.status !== 'running') return false;
  Object.assign(world, { status: 'lost', lost: what, ending: GAME.aftermath[what as keyof typeof GAME.aftermath] ?? 0 });
  return true;
}

/** From dawn on nothing is lost any more, but on a night on which the swarm still presses on; and never once the night is won. */
export const isSafe = ({ dawn, mission, after }: World) => !!after || (!!dawn && !mission.presses);
