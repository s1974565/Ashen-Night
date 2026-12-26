// The horde: a whole side of the horizon fills with machines, in many ranks, and marches in at once; then come smaller waves, one
// after another. It is the last thing a night sends before dawn (director/dawn.js), and what free play sends every few pushes.
// While it is on (world.horde) nothing else sets off.
import { HORDE, HORDE_WAVE } from '../../config/index.js';
import { quicken } from '../calls.js';
import { startAssault } from './assault.js';

/**
 * When dawn breaks: at a set time, or so long after the night's objective is met (world.metAt) that its last horde has come; later by
 * what held that up (world.held).
 */
export const dawnAt = (world) => world.held + (world.mission.duration || (world.metAt ?? Infinity) + HORDE.rest + HORDE.lead);

/**
 * Announce it: the ship makes every strike ready, for this is what they are for.
 * world.horde: {wave (1 is the mass), of, t (s to the next wave), count, mix} while it is on.
 */
export function callHorde(world, { count, mix }) {
  world.horde = { wave: 1, of: 1 + HORDE.waves.length, t: HORDE.warn + HORDE.every - HORDE_WAVE.warn, count, mix };
  quicken(world, 1);
  startAssault(world, count * HORDE.mass, mix, HORDE);
}

/** Is the last wave of it out? */
export const isSpent = (world) => world.horde.wave === world.horde.of && !world.assault;

export function updateHorde(world, dt) {
  const h = world.horde;
  if (!h || h.wave === h.of) return;
  h.t -= dt;
  if (h.t > 0) return;
  h.t += HORDE.every;
  quicken(world, HORDE.refresh);
  startAssault(world, h.count * HORDE.waves[h.wave - 1], h.mix, HORDE_WAVE);
  h.wave++;
}
