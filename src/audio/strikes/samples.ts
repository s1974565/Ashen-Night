// The recipes of what is called in: beacon, jets, guns, rail, fields and pods.
import type { Recipes } from '../synth.ts';
import { addBurst, addGrains, addDrop, addThump, addModes, pinkGen, brownGen, Biquad, wander, ad, sat } from '../dsp.ts';
import { TAU } from '../../core/math.ts';
import { LOW } from '../synth.ts';

/** The rounds of a gun run and how many of them a second its sample fires. */
export const GUN_RUN = { rounds: 40, rate: 45 };

/** Generated samples for this module. */
export const STRIKE_SAMPLES: Recipes = {
  beaconBeep: { seconds: 0.14, make([samples], sampleRate) {
    let pc = 0, pm = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate;
      pm += TAU * 3136 / sampleRate;
      pc += TAU * 1568 / sampleRate + Math.sin(pm) * 0.8 * Math.exp(-time * 30) * TAU * 1568 / sampleRate;
      samples[index] = Math.sin(pc) * ad(time, 0.002, 0.04);
    }
  } },
  // clack: the spike bites, its legs snap out; chirp: it is up and calling
  beaconLand: { seconds: 0.4, variants: 3, make([samples], sampleRate, random) {
    addThump(samples, sampleRate, 0, { f: 280, f2: 90, glide: 0.012, decay: 0.04, gain: 0.9, drive: 1.5 });
    for (const [time, gain] of [[0, 1], [0.052, 0.7]]) {
      addBurst(samples, sampleRate, time, { type: 'bp', f: random.range(1500, 1900), q: 0.8, attack: 0.0003, decay: 0.008, gain, gen: random, drive: 2 });
      addModes(samples, sampleRate, time, [[640, 0.025, 0.35 * gain], [1180, 0.05, 0.4 * gain], [2650, 0.03, 0.25 * gain]]);
    }
    for (const time of [0.12, 0.205]) addDrop(samples, sampleRate, time, { f: 1500, rise: 0.9, dur: 0.075, attack: 0.006, decay: 0.05, gain: 0.7 });
  } },
  // turbine roar for flybys (looped; playbackRate gives true doppler on the whole spectrum)
  jetRoar: { ...LOW, seconds: 4, loop: 0.3, peak: 0.85, make([samples], sampleRate, random) {
    const pink = pinkGen(random), brown = brownGen(random);
    const lp = new Biquad(sampleRate).set('lp', 2600, 0.6), bp = new Biquad(sampleRate).set('bp', 950, 0.9), lo = new Biquad(sampleRate).set('lp', 160, 0.7);
    const gust = wander(random, sampleRate, 4);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, pinkSample = pink();
      samples[index] = lp.run(pinkSample) * 0.9 + bp.run(random()) * 0.5 * (0.7 + 0.6 * gust()) + lo.run(brown()) * 1.1
        + (Math.sin(TAU * 2400 * time) * 0.05 + Math.sin(TAU * 3170 * time) * 0.035) * (0.8 + 0.2 * Math.sin(TAU * 7 * time));
    }
  } },
  // the gun run of a plane
  gatling: { seconds: 1.1, make([samples], sampleRate, random) {
    const { rounds: index, rate } = GUN_RUN;
    for (let stepIndex = 0; stepIndex < index; stepIndex++) {
      const time = stepIndex / rate + random.range(0, 0.003), gain = stepIndex < 2 ? 0.7 : 1;
      addBurst(samples, sampleRate, time, { type: 'bp', f: random.range(700, 1000), q: 0.8, attack: 0.0005, decay: 0.008, gain, gen: random, drive: 2 });
      addThump(samples, sampleRate, time, { f: 120, f2: 60, glide: 0.006, decay: 0.012, gain: 0.6 * gain });
    }
    const lp = new Biquad(sampleRate).set('lp', 400, 0.7), brown = brownGen(random);
    for (let stepIndex = 0; stepIndex < samples.length; stepIndex++) samples[stepIndex] = sat(samples[stepIndex] + lp.run(brown()) * 0.3 * ad(stepIndex / sampleRate, 0.05, 0.4), 1.5);
  } },
  // railgun capacitor: a rising whine with arcing
  railCharge: { seconds: 1.6, make([samples], sampleRate, random) {
    const bz = new Biquad(sampleRate).set('bp', 180, 4);
    let phase = 0, pb = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, fraction = time / 1.6, frequency = 110 * (3600 / 110) ** (fraction * fraction);
      phase += TAU * frequency / sampleRate;
      pb += TAU * 50 * (1 + fraction) / sampleRate;
      samples[index] = Math.sin(phase) * 0.35 * fraction + Math.sin(phase * 1.5) * 0.12 * fraction + bz.run(Math.sign(Math.sin(pb))) * 0.4 * (0.3 + fraction);
    }
    addGrains(samples, sampleRate, random, 70, 0.3, 1.58, 0.5, (fraction) => ({ type: 'bp', f: random.range(3000, 7000), q: 2, attack: 0.0002, decay: 0.002, gain: 0.2 + fraction * 0.5 }));
  } },
  railCrack: { seconds: 3, variants: 2, make([samples], sampleRate, random) {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 3000, attack: 0.0002, decay: 0.01, gain: 1, gen: random, drive: 4 });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 1800, q: 0.6, attack: 0.0005, decay: 0.05, gain: 0.7, gen: random, drive: 2 });
    addThump(samples, sampleRate, 0, { f: 70, f2: 30, glide: 0.1, attack: 0.002, decay: 0.45, gain: 1, drive: 1.6 });
    addModes(samples, sampleRate, 0.003, [[1250, 0.9, 0.12], [1873, 0.7, 0.08], [2651, 0.5, 0.06], [3920, 0.35, 0.04]]); // the rail rings
    addBurst(samples, sampleRate, 0.02, { type: 'hp', f: 6000, attack: 0.05, decay: 0.5, gain: 0.12, gen: random }); // ionized air
  } },
  empZap: { seconds: 2.4, variants: 2, make([samples], sampleRate, random) {
    let pc = 0, pm = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, cutoff = 2600 * Math.exp(-time * 3) + 60;
      pm += TAU * cutoff * 0.5 / sampleRate;
      pc += TAU * cutoff / sampleRate + Math.sin(pm) * 3 * TAU * cutoff / sampleRate;
      samples[index] = Math.sin(pc) * ad(time, 0.002, 0.35) * 0.5;
    }
    addThump(samples, sampleRate, 0, { f: 80, f2: 32, glide: 0.06, decay: 0.3, gain: 0.9, drive: 1.5 });
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 2500, attack: 0.0003, decay: 0.02, gain: 0.8, gen: random, drive: 2 });
    addGrains(samples, sampleRate, random, 120, 0, 2.2, 1.6, (fraction) => ({ type: 'bp', f: random.range(2500, 8000), q: 3, attack: 0.0002, decay: 0.002, gain: (1 - fraction) * 0.6 }));
  } },
  // electric arcing buzz (EMP field)
  arcBuzz: { seconds: 2, loop: 0.1, peak: 0.8, make([samples], sampleRate, random) {
    const bp = new Biquad(sampleRate).set('bp', 1200, 1.2), lvl = wander(random, sampleRate, 8);
    let phase = 0;
    for (let index = 0; index < samples.length; index++) {
      phase += TAU * 100 / sampleRate;
      samples[index] = bp.run(Math.sign(Math.sin(phase)) * (0.4 + lvl())) * 0.6 + Math.sin(phase) * 0.15;
    }
    addGrains(samples, sampleRate, random, 160, 0, 2, 1, () => ({ type: 'hp', f: 3500, attack: 0.0002, decay: 0.0015, gain: random.range(0.1, 0.7) }));
  } },
  shieldHum: { seconds: 3, loop: 0.3, peak: 0.7, make(channels, sampleRate) {
    const [samples] = channels;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate;
      samples[index] = Math.sin(TAU * 220 * time) * 0.4 + Math.sin(TAU * 221.3 * time) * 0.3 + Math.sin(TAU * 330.4 * time) * 0.2 * (0.6 + 0.4 * Math.sin(TAU * 0.7 * time))
        + Math.sin(TAU * 440 * time) * 0.08 * (0.5 + 0.5 * Math.sin(TAU * 1.3 * time));
    }
  } },
  shieldUp: { seconds: 1.4, make([samples], sampleRate, random) {
    [330, 495, 660, 990].forEach((frequency, index) => {
      let phase = 0;
      for (let stepIndex = Math.floor(index * 0.06 * sampleRate); stepIndex < samples.length; stepIndex++) {
        const time = stepIndex / sampleRate - index * 0.06;
        phase += TAU * frequency * (0.8 + 0.2 * Math.min(1, time / 0.3)) / sampleRate;
        samples[stepIndex] += Math.sin(phase) * ad(time, 0.12, 0.5) * 0.25;
      }
    });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 600, f2: 3000, q: 1, attack: 0.25, decay: 0.15, gain: 0.4, gen: random });
  } },
  shieldDeflect: { seconds: 0.6, variants: 4, make([samples], sampleRate, random) {
    let pc = 0, pm = 0;
    const f0 = random.range(800, 1100);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, frequency = f0 * (1 - 0.3 * Math.min(1, time / 0.3));
      pm += TAU * frequency * 1.4 / sampleRate;
      pc += TAU * frequency / sampleRate + Math.sin(pm) * 2 * Math.exp(-time * 12) * TAU * frequency / sampleRate;
      samples[index] = Math.sin(pc) * ad(time, 0.002, 0.12);
    }
    addGrains(samples, sampleRate, random, 20, 0, 0.2, 1.5, () => ({ type: 'hp', f: 4000, attack: 0.0002, decay: 0.0015, gain: 0.4 }));
  } },
  fireLoop: { ...LOW, seconds: 4, channels: 2, loop: 0.3, peak: 0.8, make(channels, sampleRate, random) {
    channels.forEach((samples) => {
      const lp = new Biquad(sampleRate).set('lp', 600, 0.7), bp = new Biquad(sampleRate).set('bp', 1400, 0.7), fl = wander(random, sampleRate, 6), brown = brownGen(random);
      for (let index = 0; index < samples.length; index++) samples[index] = lp.run(brown()) * (0.5 + 0.8 * fl()) + bp.run(random()) * 0.15 * fl();
      addGrains(samples, sampleRate, random, 260, 0, 4, 1, () => ({
        type: random.next01() < 0.7 ? 'hp' : 'bp', f: random.range(1500, 5000), q: 1, attack: 0.0002,
        decay: random.range(0.001, 0.006), gain: random.range(0.1, 0.9) ** 2,
      }));
    });
  } },
  lanceLoop: { seconds: 3, loop: 0.2, peak: 0.85, make([samples], sampleRate, random) {
    const bp = new Biquad(sampleRate).set('bp', 2200, 0.7), lo = new Biquad(sampleRate).set('lp', 200, 0.7), brown = brownGen(random);
    let phase = 0;
    for (let index = 0; index < samples.length; index++) {
      phase = (phase + 55 / sampleRate) % 1;
      samples[index] = (2 * phase - 1) * 0.3 + bp.run(random()) * 0.5 + lo.run(brown()) * 1.2;
    }
    addGrains(samples, sampleRate, random, 200, 0, 3, 1, () => ({ type: 'hp', f: 3000, attack: 0.0002, decay: 0.002, gain: random.range(0.1, 0.5) }));
  } },
  // drop pod re-entry: a roar that swells to the moment of impact
  podFall: { ...LOW, seconds: 3, make([samples], sampleRate, random) {
    const bp = new Biquad(sampleRate), lo = new Biquad(sampleRate).set('lp', 180, 0.7), brown = brownGen(random);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, fraction = time / 3;
      if ((index & 31) === 0) bp.set('bp', 300 + 1400 * fraction * fraction, 0.9);
      samples[index] = (bp.run(random()) * 0.8 + lo.run(brown()) * 1.2 + Math.sin(TAU * (900 - 500 * fraction) * time) * 0.05) * fraction ** 2.2;
    }
  } },
  podClang: { seconds: 1.6, variants: 3, make([samples], sampleRate, random) {
    const factor = random.range(0.95, 1.05);
    addModes(samples, sampleRate, 0, [[148 * factor, 0.6, 0.5], [233 * factor, 0.45, 0.35], [411 * factor, 0.3, 0.25], [690 * factor, 0.2, 0.18], [1130 * factor, 0.12, 0.1]]);
    for (const time of [0.32, 0.44]) addModes(samples, sampleRate, time, [[1700 * factor, 0.02, 0.4], [2900 * factor, 0.012, 0.25]]); // latches
    addBurst(samples, sampleRate, 0.5, { type: 'hp', f: 3500, attack: 0.02, decay: 0.25, gain: 0.35, gen: random }); // pressure release
  } },
};
