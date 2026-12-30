// The end of the breakthrough (sim/director/breach.js): the roof over the pit coming down, section by section, and what is heard once the large
// base has fallen. Something far below cries out, long and low like a whale under ice, and after a silence others answer from beyond the
// horizon, hardly there at all. Nothing in it starts suddenly and nothing is shrill: it is grief, not a jump.
import { addBurst, addGrains, addModes, Biquad, brownGen, onePole, sat, wander } from './dsp.js';
import { TAU, clamp, lerp, smoothstep } from '../core/math.js';
import { placedVoices, playScore } from './playback.js';
import { LOW, mono } from './synth.js';

/** Value of a line of points [[t, v], ...] at t, eased between them. */
function lineAt(line, t) {
  if (t <= line[0][0]) return line[0][1];
  for (let i = 1; i < line.length; i++) {
    const [t0, a] = line[i - 1], [t1, b] = line[i];
    if (t < t1) return lerp(a, b, ((t - t0) / (t1 - t0) + smoothstep(t0, t1, t)) / 2);
  }
  return line.at(-1)[1];
}

/**
 * A voice that sings `d`: pitch and level are lines over time; throat: formants [Hz, width, gain], which open with `open`; harmonics: how many; rough: how
 * much of a slow growl an octave below; breath: air in it; sway: share the pitch wanders by.
 */
function sing(d, sr, rnd, { pitch, level, open, throat, harmonics, rough, breath, sway, gain = 1 }) {
  const drift = wander(rnd, sr, 1.1), flutter = wander(rnd, sr, 5.5), growl = wander(rnd, sr, 3), rasp = wander(rnd, sr, 34), air = new Biquad(sr).set('bp', 420, 0.8), soft = onePole(sr, 900);
  const amp = new Float32Array(harmonics + 1);
  let ph = rnd.next01();
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    if ((i & 63) === 0) {
      const f = lineAt(pitch, t), o = lineAt(open, t);
      for (let h = 1; h <= harmonics; h++) {
        let a = 0.35 / h;
        for (const [at, wide, g] of throat) a += g * Math.exp(-(((f * h) / (at * (0.75 + 0.5 * o)) - 1) ** 2) * wide) / Math.sqrt(h);
        amp[h] = a;
      }
    }
    const wobble = 1 + sway * ((drift() - 0.5) * 2 + (flutter() - 0.5) * 0.35), f = lineAt(pitch, t) * wobble, lvl = lineAt(level, t);
    ph += f / sr;
    let s = 0;
    for (let h = 1; h <= harmonics; h++) s += Math.sin(TAU * ph * h + h * 0.7) * amp[h];
    const g = growl();
    s += Math.sin(TAU * ph * 0.5) * rough * g * 1.4;
    s *= (1 - rough * 0.45 * g * (0.5 + 0.5 * Math.sin(TAU * ph * 0.25))) * (1 - rough * 0.9 * (rasp() - 0.35)); // a throat that is not smooth
    d[i] += (s + soft(air.run(rnd())) * breath * (0.5 + flutter())) * lvl * gain;
  }
}

/** Ice and rock that give under the strain: slow creaks, deep and dull. */
function strain(d, sr, rnd, n, t0, t1, gain) {
  for (let k = 0; k < n; k++) {
    const t = lerp(t0, t1, (k + rnd.next01()) / n), f = rnd.range(70, 190);
    let at = t, gap = rnd.range(0.05, 0.09);
    for (let i = 0; i < 9; i++, at += gap, gap *= 0.86) addModes(d, sr, at, [[f * (1 + i * 0.03), 0.09, gain * 0.5], [f * 2.76, 0.04, gain * 0.2]], 0.4 + 0.6 * Math.sin((i / 9) * Math.PI));
  }
}

