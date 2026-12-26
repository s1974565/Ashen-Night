// What the swarm is made of: the recipes of its beds, voices, steps and deaths.
import {
  addBurst, addGrains, addDrop, addThump, addModes, brownGen, Biquad, onePole, wander, ad, scatter, sat,
} from '../dsp.js';
import { TAU } from '../../core/math.js';
import { LOW } from '../synth.js';

/** Formant voice: a buzzy source (saw with jitter) through two bandpass formants; for shrieks, bellows, roars. */
function voiceInto(d, sr, rnd, { f0, f1, dur, at = 0, formants, growl = 0, attack = 0.05, decay = 0.3, gain = 1, breath = 0.2 }) {
  const fs = formants.map(([f, q]) => new Biquad(sr).set('bp', f, q));
  const jit = onePole(sr, 30), gr = wander(rnd, sr, 40);
  let ph = 0;
  const i0 = Math.floor(at * sr), n = Math.min(d.length - i0, Math.floor(dur * sr));
  for (let i = 0; i < n; i++) {
    const t = i / sr, u = t / dur;
    const f = (f0 * (f1 / f0) ** u) * (1 + jit(rnd()) * 0.08);
    ph = (ph + f / sr) % 1;
    const src = (2 * ph - 1) * (1 - growl + growl * 2 * gr()) + rnd() * breath;
    let y = 0;
    for (const b of fs) y += b.run(src);
    d[i0 + i] += sat(y * gain * ad(t, attack, decay), 1.5);
  }
}

/** Seconds a thorn tower's charge lasts as rendered. */
export const THORN_CHARGE = 0.8;

