// What the swarm is made of: the recipes of its beds, voices, steps and deaths.
import type { Modes, RandomSource } from '../dsp.ts';
import type { Recipes } from '../synth.ts';
import {
  addBurst, addGrains, addDrop, addThump, addModes, brownGen, Biquad, onePole, wander, ad, scatter, sat,
} from '../dsp.ts';
import { TAU } from '../../core/math.ts';
import { LOW } from '../synth.ts';

/** Formant voice: a buzzy source (saw with jitter) through two bandpass formants; for shrieks, bellows, roars. */
type CreatureVoice = {
  f0: number; f1: number; dur: number; at?: number; formants: Modes;
  growl?: number; attack?: number; decay?: number; gain?: number; breath?: number;
};

function voiceInto(
  samples: Float32Array, sampleRate: number, random: RandomSource,
  { f0, f1, dur: duration, at = 0, formants, growl = 0, attack = 0.05, decay = 0.3, gain = 1, breath = 0.2 }: CreatureVoice
) {
  const fs = formants.map(([frequency, resonance]) => new Biquad(sampleRate).set('bp', frequency, resonance));
  const jit = onePole(sampleRate, 30), gr = wander(random, sampleRate, 40);
  let phase = 0;
  const i0 = Math.floor(at * sampleRate), count = Math.min(samples.length - i0, Math.floor(duration * sampleRate));
  for (let index = 0; index < count; index++) {
    const time = index / sampleRate, fraction = time / duration;
    const frequency = (f0 * (f1 / f0) ** fraction) * (1 + jit(random()) * 0.08);
    phase = (phase + frequency / sampleRate) % 1;
    const source = (2 * phase - 1) * (1 - growl + growl * 2 * gr()) + random() * breath;
    let y = 0;
    for (const filter of fs) y += filter.run(source);
    samples[i0 + index] += sat(y * gain * ad(time, attack, decay), 1.5);
  }
}

/** Seconds a thorn tower's charge lasts as rendered. */
export const THORN_CHARGE = 0.8;

