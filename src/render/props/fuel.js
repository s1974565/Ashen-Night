// What holds fuel and goes off when it is shot: painted red with one white band and the sign for fire on it, so that red tells it from a water tank at a glance.
import { PROPS } from '../../config/index.js';
import { HALF_PI } from './parts.js';

const { red, lid, band, plate, flame } = PROPS.fuel;

/** The paint of a body that holds fuel, and of its roof. */
export const FUEL_RED = { tint: red }, FUEL_LID = { tint: lid };

/** The sign for fire, a yellow diamond `size` high with a black flame, on a wall at (x, y, z) that looks along `yaw` (0: local +Z). */
export function fireSign(b, x, y, z, size, yaw) {
  b.sub(x, 0, z, yaw, () => {
    const s = size * Math.SQRT1_2;
    b.add('paint', b.U.box, 0, y, 0, s, s, 0.6, { rz: HALF_PI / 2, tint: flame, cast: false });
    b.add('paint', b.U.box, 0, y, 0.3, s * 0.86, s * 0.86, 0.6, { rz: HALF_PI / 2, tint: plate, cast: false });
    b.add('paint', b.U.ball6, 0, y - size * 0.1, 0.5, size * 0.3, size * 0.28, 1, { tint: flame, cast: false });
    b.add('paint', b.U.cone6, 0, y + size * 0.1, 0.5, size * 0.24, size * 0.34, 1, { tint: flame, cast: false });
  });
}

/** The white band round an upright body of radius r, `high` units wide with its middle at height y, and a sign on each of its four sides. */
export function fuelBand(b, x, y, z, r, high) {
  b.cyl('paint', x, y - high / 2, z, r + 0.4, high, { tint: band, cast: false });
  for (let i = 0; i < 4; i++) {
    const a = HALF_PI * (i + 0.5);
    fireSign(b, x + Math.sin(a) * (r + 0.5), y, z + Math.cos(a) * (r + 0.5), high * 1.15, a);
  }
}

/** A lying tank of thickness T and length L along local X with its middle at height y: red, a white band round its middle, a sign on either side. */
export function fuelBarrel(b, x, y, T, L) {
  b.add('paint', b.U.cyl, x, y, 0, T, L, T, { rz: HALF_PI, ...FUEL_RED });
  b.add('paint', b.U.cyl, x, y, 0, T + 0.6, L * 0.24, T + 0.6, { rz: HALF_PI, tint: band, cast: false });
  for (const s of [-1, 1]) fireSign(b, x, y, s * (T / 2 + 0.6), T * 0.55, s > 0 ? 0 : Math.PI);
}