/** Generated samples for this module. */
export const CREATURE_SAMPLES = {
  // thousands of chitin feet: the swarm bed (stereo, decorrelated)
  skitterBed: { ...LOW, seconds: 6, channels: 2, loop: 0.3, peak: 0.8, make(chs, sr, rnd) {
    chs.forEach((d) => scatter(rnd, 1700, 0, 6, 1, (t) => {
      const g = rnd.range(0.05, 0.5) ** 1.5;
      addBurst(d, sr, t, { type: 'bp', f: rnd.range(1800, 6500), q: 2, attack: 0.0002, decay: rnd.range(0.0008, 0.003), gain: g, gen: rnd });
      if (rnd.next01() < 0.12) addBurst(d, sr, t, { type: 'bp', f: rnd.range(500, 900), q: 1.5, attack: 0.0005, decay: 0.004, gain: g * 0.8, gen: rnd });
    }));
  } },
  // a cloud of wings
  buzzBed: { ...LOW, seconds: 4, channels: 2, loop: 0.25, peak: 0.8, make(chs, sr, rnd) {
    chs.forEach((d) => {
      for (let w = 0; w < 7; w++) {
        const f = rnd.range(150, 230), beat = rnd.range(18, 30), wob = wander(rnd, sr, 3);
        let ph = rnd.next01(), fr = f;
        for (let i = 0; i < d.length; i++) {
          if ((i & 31) === 0) fr = f * (1 + (wob() - 0.5) * 0.12);
          ph = (ph + fr / sr) % 1;
          const tri = Math.abs(ph * 2 - 1) * 2 - 1;
          d[i] += tri * (0.6 + 0.4 * Math.sin(TAU * beat * i / sr + w)) * 0.13;
        }
      }
      const bp = new Biquad(sr).set('bp', 700, 0.5);
      for (let i = 0; i < d.length; i++) d[i] = bp.run(d[i]) * 2 + d[i] * 0.4;
    });
  } },
  miteChitter: { seconds: 0.3, variants: 5, make([d], sr, rnd) {
    const n = 3 + Math.floor(rnd.next01() * 5);
    for (let k = 0; k < n; k++) {
      addBurst(d, sr, k * rnd.range(0.012, 0.025), {
        type: 'bp', f: rnd.range(3500, 5500), q: 3, attack: 0.0002, decay: 0.002, gain: 0.7, gen: rnd,
      });
    }
    voiceInto(d, sr, rnd, {
      f0: rnd.range(2200, 2800), f1: rnd.range(3000, 3600), dur: 0.08, at: 0.05,
      formants: [[3200, 4]], attack: 0.005, decay: 0.03, gain: 0.5, breath: 0.1,
    });
  } },
  leaperShriek: { seconds: 0.7, variants: 4, make([d], sr, rnd) {
    voiceInto(d, sr, rnd, {
      f0: rnd.range(420, 560), f1: rnd.range(1300, 1600), dur: 0.55, formants: [[1250, 3], [2700, 4]],
      growl: 0.4, attack: 0.06, decay: 0.16, gain: 1.4, breath: 0.3,
    });
  } },
  beetleClick: { seconds: 0.5, variants: 4, make([d], sr, rnd) {
    const rate = rnd.range(22, 30);
    for (let k = 0; k < 9; k++) {
      addBurst(d, sr, k / rate, {
        type: 'bp', f: rnd.range(1000, 1500), q: 2, attack: 0.0004, decay: 0.004, gain: 0.8 - k * 0.06, gen: rnd,
      });
    }
    voiceInto(d, sr, rnd, { f0: 90, f1: 70, dur: 0.4, formants: [[300, 2], [800, 3]], growl: 0.7, attack: 0.04, decay: 0.15, gain: 0.5 });
  } },
  spitLaunch: { seconds: 0.6, variants: 4, make([d], sr, rnd) {
    scatter(rnd, 6, 0, 0.12, 1, (t) => addDrop(d, sr, t, { f: rnd.range(280, 520), attack: 0.002, gain: 0.4 }));
    addThump(d, sr, 0.12, { f: 420, f2: 110, glide: 0.03, decay: 0.05, gain: 0.8 });
    addBurst(d, sr, 0.12, { type: 'bp', f: 900, f2: 400, q: 1.2, attack: 0.002, decay: 0.06, gain: 0.7, gen: rnd });
  } },
  spitSplat: { seconds: 0.9, variants: 4, make([d], sr, rnd) {
    addBurst(d, sr, 0, { type: 'bp', f: rnd.range(1200, 1700), q: 0.9, attack: 0.001, decay: 0.07, gain: 0.9, gen: rnd, drive: 2 });
    addThump(d, sr, 0, { f: 200, f2: 70, glide: 0.02, decay: 0.06, gain: 0.6 });
    scatter(rnd, 20, 0.02, 0.6, 1.5, (t) => addModes(d, sr, t, [[rnd.range(600, 1600), 0.008, 0.25]]));
    addBurst(d, sr, 0.03, { type: 'hp', f: 5000, attack: 0.05, decay: 0.2, gain: 0.25, gen: rnd }); // acid hiss
  } },
  fuseTick: { seconds: 0.05, variants: 3, make([d], sr, rnd) {
    addModes(d, sr, 0, [[rnd.range(2300, 2600), 0.01, 0.7], [rnd.range(4800, 5200), 0.006, 0.3]]);
  } },
  chargerBellow: { ...LOW, seconds: 1.5, variants: 3, make([d], sr, rnd) {
    voiceInto(d, sr, rnd, {
      f0: rnd.range(62, 74), f1: rnd.range(95, 110), dur: 1.2, formants: [[380, 2.5], [900, 3], [140, 1.5]],
      growl: 0.85, attack: 0.18, decay: 0.45, gain: 1.6, breath: 0.4,
    });
  } },
  stampede: { ...LOW, seconds: 0.9, loop: 0.05, peak: 0.85, make([d], sr, rnd) {
    for (let k = 0; k < 6; k++) {
      const t = k / 7 + rnd.range(-0.01, 0.01);
      addThump(d, sr, t, { f: rnd.range(85, 100), f2: 40, glide: 0.02, decay: 0.05, gain: 0.9, drive: 2 });
      addBurst(d, sr, t, { type: 'lp', f: 700, attack: 0.002, decay: 0.03, gain: 0.5, gen: rnd });
    }
  } },
  flyerDive: { seconds: 0.9, variants: 3, make([d], sr, rnd) {
    voiceInto(d, sr, rnd, {
      f0: rnd.range(1500, 1800), f1: rnd.range(700, 900), dur: 0.7, formants: [[1600, 3], [3100, 5]],
      growl: 0.3, attack: 0.08, decay: 0.2, gain: 1, breath: 0.5,
    });
  } },
  reaverCharge: { seconds: 0.9, variants: 3, make([d], sr, rnd) {
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, f = 180 * (2000 / 180) ** Math.min(1, t / 0.7);
      ph += TAU * f / sr;
      d[i] = (Math.sin(ph) * 0.5 + Math.sin(ph * 1.5) * 0.25) * ad(t, 0.5, 0.06);
    }
    addGrains(d, sr, rnd, 30, 0.2, 0.7, 0.6, () => ({ type: 'hp', f: 4000, attack: 0.0002, decay: 0.002, gain: rnd.range(0.1, 0.4) }));
  } },
  // a thorn tower drawing itself up: its stalk creaks faster and higher while the bulb begins to hum
  thornCharge: { ...LOW, seconds: THORN_CHARGE + 0.06, variants: 3, make([d], sr, rnd) {
    const res = [[420, 9], [1150, 11], [2100, 12]].map(([f, q]) => [new Biquad(sr), f * rnd.range(0.94, 1.06), q]);
    let stick = 0, hum = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, u = Math.min(1, t / THORN_CHARGE);
      if ((i & 63) === 0) for (const [bq, f, q] of res) bq.set('bp', f * (1 + 0.6 * u), q);
      stick += (22 + 95 * u * u) * (1 + rnd() * 0.25) / sr;
      const x = stick % 1 < 0.08 ? 0.6 + rnd() * 0.4 : 0;
      let creak = 0;
      for (const [bq] of res) creak += bq.run(x);
      hum += TAU * 98 * 2.2 ** u / sr;
      const glow = (Math.sin(hum) + Math.sin(hum * 2.01) * 0.5 + Math.sin(hum * 3) * 0.25) * u * (0.8 + 0.2 * Math.sin(TAU * 24 * t));
      d[i] = (creak * 3 * (0.5 + 0.5 * u) + glow * 0.3) * Math.min(1, t / 0.03) * Math.min(1, (THORN_CHARGE + 0.06 - t) / 0.06);
    }
  } },
  // one of its spikes: a dry snap and a thin splinter of a chirp
  thornShot: { seconds: 0.25, variants: 5, make([d], sr, rnd) {
    addBurst(d, sr, 0, { type: 'bp', f: rnd.range(2600, 3400), q: 1.2, attack: 0.0002, decay: 0.007, gain: 1, gen: rnd, drive: 2.5 });
    addThump(d, sr, 0, { f: rnd.range(2300, 2700), f2: 640, glide: 0.018, attack: 0.0006, decay: 0.03, gain: 0.55 });
    addThump(d, sr, 0, { f: 280, f2: 110, glide: 0.01, decay: 0.03, gain: 0.7 });
  } },
  // the mine's igniter: a hollow double-struck clack, nothing like the bomber's thin tick
  mineTick: { seconds: 0.09, variants: 3, make([d], sr, rnd) {
    const f = rnd.range(1080, 1160);
    for (const [t, g] of [[0, 1], [0.034, 0.8]]) {
      addModes(d, sr, t, [[f, 0.009, 0.8 * g], [f * 1.62, 0.006, 0.45 * g]]);
      addBurst(d, sr, t, { type: 'hp', f: 3500, attack: 0.0002, decay: 0.002, gain: 0.4 * g, gen: rnd });
    }
  } },
  // energy bolt: FM zap with a falling carrier
  reaverBolt: { seconds: 0.55, variants: 4, make([d], sr, rnd) {
    let pc = 0, pm = 0;
    const c0 = rnd.range(800, 1000);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, c = c0 * Math.exp(-t * 4) + 150;
      pm += TAU * c * 1.41 / sr;
      pc += TAU * c / sr + Math.sin(pm) * 6 * Math.exp(-t * 9) / sr * 800;
      d[i] = Math.sin(pc) * ad(t, 0.003, 0.12);
    }
    addBurst(d, sr, 0, { type: 'hp', f: 3000, attack: 0.0005, decay: 0.02, gain: 0.5, gen: rnd });
    addThump(d, sr, 0, { f: 160, f2: 70, glide: 0.02, decay: 0.05, gain: 0.5 });
  } },
  boltSplash: { seconds: 0.6, variants: 4, make([d], sr, rnd) {
    addThump(d, sr, 0, { f: 240, f2: 80, glide: 0.02, decay: 0.04, gain: 0.7 });
    addGrains(d, sr, rnd, 40, 0, 0.4, 1.8, (u) => ({ type: 'bp', f: rnd.range(3000, 7000), q: 3, attack: 0.0002, decay: 0.002, gain: (1 - u) * 0.6 }));
    addBurst(d, sr, 0, { type: 'hp', f: 2500, attack: 0.003, decay: 0.09, gain: 0.4, gen: rnd });
  } },
  mortarThoomp: { seconds: 1.1, variants: 3, make([d], sr, rnd) {
    addThump(d, sr, 0, { f: rnd.range(85, 100), f2: 40, glide: 0.04, decay: 0.12, gain: 1, drive: 2 });
    addBurst(d, sr, 0, { type: 'bp', f: 320, q: 1, attack: 0.002, decay: 0.12, gain: 0.8, gen: rnd, drive: 1.5 });
    addBurst(d, sr, 0.05, { type: 'hp', f: 1500, f2: 5000, attack: 0.2, decay: 0.15, gain: 0.25, gen: rnd }); // shell leaving
  } },
  broodGurgle: { ...LOW, seconds: 1.3, variants: 3, make([d], sr, rnd) {
    voiceInto(d, sr, rnd, { f0: 55, f1: 48, dur: 1.1, formants: [[250, 2], [600, 3]], growl: 0.9, attack: 0.15, decay: 0.4, gain: 1.2, breath: 0.5 });
    scatter(rnd, 25, 0.1, 1.1, 1, (t) => addModes(d, sr, t, [[rnd.range(200, 600), 0.02, 0.3]]));
  } },
  nestThrob: { ...LOW, seconds: 2.4, loop: 0.1, peak: 0.85, make([d], sr, rnd) {
    for (const t of [0.1, 0.38, 1.3, 1.58]) addThump(d, sr, t, { f: 70, f2: 38, glide: 0.05, decay: 0.12, gain: t % 1.2 < 0.2 ? 1 : 0.7, drive: 1.4 });
    const lp = new Biquad(sr).set('lp', 500, 1), wob = wander(rnd, sr, 2);
    for (let i = 0; i < d.length; i++) d[i] += lp.run(rnd()) * 0.15 * wob();
  } },
  // colossus foot: sub quake, ground crunch and a far creak of the body
  colossusStep: { ...LOW, seconds: 2.6, variants: 4, make([d], sr, rnd) {
    const brown = brownGen(rnd), lp = new Biquad(sr).set('lp', 70, 0.7);
    addThump(d, sr, 0, { f: rnd.range(34, 40), f2: 21, glide: 0.15, attack: 0.01, decay: 0.55, gain: 1, drive: 1.6 });
    for (let i = 0; i < d.length; i++) d[i] += lp.run(brown()) * ad(i / sr, 0.02, 0.7) * 1.2;
    addBurst(d, sr, 0.005, { type: 'bp', f: 420, q: 0.8, attack: 0.003, decay: 0.15, gain: 0.5, gen: rnd, drive: 2 });
    addGrains(d, sr, rnd, 30, 0.05, 1.5, 1.6, (u) => ({ type: 'lp', f: rnd.range(600, 1500), attack: 0.001, decay: 0.01, gain: (1 - u) * 0.25 }));
  } },
  colossusRoar: { ...LOW, seconds: 4.2, variants: 2, make([d], sr, rnd) {
    voiceInto(d, sr, rnd, { f0: 40, f1: 34, dur: 3.8, formants: [[180, 2], [420, 3], [950, 4]], growl: 0.9, attack: 0.5, decay: 1.2, gain: 1.6, breath: 0.35 });
    voiceInto(d, sr, rnd, { f0: 61, f1: 52, dur: 3.4, at: 0.25, formants: [[300, 3], [700, 4]], growl: 0.7, attack: 0.6, decay: 1, gain: 0.7, breath: 0.2 });
  } },
  // a foot of a walking mountain: hardly a tone, a shove of air that rolls on, then gravel coming down
  massifStep: { ...LOW, seconds: 4.2, variants: 3, make([d], sr, rnd) {
    const brown = brownGen(rnd), lp = new Biquad(sr).set('lp', 52, 0.8), roll = wander(rnd, sr, 5);
    addThump(d, sr, 0, { f: rnd.range(27, 31), f2: 16, glide: 0.25, attack: 0.02, decay: 0.95, gain: 1, drive: 2 });
    addThump(d, sr, 0.16, { f: 46, f2: 24, glide: 0.1, attack: 0.01, decay: 0.3, gain: 0.45, drive: 1.6 }); // the rest of the weight follows
    for (let i = 0; i < d.length; i++) d[i] += lp.run(brown()) * ad(i / sr, 0.05, 1.3) * (0.7 + 0.9 * roll());
    addBurst(d, sr, 0.01, { type: 'bp', f: 260, q: 0.7, attack: 0.008, decay: 0.3, gain: 0.45, gen: rnd, drive: 2 });
    addGrains(d, sr, rnd, 55, 0.15, 3.2, 1.5, (u) => ({ type: 'lp', f: rnd.range(400, 1200), attack: 0.001, decay: 0.016, gain: (1 - u) * 0.2 }));
  } },
  // its horn: a shift siren blown through a hundred metres of pipe, two notes that sag, iron ringing along
  massifHorn: { ...LOW, seconds: 7, variants: 2, make([d], sr, rnd) {
    for (const [f0, f1, at, dur, gain] of [[55, 52, 0, 3.1, 1], [82.4, 77, 0.05, 3, 0.55], [41.2, 36.7, 3, 3.6, 1.15], [61.7, 55, 3.05, 3.4, 0.6]]) {
      voiceInto(d, sr, rnd, { f0, f1, dur, at, formants: [[110, 1.6], [330, 4], [560, 6]], growl: 0.25, attack: 0.55, decay: 1.6, gain, breath: 0.12 });
    }
    const pipe = [[88, 1.1], [147, 0.9], [233, 0.6], [391, 0.35]].map(([f, decay], i) => [f * rnd.range(0.98, 1.02), decay, 0.16 / (1 + i * 0.5)]);
    for (const at of [0.1, 3.05]) addModes(d, sr, at, pipe);
    addBurst(d, sr, 0, { type: 'bp', f: 700, f2: 300, q: 0.7, attack: 0.5, decay: 1.4, gain: 0.16, gen: rnd }); // steam
  } },
  // structural strain: stick-slip friction through hull resonances
  creak: { ...LOW, seconds: 1.8, variants: 5, make([d], sr, rnd) {
    const res = [[300, 500, 12], [900, 1300, 14], [1900, 2400, 16]].map(([lo, hi, q]) => new Biquad(sr).set('bp', rnd.range(lo, hi), q));
    const dur = rnd.range(0.8, 1.5), rate = wander(rnd, sr, 6);
    let ph = 0;
    for (let i = 0; i < Math.min(d.length, dur * sr); i++) {
      const t = i / sr, u = t / dur;
      ph += (25 + 70 * rate()) / sr;
      const stick = ph % 1 < 0.08 ? 1 : 0;
      const x = stick * (0.6 + rnd() * 0.4);
      d[i] = (res[0].run(x) * 1 + res[1].run(x) * 0.7 + res[2].run(x) * 0.4) * Math.sin(Math.PI * u) ** 0.7;
    }
  } },
  burrow: { seconds: 0.8, variants: 4, make([d], sr, rnd) {
    addBurst(d, sr, 0, { type: 'lp', f: 900, f2: 300, attack: 0.01, decay: 0.12, gain: 0.8, gen: rnd });
    addGrains(d, sr, rnd, 18, 0, 0.5, 1.4, (u) => ({ type: 'bp', f: rnd.range(600, 1800), q: 1.2, attack: 0.0005, decay: 0.006, gain: (1 - u) * 0.5 }));
    for (let k = 0; k < 4; k++) addBurst(d, sr, 0.2 + k * 0.02, { type: 'bp', f: 4500, q: 3, attack: 0.0002, decay: 0.002, gain: 0.4, gen: rnd });
  } },
  squish: { seconds: 0.4, variants: 5, make([d], sr, rnd) {
    addBurst(d, sr, 0, { type: 'bp', f: rnd.range(1800, 2600), q: 1.4, attack: 0.0003, decay: 0.008, gain: 0.8, gen: rnd, drive: 3 });
    addBurst(d, sr, 0.004, { type: 'bp', f: rnd.range(600, 900), q: 1, attack: 0.001, decay: 0.04, gain: 0.8, gen: rnd });
    addThump(d, sr, 0.002, { f: 220, f2: 90, glide: 0.015, decay: 0.03, gain: 0.5 });
    scatter(rnd, 6, 0.02, 0.2, 1, (t) => addModes(d, sr, t, [[rnd.range(500, 1200), 0.01, 0.2]]));
  } },
  crunchBig: { seconds: 1, variants: 4, make([d], sr, rnd) {
    addBurst(d, sr, 0, { type: 'bp', f: rnd.range(1200, 1800), q: 1, attack: 0.0004, decay: 0.02, gain: 1, gen: rnd, drive: 3 });
    addModes(d, sr, 0, [[rnd.range(300, 420), 0.05, 0.5], [rnd.range(700, 900), 0.03, 0.35], [rnd.range(1500, 1900), 0.02, 0.2]]);
    addThump(d, sr, 0, { f: 130, f2: 50, glide: 0.03, decay: 0.12, gain: 0.9, drive: 1.5 });
    addBurst(d, sr, 0.01, { type: 'lp', f: 700, attack: 0.003, decay: 0.12, gain: 0.7, gen: rnd });
    addGrains(d, sr, rnd, 16, 0.05, 0.7, 1.5, (u) => ({ type: 'bp', f: rnd.range(800, 2500), q: 1, attack: 0.0004, decay: 0.006, gain: (1 - u) * 0.35 }));
  } },
};
