// The opening drop, heard from the seat: the clamp letting go, the air that rises with the fall, the brake burning, the feet coming
// down, and the ship that jumps to its place.
import type { Score, Loop, SoundContext } from './types.ts';
import type { World } from '../sim/types.ts';
import { OPENING_TIME, dropAt } from '../core/flight/opening.ts';
import { lerp } from '../core/math.ts';
import { playScore } from './playback.ts';
import { towardShip } from './strikes/ship.ts';

export function createOpeningSounds({ E: engine, S: sound }: SoundContext) {
  const openingSettings = sound.opening, { wind } = openingSettings;
  const fall = {}; // scratch
  let air: Loop | null = null, ship: World['ship'] | null = null;

  const play = (score: Score) => playScore(engine, engine.voice({ prio: 9, len: 4, er: 0.8 }), score, { vary: 0 });
  function hush() {
    engine.stopLoop(air, wind.fade);
    air = null;
  }

  return {
    /** Per frame: the air follows the speed. */
    update({ opening, ship: its }: World) {
      ship = its;
      if (!opening) { if (air) hush(); return; }
      if (!engine.alive(air)) air = engine.loop(wind.sample, { prio: 8, level: 0 }, { lp: wind.cut });
      const { speed } = dropAt(Math.min(opening.t, OPENING_TIME), fall, opening.extra), now = engine.ac.currentTime;
      if (!air) return;
      air.v.spat.gain.setTargetAtTime(lerp(...wind.level, speed * speed), now, 0.06);
      air.src.playbackRate.setTargetAtTime(lerp(...wind.rate, speed), now, 0.06);
    },
    clear: hush,
    on: {
      dropRelease: () => play(openingSettings.release),
      dropClouds: () => play(openingSettings.clouds),
      dropBrake: () => play(openingSettings.brake),
      dropFree: () => play(openingSettings.free),
      dropLand() {
        play(openingSettings.land);
        play(openingSettings.jump);
        if (ship) playScore(
          engine,
          engine.voice({ ...towardShip({ E: engine, S: sound }, ship), range: sound.ranges.sky, prio: 6, len: 6, wet: 1.4, occlusion: false }),
          openingSettings.arrive, { vary: 0 }
        );
      },
    },
  };
}
