// Pictures of a few puffs of cloud, worked out once: a small volume of rounded heads eaten by noise, how much light reaches every point of it from each of its six sides, and what of that one sees from the front.
import { RENDER } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { createRng } from '../../core/rng.js';

const B = RENDER.sky.deck.puffs.bake, N = B.size, D = B.depth, ACROSS = 2;
/** Shapes in the pictures, ACROSS × ACROSS of them. */
export const PUFF_SHAPES = ACROSS * ACROSS;

/** A cube of random numbers that repeats, and its value between them at (x, y, z) in cells. */
function noiseCube(rng, n = 32) {
  const v = Float32Array.from({ length: n ** 3 }, rng.next), m = n - 1;
  return (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    let a = x - i, b = y - j, c = z - k;
    a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); c *= c * (3 - 2 * c);
    const x0 = i & m, x1 = (i + 1) & m, y0 = (j & m) * n, y1 = ((j + 1) & m) * n, z0 = (k & m) * n * n, z1 = ((k + 1) & m) * n * n;
    const low = (v[x0 + y0 + z0] * (1 - a) + v[x1 + y0 + z0] * a) * (1 - b) + (v[x0 + y1 + z0] * (1 - a) + v[x1 + y1 + z0] * a) * b;
    const high = (v[x0 + y0 + z1] * (1 - a) + v[x1 + y0 + z1] * a) * (1 - b) + (v[x0 + y1 + z1] * (1 - a) + v[x1 + y1 + z1] * a) * b;
    return low * (1 - c) + high * c;
  };
}

/** How thick the puff is in every cell of N × N × D, 0..1. */
function volume(rng, noise) {
  const heads = Array.from({ length: B.heads }, () => {
    const a = rng.range(-Math.PI, Math.PI), up = rng.range(-1, 1), d = B.spread * rng.next() ** 0.5, flat = Math.sqrt(1 - up * up);
    return [Math.cos(a) * flat * d, Math.sin(a) * flat * d, up * d, rng.range(...B.radius)];
  });
  const v = new Float32Array(N * N * D), far = rng.range(0, 30);
  for (let k = 0, o = 0; k < D; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, o++) {
    const x = ((i + 0.5) / N) * 2 - 1, y = ((j + 0.5) / N) * 2 - 1, z = ((k + 0.5) / D) * 2 - 1;
    if (x * x + y * y + z * z > 1) continue;
    let most = 0;
    for (const [hx, hy, hz, r] of heads) most = Math.max(most, 1 - ((x - hx) ** 2 + (y - hy) ** 2 + (z - hz) ** 2) / (r * r));
    if (most <= 0) continue;
    const eaten = noise(x * 4 + far, y * 4, z * 4) * 0.5 + noise(x * 9, y * 9 + far, z * 9) * 0.3 + noise(x * 19, y * 19, z * 19 + far) * 0.2;
    v[o] = clamp((most - eaten * B.eaten) * B.hard, 0, 1);
  }
  return v;
}

/** Light that comes to every cell along one axis (step between cells, count of them, whether from its far end), some of it straight, some round about. */
function lightAlong(v, starts, step, count, back, cell) {
  const out = new Float32Array(v.length);
  for (const s of starts) for (let i = 0, deep = 0, o = back ? s + step * (count - 1) : s; i < count; i++, o += back ? -step : step) {
    deep += v[o] * cell;
    out[o] = 0.6 * Math.exp(-deep * B.dense) + 0.4 * Math.exp(-deep * B.dense * 0.22);
  }
  return out;
}

/** Step generator of two pictures { sides, others, size } of RGBA bytes: light from the right, from above and from the front, and how much of it hides what is behind; light from the left, from below and from behind. */
export function* puffPictures() {
  const rng = createRng(B.seed), noise = noiseCube(rng), size = N * ACROSS, sides = new Uint8Array(size * size * 4), others = new Uint8Array(size * size * 4);
  const columns = Array.from({ length: N * D }, (_, i) => (i % N) + Math.floor(i / N) * N * N), rows = Array.from({ length: N * D }, (_, i) => i * N), depths = Array.from({ length: N * N }, (_, i) => i);
  for (let shape = 0; shape < PUFF_SHAPES; shape++) {
    yield;
    const v = volume(rng, noise);
    yield;
    const light = [[rows, 1, N, true], [columns, N, N, true], [depths, N * N, D, true], [rows, 1, N, false], [columns, N, N, false], [depths, N * N, D, false]].map(([starts, step, count, back]) => lightAlong(v, starts, step, count, back, 2 / count));
    const x0 = (shape % ACROSS) * N, y0 = Math.floor(shape / ACROSS) * N;
    for (let p = 0; p < N * N; p++) {
      const sum = [0, 0, 0, 0, 0, 0];
      let through = 1;
      for (let k = D - 1; k >= 0 && through > 0.004; k--) {
        const o = p + k * N * N, here = through * (1 - Math.exp(-v[o] * B.solid * (2 / D)));
        for (let s = 0; s < 6; s++) sum[s] += light[s][o] * here;
        through -= here;
      }
      const a = 1 - through, to = (x0 + (p % N) + (y0 + Math.floor(p / N)) * size) * 4;
      for (let s = 0; s < 3; s++) {
        sides[to + s] = 255 * (a > 0.002 ? sum[s] / a : 0.8);
        others[to + s] = 255 * (a > 0.002 ? sum[s + 3] / a : 0.8);
      }
      sides[to + 3] = 255 * a;
      others[to + 3] = 255;
    }
  }
  return { sides, others, size };
}
