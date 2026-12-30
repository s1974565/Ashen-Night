// The evacuation trains (sim/director/train.js): wheels over the joints of the rails, louder and faster with their speed, the brakes as one comes in, its horn as it comes and as it leaves
// full.
import { clamp, lerp, TAU } from '../core/math.js';
import { Biquad, brownGen } from './dsp.js';
import { LOW, mono } from './synth.js';

export const RAILWAY_SAMPLES = {
  // two axles over a joint, twice in the loop, on a bed of steel on steel
  trainRoll: { ...LOW, seconds: 1.6, loop: 0.06, peak: 0.85, make([d], sr, rnd) {
    const bed = brownGen(rnd), body = new Biquad(sr).set('lp', 420, 0.7), clank = new Biquad(sr).set('bp', 310, 2.2), beats = [0.1, 0.24, 0.9, 1.04];
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      let hit = 0;
      for (const b of beats) if (t >= b) hit += Math.exp(-(t - b) * 38);
      d[i] = body.run(bed()) * 0.5 + clank.run(rnd() * hit) * 1.5 + Math.sin(TAU * 62 * t) * hit * 0.4;
    }
  } },
  // three pipes a little out of tune, swelling as the air comes
  trainHorn: mono(2.2, 1, (d, sr, rnd) => {
    const lp = new Biquad(sr).set('lp', 1500, 0.8), tones = [311, 370, 466].map((f) => f * rnd.range(0.992, 1.008)), ph = tones.map(() => rnd.range(0, 1));
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, env = Math.min(1, t / 0.09) * (t < 1.5 ? 1 : Math.exp(-(t - 1.5) * 7));
      let x = 0;
      tones.forEach((f, k) => { ph[k] = (ph[k] + (f * (1 - 0.05 * Math.exp(-t * 18))) / sr) % 1; x += ph[k] < 0.36 ? 1 : -0.56; });
      d[i] = lp.run(x * 0.28) * env;
    }
  }),
  // steel shoes on the wheels, sinking as it comes to rest, and the air let go
  trainBrake: mono(3.4, 1, (d, sr, rnd) => {
    const hiss = new Biquad(sr).set('hp', 2600, 0.7);
    let a = 0, b = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, fall = 1 - 0.22 * Math.min(1, t / 2.6), rough = 1 + 0.02 * rnd();
      a = (a + (1480 * fall * rough) / sr) % 1;
      b = (b + (2210 * fall * rough) / sr) % 1;
      const squeal = Math.min(1, t / 0.5) * Math.max(0, 1 - t / 2.7) ** 0.7;
      d[i] = (Math.sin(TAU * a) * 0.3 + Math.sin(TAU * b) * 0.14) * squeal * (0.75 + 0.25 * Math.sin(TAU * 11 * t)) + hiss.run(rnd()) * (t > 2.6 ? 0.4 * Math.exp(-(t - 2.6) * 5) : 0.05 * squeal);
    }
  }),
};

/** @param {{E: object, S: object}} ctx engine and SOUND */
export function createRailway({ E, S }) {
  const R = S.railway;
  const lines = []; // {roll (its loop), braked (the last one there whose brakes were heard)}
  const once = (x, y, name, gain, len, o) => {
    const v = E.voice({ x, y, range: S.ranges.large, prio: 6, len, er: 0.8 });
    if (v) E.sample(v, name, v.t + (o?.after ?? 0), { gain, rate: o?.rate ?? 1 });
  };
  /** Where of its whole length it is nearest to the ear. */
  const nearest = (t) => clamp(E.L.y, t.y - t.half, t.y + t.half);
  return {
    on: {
      trainIn: ({ x, y }) => once(x, y + R.from, 'trainHorn', R.horn * 0.6, 6),
      trainOut({ x, y }) {
        once(x, y, 'trainHorn', R.horn, 3);
        once(x, y, 'trainHorn', R.horn, 5, { after: 1.9 });
      },
    },
    update({ trains }) {
      for (const t of trains) {
        const l = lines[t.line] ??= { roll: null, braked: 0 }, fast = clamp(t.speed / R.full, 0, 1);
        if (!(t.speed > 0) || t.state === 'away') {
          if (l.roll) E.stopLoop(l.roll, 0.6);
          l.roll = null;
          continue;
        }
        if (!E.alive(l.roll)) {
          l.roll = E.loop('trainRoll', { x: t.x, y: nearest(t), range: S.ranges.large, prio: 5, level: 0, er: 0.5 }, { fadeIn: 0.4 });
          if (!l.roll) continue;
        }
        if (t.state === 'in' && t.speed < R.brakeAt && l.braked !== t.n) {
          l.braked = t.n;
          once(t.x, t.y - t.half, 'trainBrake', R.brake, 4);
        }
        Object.assign(l.roll.v, { x: t.x, y: nearest(t), level: R.roll * Math.sqrt(fast) });
        l.roll.src.playbackRate.setTargetAtTime(lerp(...R.pace, fast), E.ac.currentTime, 0.15);
      }
    },
    clear() {
      for (const l of lines) if (l?.roll) E.stopLoop(l.roll, 0.3);
      lines.length = 0;
    },
  };
}
