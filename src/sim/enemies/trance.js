// The swarm listens (TRANCE): a sound runs outward in all directions, whoever it reaches slows down until it hardly moves and does nothing until it is over; then they come to one by one.
// world.trance {x, y (where it comes from), z (how high over the field), speed (of the sound), t (s since it set out, below 0 before that), until (when it is over)} or null. Of a machine: rapt, how far
// it is gone, 0..1.
import { TRANCE } from '../../config/index.js';
import { approach, smoothstep } from '../../core/math.js';
import { fadeHazards } from '../hazards.js';
import { restState, setState } from './body.js';
import { steer } from './senses.js';

const { over, ragged, slow: [SOON, LATE], crawl, beam, stir, wake, rest } = TRANCE;
/** What ends by itself before a machine listens. */
const BUSY = new Set(['emerge', 'leap', 'rise', 'stagger']);

/** Each machine's own share 0..1 for the k-th thing in which they differ: no dice, so that the fight stays the same. */
const own = (id, k) => (id * 0.618034 * k) % 1;

/** In `lead` s a sound that lasts `seconds` sets out from (x, y), z over the field. */
export function entrance(world, { x, y, z = 0 }, seconds, lead = 0) {
  const { w, h } = world.arena, far = Math.hypot(Math.max(x, w - x), Math.max(y, h - y), z);
  world.trance = { x, y, z, speed: far / over, t: -lead, until: seconds };
}

/** How far it has come. */
export const reachOf = ({ speed, t }) => Math.max(0, t) * speed;

/** The sound is over: from now on they come to. */
export const isWaking = ({ trance }) => !!trance && trance.t >= trance.until;

export function updateTrance(world, dt) {
  const { trance } = world;
  if (trance && (trance.t += dt) > trance.until + stir + wake) world.trance = null;
}

/** How still it is at (x, y), 0..1: for a machine by its id, without one for the place. */
export function stillness({ trance }, x, y, id = 0) {
  if (!trance) return 0;
  const { t, until, speed } = trance, reached = Math.hypot(x - trance.x, y - trance.y, trance.z) / speed + own(id, 1) * ragged, wakes = until + own(id, 5) * stir;
  return smoothstep(reached, reached + SOON + (LATE - SOON) * own(id, 3), t) * (1 - smoothstep(wakes, wakes + wake, t));
}

/** What the sound does to a machine in this step. True: it only listens. */
export function listen(world, e, def, dt) {
  if (!world.trance) {
    e.rapt = 0;
    return false;
  }
  e.rapt = BUSY.has(e.state) ? 0 : stillness(world, e.x, e.y, e.id);
  if (!e.rapt) return false;
  e.slow = Math.min(e.slow, paceOf(e)); // what it waits for to strike again comes no sooner
  e.cd = Math.max(e.cd, rest);
  for (const k in e.cds) e.cds[k] = Math.max(e.cds[k], rest);
  if (isWaking(world)) return false;
  if (e.state !== restState(def)) {
    fadeHazards(world, e, beam);
    setState(e, restState(def));
  }
  if (def.flying) e.z += (def.altitude[1] - e.z) * approach(def.zRate * e.rapt, dt); // fliers hover high up
  return true;
}

/** Share of its pace that it keeps. */
export const paceOf = ({ rapt }) => 1 - rapt * (1 - crawl);

/** It goes on the way it looks, slower and slower (paceOf). */
export function keepOn(e) {
  steer.x = Math.cos(e.facing);
  steer.y = Math.sin(e.facing);
}
