// The ground that a strike marks: where it lies from the throw on until its last round is down. Whoever asks whether a place is in it, may be struck there or has to get out of it asks here: the closed cores of a night
// (ward.js), the marks under the crosshair (underfire.js), the allies (squad/danger.js), the carriers of the convoy (director/flight.js).
import { DEADLY_KINDS, STRIKES } from '../config/index.js';
import { GOLDEN, TAU } from '../core/math.js';
import { laneHalf } from './salvo.js';

const KINDS = new Set(DEADLY_KINDS);

/** Does strike `id` kill whoever stands where it comes down? */
export const isDeadly = (id) => KINDS.has(STRIKES[id]?.kind);

/** How far beyond the ground that a strike marks its outermost rounds still hurt. */
export const rimOf = (def) => (def.spread || def.jet ? def.splash / 2 : 0);

/** Calls fn(x, y) for `samples` places spread evenly over the ground of a strike thrown at `at` along (dirX, dirY). */
export function overGround(def, { x, y }, dirX, dirY, samples, fn) {
  const lane = def.jet && def.length, half = lane ? laneHalf(def) - def.splash / 2 : 0, r = def.spread ?? def.radius ?? 0;
  for (let i = 0; i < samples; i++) {
    const u = (i + 0.5) / samples, v = (i * GOLDEN) % 1;
    if (lane) {
      const along = u * def.length, side = (v * 2 - 1) * half;
      fn(x + dirX * along - dirY * side, y + dirY * along + dirX * side);
    } else fn(x + Math.cos(v * TAU) * Math.sqrt(u) * r, y + Math.sin(v * TAU) * Math.sqrt(u) * r);
  }
}

/** Does a strike thrown at `at` along (dirX, dirY) reach (x, y), or `more` beside its ground? */
export function reaches(def, at, dirX, dirY, x, y, more) {
  const dx = x - at.x, dy = y - at.y;
  if (!(def.jet && def.length)) return Math.hypot(dx, dy) < (def.spread ? def.spread + def.splash / 2 : def.radius ?? 0) + more;
  const u = dx * dirX + dy * dirY, v = dy * dirX - dx * dirY;
  return u > -def.splash - more && u < def.length + def.splash / 2 + more && Math.abs(v) < laneHalf(def) - def.splash / 2 + more;
}

/** Goes over the beacons (from the throw on) and the salvos (until their last round) on the field: test(def, at {x, y}, dirX, dirY, own: called by the player); true as soon as it says so. What comes down in pods is left out. */
export const someCall = (world, test) => world.beacons.some((b) => !b.pods && test(world.arsenal[b.id], b.prey ?? { x: b.tx, y: b.ty }, b.dirX, b.dirY, !!b.own))
  || world.strikes.some((s) => test(s.def, s, s.dirX, s.dirY, !!s.own));

/** Does what the player has called hurt whoever comes to (x, y) while it lasts, or passes within `more` of that ground? Fires and beams count until they are out. all: whoever called it. */
export function underFire(world, x, y, more, all = false) {
  return someCall(world, (def, at, dirX, dirY, own) => (all || own) && KINDS.has(def.kind) && reaches(def, at, dirX, dirY, x, y, rimOf(def) + more))
    || world.fields.some((f) => (all || f.own) && f.def.dps && Math.hypot(x - f.x, y - f.y) < f.def.radius + more);
}
