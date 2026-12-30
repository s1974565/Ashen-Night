// The water that falls from the great dam (sim/director/defence.js): a deep roar far off at the first gates, close behind at the last.
import { pinkGen, brownGen, Biquad, wander } from './dsp.js';
import { nearGround } from './playback.js';
import { LOW } from './synth.js';

/** Generated samples for this module. */
export const DAM_SAMPLES = {
  // rivers falling two hundred metres: a weight of low noise that never rests nor repeats, the crash of the pool in it, hardly any hiss
  damRoar: { ...LOW, seconds: 9, loop: 1.2, peak: 0.8, make([d], sr, rnd) {
    const pink = pinkGen(rnd), brown = brownGen(rnd), deep = new Biquad(sr).set('bp', 95, 0.6), body = new Biquad(sr).set('bp', 260, 0.5), spray = new Biquad(sr).set('bp', 1100, 0.5);
    const heave = wander(rnd, sr, 0.9), churn = wander(rnd, sr, 5);
    for (let i = 0; i < d.length; i++) {
      const p = pink();
      d[i] = deep.run(brown()) * 1.6 * (0.7 + 0.6 * heave()) + body.run(p) * 2.6 * (0.75 + 0.5 * churn()) + spray.run(p) * 0.5;
    }
  } },
};

/** @param {{E: object, S: object}} ctx engine and SOUND */
export function createDam({ E, S }) {
  const W = S.dam;
  let world = null, dam = null, water = null;

  return {
    /** Under the ambience's fader, so that every loud moment pushes it aside. */
    update(w) {
      if (w !== world) {
        world = w;
        dam = w.map.obstacles.find((o) => o.kind === 'dam') ?? null;
      }
      if (!dam) return;
      const level = W.level * nearGround(E, S);
      if (E.alive(water)) { water.v.level = level; return; }
      if (level) water = E.loop('damRoar', { x: dam.x, y: dam.y - W.ahead, h: W.height, range: W.range, prio: W.prio, level, bus: 'amb', occlusion: false, wet: W.wet }, { fadeIn: W.fade });
    },
    on: {
      /** The dam gives way: a crack, and then all the water at once. */
      damBreaks() {
        const { voice, blow: [dur, note], noises } = W.breaks, v = E.voice(voice);
        if (!v) return;
        E.tone(v, v.t, dur, note);
        for (const [after, lasts, how] of noises) E.noise(v, v.t + after, lasts, how);
      },
    },
    clear() {
      E.stopLoop(water, W.fade / 4);
      world = dam = water = null;
    },
  };
}
