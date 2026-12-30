// The way home (world.lift): the carrier's beacon calling from where it waits, its cables coming down and taking hold, and the lift.
import { playScore } from './playback.js';

/** @param {{E: object, S: object}} ctx engine and SOUND */
export function createLiftSounds({ E, S }) {
  const L = S.lift;
  let next = 0; // when the beacon calls again

  const play = (score) => playScore(E, E.voice({ prio: 9, len: 4, er: 0.8 }), score, { vary: 0 });

  return {
    update({ lift, player: p }) {
      const now = E.ac.currentTime, { sample, every, gain, rate, second, near } = L.call;
      if (lift?.state !== 'waiting' || now < next) return;
      next = now + every;
      if (Math.hypot(p.x - lift.x, p.y - lift.y) < near) return;
      const v = E.voice({ x: lift.x, y: lift.y, h: 60, range: S.ranges.huge, prio: 3, len: 2, wet: 1.4, occlusion: false });
      if (v) for (const [after, k] of [[0, 1], [second, 1.26]]) E.sample(v, sample, v.t + after, { gain, rate: rate * k, vary: 0 });
    },
    clear() { next = 0; },
    on: { liftGrab: () => play(L.grab), liftLatch: () => play(L.latch), liftAway: () => play(L.away) },
  };
}
