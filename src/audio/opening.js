// The opening drop, heard from the seat: the clamp letting go, the air that rises with the fall, the brake burning and the feet coming down.
import { OPENING_TIME, dropAt } from '../core/opening.js';
import { OPENING } from '../config/opening.js';
import { lerp } from '../core/math.js';
import { playScore } from './playback.js';

/** @param {{E: object, S: object}} ctx engine and SOUND */
export function createOpeningSounds({ E, S }) {
  const O = S.opening, { wind: W } = O;
  const fall = {}; // scratch
  let air = null;

  const play = (score) => playScore(E, E.voice({ prio: 9, len: 4, er: 0.8 }), score, { vary: 0 });
  function hush() {
    E.stopLoop(air, W.fade);
    air = null;
  }

  return {
    /** Per frame: the air follows the speed. */
    update({ opening }) {
      if (!opening) { if (air) hush(); return; }
      if (!E.alive(air)) air = E.loop(W.sample, { prio: 8, level: 0 }, { lp: W.cut });
      if (!air) return;
      const { speed } = dropAt(Math.min(opening.t, OPENING_TIME), OPENING.height.most, fall), now = E.ac.currentTime;
      air.v.spat.gain.setTargetAtTime(lerp(...W.level, speed * speed), now, 0.06);
      air.src.playbackRate.setTargetAtTime(lerp(...W.rate, speed), now, 0.06);
    },
    clear: hush,
    on: {
      dropRelease: () => play(O.release),
      dropBrake: () => play(O.brake),
      dropLand: () => play(O.land),
    },
  };
}
