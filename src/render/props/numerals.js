// Clean painted numerals, on the flood doors and on the dam.
import { PROPS } from '../../config/index.js';

/** Strokes [y0, z0, y1, z1] in units of half their height, z to the reader's right. */
const NUMERALS = {
  0: [[1, -0.5, 1, 0.5], [1, 0.5, -1, 0.5], [-1, 0.5, -1, -0.5], [-1, -0.5, 1, -0.5]],
  1: [[-1, 0.05, 1, 0.05], [1, 0.05, 0.62, -0.36]],
  2: [[1, -0.5, 1, 0.5], [1, 0.5, 0, 0.5], [0, 0.5, 0, -0.5], [0, -0.5, -1, -0.5], [-1, -0.5, -1, 0.5]],
  3: [[1, -0.5, 1, 0.5], [1, 0.5, -1, 0.5], [0, -0.3, 0, 0.5], [-1, -0.5, -1, 0.5]],
};
/** A numeral `size` high on a wall at x that looks along `face` (1: +X). */
export function numeral(b, n, x, y, z, size, face) {
  const u = size / 2, t = size * 0.17;
  for (const [y0, z0, y1, z1] of NUMERALS[n]) {
    const k = t / 2 / Math.hypot(y1 - y0, z1 - z0), dy = (y1 - y0) * k, dz = (z1 - z0) * k; // half a stroke's width longer at both ends
    b.beam('paint', x + face * 0.7, y + y0 * u - dy, z - face * (z0 * u - dz), x + face * 0.7, y + y1 * u + dy, z - face * (z1 * u + dz), 1, { cast: false, depth: t, tint: PROPS.gate.door.paint });
  }
}
