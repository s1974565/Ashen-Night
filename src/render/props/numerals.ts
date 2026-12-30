import type { Builder } from './builder.ts';
// Clean painted numerals, on the flood doors and on the dam.
import { PROPS } from '../../config/index.ts';

/** Strokes [y0, z0, y1, z1] in units of half their height, z to the reader's right. */
const NUMERALS: Record<number, number[][]> = {
  0: [[1, -0.5, 1, 0.5], [1, 0.5, -1, 0.5], [-1, 0.5, -1, -0.5], [-1, -0.5, 1, -0.5]],
  1: [[-1, 0.05, 1, 0.05], [1, 0.05, 0.62, -0.36]],
  2: [[1, -0.5, 1, 0.5], [1, 0.5, 0, 0.5], [0, 0.5, 0, -0.5], [0, -0.5, -1, -0.5], [-1, -0.5, -1, 0.5]],
  3: [[1, -0.5, 1, 0.5], [1, 0.5, -1, 0.5], [0, -0.3, 0, 0.5], [-1, -0.5, -1, 0.5]],
};
/** A numeral `size` high on a wall at x that looks along `face` (1: +X). */
export function numeral(builder: Builder, count: number, posX: number, posY: number, posZ: number, size: number, face: number) {
  const along = size / 2, thickness = size * 0.17;
  for (const [y0, z0, y1, z1] of NUMERALS[count]) {
    const offset = thickness / 2 / Math.hypot(y1 - y0, z1 - z0), dy = (y1 - y0) * offset, dz = (z1 - z0) * offset; // half a stroke's width longer at both ends
    builder.beam(
      'paint', posX + face * 0.7, posY + y0 * along - dy, posZ - face * (z0 * along - dz), posX + face * 0.7,
      posY + y1 * along + dy, posZ - face * (z1 * along + dz), 1,
      { cast: false, depth: thickness, tint: PROPS.gate.door.paint }
    );
  }
}
