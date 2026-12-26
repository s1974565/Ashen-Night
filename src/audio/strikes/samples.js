// The recipes of what is called in: beacon, jets, guns, rail, fields and pods.
import { addBurst, addGrains, addDrop, addThump, addModes, pinkGen, brownGen, Biquad, wander, ad, sat } from '../dsp.js';
import { TAU } from '../../core/math.js';
import { LOW } from '../synth.js';

/** Generated samples for this module. */
export const STRIKE_SAMPLES = {
  beaconBeep: { seconds: 0.14, make([d], sr) {
    let pc = 0, pm = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      pm += TAU * 3136 / sr;
      pc += TAU * 1568 / sr + Math.sin(pm) * 0.8 * Math.exp(-t * 30) * TAU * 1568 / sr;
      d[i] = Math.sin(pc) * ad(t, 0.002, 0.04);
    }
  } },
  // clack: the spike bites, its legs snap out; chirp: it is up and calling
  beaconLand: { seconds: 0.4, variants: 3, make([d], sr, rnd) {
    addThump(d, sr, 0, { f: 280, f2: 90, glide: 0.012, decay: 0.04, gain: 0.9, drive: 1.5 });
    for (const [t, g] of [[0, 1], [0.052, 0.7]]) {
      addBurst(d, sr, t, { type: 'bp', f: rnd.range(1500, 1900), q: 0.8, attack: 0.0003, decay: 0.008, gain: g, gen: rnd, drive: 2 });
      addModes(d, sr, t, [[640, 0.025, 0.35 * g], [1180, 0.05, 0.4 * g], [2650, 0.03, 0.25 * g]]);
    }
    for (const t of [0.12, 0.205]) addDrop(d, sr, t, { f: 1500, rise: 0.9, dur: 0.075, attack: 0.006, decay: 0.05, gain: 0.7 });
  } },
  // turbine roar for flybys (looped; playbackRate gives true doppler on the whole spectrum)
  jetRoar: { ...LOW, seconds: 4, loop: 0.3, peak: 0.85, make([d], sr, rnd) {
    const pink = pinkGen(rnd), brown = brownGen(rnd);
    const lp = new Biquad(sr).set('lp', 2600, 0.6), bp = new Biquad(sr).set('bp', 950, 0.9), lo = new Biquad(sr).set('lp', 160, 0.7);
    const gust = wander(rnd, sr, 4);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, p = pink();
      d[i] = lp.run(p) * 0.9 + bp.run(rnd()) * 0.5 * (0.7 + 0.6 * gust()) + lo.run(brown()) * 1.1
        + (Math.sin(TAU * 2400 * t) * 0.05 + Math.sin(TAU * 3170 * t) * 0.035) * (0.8 + 0.2 * Math.sin(TAU * 7 * t));
    }
  } },
  // gunship cannon run: rounds at ~45 per second
  gatling: { seconds: 1.1, make([d], sr, rnd) {
    const n = 40;
    for (let k = 0; k < n; k++) {
      const t = k / 45 + rnd.range(0, 0.003), g = k < 2 ? 0.7 : 1;
      addBurst(d, sr, t, { type: 'bp', f: rnd.range(700, 1000), q: 0.8, attack: 0.0005, decay: 0.008, gain: g, gen: rnd, drive: 2 });
      addThump(d, sr, t, { f: 120, f2: 60, glide: 0.006, decay: 0.012, gain: 0.6 * g });
    }
    const lp = new Biquad(sr).set('lp', 400, 0.7), brown = brownGen(rnd);
    for (let i = 0; i < d.length; i++) d[i] = sat(d[i] + lp.run(brown()) * 0.3 * ad(i / sr, 0.05, 0.4), 1.5);
  } },
  // railgun capacitor: a rising whine with arcing
  railCharge: { seconds: 1.6, make([d], sr, rnd) {
    const bz = new Biquad(sr).set('bp', 180, 4);
    let ph = 0, pb = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, u = t / 1.6, f = 110 * (3600 / 110) ** (u * u);
      ph += TAU * f / sr;
      pb += TAU * 50 * (1 + u) / sr;
      d[i] = Math.sin(ph) * 0.35 * u + Math.sin(ph * 1.5) * 0.12 * u + bz.run(Math.sign(Math.sin(pb))) * 0.4 * (0.3 + u);
    }
    addGrains(d, sr, rnd, 70, 0.3, 1.58, 0.5, (u) => ({ type: 'bp', f: rnd.range(3000, 7000), q: 2, attack: 0.0002, decay: 0.002, gain: 0.2 + u * 0.5 }));
  } },
  railCrack: { seconds: 3, variants: 2, make([d], sr, rnd) {
    addBurst(d, sr, 0, { type: 'hp', f: 3000, attack: 0.0002, decay: 0.01, gain: 1, gen: rnd, drive: 4 });
    addBurst(d, sr, 0, { type: 'bp', f: 1800, q: 0.6, attack: 0.0005, decay: 0.05, gain: 0.7, gen: rnd, drive: 2 });
    addThump(d, sr, 0, { f: 70, f2: 30, glide: 0.1, attack: 0.002, decay: 0.45, gain: 1, drive: 1.6 });
    addModes(d, sr, 0.003, [[1250, 0.9, 0.12], [1873, 0.7, 0.08], [2651, 0.5, 0.06], [3920, 0.35, 0.04]]); // the rail rings
    addBurst(d, sr, 0.02, { type: 'hp', f: 6000, attack: 0.05, decay: 0.5, gain: 0.12, gen: rnd }); // ionized air
  } },
  empZap: { seconds: 2.4, variants: 2, make([d], sr, rnd) {
    let pc = 0, pm = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, c = 2600 * Math.exp(-t * 3) + 60;
      pm += TAU * c * 0.5 / sr;
      pc += TAU * c / sr + Math.sin(pm) * 3 * TAU * c / sr;
      d[i] = Math.sin(pc) * ad(t, 0.002, 0.35) * 0.5;
    }
    addThump(d, sr, 0, { f: 80, f2: 32, glide: 0.06, decay: 0.3, gain: 0.9, drive: 1.5 });
    addBurst(d, sr, 0, { type: 'hp', f: 2500, attack: 0.0003, decay: 0.02, gain: 0.8, gen: rnd, drive: 2 });
    addGrains(d, sr, rnd, 120, 0, 2.2, 1.6, (u) => ({ type: 'bp', f: rnd.range(2500, 8000), q: 3, attack: 0.0002, decay: 0.002, gain: (1 - u) * 0.6 }));
  } },
  // electric arcing buzz (EMP field, lightning build-up)
  arcBuzz: { seconds: 2, loop: 0.1, peak: 0.8, make([d], sr, rnd) {
    const bp = new Biquad(sr).set('bp', 1200, 1.2), lvl = wander(rnd, sr, 8);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      ph += TAU * 100 / sr;
      d[i] = bp.run(Math.sign(Math.sin(ph)) * (0.4 + lvl())) * 0.6 + Math.sin(ph) * 0.15;
    }
    addGrains(d, sr, rnd, 160, 0, 2, 1, () => ({ type: 'hp', f: 3500, attack: 0.0002, decay: 0.0015, gain: rnd.range(0.1, 0.7) }));
  } },
  shieldHum: { seconds: 3, loop: 0.3, peak: 0.7, make(chs, sr) {
    const [d] = chs;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      d[i] = Math.sin(TAU * 220 * t) * 0.4 + Math.sin(TAU * 221.3 * t) * 0.3 + Math.sin(TAU * 330.4 * t) * 0.2 * (0.6 + 0.4 * Math.sin(TAU * 0.7 * t))
        + Math.sin(TAU * 440 * t) * 0.08 * (0.5 + 0.5 * Math.sin(TAU * 1.3 * t));
    }
  } },
  shieldUp: { seconds: 1.4, make([d], sr, rnd) {
    [330, 495, 660, 990].forEach((f, k) => {
      let ph = 0;
      for (let i = Math.floor(k * 0.06 * sr); i < d.length; i++) {
        const t = i / sr - k * 0.06;
        ph += TAU * f * (0.8 + 0.2 * Math.min(1, t / 0.3)) / sr;
        d[i] += Math.sin(ph) * ad(t, 0.12, 0.5) * 0.25;
      }
    });
    addBurst(d, sr, 0, { type: 'bp', f: 600, f2: 3000, q: 1, attack: 0.25, decay: 0.15, gain: 0.4, gen: rnd });
  } },
  shieldDeflect: { seconds: 0.6, variants: 4, make([d], sr, rnd) {
    let pc = 0, pm = 0;
    const f0 = rnd.range(800, 1100);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, f = f0 * (1 - 0.3 * Math.min(1, t / 0.3));
      pm += TAU * f * 1.4 / sr;
      pc += TAU * f / sr + Math.sin(pm) * 2 * Math.exp(-t * 12) * TAU * f / sr;
      d[i] = Math.sin(pc) * ad(t, 0.002, 0.12);
    }
    addGrains(d, sr, rnd, 20, 0, 0.2, 1.5, () => ({ type: 'hp', f: 4000, attack: 0.0002, decay: 0.0015, gain: 0.4 }));
  } },
  fireLoop: { ...LOW, seconds: 4, channels: 2, loop: 0.3, peak: 0.8, make(chs, sr, rnd) {
    chs.forEach((d) => {
      const lp = new Biquad(sr).set('lp', 600, 0.7), bp = new Biquad(sr).set('bp', 1400, 0.7), fl = wander(rnd, sr, 6), brown = brownGen(rnd);
      for (let i = 0; i < d.length; i++) d[i] = lp.run(brown()) * (0.5 + 0.8 * fl()) + bp.run(rnd()) * 0.15 * fl();
      addGrains(d, sr, rnd, 260, 0, 4, 1, () => ({
        type: rnd.next01() < 0.7 ? 'hp' : 'bp', f: rnd.range(1500, 5000), q: 1, attack: 0.0002,
        decay: rnd.range(0.001, 0.006), gain: rnd.range(0.1, 0.9) ** 2,
      }));
    });
  } },
  stasisHum: { seconds: 3, loop: 0.3, peak: 0.7, make([d], sr, rnd) {
    const bp = new Biquad(sr).set('bp', 500, 2);
    let a = 0, b = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, vib = 1 + 0.03 * Math.sin(TAU * 0.5 * t);
      a += TAU * 110 * vib / sr;
      b += TAU * 111.6 / sr;
      d[i] = (Math.asin(Math.sin(a)) + Math.asin(Math.sin(b))) * 0.3 + bp.run(rnd()) * 0.2 * (0.5 + 0.5 * Math.sin(TAU * 0.33 * t));
    }
  } },
  lanceLoop: { seconds: 3, loop: 0.2, peak: 0.85, make([d], sr, rnd) {
    const bp = new Biquad(sr).set('bp', 2200, 0.7), lo = new Biquad(sr).set('lp', 200, 0.7), brown = brownGen(rnd);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      ph = (ph + 55 / sr) % 1;
      d[i] = (2 * ph - 1) * 0.3 + bp.run(rnd()) * 0.5 + lo.run(brown()) * 1.2;
    }
    addGrains(d, sr, rnd, 200, 0, 3, 1, () => ({ type: 'hp', f: 3000, attack: 0.0002, decay: 0.002, gain: rnd.range(0.1, 0.5) }));
  } },
  // drop pod re-entry: a roar that swells to the moment of impact
  podFall: { ...LOW, seconds: 3, make([d], sr, rnd) {
    const bp = new Biquad(sr), lo = new Biquad(sr).set('lp', 180, 0.7), brown = brownGen(rnd);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, u = t / 3;
      if ((i & 31) === 0) bp.set('bp', 300 + 1400 * u * u, 0.9);
      d[i] = (bp.run(rnd()) * 0.8 + lo.run(brown()) * 1.2 + Math.sin(TAU * (900 - 500 * u) * t) * 0.05) * u ** 2.2;
    }
  } },
  podClang: { seconds: 1.6, variants: 3, make([d], sr, rnd) {
    const k = rnd.range(0.95, 1.05);
    addModes(d, sr, 0, [[148 * k, 0.6, 0.5], [233 * k, 0.45, 0.35], [411 * k, 0.3, 0.25], [690 * k, 0.2, 0.18], [1130 * k, 0.12, 0.1]]);
    for (const t of [0.32, 0.44]) addModes(d, sr, t, [[1700 * k, 0.02, 0.4], [2900 * k, 0.012, 0.25]]); // latches
    addBurst(d, sr, 0.5, { type: 'hp', f: 3500, attack: 0.02, decay: 0.25, gain: 0.35, gen: rnd }); // pressure release
  } },
};
