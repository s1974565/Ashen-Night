// Battles without a player to worry about: a mech that cannot die, stepped for a while or until something happens.
import { stepWorld, emptyInput } from '../../src/sim/world.js';
import { GAME } from '../../src/config/index.js';

export const dt = GAME.fixedDt;

/**
 * Step `world` for `seconds` (or until see() returns true) with a player that cannot die; every event goes to see(ev, world).
 * Returns the seconds that passed.
 */
export function watch(world, seconds, see = () => {}, input = emptyInput()) {
  const start = world.time;
  let stop = false;
  while (!stop && world.time - start < seconds && world.status === 'running') {
    world.player.hp = world.player.maxHp;
    stepWorld(world, input, dt);
    for (const ev of world.events.drain()) stop = see(ev, world) === true || stop;
  }
  return world.time - start;
}
