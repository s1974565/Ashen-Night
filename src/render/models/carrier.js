// The carrier: a long lifting body on four engines whose arms hold what it brings by the flanks. Metres, +X forward; y = 0 is the ground under its load.
import { VISUALS } from '../../config/index.js';
import { ball, box, collect, cyl, ring, wedge } from './kit.js';
import { friendly } from './paint.js';

const PI = Math.PI;
const ALONG = [0, 0, PI / 2], ACROSS = [PI / 2, 0, 0];

function hull(k) {
  k.body(box(9.4, 1.5, 2.5), { at: [-0.4, 5.5, 0], m: 'paint' });
  k.body(box(8.2, 0.5, 1.7), { at: [-0.6, 6.45, 0], m: 'plate' });
  k.body(box(6.4, 0.3, 1.9), { at: [-0.4, 4.65, 0], m: 'joint' }); // the bay under it
  k.body(box(2.0, 1.25, 2.3), { at: [4.9, 5.35, 0], rot: [0, 0, -0.28], m: 'armor' }); // nose
  k.body(box(1.1, 0.7, 1.7), { at: [4.7, 6.1, 0], rot: [0, 0, -0.5], m: 'glass' });
  k.body(cyl(0.34, 0.34, 1.2, 10), { at: [5.2, 4.55, 0], rot: ALONG, m: 'gun' });
  k.glow(ball(0.26, 1), { at: [5.85, 4.75, 0], c: 'eye' });
  k.body(wedge(2.6, 1.3, 1.6), { at: [-5.0, 5.7, 0], rot: [0, PI, 0], m: 'paint' }); // tail
  for (let i = 0; i < 4; i++) k.body(box(0.9, 0.12, 1.5), { at: [-3.4 + i * 1.7, 6.76, 0], m: 'steel' });
  k.mirror((s) => {
    k.body(box(5.6, 0.9, 0.22), { at: [-0.4, 5.5, 1.36 * s], m: 'armor' });
    k.body(box(3.0, 0.16, 0.1), { at: [0.6, 5.86, 1.5 * s], m: 'accent' });
    k.glow(box(2.6, 0.09, 0.06), { at: [-1.4, 5.2, 1.5 * s] });
    k.body(box(1.5, 1.9, 0.16), { at: [-5.6, 6.9, 1.0 * s], rot: [0.32 * s, 0, 0.35], m: 'accent' }); // tail fins
    k.glow(box(0.1, 0.5, 0.1), { at: [-6.2, 7.2, 1.15 * s] });
  });
}

/** Two pairs of stub wings with an engine at every end, blowing down. */
function engines(k) {
  const [ahead, , out] = VISUALS.carrier.nozzle;
  for (const x of [ahead, -ahead]) k.mirror((s) => {
    const z = out * s;
    k.body(box(1.5, 0.42, out - 1.6), { at: [x, 5.95, (z + 1.0 * s) / 2], rot: [-0.08 * s, 0, 0], m: 'plate' });
    k.body(box(0.3, 0.2, out - 1.9), { at: [x + 0.7, 6.02, (z + 1.0 * s) / 2], m: 'accent' });
    k.body(cyl(0.95, 1.12, 1.5, 16), { at: [x, 5.9, z], m: 'paint' });
    k.body(cyl(1.12, 0.82, 0.8, 16), { at: [x, 4.75, z], m: 'steel' });
    k.body(ring(0.96, 0.14, 18), { at: [x, 6.68, z], rot: ACROSS, m: 'armor' });
    k.body(cyl(0.8, 0.8, 0.1, 14), { at: [x, 6.6, z], m: 'joint' });
    k.glow(cyl(0.66, 0.66, 0.06, 14), { at: [x, 4.36, z], c: 'lamp' });
    k.glow(box(0.5, 0.1, 0.06), { at: [x, 5.9, z + 1.1 * s] });
  });
}

/** The arms that hold the load. */
function arms(k) {
  for (const x of [1.7, -1.9]) k.mirror((s) => {
    k.strut('body', [x, 4.8, 1.0 * s], [x, 3.7, 2.35 * s], 0.2, { taper: 0.9, seg: 6, m: 'steel' });
    k.strut('body', [x, 3.8, 2.35 * s], [x, 1.5, 2.3 * s], 0.17, { taper: 0.9, seg: 6, m: 'plate' });
    k.body(ball(0.3, 1), { at: [x, 3.75, 2.35 * s], m: 'joint' });
    k.body(box(0.7, 0.3, 0.5), { at: [x, 1.5, 2.2 * s], m: 'accent' });
  });
}

export function* buildCarrierModel() {
  return yield* collect(friendly(), 1, (k) => {
    hull(k);
    engines(k);
    arms(k);
  }).build();
}
