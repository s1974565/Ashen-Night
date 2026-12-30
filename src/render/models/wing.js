// The flying escort: a wide duct with one rotor in it, a slim hull slung beneath and a gun under its nose. Mostly seen from below, so the
// lamps sit on the duct's lower rim. Metres, +X forward; the origin is in the middle of the rotor, which turns as the `torso`.
import { around, ball, box, collect, cone, cyl, ring, wedge } from '../../models/kit.js';
import { friendly } from './paint.js';

const PI = Math.PI;
const ALONG = [0, 0, PI / 2], ACROSS = [PI / 2, 0, 0];
const DUCT = 1.32, BLADES = 5;

function duct(k) {
  k.body(ring(DUCT, 0.15, 26), { rot: ACROSS, scale: [1, 1, 1.7], m: 'paint' });
  k.body(ring(DUCT + 0.13, 0.05, 26), { at: [0, 0.03, 0], rot: ACROSS, m: 'accent' });
  k.body(ring(DUCT - 0.02, 0.05, 26), { at: [0, 0.25, 0], rot: ACROSS, m: 'steel' });
  k.glow(ring(DUCT, 0.032, 26), { at: [0, -0.26, 0], rot: ACROSS });
  around(4, (a) => { // spokes that hold the hub, and the armour over their ends
    const c = Math.cos(a), s = Math.sin(a);
    k.strut('body', [c * 0.2, -0.16, s * 0.2], [c * DUCT, -0.12, s * DUCT], 0.05, { taper: 0.8, seg: 5, m: 'steel' });
    k.body(box(0.2, 0.4, 0.5), { at: [c * (DUCT + 0.1), 0, s * (DUCT + 0.1)], rot: [0, -a, 0], m: 'plate' });
  }, PI / 4);
}

function hull(k) {
  k.body(cyl(0.25, 0.32, 0.36, 9), { at: [0, -0.24, 0], m: 'joint' });
  k.body(cyl(0.3, 0.3, 1.0, 8), { at: [0.05, -0.56, 0], rot: ALONG, m: 'paint' });
  k.body(cone(0.3, 0.42, 8), { at: [0.76, -0.56, 0], rot: [0, 0, -PI / 2], m: 'armor' });
  k.body(cone(0.3, 1.0, 8), { at: [-0.95, -0.5, 0], rot: [0, 0, PI / 2 - 0.1], m: 'plate' });
  k.body(box(0.72, 0.1, 0.4), { at: [0.05, -0.3, 0], m: 'accent' });
  k.glow(ball(0.1, 1), { at: [0.86, -0.5, 0], c: 'eye' });
  k.mirror((s) => {
    k.body(wedge(0.62, 0.46, 0.06), { at: [-1.36, -0.32, 0.22 * s], rot: [0.5 * s, PI, 0], m: 'paint' }); // tail fins
    k.glow(box(0.16, 0.05, 0.05), { at: [-1.44, -0.4, 0.12 * s] });
    k.body(box(0.6, 0.16, 0.1), { at: [0, -0.62, 0.32 * s], m: 'armor' });
    k.strut('body', [0.25, -0.76, 0.2 * s], [0.02, -1.06, 0.44 * s], 0.035, { taper: 1, seg: 4, m: 'steel' }); // skids, folded
    k.strut('body', [-0.4, -1.04, 0.44 * s], [0.42, -1.06, 0.44 * s], 0.04, { taper: 1, seg: 4, m: 'steel' });
  });
}

function gun(k) {
  k.body(ball(0.2, 0), { at: [0.36, -0.88, 0], m: 'joint' });
  k.body(box(0.5, 0.2, 0.24), { at: [0.42, -0.98, 0], m: 'gun' });
  k.mirror((s) => k.body(cyl(0.045, 0.045, 0.72, 6), { at: [0.98, -0.98, 0.07 * s], rot: ALONG, m: 'gun' }));
  k.body(cyl(0.12, 0.12, 0.1, 8), { at: [1.3, -0.98, 0], rot: ALONG, m: 'steel' });
}

export function* buildWingModel() {
  return yield* collect(friendly(), 1, (k) => {
    duct(k);
    hull(k);
    k.on({ cradle: [0.36, -0.88, 0] }, () => gun(k));
    k.on({ torso: {} }, () => {
      k.body(cone(0.24, 0.3, 9), { at: [0, 0.16, 0], m: 'accent' });
      around(BLADES, (a) => k.body(box(1.02, 0.03, 0.2), { at: [Math.cos(a) * 0.66, 0.05, Math.sin(a) * 0.66], rot: [0.32, -a, 0], m: 'steel' }));
    });
  }).build();
}
