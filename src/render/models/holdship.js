// The carrier with a hold: the hull, flanks and engines of the other (carrier.js), and where that one has its open bay a hold that stands on its own feet, with a ramp at the back. Metres (10 units), +X forward; y = 0 is
// the ground it stands on. The ramp is a model of its own, with its hinge at the origin: it reaches backward (−X) from there and turns about Z.
import { FERRY, VISUALS } from '../../config/index.js';
import { box, collect, cyl, plate, slab } from '../../models/kit.js';
import { engines, flanks, keel } from './carrier.js';
import { friendly, hazardStripe } from './paint.js';

const { scale, bay: { roof: ROOF, half: HALF } } = VISUALS.carrier, { floor, hinge, half, long } = FERRY.ramp;
const FLOOR = floor / scale, STERN = hinge / scale, WIDE = half / scale, LONG = long / scale, BOW = 11.6;
const SKIN = HALF + 0.55, MID = (BOW + STERN) / 2, LENGTH = BOW - STERN;

/** Its walls and belly, from the ramp to where the bow rises to the hull. */
function shell(k) {
  k.body(slab(LENGTH + 0.4, 0.9, 2 * SKIN, 0.25), { at: [MID, FLOOR - 0.47, 0], m: 'plate' });
  k.body(plate([[BOW - 0.6, FLOOR - 0.9], [BOW + 1.2, FLOOR - 0.4], [15.6, 6.2], [16, ROOF], [BOW - 0.6, ROOF]], 2 * SKIN - 0.4, 0.5), { m: 'paint' }); // the bow
  k.body(plate([[BOW + 1.3, FLOOR + 0.3], [15.2, 5.7], [15.5, 7.4], [BOW + 0.4, FLOOR + 0.6]], 5.6, 0.2), { at: [0.35, 0, 0], m: 'armor' });
  k.mirror((s) => {
    k.body(plate([[STERN, FLOOR - 0.6], [BOW, FLOOR - 0.6], [BOW, ROOF], [STERN - 1, ROOF], [STERN - 0.2, 6]], 0.7, 0.18), { at: [0, 0, (HALF + 0.2) * s], m: 'paint' });
    for (const [x, w] of [[-9.6, 5.8], [-3.2, 6.2], [3.4, 6.2], [9.1, 4.4]]) {
      k.body(slab(w, 3.1, 0.24, 0.08), { at: [x, FLOOR + 1.6, SKIN * s], m: 'armor' });
      k.body(slab(w, 1.3, 0.2, 0.07), { at: [x, FLOOR + 4.15, SKIN * s], m: 'plate' });
      k.body(box(0.24, 4.9, 0.36), { at: [x + w / 2 + 0.16, FLOOR + 2.3, (SKIN - 0.03) * s], m: 'steel' });
    }
    k.body(box(LENGTH - 1, 0.34, 0.12), { at: [MID, FLOOR + 3.3, (SKIN + 0.1) * s], m: 'accent' });
    for (let i = 0; i < 4; i++) k.glow(box(0.9, 0.14, 0.06), { at: [-9.6 + i * 6.3, FLOOR + 5.2, (SKIN + 0.02) * s], c: 'lamp', gain: 0.5 });
    for (const x of [-9.8, 8.8]) { // its feet reach a good way into the ground, or down to where that is lower
      k.body(slab(2.2, 1.5, 0.9, 0.2), { at: [x, FLOOR + 0.1, (SKIN + 0.35) * s], m: 'gun' });
      k.strut('body', [x, FLOOR, (SKIN + 0.45) * s], [x, -1.6, (SKIN + 0.75) * s], 0.36, { taper: 1, seg: 10, m: 'steel' });
      k.strut('body', [x - 1.6, FLOOR + 0.4, (SKIN + 0.2) * s], [x, 0.3, (SKIN + 0.65) * s], 0.18, { taper: 1, seg: 8, m: 'joint' });
      k.body(slab(2.8, 2.4, 1.7, 0.25), { at: [x, -1.06, (SKIN + 0.75) * s], m: 'hull' });
    }
  });
}