/** Generated samples for this module. */
export const CREATURE_SAMPLES: Recipes = {
  // thousands of chitin feet: the swarm bed (stereo, decorrelated)
  skitterBed: { ...LOW, seconds: 6, channels: 2, loop: 0.3, peak: 0.8, make(channels, sampleRate, random) {
    channels.forEach((samples) => scatter(random, 1700, 0, 6, 1, (time) => {
      const levelGain = random.range(0.05, 0.5) ** 1.5;
      addBurst(samples, sampleRate, time, { type: 'bp', f: random.range(1800, 6500), q: 2, attack: 0.0002, decay: random.range(0.0008, 0.003), gain: levelGain, gen: random });
      if (random.next01() < 0.12) addBurst(samples, sampleRate, time, { type: 'bp', f: random.range(500, 900), q: 1.5, attack: 0.0005, decay: 0.004, gain: levelGain * 0.8, gen: random });
    }));
  } },
  // a cloud of wings
  buzzBed: { ...LOW, seconds: 4, channels: 2, loop: 0.25, peak: 0.8, make(channels, sampleRate, random) {
    channels.forEach((samples) => {
      for (let whiteSample = 0; whiteSample < 7; whiteSample++) {
        const frequency = random.range(150, 230), beat = random.range(18, 30), wob = wander(random, sampleRate, 3);
        let phase = random.next01(), fr = frequency;
        for (let index = 0; index < samples.length; index++) {
          if ((index & 31) === 0) fr = frequency * (1 + (wob() - 0.5) * 0.12);
          phase = (phase + fr / sampleRate) % 1;
          const tri = Math.abs(phase * 2 - 1) * 2 - 1;
          samples[index] += tri * (0.6 + 0.4 * Math.sin(TAU * beat * index / sampleRate + whiteSample)) * 0.13;
        }
      }
      const bp = new Biquad(sampleRate).set('bp', 700, 0.5);
      for (let index = 0; index < samples.length; index++) samples[index] = bp.run(samples[index]) * 2 + samples[index] * 0.4;
    });
  } },
  miteChitter: { seconds: 0.3, variants: 5, make([samples], sampleRate, random) {
    const count = 3 + Math.floor(random.next01() * 5);
    for (let index = 0; index < count; index++) {
      addBurst(samples, sampleRate, index * random.range(0.012, 0.025), {
        type: 'bp', f: random.range(3500, 5500), q: 3, attack: 0.0002, decay: 0.002, gain: 0.7, gen: random,
      });
    }
    voiceInto(samples, sampleRate, random, {
      f0: random.range(2200, 2800), f1: random.range(3000, 3600), dur: 0.08, at: 0.05,
      formants: [[3200, 4]], attack: 0.005, decay: 0.03, gain: 0.5, breath: 0.1,
    });
  } },
  leaperShriek: { seconds: 0.7, variants: 4, make([samples], sampleRate, random) {
    voiceInto(samples, sampleRate, random, {
      f0: random.range(420, 560), f1: random.range(1300, 1600), dur: 0.55, formants: [[1250, 3], [2700, 4]],
      growl: 0.4, attack: 0.06, decay: 0.16, gain: 1.4, breath: 0.3,
    });
  } },
  beetleClick: { seconds: 0.5, variants: 4, make([samples], sampleRate, random) {
    const rate = random.range(22, 30);
    for (let index = 0; index < 9; index++) {
      addBurst(samples, sampleRate, index / rate, {
        type: 'bp', f: random.range(1000, 1500), q: 2, attack: 0.0004, decay: 0.004, gain: 0.8 - index * 0.06, gen: random,
      });
    }
    voiceInto(samples, sampleRate, random, { f0: 90, f1: 70, dur: 0.4, formants: [[300, 2], [800, 3]], growl: 0.7, attack: 0.04, decay: 0.15, gain: 0.5 });
  } },
  spitLaunch: { seconds: 0.6, variants: 4, make([samples], sampleRate, random) {
    scatter(random, 6, 0, 0.12, 1, (time) => addDrop(samples, sampleRate, time, { f: random.range(280, 520), attack: 0.002, gain: 0.4 }));
    addThump(samples, sampleRate, 0.12, { f: 420, f2: 110, glide: 0.03, decay: 0.05, gain: 0.8 });
    addBurst(samples, sampleRate, 0.12, { type: 'bp', f: 900, f2: 400, q: 1.2, attack: 0.002, decay: 0.06, gain: 0.7, gen: random });
  } },
  spitSplat: { seconds: 0.9, variants: 4, make([samples], sampleRate, random) {
    addBurst(samples, sampleRate, 0, { type: 'bp', f: random.range(1200, 1700), q: 0.9, attack: 0.001, decay: 0.07, gain: 0.9, gen: random, drive: 2 });
    addThump(samples, sampleRate, 0, { f: 200, f2: 70, glide: 0.02, decay: 0.06, gain: 0.6 });
    scatter(random, 20, 0.02, 0.6, 1.5, (time) => addModes(samples, sampleRate, time, [[random.range(600, 1600), 0.008, 0.25]]));
    addBurst(samples, sampleRate, 0.03, { type: 'hp', f: 5000, attack: 0.05, decay: 0.2, gain: 0.25, gen: random }); // acid hiss
  } },
  fuseTick: { seconds: 0.05, variants: 3, make([samples], sampleRate, random) {
    addModes(samples, sampleRate, 0, [[random.range(2300, 2600), 0.01, 0.7], [random.range(4800, 5200), 0.006, 0.3]]);
  } },
  chargerBellow: { ...LOW, seconds: 1.5, variants: 3, make([samples], sampleRate, random) {
    voiceInto(samples, sampleRate, random, {
      f0: random.range(62, 74), f1: random.range(95, 110), dur: 1.2, formants: [[380, 2.5], [900, 3], [140, 1.5]],
      growl: 0.85, attack: 0.18, decay: 0.45, gain: 1.6, breath: 0.4,
    });
  } },
  stampede: { ...LOW, seconds: 0.9, loop: 0.05, peak: 0.85, make([samples], sampleRate, random) {
    for (let index = 0; index < 6; index++) {
      const time = index / 7 + random.range(-0.01, 0.01);
      addThump(samples, sampleRate, time, { f: random.range(85, 100), f2: 40, glide: 0.02, decay: 0.05, gain: 0.9, drive: 2 });
      addBurst(samples, sampleRate, time, { type: 'lp', f: 700, attack: 0.002, decay: 0.03, gain: 0.5, gen: random });
    }
  } },
  flyerDive: { seconds: 0.9, variants: 3, make([samples], sampleRate, random) {
    voiceInto(samples, sampleRate, random, {
      f0: random.range(1500, 1800), f1: random.range(700, 900), dur: 0.7, formants: [[1600, 3], [3100, 5]],
      growl: 0.3, attack: 0.08, decay: 0.2, gain: 1, breath: 0.5,
    });
  } },
  reaverCharge: { seconds: 0.9, variants: 3, make([samples], sampleRate, random) {
    let phase = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, frequency = 180 * (2000 / 180) ** Math.min(1, time / 0.7);
      phase += TAU * frequency / sampleRate;
      samples[index] = (Math.sin(phase) * 0.5 + Math.sin(phase * 1.5) * 0.25) * ad(time, 0.5, 0.06);
    }
    addGrains(samples, sampleRate, random, 30, 0.2, 0.7, 0.6, () => ({ type: 'hp', f: 4000, attack: 0.0002, decay: 0.002, gain: random.range(0.1, 0.4) }));
  } },
  // a thorn tower drawing itself up: its stalk creaks faster and higher while the bulb begins to hum
  thornCharge: { ...LOW, seconds: THORN_CHARGE + 0.06, variants: 3, make([samples], sampleRate, random) {
    const res = [[420, 9], [1150, 11], [2100, 12]].map(([frequency, resonance]) => [new Biquad(sampleRate), frequency * random.range(0.94, 1.06), resonance] as const);
    let stick = 0, hum = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, fraction = Math.min(1, time / THORN_CHARGE);
      if ((index & 63) === 0) for (const [filter, frequency, resonance] of res) filter.set('bp', frequency * (1 + 0.6 * fraction), resonance);
      stick += (22 + 95 * fraction * fraction) * (1 + random() * 0.25) / sampleRate;
      const x = stick % 1 < 0.08 ? 0.6 + random() * 0.4 : 0;
      let creak = 0;
      for (const [filter] of res) creak += filter.run(x);
      hum += TAU * 98 * 2.2 ** fraction / sampleRate;
      const glow = (Math.sin(hum) + Math.sin(hum * 2.01) * 0.5 + Math.sin(hum * 3) * 0.25) * fraction * (0.8 + 0.2 * Math.sin(TAU * 24 * time));
      samples[index] = (creak * 3 * (0.5 + 0.5 * fraction) + glow * 0.3) * Math.min(1, time / 0.03) * Math.min(1, (THORN_CHARGE + 0.06 - time) / 0.06);
    }
  } },
  // one of its spikes: a dry snap and a thin splinter of a chirp
  thornShot: { seconds: 0.25, variants: 5, make([samples], sampleRate, random) {
    addBurst(samples, sampleRate, 0, { type: 'bp', f: random.range(2600, 3400), q: 1.2, attack: 0.0002, decay: 0.007, gain: 1, gen: random, drive: 2.5 });
    addThump(samples, sampleRate, 0, { f: random.range(2300, 2700), f2: 640, glide: 0.018, attack: 0.0006, decay: 0.03, gain: 0.55 });
    addThump(samples, sampleRate, 0, { f: 280, f2: 110, glide: 0.01, decay: 0.03, gain: 0.7 });
  } },
  // the mine's igniter: a hollow double-struck clack, nothing like the bomber's thin tick
  mineTick: { seconds: 0.09, variants: 3, make([samples], sampleRate, random) {
    const frequency = random.range(1080, 1160);
    for (const [time, levelGain] of [[0, 1], [0.034, 0.8]]) {
      addModes(samples, sampleRate, time, [[frequency, 0.009, 0.8 * levelGain], [frequency * 1.62, 0.006, 0.45 * levelGain]]);
      addBurst(samples, sampleRate, time, { type: 'hp', f: 3500, attack: 0.0002, decay: 0.002, gain: 0.4 * levelGain, gen: random });
    }
  } },
  // energy bolt: FM zap with a falling carrier
  reaverBolt: { seconds: 0.55, variants: 4, make([samples], sampleRate, random) {
    let pc = 0, pm = 0;
    const c0 = random.range(800, 1000);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, cutoff = c0 * Math.exp(-time * 4) + 150;
      pm += TAU * cutoff * 1.41 / sampleRate;
      pc += TAU * cutoff / sampleRate + Math.sin(pm) * 6 * Math.exp(-time * 9) / sampleRate * 800;
      samples[index] = Math.sin(pc) * ad(time, 0.003, 0.12);
    }
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 3000, attack: 0.0005, decay: 0.02, gain: 0.5, gen: random });
    addThump(samples, sampleRate, 0, { f: 160, f2: 70, glide: 0.02, decay: 0.05, gain: 0.5 });
  } },
  boltSplash: { seconds: 0.6, variants: 4, make([samples], sampleRate, random) {
    addThump(samples, sampleRate, 0, { f: 240, f2: 80, glide: 0.02, decay: 0.04, gain: 0.7 });
    addGrains(samples, sampleRate, random, 40, 0, 0.4, 1.8, (fraction) => ({ type: 'bp', f: random.range(3000, 7000), q: 3, attack: 0.0002, decay: 0.002, gain: (1 - fraction) * 0.6 }));
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 2500, attack: 0.003, decay: 0.09, gain: 0.4, gen: random });
  } },
  mortarThoomp: { seconds: 1.1, variants: 3, make([samples], sampleRate, random) {
    addThump(samples, sampleRate, 0, { f: random.range(85, 100), f2: 40, glide: 0.04, decay: 0.12, gain: 1, drive: 2 });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 320, q: 1, attack: 0.002, decay: 0.12, gain: 0.8, gen: random, drive: 1.5 });
    addBurst(samples, sampleRate, 0.05, { type: 'hp', f: 1500, f2: 5000, attack: 0.2, decay: 0.15, gain: 0.25, gen: random }); // shell leaving
  } },
  broodGurgle: { ...LOW, seconds: 1.3, variants: 3, make([samples], sampleRate, random) {
    voiceInto(samples, sampleRate, random, { f0: 55, f1: 48, dur: 1.1, formants: [[250, 2], [600, 3]], growl: 0.9, attack: 0.15, decay: 0.4, gain: 1.2, breath: 0.5 });
    scatter(random, 25, 0.1, 1.1, 1, (time) => addModes(samples, sampleRate, time, [[random.range(200, 600), 0.02, 0.3]]));
  } },
  nestThrob: { ...LOW, seconds: 2.4, loop: 0.1, peak: 0.85, make([samples], sampleRate, random) {
    for (const time of [0.1, 0.38, 1.3, 1.58]) addThump(samples, sampleRate, time, { f: 70, f2: 38, glide: 0.05, decay: 0.12, gain: time % 1.2 < 0.2 ? 1 : 0.7, drive: 1.4 });
    const lp = new Biquad(sampleRate).set('lp', 500, 1), wob = wander(random, sampleRate, 2);
    for (let index = 0; index < samples.length; index++) samples[index] += lp.run(random()) * 0.15 * wob();
  } },
  // colossus foot: sub quake, ground crunch and a far creak of the body
  colossusStep: { ...LOW, seconds: 2.6, variants: 4, make([samples], sampleRate, random) {
    const brown = brownGen(random), lp = new Biquad(sampleRate).set('lp', 70, 0.7);
    addThump(samples, sampleRate, 0, { f: random.range(34, 40), f2: 21, glide: 0.15, attack: 0.01, decay: 0.55, gain: 1, drive: 1.6 });
    for (let index = 0; index < samples.length; index++) samples[index] += lp.run(brown()) * ad(index / sampleRate, 0.02, 0.7) * 1.2;
    addBurst(samples, sampleRate, 0.005, { type: 'bp', f: 420, q: 0.8, attack: 0.003, decay: 0.15, gain: 0.5, gen: random, drive: 2 });
    addGrains(samples, sampleRate, random, 30, 0.05, 1.5, 1.6, (fraction) => ({ type: 'lp', f: random.range(600, 1500), attack: 0.001, decay: 0.01, gain: (1 - fraction) * 0.25 }));
  } },
  colossusRoar: { ...LOW, seconds: 4.2, variants: 2, make([samples], sampleRate, random) {
    voiceInto(samples, sampleRate, random, { f0: 40, f1: 34, dur: 3.8, formants: [[180, 2], [420, 3], [950, 4]], growl: 0.9, attack: 0.5, decay: 1.2, gain: 1.6, breath: 0.35 });
    voiceInto(samples, sampleRate, random, { f0: 61, f1: 52, dur: 3.4, at: 0.25, formants: [[300, 3], [700, 4]], growl: 0.7, attack: 0.6, decay: 1, gain: 0.7, breath: 0.2 });
  } },
  // a foot of a walking mountain: hardly a tone, a shove of air that rolls on, then gravel coming down
  massifStep: { ...LOW, seconds: 4.2, variants: 3, make([samples], sampleRate, random) {
    const brown = brownGen(random), lp = new Biquad(sampleRate).set('lp', 52, 0.8), roll = wander(random, sampleRate, 5);
    addThump(samples, sampleRate, 0, { f: random.range(27, 31), f2: 16, glide: 0.25, attack: 0.02, decay: 0.95, gain: 1, drive: 2 });
    addThump(samples, sampleRate, 0.16, { f: 46, f2: 24, glide: 0.1, attack: 0.01, decay: 0.3, gain: 0.45, drive: 1.6 }); // the rest of the weight follows
    for (let index = 0; index < samples.length; index++) samples[index] += lp.run(brown()) * ad(index / sampleRate, 0.05, 1.3) * (0.7 + 0.9 * roll());
    addBurst(samples, sampleRate, 0.01, { type: 'bp', f: 260, q: 0.7, attack: 0.008, decay: 0.3, gain: 0.45, gen: random, drive: 2 });
    addGrains(samples, sampleRate, random, 55, 0.15, 3.2, 1.5, (fraction) => ({ type: 'lp', f: random.range(400, 1200), attack: 0.001, decay: 0.016, gain: (1 - fraction) * 0.2 }));
  } },
  // its horn: a shift siren blown through a hundred metres of pipe, two notes that sag, iron ringing along
  massifHorn: { ...LOW, seconds: 7, variants: 2, make([samples], sampleRate, random) {
    for (const [f0, f1, at, duration, gain] of [[55, 52, 0, 3.1, 1], [82.4, 77, 0.05, 3, 0.55], [41.2, 36.7, 3, 3.6, 1.15], [61.7, 55, 3.05, 3.4, 0.6]]) {
      voiceInto(samples, sampleRate, random, { f0, f1, dur: duration, at, formants: [[110, 1.6], [330, 4], [560, 6]], growl: 0.25, attack: 0.55, decay: 1.6, gain, breath: 0.12 });
    }
    const pipe = [[88, 1.1], [147, 0.9], [233, 0.6], [391, 0.35]].map(([frequency, decay], index) => [frequency * random.range(0.98, 1.02), decay, 0.16 / (1 + index * 0.5)]);
    for (const at of [0.1, 3.05]) addModes(samples, sampleRate, at, pipe);
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 700, f2: 300, q: 0.7, attack: 0.5, decay: 1.4, gain: 0.16, gen: random }); // steam
  } },
  // structural strain: stick-slip friction through hull resonances
  creak: { ...LOW, seconds: 1.8, variants: 5, make([samples], sampleRate, random) {
    const res = [[300, 500, 12], [900, 1300, 14], [1900, 2400, 16]].map(([lo, hi, resonance]) => new Biquad(sampleRate).set('bp', random.range(lo, hi), resonance));
    const duration = random.range(0.8, 1.5), rate = wander(random, sampleRate, 6);
    let phase = 0;
    for (let index = 0; index < Math.min(samples.length, duration * sampleRate); index++) {
      const time = index / sampleRate, fraction = time / duration;
      phase += (25 + 70 * rate()) / sampleRate;
      const stick = phase % 1 < 0.08 ? 1 : 0;
      const x = stick * (0.6 + random() * 0.4);
      samples[index] = (res[0].run(x) * 1 + res[1].run(x) * 0.7 + res[2].run(x) * 0.4) * Math.sin(Math.PI * fraction) ** 0.7;
    }
  } },
  burrow: { seconds: 0.8, variants: 4, make([samples], sampleRate, random) {
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 900, f2: 300, attack: 0.01, decay: 0.12, gain: 0.8, gen: random });
    addGrains(samples, sampleRate, random, 18, 0, 0.5, 1.4, (fraction) => ({ type: 'bp', f: random.range(600, 1800), q: 1.2, attack: 0.0005, decay: 0.006, gain: (1 - fraction) * 0.5 }));
    for (let index = 0; index < 4; index++) addBurst(samples, sampleRate, 0.2 + index * 0.02, { type: 'bp', f: 4500, q: 3, attack: 0.0002, decay: 0.002, gain: 0.4, gen: random });
  } },
  squish: { seconds: 0.4, variants: 5, make([samples], sampleRate, random) {
    addBurst(samples, sampleRate, 0, { type: 'bp', f: random.range(1800, 2600), q: 1.4, attack: 0.0003, decay: 0.008, gain: 0.8, gen: random, drive: 3 });
    addBurst(samples, sampleRate, 0.004, { type: 'bp', f: random.range(600, 900), q: 1, attack: 0.001, decay: 0.04, gain: 0.8, gen: random });
    addThump(samples, sampleRate, 0.002, { f: 220, f2: 90, glide: 0.015, decay: 0.03, gain: 0.5 });
    scatter(random, 6, 0.02, 0.2, 1, (time) => addModes(samples, sampleRate, time, [[random.range(500, 1200), 0.01, 0.2]]));
  } },
  crunchBig: { seconds: 1, variants: 4, make([samples], sampleRate, random) {
    addBurst(samples, sampleRate, 0, { type: 'bp', f: random.range(1200, 1800), q: 1, attack: 0.0004, decay: 0.02, gain: 1, gen: random, drive: 3 });
    addModes(samples, sampleRate, 0, [[random.range(300, 420), 0.05, 0.5], [random.range(700, 900), 0.03, 0.35], [random.range(1500, 1900), 0.02, 0.2]]);
    addThump(samples, sampleRate, 0, { f: 130, f2: 50, glide: 0.03, decay: 0.12, gain: 0.9, drive: 1.5 });
    addBurst(samples, sampleRate, 0.01, { type: 'lp', f: 700, attack: 0.003, decay: 0.12, gain: 0.7, gen: random });
    addGrains(samples, sampleRate, random, 16, 0.05, 0.7, 1.5, (fraction) => ({ type: 'bp', f: random.range(800, 2500), q: 1, attack: 0.0004, decay: 0.006, gain: (1 - fraction) * 0.35 }));
  } },
};
