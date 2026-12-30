// Deterministic lattice noise shared by the sim (world generation) and the renderer. No dependencies but core/math.
import { lerp } from './math.js';

/** Integer lattice hash in [0, 1). */
export function hash2(ix, iy, seed = 0) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1). */
export function valueNoise(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

/** Signed value noise in [-1, 1). */
const snoise = (x, y, seed = 0) => valueNoise(x, y, seed) * 2 - 1;

/** Fractal sum of `octaves` value-noise layers in [0, 1) (lacunarity ~2.03, gain 0.5). */
export function fbm(x, y, seed = 0, octaves = 3) {
  let sum = 0, amp = 1, norm = 0, f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(x * f, y * f, seed + o) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

/** Ridged fractal noise in [0, 1]: sharp crests where the signed noise crosses zero. */
export function ridged(x, y, seed = 0, octaves = 3) {
  let sum = 0, amp = 1, norm = 0, f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += (1 - Math.abs(snoise(x * f, y * f, seed + o))) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

/** Mountains in [0, 1]: crests as in ridged(), but every finer one stands on those before it and turned away from them, so that ranges branch out and valleys stay smooth. */
export function crests(x, y, seed = 0, octaves = 4) {
  let sum = 0, amp = 1, norm = 0, on = 1;
  for (let o = 0; o < octaves; o++) {
    const k = (1 - Math.abs(snoise(x, y, seed + o))) ** 2;
    sum += k * on * amp;
    norm += amp;
    amp *= 0.5;
    on = Math.min(1, k * 1.6);
    [x, y] = [1.62 * x + 1.22 * y + 3.1, 1.62 * y - 1.22 * x + 7.7];
  }
  return sum / norm;
}

/** Domain-warped fbm: offsets (x, y) by `amount` (same units as x, y) of low-frequency noise before sampling. */
export function warped(x, y, seed = 0, amount = 1, octaves = 3) {
  const wx = snoise(x * 0.5 + 11.3, y * 0.5 - 7.1, seed + 101) * amount;
  const wy = snoise(x * 0.5 - 5.7, y * 0.5 + 13.9, seed + 202) * amount;
  return fbm(x + wx, y + wy, seed, octaves);
}
