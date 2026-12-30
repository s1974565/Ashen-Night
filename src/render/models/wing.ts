import type { Kit } from '../../models/kit.ts';
// The flying escort: a wide duct with one rotor in it, a slim hull slung beneath and a gun under its nose. Mostly seen from below, so the
// lamps sit on the duct's lower rim. Metres, +X forward; the origin is in the middle of the rotor, which turns as the `torso`.
import { around, ball, box, collect, cone, cyl, ring, wedge } from '../../models/kit.ts';
import { friendly } from './paint.ts';

const PI = Math.PI;
const ALONG = [0, 0, PI / 2], ACROSS = [PI / 2, 0, 0];
const DUCT = 1.32, BLADES = 5;

function duct(kit: Kit) {
  kit.body(ring(DUCT, 0.15, 26), { rot: ACROSS, scale: [1, 1, 1.7], m: 'paint' });
  kit.body(ring(DUCT + 0.13, 0.05, 26), { at: [0, 0.03, 0], rot: ACROSS, m: 'accent' });
  kit.body(ring(DUCT - 0.02, 0.05, 26), { at: [0, 0.25, 0], rot: ACROSS, m: 'steel' });
  kit.glow(ring(DUCT, 0.032, 26), { at: [0, -0.26, 0], rot: ACROSS });
  around(4, (angle) => { // spokes that hold the hub, and the armour over their ends
    const cosine = Math.cos(angle), sine = Math.sin(angle);
    kit.strut('body', [cosine * 0.2, -0.16, sine * 0.2], [cosine * DUCT, -0.12, sine * DUCT], 0.05, { taper: 0.8, seg: 5, m: 'steel' });
    kit.body(box(0.2, 0.4, 0.5), { at: [cosine * (DUCT + 0.1), 0, sine * (DUCT + 0.1)], rot: [0, -angle, 0], m: 'plate' });
  }, PI / 4);
}

function hull(kit: Kit) {
  kit.body(cyl(0.25, 0.32, 0.36, 9), { at: [0, -0.24, 0], m: 'joint' });
  kit.body(cyl(0.3, 0.3, 1.0, 8), { at: [0.05, -0.56, 0], rot: ALONG, m: 'paint' });
  kit.body(cone(0.3, 0.42, 8), { at: [0.76, -0.56, 0], rot: [0, 0, -PI / 2], m: 'armor' });
  kit.body(cone(0.3, 1.0, 8), { at: [-0.95, -0.5, 0], rot: [0, 0, PI / 2 - 0.1], m: 'plate' });
  kit.body(box(0.72, 0.1, 0.4), { at: [0.05, -0.3, 0], m: 'accent' });
  kit.glow(ball(0.1, 1), { at: [0.86, -0.5, 0], c: 'eye' });
  kit.mirror((side) => {
    kit.body(wedge(0.62, 0.46, 0.06), { at: [-1.36, -0.32, 0.22 * side], rot: [0.5 * side, PI, 0], m: 'paint' }); // tail fins
    kit.glow(box(0.16, 0.05, 0.05), { at: [-1.44, -0.4, 0.12 * side] });
    kit.body(box(0.6, 0.16, 0.1), { at: [0, -0.62, 0.32 * side], m: 'armor' });
    kit.strut('body', [0.25, -0.76, 0.2 * side], [0.02, -1.06, 0.44 * side], 0.035, { taper: 1, seg: 4, m: 'steel' }); // skids, folded
    kit.strut('body', [-0.4, -1.04, 0.44 * side], [0.42, -1.06, 0.44 * side], 0.04, { taper: 1, seg: 4, m: 'steel' });
  });
}

function gun(kit: Kit) {
  kit.body(ball(0.2, 0), { at: [0.36, -0.88, 0], m: 'joint' });
  kit.body(box(0.5, 0.2, 0.24), { at: [0.42, -0.98, 0], m: 'gun' });
  kit.mirror((side) => kit.body(cyl(0.045, 0.045, 0.72, 6), { at: [0.98, -0.98, 0.07 * side], rot: ALONG, m: 'gun' }));
  kit.body(cyl(0.12, 0.12, 0.1, 8), { at: [1.3, -0.98, 0], rot: ALONG, m: 'steel' });
}

export function* buildWingModel() {
  return yield* collect(friendly(), 1, (kit) => {
    duct(kit);
    hull(kit);
    kit.on({ cradle: [0.36, -0.88, 0] }, () => gun(kit));
    kit.on({ torso: {} }, () => {
      kit.body(cone(0.24, 0.3, 9), { at: [0, 0.16, 0], m: 'accent' });
      around(BLADES, (angle) => kit.body(box(1.02, 0.03, 0.2), { at: [Math.cos(angle) * 0.66, 0.05, Math.sin(angle) * 0.66], rot: [0.32, -angle, 0], m: 'steel' }));
    });
  }).build();
}
