import * as THREE from 'three';
import { FX } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { hash } from './util.ts';

/** Step generator: n × n tileable fBm value noise, stretched to 0..1. */
function* buildFbm(seed: number) {
  const noiseLook = FX.noise, size = noiseLook.size;
  const out = new Float32Array(size * size);
  let amp = 0.5;
  for (let octave = 0; octave < noiseLook.octaves; octave++, amp *= 0.5) {
    const period = noiseLook.cells << octave;
    const lat = new Float32Array(period * period);
    for (let index = 0; index < lat.length; index++) lat[index] = hash(seed * 1000 + octave * 131 + index * 0.731);
    for (let row = 0; row < size; row++) {
      const fy = (row / size) * period, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
      const y0 = iy * period, y1 = ((iy + 1) % period) * period;
      for (let col = 0; col < size; col++) {
        const fx = (col / size) * period, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx), ix1 = (ix + 1) % period;
        const low = lat[y0 + ix] + (lat[y0 + ix1] - lat[y0 + ix]) * sx;
        const high = lat[y1 + ix] + (lat[y1 + ix1] - lat[y1 + ix]) * sx;
        out[row * size + col] += (low + (high - low) * sy) * amp;
      }
    }
    yield;
  }
  let lo = Infinity, hi = -Infinity;
  for (const sample of out) { lo = Math.min(lo, sample); hi = Math.max(hi, sample); }
  for (let index = 0; index < out.length; index++) out[index] = (out[index] - lo) / Math.max(hi - lo, 1e-6);
  return out;
}

/** Step generator: tileable noise texture. R density, G/B its slope (for lighting smoke), A an independent octave set. */
export function* buildNoiseTexture() {
  const noiseLook = FX.noise, size = noiseLook.size;
  const first = yield* buildFbm(1), second = yield* buildFbm(7);
  const data = new Uint8Array(size * size * 4);
  const at = (posX: number, posY: number) => first[((posY + size) % size) * size + ((posX + size) % size)];
  const byte = (value: number) => Math.round(clamp(value, 0, 1) * 255);
  for (let row = 0; row < size; row++) {
    if (row === size >> 1) yield;
    for (let col = 0; col < size; col++) {
      const index = (row * size + col) * 4;
      data[index] = byte(first[row * size + col]);
      data[index + 1] = byte(0.5 + (at(col + 1, row) - at(col - 1, row)) * noiseLook.slope);
      data[index + 2] = byte(0.5 + (at(col, row + 1) - at(col, row - 1)) * noiseLook.slope);
      data[index + 3] = byte(second[row * size + col]);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