/** Generated samples for this module. */
export const SCREAM_SAMPLES = {
  // from deep below: it swells out of nothing, climbs, breaks into a second voice beside the first, and sinks away
  deepCry: { ...LOW, seconds: 11, channels: 2, peak: 0.85, fadeIn: 0.05, fadeOut: 1.2, make(chs, sr, rnd) {
    chs.forEach((d, side) => {
      const off = side ? 1.004 : 0.997, line = (pts) => pts.map(([t, f]) => [t, f * off]);
      sing(d, sr, rnd, { pitch: line([[0, 41], [1.6, 47], [3.6, 88], [5, 104], [6.4, 92], [8.4, 55], [11, 36]]), level: [[0, 0], [2.1, 0.55], [4.2, 1], [6.2, 0.8], [8.6, 0.35], [10.8, 0]],
        open: [[0, 0.1], [4.4, 1], [7, 0.6], [10, 0]], throat: [[170, 9, 1.5], [330, 12, 1], [560, 16, 0.45]], harmonics: 11, rough: 0.7, breath: 1.3, sway: 0.03 });
      // the second one, a little above and never quite in tune with it: this is what raises the hair
      sing(d, sr, rnd, { pitch: line([[0, 120], [2.8, 126], [4.5, 233], [5.6, 262], [6.6, 240], [8.8, 148], [11, 110]]), level: [[2.6, 0], [4.7, 0.34], [5.7, 0.4], [7, 0.24], [9.4, 0]],
        open: [[2, 0.2], [5.4, 0.9], [9, 0.1]], throat: [[300, 14, 1.2], [620, 18, 0.5]], harmonics: 5, rough: 0.35, breath: 0.9, sway: 0.045 });
      strain(d, sr, rnd, 6, 0.8 + side * 0.3, 8.4, 0.5);
      for (let i = 0; i < d.length; i++) d[i] = sat(d[i] * 0.5, 1.2);
    });
  } },
  // the ground under it: a swell too low to be a note
  deepSwell: { ...LOW, seconds: 10, peak: 0.85, fadeIn: 0.05, fadeOut: 1, make([d], sr, rnd) {
    const brown = brownGen(rnd), low = new Biquad(sr).set('lp', 62, 0.9), move = wander(rnd, sr, 2.4);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, lvl = smoothstep(0, 3.6, t) * (1 - smoothstep(5, 10, t));
      ph += (31 + 7 * smoothstep(0, 4.5, t) - 6 * smoothstep(6, 10, t)) / sr;
      d[i] = (low.run(brown()) * 2.4 * (0.5 + move()) + Math.sin(TAU * ph) * 0.5) * lvl;
    }
  } },
  // another of its kind, so far away that only the plainest of its voice arrives
  farAnswer: mono(6.5, 4, (d, sr, rnd, i) => {
    const f = [98, 131, 87, 117][i], up = [1.5, 1.33, 1.68, 1.4][i];
    sing(d, sr, rnd, { pitch: [[0, f], [1.8, f * 1.06], [3.2, f * up], [4.4, f * up * 0.94], [6.4, f * 0.8]], level: [[0, 0], [2, 0.6], [3.4, 1], [4.8, 0.5], [6.3, 0]],
      open: [[0, 0], [3.4, 0.7], [6, 0]], throat: [[240, 10, 1.2]], harmonics: 4, rough: 0.3, breath: 0.4, sway: 0.035 });
  }, { ...LOW, fadeIn: 0.05, fadeOut: 0.5 }),
  // a rib as thick as a house gives way: fibres go, then the length of it
  ribSnap: mono(2.2, 3, (d, sr, rnd) => {
    const crack = rnd.range(0.32, 0.5);
    addGrains(d, sr, rnd, 34, 0, crack, 0.6, (u) => ({ type: 'bp', f: rnd.range(260, 1100), q: 2.2, attack: 0.0006, decay: rnd.range(0.006, 0.02), gain: 0.15 + 0.6 * u }));
    addBurst(d, sr, crack, { type: 'lp', f: 1500, f2: 180, attack: 0.001, decay: 0.12, gain: 1.6, gen: rnd, drive: 1.6 });
    addModes(d, sr, crack, [[rnd.range(82, 104), 0.32, 0.9], [rnd.range(190, 240), 0.14, 0.5], [rnd.range(420, 520), 0.06, 0.25]]);
    addGrains(d, sr, rnd, 26, crack, 2, 2, (u) => ({ type: 'bp', f: rnd.range(300, 1500), q: 1.6, attack: 0.0006, decay: rnd.range(0.01, 0.03), gain: 0.4 * (1 - u) }));
  }),
};

/** @param {{E: object, S: object}} ctx engine and SOUND */
export function createScream({ E, S }) {
  const C = S.scream, at = placedVoices(E, S, { er: 1, wet: 1.5, occlusion: false });
  return {
    on: {
      /** It cracks, before it does: near where it will break, and over the player's head. */
      roofCrack: (ev) => playScore(E, at(ev.x, ev.y, C.crack.range, 9, 5), C.crack.score, { vary: 0.08 }),
      /** It goes on cracking, louder and louder. */
      roofGroan: (ev) => playScore(E, at(ev.x, ev.y, C.groan.range, 9, 4), C.groan.score, { gain: lerp(...C.groan.gain, ev.n / (ev.of - 1)), vary: 0.12 }),
      /** It comes down from the open gate on, over the whole width of the pit: what breaks first is heard there, the weight of it farther in. */
      roofFall(ev) {
        for (const { dx, dy, score, range } of C.roof) playScore(E, at(ev.x + dx, ev.y + dy, range, 8, 9), score, { vary: 0.08 });
      },
      /** A strike on its back: the blow itself is a blast like others (SOUND.explosions.kinds.roof), this comes down after it. */
      roofHit: (ev) => playScore(E, at(ev.x, ev.y, C.hit.range, 3, 4), C.hit.score, { vary: 0.12 }),
      scream(ev) {
        const { score, body, duck, hold, release } = C.cry;
        playScore(E, at(ev.x, ev.y, 'sky', 10, 14, { wet: 2 }), score, { vary: 0 });
        playScore(E, E.voice({ prio: 10, len: 14, er: 0.4, wet: 1.6 }), body, { vary: 0 }); // it comes through the ground, from everywhere
        E.duck(duck, hold, release);
      },
      /** From several sides, one after another, the farthest last. */
      screamAnswer(ev) {
        const { first, gap, from, gain, lp, duck, hold } = C.answer;
        from.forEach((a, i) => {
          const v = E.voice({ prio: 10, len: 9, wet: 2.4, er: 0, pan: clamp(E.side(ev.x + Math.cos(a) * 4000, ev.y + Math.sin(a) * 4000), -0.85, 0.85) });
          if (v) E.sample(v, 'farAnswer', v.t + first + i * gap, { gain: gain[i], rate: 1 - i * 0.04, vary: 0.02, gainVary: 0, lp });
        });
        E.duck(duck, hold, 2);
      },
    },
  };
}
