// The thunder of a storm: every flash far behind the clouds (core/farflash.js) is followed by it, late, low and soft.
import { ad, Biquad, brownGen } from './dsp.js';
import { farFlash } from '../core/farflash.js';
import { lerp } from '../core/math.js';
import { LOW } from './synth.js';

/** Generated samples for this module. */
export const THUNDER_SAMPLES = {
  thunderRoll: { ...LOW, seconds: 8, variants: 3, make([d], sr, rnd) {
    const brown = brownGen(rnd), roll = new Biquad(sr).set('bp', 110, 0.5), mid = new Biquad(sr).set('bp', 240, 0.5);
    const peaks = Array.from({ length: 5 }, () => [rnd.range(0.2, 5.5), rnd.range(0.3, 1), rnd.range(0.4, 1.2)]);
    let e = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      if ((i & 63) === 0) { e = 0; for (const [p, g, w] of peaks) e += g * Math.exp(-(((t - p) / w) ** 2)); e *= ad(t, 0.1, 3); }
      d[i] = (roll.run(brown()) * 1.5 + mid.run(rnd()) * 0.22) * e;
    }
  } },
};

/** @param {{E: object, S: object}} ctx engine and SOUND */
export function createThunder({ E, S }) {
  const C = S.thunder;
  let world = null, seen = 0;
  return {
    update(w) {
      const flash = w === world && farFlash(w.map, seen, w.time);
      world = w;
      seen = w.time;
      if (!flash) return;
      const dist = lerp(...C.dist, flash.far), v = E.voice({ x: E.L.x + Math.cos(flash.bearing) * dist, y: E.L.y + Math.sin(flash.bearing) * dist, range: S.ranges.sky, prio: C.prio, bus: 'amb',
        at: E.ac.currentTime + lerp(...C.late, flash.far), len: C.len, wet: C.wet, occlusion: false });
      if (v) E.sample(v, 'thunderRoll', v.t, { gain: C.gain, rate: lerp(...C.rate, 1 - flash.far) });
    },
    clear() { world = null; },
  };
}
