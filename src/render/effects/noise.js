import * as THREE from 'three';
import { FX } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { hash } from './util.js';

/** Step generator: n × n tileable fBm value noise, stretched to 0..1. */
function* buildFbm(seed) {
  const N = FX.noise, n = N.size;
  const out = new Float32Array(n * n);
  let amp = 0.5;
  for (let o = 0; o < N.octaves; o++, amp *= 0.5) {
    const p = N.cells << o;
    const lat = new Float32Array(p * p);
    for (let i = 0; i < lat.length; i++) lat[i] = hash(seed * 1000 + o * 131 + i * 0.731);
    for (let y = 0; y < n; y++) {
      const fy = (y / n) * p, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
      const y0 = iy * p, y1 = ((iy + 1) % p) * p;
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * p, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx), ix1 = (ix + 1) % p;
        const a = lat[y0 + ix] + (lat[y0 + ix1] - lat[y0 + ix]) * sx;
        const b = lat[y1 + ix] + (lat[y1 + ix1] - lat[y1 + ix]) * sx;
        out[y * n + x] += (a + (b - a) * sy) * amp;
      }
    }
    yield;
  }
  let lo = Infinity, hi = -Infinity;
  for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / Math.max(hi - lo, 1e-6);
  return out;
}

/** Step generator: tileable noise texture. R density, G/B its slope (for lighting smoke), A an independent octave set. */
export function* buildNoiseTexture() {
  const N = FX.noise, n = N.size;
  const a = yield* buildFbm(1), b = yield* buildFbm(7);
  const data = new Uint8Array(n * n * 4);
  const at = (x, y) => a[((y + n) % n) * n + ((x + n) % n)];
  const byte = (v) => Math.round(clamp(v, 0, 1) * 255);
  for (let y = 0; y < n; y++) {
    if (y === n >> 1) yield;
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      data[i] = byte(a[y * n + x]);
      data[i + 1] = byte(0.5 + (at(x + 1, y) - at(x - 1, y)) * N.slope);
      data[i + 2] = byte(0.5 + (at(x, y + 1) - at(x, y - 1)) * N.slope);
      data[i + 3] = byte(b[y * n + x]);
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
