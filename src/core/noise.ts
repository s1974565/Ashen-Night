// Deterministic lattice noise shared by the sim (world generation) and the renderer. No dependencies but core/math.
import { lerp } from './math.ts';

/** Integer lattice hash in [0, 1). */
export function hash2(ix: number, iy: number, seed = 0) {
  let hash = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1). */
export function valueNoise(x: number, y: number, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const xBlend = fx * fx * (3 - 2 * fx), yBlend = fy * fy * (3 - 2 * fy);
  const topLeft = hash2(ix, iy, seed), topRight = hash2(ix + 1, iy, seed);
  const bottomLeft = hash2(ix, iy + 1, seed), bottomRight = hash2(ix + 1, iy + 1, seed);
  return lerp(lerp(topLeft, topRight, xBlend), lerp(bottomLeft, bottomRight, xBlend), yBlend);
}

/** Signed value noise in [-1, 1). */
const snoise = (x: number, y: number, seed = 0) => valueNoise(x, y, seed) * 2 - 1;

/** Fractal sum of `octaves` value-noise layers in [0, 1) (lacunarity ~2.03, gain 0.5). */
export function fbm(x: number, y: number, seed = 0, octaves = 3) {
  let sum = 0, amp = 1, norm = 0, frequency = 1;
  for (let octave = 0; octave < octaves; octave++) {
    sum += valueNoise(x * frequency, y * frequency, seed + octave) * amp;
    norm += amp;
    amp *= 0.5;
    frequency *= 2.03;
  }
  return sum / norm;
}

/** Ridged fractal noise in [0, 1]: sharp crests where the signed noise crosses zero. */
export function ridged(x: number, y: number, seed = 0, octaves = 3) {
  let sum = 0, amp = 1, norm = 0, frequency = 1;
  for (let octave = 0; octave < octaves; octave++) {
    sum += (1 - Math.abs(snoise(x * frequency, y * frequency, seed + octave))) * amp;
    norm += amp;
    amp *= 0.5;
    frequency *= 2.03;
  }
  return sum / norm;
}

/** Mountains in [0, 1]: crests as in ridged(), but every finer one stands on those before it and turned away from them, so that ranges branch out and valleys stay smooth. */
export function crests(x: number, y: number, seed = 0, octaves = 4) {
  let sum = 0, amp = 1, norm = 0, on = 1;
  for (let octave = 0; octave < octaves; octave++) {
    const ridge = (1 - Math.abs(snoise(x, y, seed + octave))) ** 2;
    sum += ridge * on * amp;
    norm += amp;
    amp *= 0.5;
    on = Math.min(1, ridge * 1.6);
    [x, y] = [1.62 * x + 1.22 * y + 3.1, 1.62 * y - 1.22 * x + 7.7];
  }
  return sum / norm;
}

/** Domain-warped fbm: offsets (x, y) by `amount` (same units as x, y) of low-frequency noise before sampling. */
export function warped(x: number, y: number, seed = 0, amount = 1, octaves = 3) {
  const wx = snoise(x * 0.5 + 11.3, y * 0.5 - 7.1, seed + 101) * amount;
  const wy = snoise(x * 0.5 - 5.7, y * 0.5 + 13.9, seed + 202) * amount;
  return fbm(x + wx, y + wy, seed, octaves);
}
