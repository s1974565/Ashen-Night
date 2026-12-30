// What a strike is for, in half a second: each job (JOBS) has a motif with a timbre and an interval of its own, heard in the helmet when
// the code is taken and again from the beacon where it lands.
import type { Recipes } from './synth.ts';
import { STRIKES } from '../config/index.ts';
import { addModes, ad } from './dsp.ts';
import { mono } from './synth.ts';
import { TAU } from '../core/math.ts';

const RICH = [1, 0.5, 0.33, 0.25, 0.2], HOLLOW = [1, 0, 0.33, 0, 0.2, 0, 0.14]; // overtones: a plucked reed, a square pipe

/** Add a note at `at` s: overtones of `f`. */
function note(samples: Float32Array, sampleRate: number, at: number, frequency: number, { partials = [1], attack = 0.003, decay = 0.08, gain = 1 }) {
  const i0 = Math.floor(at * sampleRate), count = Math.min(samples.length - i0, Math.ceil((attack + decay * 6) * sampleRate));
  let phase = 0;
  for (let stepIndex = 0; stepIndex < count; stepIndex++) {
    const time = stepIndex / sampleRate;
    phase += TAU * frequency / sampleRate;
    let y = 0;
    for (let partial = 0; partial < partials.length; partial++) if (partials[partial]) y += Math.sin(phase * (partial + 1)) * partials[partial];
    samples[i0 + stepIndex] += y * ad(time, attack, decay) * gain;
  }
}

/** Generated samples for this module. */
export const MOTIF_SAMPLES: Recipes = {
  // a bright run brushing upward
  motifSweep: mono(0.6, 1, (samples, sampleRate) => [784, 988, 1175, 1568].forEach((frequency, stepIndex) => {
    note(samples, sampleRate, stepIndex * 0.045, frequency, { partials: RICH, decay: stepIndex === 3 ? 0.08 : 0.03, gain: 0.7 });
  })),
  // two knocks and a fourth down: a bar dropped across the road
  motifHold: mono(0.7, 1, (samples, sampleRate) => [[0, 392, 0.03], [0.1, 392, 0.03], [0.2, 294, 0.1]].forEach(([at, frequency, decay]) => {
    note(samples, sampleRate, at, frequency, { partials: HOLLOW, decay });
  })),
  // low, then a leap of a twelfth that rings: found it
  motifHunt: mono(0.9, 1, (samples, sampleRate) => {
    note(samples, sampleRate, 0, 330, { partials: RICH, decay: 0.045 });
    addModes(samples, sampleRate, 0.12, [[990, 0.16, 0.8], [2475, 0.09, 0.3], [4158, 0.05, 0.15]]);
  }),
  // a warm major chord opening like a door
  motifSupport: mono(1, 1, (samples, sampleRate) => [523, 659, 784].forEach((frequency, stepIndex) => {
    note(samples, sampleRate, stepIndex * 0.09, frequency, { partials: [1, 0.25], attack: 0.012, decay: 0.12, gain: 0.8 });
  })),
};

const OF_JOB: Record<string, string> = { sweep: 'motifSweep', hold: 'motifHold', hunt: 'motifHunt', support: 'motifSupport' };

/** The sample that confirms strike `id`; one without a job has the plain chime. */
export const motifOf = (id: string) => OF_JOB[STRIKES[id]?.job] ?? 'codeOk';
