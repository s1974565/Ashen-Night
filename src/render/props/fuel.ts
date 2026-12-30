import type { Builder } from './builder.ts';
// What holds fuel and goes off when it is shot: painted red with one white band and the sign for fire on it, so that red tells it from a water tank at a glance.
import { PROPS } from '../../config/index.ts';
import { HALF_PI } from './parts.ts';

const { red, lid, band, plate, flame } = PROPS.fuel;

/** The paint of a body that holds fuel, and of its roof. */
export const FUEL_RED = { tint: red }, FUEL_LID = { tint: lid };

/** The sign for fire, a yellow diamond `size` high with a black flame, on a wall at (x, y, z) that looks along `yaw` (0: local +Z). */
export function fireSign(builder: Builder, posX: number, posY: number, posZ: number, size: number, yaw: number) {
  builder.sub(posX, 0, posZ, yaw, () => {
    const scale = size * Math.SQRT1_2;
    builder.add('paint', builder.U.box, 0, posY, 0, scale, scale, 0.6, { rz: HALF_PI / 2, tint: flame, cast: false });
    builder.add('paint', builder.U.box, 0, posY, 0.3, scale * 0.86, scale * 0.86, 0.6, { rz: HALF_PI / 2, tint: plate, cast: false });
    builder.add('paint', builder.U.ball6, 0, posY - size * 0.1, 0.5, size * 0.3, size * 0.28, 1, { tint: flame, cast: false });
    builder.add('paint', builder.U.cone6, 0, posY + size * 0.1, 0.5, size * 0.24, size * 0.34, 1, { tint: flame, cast: false });
  });
}

/** The white band round an upright body of radius r, `high` units wide with its middle at height y, and a sign on each of its four sides. */
export function fuelBand(builder: Builder, posX: number, posY: number, posZ: number, radius: number, high: number) {
  builder.cyl('paint', posX, posY - high / 2, posZ, radius + 0.4, high, { tint: band, cast: false });
  for (let index = 0; index < 4; index++) {
    const angle = HALF_PI * (index + 0.5);
    fireSign(builder, posX + Math.sin(angle) * (radius + 0.5), posY, posZ + Math.cos(angle) * (radius + 0.5), high * 1.15, angle);
  }
}

/** A lying tank of thickness T and length L along local X with its middle at height y: red, a white band round its middle, a sign on either side. */
export function fuelBarrel(builder: Builder, posX: number, posY: number, thickness: number, length: number) {
  builder.add('paint', builder.U.cyl, posX, posY, 0, thickness, length, thickness, { rz: HALF_PI, ...FUEL_RED });
  builder.add('paint', builder.U.cyl, posX, posY, 0, thickness + 0.6, length * 0.24, thickness + 0.6, { rz: HALF_PI, tint: band, cast: false });
  for (const side of [-1, 1]) fireSign(builder, posX, posY, side * (thickness / 2 + 0.6), thickness * 0.55, side > 0 ? 0 : Math.PI);
}