/** What one sees through the open back: a deck, ribs along the walls, and the lamps. */
function hold(k) {
  k.body(box(LENGTH - 0.4, 0.1, 2 * WIDE + 0.6), { at: [MID, FLOOR, 0], m: 'joint' });
  k.body(box(0.3, ROOF - FLOOR, 2 * HALF - 0.4), { at: [BOW - 0.5, (ROOF + FLOOR) / 2, 0], m: 'hull' });
  k.body(slab(0.2, 4.4, 3.4, 0.05), { at: [BOW - 0.7, FLOOR + 2.3, 0], m: 'plate' }); // the way forward
  for (let x = STERN + 1.2; x < BOW - 1; x += 2.5) {
    k.body(box(0.26, 0.07, 2 * WIDE), { at: [x, FLOOR + 0.07, 0], m: 'steel' });
    k.body(box(0.4, 0.4, 2 * HALF - 0.5), { at: [x, ROOF - 0.45, 0], m: 'steel' });
  }
  k.mirror((s) => {
    k.body(box(LENGTH - 0.6, ROOF - FLOOR, 0.1), { at: [MID, (ROOF + FLOOR) / 2, (HALF - 0.2) * s], m: 'hull' });
    for (let x = STERN + 1.2; x < BOW - 1; x += 2.5) {
      k.body(box(0.34, ROOF - FLOOR, 0.3), { at: [x, (ROOF + FLOOR) / 2, (HALF - 0.38) * s], m: 'steel' });
      k.glow(box(1.2, 0.12, 0.24), { at: [x + 1.25, ROOF - 0.42, 2.6 * s], c: 'lamp', gain: 0.9 });
    }
    k.body(box(LENGTH - 2, 0.24, 0.2), { at: [MID, FLOOR + 2.5, (HALF - 0.55) * s], m: 'accent' }); // a rail to hold on to
    k.glow(box(LENGTH - 2, 0.07, 0.08), { at: [MID, FLOOR + 0.16, (WIDE + 0.36) * s], c: 'eye', gain: 0.5 });
    // the frame of the way in, with lamps that look down on the ramp
    k.body(slab(0.9, ROOF - FLOOR + 0.4, 0.8, 0.14), { at: [STERN - 0.05, (ROOF + FLOOR) / 2, (WIDE + 0.55) * s], m: 'gun' });
    for (let i = 0; i < 7; i++) k.body(box(0.1, 0.5, 0.62), { at: [STERN - 0.55, FLOOR + 1.2 + i * 0.95, (WIDE + 0.58) * s], rot: [0.6 * s, 0, 0], m: 'paint', color: i % 2 ? '#1a1a1a' : '#b8952a' });
    k.body(box(0.6, 0.44, 0.9), { at: [STERN - 0.9, ROOF - 0.1, 2.9 * s], m: 'gun' });
    k.glow(box(0.4, 0.1, 0.7), { at: [STERN - 1, ROOF - 0.34, 2.9 * s], c: 'lamp' });
  });
  k.body(slab(1, 0.7, 2 * HALF, 0.14), { at: [STERN - 0.1, ROOF - 0.1, 0], m: 'gun' });
}

/** Step generator. */
export function* buildHoldshipModel() {
  return yield* collect(friendly(), 1, (k) => {
    keel(k);
    flanks(k);
    engines(k);
    shell(k);
    hold(k);
  }).build();
}

/** Step generator: the ramp, as it lies level behind its hinge. Its underside is the back of the ship once it is shut. */
export function* buildRampModel() {
  return yield* collect(friendly(), 1, (k) => {
    k.body(plate([[0.2, 0], [-LONG, 0], [-LONG - 0.5, -0.12], [-LONG + 0.6, -0.42], [0.2, -0.5]], 2 * WIDE, 0.06), { m: 'plate' });
    for (let i = 0; i < 9; i++) k.body(box(0.16, 0.08, 2 * WIDE - 1), { at: [-0.7 - i * 0.82, 0.03, 0], m: 'steel' });
    for (const x of [-1.9, -5.4]) k.body(slab(3.1, 0.2, 2 * WIDE - 1.4, 0.06), { at: [x, -0.52, 0], m: 'armor' });
    k.body(cyl(0.34, 0.34, 2 * WIDE + 0.4, 12), { at: [0, -0.25, 0], rot: [Math.PI / 2, 0, 0], m: 'gun' });
    k.mirror((s) => {
      hazardStripe(k, [-LONG / 2, 0.07, (WIDE - 0.24) * s], LONG - 0.4, 0.1, 0.34, 11);
      k.glow(box(0.5, 0.06, 0.12), { at: [-LONG + 0.5, 0.12, (WIDE - 0.75) * s], c: 'lamp', gain: 0.8 });
      k.strut('body', [-0.3, 0.1, (WIDE + 0.12) * s], [-LONG * 0.62, -0.1, (WIDE + 0.12) * s], 0.13, { taper: 1, seg: 8, m: 'steel' });
    });
  }).build({ height: 1 });
}
