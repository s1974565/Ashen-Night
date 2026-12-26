// What a strike is for, in half a second: each job (JOBS) has a motif with a timbre and an interval of its own, heard in the helmet when
// the code is taken and again from the beacon where it lands.
import { STRIKES } from '../config/index.js';
import { addModes, ad } from './dsp.js';
import { mono } from './synth.js';
import { TAU } from '../core/math.js';

const RICH = [1, 0.5, 0.33, 0.25, 0.2], HOLLOW = [1, 0, 0.33, 0, 0.2, 0, 0.14]; // overtones: a plucked reed, a square pipe

/** Add a note at `at` s: overtones of `f`, bent to f × `bend` by its end, its pitch trembling by `shake`. */
function note(d, sr, at, f, { partials = [1], attack = 0.003, decay = 0.08, gain = 1, bend = 1, shake = 0 }) {
  const i0 = Math.floor(at * sr), n = Math.min(d.length - i0, Math.ceil((attack + decay * 6) * sr));
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += TAU * f * bend ** (i / n) * (1 + shake * Math.sin(TAU * 17 * t)) / sr;
    let y = 0;
    for (let k = 0; k < partials.length; k++) if (partials[k]) y += Math.sin(ph * (k + 1)) * partials[k];
    d[i0 + i] += y * ad(t, attack, decay) * gain;
  }
}

/** Generated samples for this module. */
export const MOTIF_SAMPLES = {
  // a bright run brushing upward
  motifSweep: mono(0.6, 1, (d, sr) => [784, 988, 1175, 1568].forEach((f, k) => {
    note(d, sr, k * 0.045, f, { partials: RICH, decay: k === 3 ? 0.08 : 0.03, gain: 0.7 });
  })),
  // two knocks and a fourth down: a bar dropped across the road
  motifHold: mono(0.7, 1, (d, sr) => [[0, 392, 0.03], [0.1, 392, 0.03], [0.2, 294, 0.1]].forEach(([at, f, decay]) => {
    note(d, sr, at, f, { partials: HOLLOW, decay });
  })),
  // low, then a leap of a twelfth that rings: found it
  motifHunt: mono(0.9, 1, (d, sr) => {
    note(d, sr, 0, 330, { partials: RICH, decay: 0.045 });
    addModes(d, sr, 0.12, [[990, 0.16, 0.8], [2475, 0.09, 0.3], [4158, 0.05, 0.15]]);
  }),
  // two trembling notes sinking: everything slows
  motifControl: mono(0.8, 1, (d, sr) => [[0, 1319], [0.16, 988]].forEach(([at, f]) => {
    note(d, sr, at, f, { attack: 0.02, decay: 0.09, bend: 0.5, shake: 0.03 });
  })),
  // a warm major chord opening like a door
  motifSupport: mono(1, 1, (d, sr) => [523, 659, 784].forEach((f, k) => {
    note(d, sr, k * 0.09, f, { partials: [1, 0.25], attack: 0.012, decay: 0.12, gain: 0.8 });
  })),
};

const OF_JOB = { sweep: 'motifSweep', hold: 'motifHold', hunt: 'motifHunt', control: 'motifControl', support: 'motifSupport' };

/** The sample that confirms strike `id`; one without a job has the plain chime. */
export const motifOf = (id) => OF_JOB[STRIKES[id]?.job] ?? 'codeOk';
