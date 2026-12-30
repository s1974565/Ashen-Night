// The instruments of the score, generated once and pitched by playbackRate.
import { addBurst, addThump, addModes, brownGen, Biquad, wander, ad, sat } from '../dsp.js';
import { TAU } from '../../core/math.js';
import { LOW, mono } from '../synth.js';

/** Hz of a MIDI note. */
export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

/** Band-limited-enough saw for low notes (polyBLEP). */
function saw(ph, dt) {
  let y = 2 * ph - 1;
  if (ph < dt) { const t = ph / dt; y -= t + t - t * t - 1; } else if (ph > 1 - dt) { const t = (ph - 1) / dt; y -= t * t + t + t + 1; }
  return y;
}

/** Generated instruments (pitched ones are rendered at their base note: pluck/string A3, horn A2, bell A5). */
export const MUSIC_SAMPLES = {
  taiko: mono(1.3, 3, (d, sr, rnd) => {
    addThump(d, sr, 0, { f: rnd.range(92, 102), f2: 52, glide: 0.05, attack: 0.002, decay: 0.26, gain: 1, drive: 1.8 });
    addBurst(d, sr, 0, { type: 'bp', f: 300, q: 1, attack: 0.001, decay: 0.05, gain: 0.5, gen: rnd });
    addBurst(d, sr, 0, { type: 'hp', f: 2500, attack: 0.0003, decay: 0.008, gain: 0.3, gen: rnd });
  }, LOW),
  kick: mono(0.6, 2, (d, sr, rnd) => {
    addThump(d, sr, 0, { f: 130, f2: 44, glide: 0.025, attack: 0.001, decay: 0.12, gain: 1, drive: 2 });
    addBurst(d, sr, 0, { type: 'hp', f: 3000, attack: 0.0002, decay: 0.002, gain: 0.3, gen: rnd });
  }),
  snare: mono(0.5, 3, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'bp', f: 1800, q: 0.7, attack: 0.0005, decay: 0.09, gain: 0.8, gen: rnd, drive: 1.5 });
    addThump(d, sr, 0, { f: 210, f2: 170, glide: 0.02, decay: 0.05, gain: 0.5 });
    addBurst(d, sr, 0.005, { type: 'hp', f: 5000, attack: 0.002, decay: 0.12, gain: 0.25, gen: rnd });
  }),
  hat: mono(0.15, 3, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'hp', f: 7000, attack: 0.0003, decay: 0.02, gain: 0.7, gen: rnd });
    addModes(d, sr, 0, [[rnd.range(6200, 6800), 0.01, 0.1], [rnd.range(8300, 9000), 0.008, 0.08]]);
  }),
  anvil: mono(1.3, 2, (d, sr) => {
    addModes(d, sr, 0, [[523, 0.8, 0.4], [1342, 0.5, 0.3], [2210, 0.35, 0.2], [3163, 0.25, 0.12], [4400, 0.15, 0.08]]);
  }),
  gong: mono(6.5, 1, (d, sr, rnd) => {
    addModes(d, sr, 0, [[73, 4, 0.4], [110, 3.5, 0.35], [147, 3, 0.3], [196.5, 2.5, 0.25], [262, 2, 0.2], [311, 1.6, 0.15], [415, 1.2, 0.1]]);
    addBurst(d, sr, 0, { type: 'lp', f: 600, attack: 0.002, decay: 0.08, gain: 0.5, gen: rnd });
    const shimmer = new Biquad(sr).set('bp', 3000, 1.5), sw = wander(rnd, sr, 3);
    for (let i = 0; i < d.length; i++) d[i] += shimmer.run(rnd()) * 0.08 * ad(i / sr, 0.6, 1.5) * sw();
  }, LOW),
  // the low brass "braam": detuned saw stacks with a filter that swells open and closes
  braam: mono(5, 1, (d, sr, rnd) => {
    const notes = [mtof(26), mtof(38), mtof(45), mtof(50)], lp = new Biquad(sr), det = [-0.012, -0.004, 0.005, 0.013];
    const ph = new Float64Array(16).map(() => rnd.next01());
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, open = ad(t, 0.35, 1.3);
      if ((i & 31) === 0) lp.set('lp', 120 + 2600 * open, 1.2);
      let x = 0, k = 0;
      for (const f of notes) for (const dd of det) { const fr = f * (1 + dd); ph[k] = (ph[k] + fr / sr) % 1; x += saw(ph[k], fr / sr); k++; }
      d[i] = sat(lp.run(x * 0.12) * ad(t, 0.08, 1.8) * 1.6, 1.8);
    }
  }, LOW),
  // Karplus–Strong pluck for the ostinato
  pluck: mono(1.2, 2, (d, sr, rnd) => {
    const f = 220, L = Math.round(sr / f), buf = new Float32Array(L);
    for (let i = 0; i < L; i++) buf[i] = rnd() * 0.8;
    for (let i = 0, j = 0, prev = 0; i < d.length; i++, j = (j + 1) % L) {
      const y = buf[j];
      buf[j] = (y + prev) * 0.497;
      prev = y;
      d[i] = y;
    }
  }, LOW),
  // bowed low string: saws with vibrato and a slow bow attack
  string: mono(3, 2, (d, sr, rnd) => {
    const f = 220, lp = new Biquad(sr).set('lp', 1600, 0.8), body = new Biquad(sr).set('peak', 500, 1.2, 4);
    let a = rnd.next01(), b = rnd.next01();
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, vib = 1 + 0.004 * Math.sin(TAU * 5.3 * t) * Math.min(1, t * 2);
      const fa = f * vib * 1.003, fb = f * vib * 0.997;
      a = (a + fa / sr) % 1; b = (b + fb / sr) % 1;
      d[i] = body.run(lp.run(saw(a, fa / sr) + saw(b, fb / sr))) * Math.min(1, t / 0.12) * (t > 2.4 ? Math.exp(-(t - 2.4) / 0.15) : 1);
    }
  }, LOW),
  horn: mono(2.6, 1, (d, sr, rnd) => {
    const f = 110, lp = new Biquad(sr);
    let a = rnd.next01(), b = rnd.next01(), c = rnd.next01();
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, open = ad(t, 0.12, 0.9);
      if ((i & 31) === 0) lp.set('lp', 200 + 1800 * open, 1);
      a = (a + f / sr) % 1; b = (b + f * 1.006 / sr) % 1; c = (c + f * 2.003 / sr) % 1;
      d[i] = sat(lp.run(saw(a, f / sr) + saw(b, f / sr) + saw(c, 2 * f / sr) * 0.4) * ad(t, 0.06, 1.1), 1.4);
    }
  }, LOW),
  // FM bell for the breathers
  bell: mono(3.5, 2, (d, sr) => {
    const f = 880;
    let pc = 0, pm = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      pm += TAU * f * 3.5 / sr;
      pc += TAU * f / sr + Math.sin(pm) * 1.8 * Math.exp(-t * 2.5) * TAU * f / sr;
      d[i] = Math.sin(pc) * ad(t, 0.003, 0.9);
    }
  }),
  // a piano with felt between its hammers and strings, on A3: hardly any attack, partials that die the faster the higher they are, the knock of the key
  felt: mono(5, 2, (d, sr, rnd) => {
    const f = 220, partials = [[1, 1, 1.7], [2, 0.42, 1.1], [3, 0.16, 0.7], [4, 0.07, 0.45], [5, 0.03, 0.3]].flatMap(([n, a, decay]) => {
      const at = f * n * Math.sqrt(1 + 0.0004 * n * n); // stiff strings, and two of them for each note
      return [[at * 0.9994, a * 0.55, decay], [at * 1.0007, a * 0.45, decay * 1.25]];
    }).map((p) => [...p, rnd.next01() * TAU]);
    const knock = new Biquad(sr).set('lp', 320, 0.8);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      let y = knock.run(rnd()) * 0.5 * ad(t, 0.004, 0.03);
      for (const [fp, a, decay, ph] of partials) y += Math.sin(TAU * fp * t + ph) * a * Math.exp(-t / decay);
      d[i] = y * Math.min(1, t / 0.009) * Math.min(1, (d.length - i) / (sr * 0.4));
    }
  }, LOW),
  // a falling dissonant cluster: the pilot is down
  fallCluster: mono(4, 1, (d, sr, rnd) => {
    const fs = [mtof(62), mtof(63), mtof(68), mtof(69)], ph = fs.map(() => rnd.next01()), lp = new Biquad(sr).set('lp', 1500, 0.7);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, k = 2 ** (-t * 0.35);
      let x = 0;
      fs.forEach((f, j) => { const fr = f * k; ph[j] = (ph[j] + fr / sr) % 1; x += saw(ph[j], fr / sr); });
      d[i] = lp.run(x * 0.25) * ad(t, 0.4, 1.5);
    }
    const brown = brownGen(rnd), lo = new Biquad(sr).set('lp', 80, 0.7);
    for (let i = 0; i < d.length; i++) d[i] += lo.run(brown()) * ad(i / sr, 0.2, 1.5) * 0.8;
  }, LOW),
};
