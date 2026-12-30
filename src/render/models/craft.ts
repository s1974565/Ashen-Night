import type { Kit, PartOptions } from '../../models/kit.ts';
// What all that flies from the ships has in common (gunship.ts, strikeplanes.ts): the engine and the fork at the stern with the lamp in it. Sim units, +X forward.
import { ball, cyl, slab } from '../../models/kit.ts';
import { armour } from './plating.ts';

export const ALONG = [0, 0, -Math.PI / 2];

/** An engine with its mouth at (x, y, z), `f` times as large as a gunship's, a plate over it; `blast` is what glows in it. */
export function engine(kit: Kit, [posX, posY, posZ]: readonly number[], factor = 1, plate = true) {
  const at = (dx: number, dy = 0) => [posX + dx * factor, posY + dy * factor, posZ], tube = (
    r0: number, r1: number, long: number, dx: number, options: PartOptions
  ) => kit.body(cyl(r0 * factor, r1 * factor, long * factor, 8), { at: at(dx), rot: ALONG, ...options });
  tube(13, 15.5, 56, 34, { m: 'plate' });
  tube(17, 17, 7, 62, { m: 'dark' });
  tube(16.5, 16.5, 5, 32, { m: 'red' });
  tube(15.5, 11, 14, 2, { m: 'dark' });
  kit.glow(cyl(9.5 * factor, 9.5 * factor, 2 * factor, 8), { at: at(-5), rot: ALONG, c: 'drive' });
  kit.glow(cyl(11 * factor, 11 * factor, 1.5 * factor, 8), { at: at(66), rot: ALONG, c: 'drive', gain: 0.25 });
  if (plate) kit.body(slab(60 * factor, 4 * factor, 22 * factor, 1.5 * factor), { at: at(26, 19), m: 'white' });
}

/** The fork, which stands on the hull at (x, y, 0) and leans back, `f` times as large as a gunship's, and its lamp. */
export function lampFork(kit: Kit, [posX, posY]: readonly number[], factor = 1) {
  const point = (dx: number, dy: number, posZ: number) => [posX + dx * factor, posY + dy * factor, posZ * factor], lamp = point(-54, 60, 0);
  kit.mirror((side) => {
    kit.body(armour(
      point(20, 0, side * 14), point(-24, -6, side * 9), point(-62, 48, side * 24), point(-36, 52, side * 25),
      point(0, 16, 0), { lift: 3 * factor, gap: 0, bevel: 1.5 * factor }
    ), { m: 'plate' });
    kit.body(armour(
      point(20, 0, side * 12), point(-24, -6, side * 7), point(-62, 48, side * 22), point(-36, 52, side * 23),
      point(0, 16, side * 90), { lift: 2 * factor, gap: 0, bevel: 1.5 * factor }
    ), { m: 'red' });
  });
  kit.glow(ball(5 * factor, 1), { at: lamp, c: 'lamp' });
  kit.strut('body', point(-16, 0, 0), point(-54, 55, 0), 2.4 * factor, { m: 'steel', taper: 0.7 });
}
