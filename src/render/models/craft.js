// What all that flies from the ships has in common (gunship.js, strikeplanes.js): the engine and the fork at the stern with the lamp in it. Sim units, +X forward.
import { ball, cyl, slab } from '../../models/kit.js';
import { armour } from './plating.js';

export const ALONG = [0, 0, -Math.PI / 2];

/** An engine with its mouth at (x, y, z), `f` times as large as a gunship's, a plate over it; `blast` is what glows in it. */
export function engine(k, [x, y, z], f = 1, plate = true) {
  const at = (dx, dy = 0) => [x + dx * f, y + dy * f, z], tube = (r0, r1, long, dx, o) => k.body(cyl(r0 * f, r1 * f, long * f, 8), { at: at(dx), rot: ALONG, ...o });
  tube(13, 15.5, 56, 34, { m: 'plate' });
  tube(17, 17, 7, 62, { m: 'dark' });
  tube(16.5, 16.5, 5, 32, { m: 'red' });
  tube(15.5, 11, 14, 2, { m: 'dark' });
  k.glow(cyl(9.5 * f, 9.5 * f, 2 * f, 8), { at: at(-5), rot: ALONG, c: 'drive' });
  k.glow(cyl(11 * f, 11 * f, 1.5 * f, 8), { at: at(66), rot: ALONG, c: 'drive', gain: 0.25 });
  if (plate) k.body(slab(60 * f, 4 * f, 22 * f, 1.5 * f), { at: at(26, 19), m: 'white' });
}

/** The fork, which stands on the hull at (x, y, 0) and leans back, `f` times as large as a gunship's, and its lamp. */
export function lampFork(k, [x, y], f = 1) {
  const p = (dx, dy, z) => [x + dx * f, y + dy * f, z * f], lamp = p(-54, 60, 0);
  k.mirror((s) => {
    k.body(armour(p(20, 0, s * 14), p(-24, -6, s * 9), p(-62, 48, s * 24), p(-36, 52, s * 25), p(0, 16, 0), { lift: 3 * f, gap: 0, bevel: 1.5 * f }), { m: 'plate' });
    k.body(armour(p(20, 0, s * 12), p(-24, -6, s * 7), p(-62, 48, s * 22), p(-36, 52, s * 23), p(0, 16, s * 90), { lift: 2 * f, gap: 0, bevel: 1.5 * f }), { m: 'red' });
  });
  k.glow(ball(5 * f, 1), { at: lamp, c: 'lamp' });
  k.strut('body', p(-16, 0, 0), p(-54, 55, 0), 2.4 * f, { m: 'steel', taper: 0.7 });
}
