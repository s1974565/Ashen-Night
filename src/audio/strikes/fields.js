// Fields that last: a positioned loop for every active one (the lance's follows it), how each begins and how it ends.
import { STRIKES } from '../../config/index.js';

/**
 * @param {{E: object, S: object, at: Function}} ctx engine, SOUND and the voices of the strikes
 */
export function createFields({ E, S, at }) {
  const K = S.strikes;
  const loops = new Map(); // field -> loop handle, null for a kind that has none

  return {
    /** Every frame, with world.fields. */
    follow(fields) {
      for (const f of fields) {
        let h = loops.get(f);
        if (h === undefined || (h && !E.alive(h))) {
          const L = K.fieldLoops[f.def.kind];
          h = null;
          if (L) {
            const [name, level, range, rate = 1] = L;
            h = E.loop(name, { x: f.x, y: f.y, range: S.ranges[range], prio: 3, bus: 'strikes', level, er: 0.5 }, { rate, fadeIn: 0.6 });
          }
          if (h || !L) loops.set(f, h); // a loop the pool refused is retried next frame
        }
        if (h) { h.v.x = f.x; h.v.y = f.y; }
      }
      for (const [f, h] of loops) {
        if (fields.includes(f)) continue;
        E.stopLoop(h, 1.2);
        loops.delete(f);
      }
    },
    clear() {
      for (const h of loops.values()) E.stopLoop(h, 0.5);
      loops.clear();
    },
    on: {
      field(ev) {
        const def = STRIKES[ev.id];
        if (!def) return;
        const v = at(ev.x, ev.y, 'large', 4, 3, { lag: true, er: 0.8 });
        if (!v) return;
        if (def.kind === 'fire') {
          E.sample(v, 'fireball', v.t, { gain: K.napalm });
          E.sample(v, 'subThump', v.t, { gain: K.napalm * 0.6, rate: 0.8 });
        } else if (def.kind === 'lance') {
          E.sample(v, 'railCrack', v.t, { gain: K.rail.gain * 0.6, rate: 0.7 });
          E.duck(S.duck.rail, 0.5, 1.5, 'strikes');
        } else if (def.kind === 'resonance') {
          K.lullaby.forEach((f, i) => E.tone(v, v.t + i * 0.35, 0.9, { freq: f, peak: K.lullabyGain, attack: 0.05 }));
        } else if (def.kind === 'field') {
          E.noise(v, v.t, 0.8, { freq: 3000, type: 'bandpass', q: 1, peak: K.stasis, attack: 0.05, sweep: 0.1 });
          E.tone(v, v.t, 0.9, { freq: 600, type: 'triangle', peak: K.stasis * 0.5, slide: 0.25 });
        }
      },
      fieldEnd(ev) {
        const def = STRIKES[ev.id];
        const v = at(ev.x, ev.y, 'medium', 2, 1.2);
        if (!v || !def) return;
        if (def.kind === 'fire') E.noise(v, v.t, 0.9, { freq: 3000, type: 'highpass', peak: K.napalm * 0.3, attack: 0.05 });
        else E.tone(v, v.t, 0.7, { freq: 440, type: 'triangle', peak: 0.05, slide: 0.4 });
      },
    },
  };
}
