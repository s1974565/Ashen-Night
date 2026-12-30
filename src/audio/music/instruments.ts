// The instruments of the score, generated once and pitched by playbackRate.
import type { Recipes } from '../synth.ts';
import { addBurst, addThump, addModes, brownGen, Biquad, wander, ad, sat } from '../dsp.ts';
import { TAU } from '../../core/math.ts';
import { LOW, mono } from '../synth.ts';

/** Hz of a MIDI note. */
export const mtof = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Band-limited-enough saw for low notes (polyBLEP). */
function saw(phase: number, delta: number) {
  let y = 2 * phase - 1;
  if (phase < delta) { const time = phase / delta; y -= time + time - time * time - 1; } else if (phase > 1 - delta) { const time = (phase - 1) / delta; y -= time * time + time + time + 1; }
  return y;
}

/** Generated instruments (pitched ones are rendered at their base note: pluck/string A3, horn A2, bell A5). */
export const MUSIC_SAMPLES: Recipes = {
  taiko: mono(1.3, 3, (samples, sampleRate, random) => {
    addThump(samples, sampleRate, 0, { f: random.range(92, 102), f2: 52, glide: 0.05, attack: 0.002, decay: 0.26, gain: 1, drive: 1.8 });
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 300, q: 1, attack: 0.001, decay: 0.05, gain: 0.5, gen: random });
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 2500, attack: 0.0003, decay: 0.008, gain: 0.3, gen: random });
  }, LOW),
  kick: mono(0.6, 2, (samples, sampleRate, random) => {
    addThump(samples, sampleRate, 0, { f: 130, f2: 44, glide: 0.025, attack: 0.001, decay: 0.12, gain: 1, drive: 2 });
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 3000, attack: 0.0002, decay: 0.002, gain: 0.3, gen: random });
  }),
  snare: mono(0.5, 3, (samples, sampleRate, random) => {
    addBurst(samples, sampleRate, 0, { type: 'bp', f: 1800, q: 0.7, attack: 0.0005, decay: 0.09, gain: 0.8, gen: random, drive: 1.5 });
    addThump(samples, sampleRate, 0, { f: 210, f2: 170, glide: 0.02, decay: 0.05, gain: 0.5 });
    addBurst(samples, sampleRate, 0.005, { type: 'hp', f: 5000, attack: 0.002, decay: 0.12, gain: 0.25, gen: random });
  }),
  hat: mono(0.15, 3, (samples, sampleRate, random) => {
    addBurst(samples, sampleRate, 0, { type: 'hp', f: 7000, attack: 0.0003, decay: 0.02, gain: 0.7, gen: random });
    addModes(samples, sampleRate, 0, [[random.range(6200, 6800), 0.01, 0.1], [random.range(8300, 9000), 0.008, 0.08]]);
  }),
  anvil: mono(1.3, 2, (samples, sampleRate) => {
    addModes(samples, sampleRate, 0, [[523, 0.8, 0.4], [1342, 0.5, 0.3], [2210, 0.35, 0.2], [3163, 0.25, 0.12], [4400, 0.15, 0.08]]);
  }),
  gong: mono(6.5, 1, (samples, sampleRate, random) => {
    addModes(samples, sampleRate, 0, [[73, 4, 0.4], [110, 3.5, 0.35], [147, 3, 0.3], [196.5, 2.5, 0.25], [262, 2, 0.2], [311, 1.6, 0.15], [415, 1.2, 0.1]]);
    addBurst(samples, sampleRate, 0, { type: 'lp', f: 600, attack: 0.002, decay: 0.08, gain: 0.5, gen: random });
    const shimmer = new Biquad(sampleRate).set('bp', 3000, 1.5), sw = wander(random, sampleRate, 3);
    for (let index = 0; index < samples.length; index++) samples[index] += shimmer.run(random()) * 0.08 * ad(index / sampleRate, 0.6, 1.5) * sw();
  }, LOW),
  // the low brass "braam": detuned saw stacks with a filter that swells open and closes
  braam: mono(5, 1, (samples, sampleRate, random) => {
    const notes = [mtof(26), mtof(38), mtof(45), mtof(50)], lp = new Biquad(sampleRate), det = [-0.012, -0.004, 0.005, 0.013];
    const phase = new Float64Array(16).map(() => random.next01());
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, open = ad(time, 0.35, 1.3);
      if ((index & 31) === 0) lp.set('lp', 120 + 2600 * open, 1.2);
      let x = 0, stepIndex = 0;
      for (const frequency of notes) for (const dd of det) { const fr = frequency * (1 + dd); phase[stepIndex] = (phase[stepIndex] + fr / sampleRate) % 1; x += saw(phase[stepIndex], fr / sampleRate); stepIndex++; }
      samples[index] = sat(lp.run(x * 0.12) * ad(time, 0.08, 1.8) * 1.6, 1.8);
    }
  }, LOW),
  // Karplus–Strong pluck for the ostinato
  pluck: mono(1.2, 2, (samples, sampleRate, random) => {
    const fundamental = 220, period = Math.round(sampleRate / fundamental), buffer = new Float32Array(period);
    for (let index = 0; index < period; index++) buffer[index] = random() * 0.8;
    for (let index = 0, offset = 0, prev = 0; index < samples.length; index++, offset = (offset + 1) % period) {
      const y = buffer[offset];
      buffer[offset] = (y + prev) * 0.497;
      prev = y;
      samples[index] = y;
    }
  }, LOW),
  // bowed low string: saws with vibrato and a slow bow attack
  string: mono(3, 2, (samples, sampleRate, random) => {
    const fundamental = 220, lp = new Biquad(sampleRate).set('lp', 1600, 0.8), body = new Biquad(sampleRate).set('peak', 500, 1.2, 4);
    let phaseA = random.next01(), phaseB = random.next01();
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, vib = 1 + 0.004 * Math.sin(TAU * 5.3 * time) * Math.min(1, time * 2);
      const fa = fundamental * vib * 1.003, fb = fundamental * vib * 0.997;
      phaseA = (phaseA + fa / sampleRate) % 1; phaseB = (phaseB + fb / sampleRate) % 1;
      samples[index] = body.run(lp.run(saw(phaseA, fa / sampleRate) + saw(phaseB, fb / sampleRate))) * Math.min(1, time / 0.12) * (time > 2.4 ? Math.exp(-(time - 2.4) / 0.15) : 1);
    }
  }, LOW),
  horn: mono(2.6, 1, (samples, sampleRate, random) => {
    const fundamental = 110, lp = new Biquad(sampleRate);
    let phaseA = random.next01(), phaseB = random.next01(), phaseC = random.next01();
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, open = ad(time, 0.12, 0.9);
      if ((index & 31) === 0) lp.set('lp', 200 + 1800 * open, 1);
      phaseA = (phaseA + fundamental / sampleRate) % 1; phaseB = (phaseB + fundamental * 1.006 / sampleRate) % 1; phaseC = (phaseC + fundamental * 2.003 / sampleRate) % 1;
      samples[index] = sat(
        lp.run(saw(phaseA, fundamental / sampleRate) + saw(phaseB, fundamental / sampleRate) + saw(phaseC, 2 * fundamental / sampleRate) * 0.4) * ad(time, 0.06, 1.1),
        1.4
      );
    }
  }, LOW),
  // FM bell for the breathers
  bell: mono(3.5, 2, (samples, sampleRate) => {
    const fundamental = 880;
    let pc = 0, pm = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate;
      pm += TAU * fundamental * 3.5 / sampleRate;
      pc += TAU * fundamental / sampleRate + Math.sin(pm) * 1.8 * Math.exp(-time * 2.5) * TAU * fundamental / sampleRate;
      samples[index] = Math.sin(pc) * ad(time, 0.003, 0.9);
    }
  }),
  // a piano with felt between its hammers and strings, on A3: hardly any attack, partials that die the faster the higher they are, the knock of the key
  felt: mono(5, 2, (samples, sampleRate, random) => {
    const fundamental = 220, partials = [[1, 1, 1.7], [2, 0.42, 1.1], [3, 0.16, 0.7], [4, 0.07, 0.45], [5, 0.03, 0.3]].flatMap(([index, strength, decay]) => {
      const at = fundamental * index * Math.sqrt(1 + 0.0004 * index * index); // stiff strings, and two of them for each note
      return [[at * 0.9994, strength * 0.55, decay], [at * 1.0007, strength * 0.45, decay * 1.25]];
    }).map((partial) => [...partial, random.next01() * TAU]);
    const knock = new Biquad(sampleRate).set('lp', 320, 0.8);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate;
      let y = knock.run(random()) * 0.5 * ad(time, 0.004, 0.03);
      for (const [fp, level, decay, phase] of partials) y += Math.sin(TAU * fp * time + phase) * level * Math.exp(-time / decay);
      samples[index] = y * Math.min(1, time / 0.009) * Math.min(1, (samples.length - index) / (sampleRate * 0.4));
    }
  }, LOW),
  // a falling dissonant cluster: the pilot is down
  fallCluster: mono(4, 1, (samples, sampleRate, random) => {
    const fs = [mtof(62), mtof(63), mtof(68), mtof(69)], phase = fs.map(() => random.next01()), lp = new Biquad(sampleRate).set('lp', 1500, 0.7);
    for (let index = 0; index < samples.length; index++) {
      const time = index / sampleRate, factor = 2 ** (-time * 0.35);
      let x = 0;
      fs.forEach((frequency, innerIndex) => { const fr = frequency * factor; phase[innerIndex] = (phase[innerIndex] + fr / sampleRate) % 1; x += saw(phase[innerIndex], fr / sampleRate); });
      samples[index] = lp.run(x * 0.25) * ad(time, 0.4, 1.5);
    }
    const brown = brownGen(random), lo = new Biquad(sampleRate).set('lp', 80, 0.7);
    for (let index = 0; index < samples.length; index++) samples[index] += lo.run(brown()) * ad(index / sampleRate, 0.2, 1.5) * 0.8;
  }, LOW),
};
