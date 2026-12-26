// The giants: every stride shakes the ground, the body creaks between, and each deed has a score of its own in SOUND.creatures.giants.
import { ENEMIES } from '../../config/index.js';
import { smoothstep } from '../../core/math.js';
import { between, playScore } from '../playback.js';

/**
 * @param {{E: object, S: object, at: Function}} ctx engine, SOUND and the voices of the creatures
 */
export function createGiants({ E, S, at }) {
  const C = S.creatures;
  const strides = new WeakMap(); // giant -> {x, y, acc, creakAt}
  let last = null; // type of the last one seen walking: some events do not say whose they are

  const soundsOf = (type) => C.giants[type ?? last] ?? C.giants.colossus;

  /** A voice as long as the score of a deed, heard far and wide, with the score on it; null when the pool is full. */
  function deed(x, y, range, prio, len, score) {
    const v = at(x, y, range, prio, len, { er: 1, wet: 1.4 });
    if (v) playScore(E, v, score);
    return v;
  }

  function step(e, G) {
    const v = at(e.x, e.y, G.range, 6, G.stepLen, { er: 0.8, wet: 1.3 });
    if (!v) return;
    playScore(E, v, G.step);
    const near = 1 - smoothstep(0, G.quakeNear, v.dist);
    if (near > 0.3) E.duck(1 - 0.5 * near, 0.1, 0.4);
  }

  return {
    deed,

    /** Every frame for each enemy: a giant's steps by the way it has come, and the creaks of its body. */
    walk(e) {
      const G = C.giants[e.type];
      if (!G) return;
      last = e.type;
      let s = strides.get(e);
      if (!s) { s = { x: e.x, y: e.y, acc: 0, creakAt: 0 }; strides.set(e, s); }
      s.acc += Math.hypot(e.x - s.x, e.y - s.y);
      s.x = e.x; s.y = e.y;
      const now = E.ac.currentTime;
      if (s.acc > G.stride) {
        s.acc = 0;
        step(e, G);
      }
      if (now > s.creakAt) {
        const { gain, gap, rate } = G.creak;
        s.creakAt = now + gap[0] + Math.random() * (gap[1] - gap[0]);
        const v = at(e.x, e.y, 'large', 1, 2);
        if (v) E.sample(v, 'creak', v.t, { gain, rate: between(rate) });
      }
    },

    /** Its foot or body comes down in `t` s. */
    slam(ev, t) {
      const G = soundsOf(ev.enemy), v = at(ev.x, ev.y, 'huge', 5, t + 1);
      if (!v) return;
      const [voice, gain, rate] = G.slam;
      E.sample(v, voice, v.t, { gain, rate, dur: t, fadeOut: 0.2 });
      E.sample(v, 'creak', v.t, { gain: gain * 0.8, rate: G.creak.rate[0] });
    },

    /** Its beam: `t` s of charging, then the burning. */
    beam(ev, t) {
      const type = ev.enemy ?? last ?? 'colossus', { hum } = soundsOf(type), v = at(ev.x, ev.y, 'huge', 5, t + 2.4);
      if (!v) return;
      E.tone(v, v.t, 0.08, { freq: hum * 1.6, type: 'sawtooth', peak: C.beam * 0.4, attack: t, slide: 8 });
      E.sample(v, 'reaverCharge', v.t, { gain: C.beam, rate: 0.9 / t });
      const active = ENEMIES[type].beam.time;
      E.noise(v, v.t + t, active, { color: 'pink', freq: 2200, type: 'bandpass', q: 0.6, peak: C.beam, attack: 0.05 });
      E.tone(v, v.t + t, active, { freq: hum, type: 'sawtooth', peak: C.beam * 0.6, attack: 0.05 });
    },

    on: {
      bossArrive(ev) {
        const G = soundsOf(ev.enemy);
        const v = ev.x === undefined ? E.voice({ prio: 8, len: G.arriveLen })
          : at(ev.x, ev.y, 'sky', 8, G.arriveLen, { er: 1, wet: 1.5, lag: false });
        if (!v) return;
        playScore(E, v, G.arrive);
        E.duck(S.duck.boss, 2.5, 2);
      },
      /** It is still beyond the border: its steps come through the ground, nearer each time, and once its horn. */
      titanWarn(ev) {
        const { every, from, to, rate, horn } = C.omen;
        const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges.sky, prio: 7, len: ev.t + 2, er: 1, wet: 1.6, occlusion: false });
        if (!v) return;
        const steps = C.giants.massif.step.map(([name, after, gain]) => [name, after, gain, rate]);
        for (let t = 0; t < ev.t; t += every) playScore(E, v, steps, { after: t, gain: from + (to - from) * (t / ev.t) });
        playScore(E, v, horn, { after: ev.t * 0.35 });
      },
      titanLeave: (ev) => deed(ev.x, ev.y, 'sky', 6, 7, C.giants.massif.leave),
    },
  };
}
