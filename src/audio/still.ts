// How still it is around the listener. Whatever tells them nothing (crickets, birds, a far bell, hammers and engines of a building site) is heard only then: gunfire and blasts nearby silence
// all of it at once, and it comes back slowly after a good while without them. What tells them something (sirens, trains, carriers, a wall that cracks, people, the swarm) does not ask here.
import type { Point } from '../core/math.ts';
import type { SoundContext } from './types.ts';
import { clamp } from '../core/math.ts';

export function createStill({ E: engine, S: sound }: SoundContext) {
  const { of, stop, quiet, back } = sound.still;
  let until = -Infinity, since = 0, from = 1; // it is loud until then; since when, and how still it was before

  /** 0 in a fight .. 1 in the quiet: how much of such a sound is heard now. */
  function share() {
    const now = engine.ac.currentTime;
    return now < until ? Math.max(0, from * (1 - (now - since) / stop)) : clamp((now - until) / back, 0, 1);
  }

  function disturb({ x, y }: Point, reach: number) {
    if (Math.hypot(x - engine.L.x, y - engine.L.y) > reach) return;
    const now = engine.ac.currentTime;
    if (now >= until) {
      from = share();
      since = now;
    }
    until = now + quiet;
  }

  return {
    share,
    clear() { until = -Infinity; },
    on: Object.fromEntries(Object.entries(of).map(([type, reach]) => [type, (event: Point) => disturb(event, reach)])),
  };
}
