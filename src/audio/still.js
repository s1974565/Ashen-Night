// How still it is around the listener. Whatever tells them nothing (crickets, birds, a far bell, hammers and engines of a building site) is heard only then: gunfire and blasts nearby silence
// all of it at once, and it comes back slowly after a good while without them. What tells them something (sirens, trains, carriers, a wall that cracks, people, the swarm) does not ask here.
import { clamp } from '../core/math.js';

/** @param {{E: object, S: object}} ctx engine and SOUND */
export function createStill({ E, S }) {
  const { of, stop, quiet, back } = S.still;
  let until = -Infinity, since = 0, from = 1; // it is loud until then; since when, and how still it was before

  /** 0 in a fight .. 1 in the quiet: how much of such a sound is heard now. */
  function share() {
    const now = E.ac.currentTime;
    return now < until ? Math.max(0, from * (1 - (now - since) / stop)) : clamp((now - until) / back, 0, 1);
  }

  function disturb({ x, y }, reach) {
    if (Math.hypot(x - E.L.x, y - E.L.y) > reach) return;
    const now = E.ac.currentTime;
    if (now >= until) {
      from = share();
      since = now;
    }
    until = now + quiet;
  }

  return {
    share,
    clear() { until = -Infinity; },
    on: Object.fromEntries(Object.entries(of).map(([type, reach]) => [type, (ev) => disturb(ev, reach)])),
  };
}
