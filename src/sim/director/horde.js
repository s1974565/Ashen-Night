// The horde: the ground gives way at two places side by side (DIFFICULTY.mouths), a thousand climb out at each and march in as one body, and as many as die come after them, out of the next
// pair of places, until all of it is spent. It is the last thing a night sends before dawn (director/dawn.js), and what free play sends every few pushes. While it is on (world.horde)
// nothing else sets off.
import { HORDE } from '../../config/index.js';
import { dist2 } from '../../core/math.js';
import { quicken } from '../calls.js';
import { crowdSpot, roomToward } from '../spawn.js';
import { emitAssault, startAssault } from './assault.js';

/** How long before dawn the last horde of this night is announced, s; 0 where none comes. */
export const leadOf = ({ mission: { horde } }) => (horde ? horde.lead ?? HORDE.lead : 0);

/**
 * When dawn breaks: at a set time, or so long after the night's objective is met (world.metAt) that its last horde has come; later by
 * what held that up (world.held).
 */
export const dawnAt = (world) => world.held + (world.mission.duration || (world.metAt ?? Infinity) + HORDE.rest + leadOf(world));

/** How far the night has come, s: what it plans by the clock waits while its dawn is held up. */
export const nightTime = (world) => world.time - world.held;

/** Where wave `turn` of it climbs out, [[x, y]..]: the nearest of the places the mission fixes, the others by turns, or side by side on the front, as far off as the arena goes. */
function sitesOf(world, a, turn) {
  const { heads, player: p, diff: { mouths } } = world, { ahead, apart, headSpread } = HORDE;
  if (heads) {
    const near = [...heads].sort((s, t) => dist2(s[0], s[1], p.x, p.y) - dist2(t[0], t[1], p.x, p.y)), most = Math.min(mouths, near.length);
    return Array.from({ length: most }, (_, i) => near[(turn + i) % near.length]);
  }
  const b = a + (turn % 2 ? (turn % 4 === 1 ? 1 : -1) * HORDE.turn : 0);
  return Array.from({ length: mouths }, (_, i) => {
    const c = b + (i - (mouths - 1) / 2) * apart, r = Math.max(headSpread * 0.8, Math.min(ahead, roomToward(world, c) - headSpread * 0.6));
    return [p.x + Math.cos(c) * r, p.y + Math.sin(c) * r];
  });
}

/** The next one of them comes out, and it is time for the next wave where the last one is out: {wave} counts on, and the ship makes up for some of the strikes. */
function climbOut(world) {
  const h = world.horde, s = world.assault;
  if (h.sent >= h.wave * h.each && h.wave < h.of) {
    s.sites = sitesOf(world, s.a, h.wave++);
    quicken(world, HORDE.refresh);
    emitAssault(world, s, 'next');
  }
  return crowdSpot(world, ...s.sites[h.sent++ % s.sites.length], HORDE.headSpread);
}

/**
 * Announce it: the ship makes every strike ready, for this is what they are for. count: all of it, before difficulty.
 * world.horde: {wave (as many as climb out at one set of places), of, each: how many that is, sent (are out), n (all of it)} while it is on.
 */
export function callHorde(world, { count, mix }) {
  const h = world.horde = { wave: 1, of: 1, each: HORDE.each * world.diff.mouths, sent: 0, n: 0 };
  quicken(world, 1);
  startAssault(world, count, mix, HORDE, { sites: (w, s) => sitesOf(w, s.a, 0), place: climbOut, most: Math.round(h.each * HORDE.deep) });
  h.n = world.assault.n;
  h.of = Math.max(1, Math.round(h.n / h.each));
}

/** Is all of it out? */
export const isSpent = (world) => world.horde.sent >= world.horde.n;
