import type { Kit } from '../../models/kit.ts';
// The carrier: a long, heavy hull whose two flanks reach down on either side of an open bay, so that a tank or a machine hangs between them under its belly, and four
// ducted engines on pylons that blow straight down. The one with a hold (holdship.ts) is built from the same hull. Metres (10 units), +X forward; y = 0 is the ground under its load.
import { VISUALS } from '../../config/index.ts';
import { around, ball, box, collect, cyl, lathe, plate, ring, slab } from '../../models/kit.ts';
import { friendly, hazardStripe } from './paint.ts';

const PI = Math.PI, { nozzle: [AHEAD, UNDER, OUT], bay: { roof: ROOF, edge: EDGE, half: HALF } } = VISUALS.carrier;
const ALONG = [0, 0, PI / 2], ACROSS = [PI / 2, 0, 0], LAID = [PI / 2, 0, 0];

/** The middle of it, from the cockpit to the tail. */
export function keel(kit: Kit) {
  kit.body(plate(
    [[-20.5, 10.4], [-13, ROOF], [14, ROOF], [16.6, 7.7], [21.4, 8.1], [23.2, 10], [21.6, 12.3], [17.4, 15.1], [10.5, 16.2], [-14, 16.2], [-20.6, 14.9], [-22.5, 12.6]],
    9.4, 0.7
  ), { m: 'paint' });
  kit.body(plate([[-15, 16], [-13.6, 17.1], [8, 17.1], [10.4, 16]], 5.4, 0.4), { m: 'plate' }); // the back
  kit.body(plate([[15.4, 8.4], [16.9, 7.3], [21.2, 7.7], [22.6, 9.6], [20.8, 10.6]], 6.2, 0.5), { m: 'armor' }); // chin
  kit.body(box(24, 0.24, 3.4), { at: [0, ROOF - 0.1, 0], m: 'joint' }); // the roof of the bay
  for (let index = -3; index <= 3; index++) kit.body(box(0.42, 0.42, 9.2), { at: [index * 3.4, ROOF - 0.2, 0], m: 'steel' }); // its ribs
  for (let index = 0; index < 7; index++) kit.body(box(1.1, 0.18, 4.6), { at: [-11.6 + index * 2.7, 17.15, 0], m: 'steel' });
  for (const posX of [-9.6, -4.2, 1.2]) kit.body(cyl(0.95, 0.95, 0.3, 16), { at: [posX, 17.2, 0], m: 'joint' });
  // the windows of the cockpit, and those below it that look down
  kit.mirror((side) => {
    kit.body(box(2.7, 0.16, 1.9), { at: [19.6, 13.65, 1.12 * side], rot: [0, 0, -0.59], m: 'glass' });
    kit.body(box(2.0, 1.15, 0.14), { at: [18.6, 13.0, 4.56 * side], m: 'glass' });
    kit.body(box(1.2, 0.14, 1.7), { at: [22.35, 11.2, 1.05 * side], rot: [0, 0, -0.97], m: 'glass' });
    kit.glow(box(0.9, 0.08, 0.1), { at: [18.5, 12.2, 4.72 * side], c: 'lamp', gain: 0.5 });
    kit.glow(cyl(0.44, 0.44, 0.12, 12), { at: [22.05, 8.9, 2.1 * side], rot: [0, 0, PI / 2 - 0.7], c: 'lamp' }); // landing lamps
  });
  kit.body(ball(0.9, 2), { at: [19.2, 7.2, 0], m: 'gun' }); // what looks after it: a turret under the chin
  kit.mirror((side) => kit.strut('body', [19.5, 7.0, 0.3 * side], [21.9, 6.7, 0.3 * side], 0.11, { taper: 1, seg: 8, m: 'gun' }));
  for (const [posX, posZ, height] of [[12.4, 1.6, 2.6], [11.6, -1.4, 1.8], [-12.5, 0, 3.1]]) kit.strut('body', [posX, 16, posZ], [posX - 0.3, 16 + height, posZ], 0.06, { m: 'joint' });
  kit.glow(ball(0.2, 1), { at: [-12.8, 19.2, 0], c: 'eye' });
}

/** The flanks: the walls of the bay, with what they carry on the outside. */
export function flanks(kit: Kit) {
  kit.mirror((side) => {
    const posZ = (HALF + 1.35) * side, skin = (HALF + 2.7) * side;
    kit.body(
      plate([[-14, EDGE + 0.5], [-13.2, EDGE], [12.2, EDGE], [13.4, EDGE + 0.6], [16.2, 9.4], [15.2, 13.4], [11, 15.1], [-13, 15.1], [-17.4, 12.8], [-17, 9.6]], 2.7, 0.35),
      { at: [0, 0, posZ], m: 'paint' }
    );
    for (const [posX, long] of [[-10.2, 5.2], [-3.9, 6.2], [2.9, 6.2], [9.4, 5.4]]) { // plates over it, with seams between
      kit.body(slab(long, 2.9, 0.26, 0.08), { at: [posX, 8.6, skin], m: 'armor' });
      kit.body(slab(long, 2.3, 0.26, 0.08), { at: [posX, 11.6, skin], m: 'plate' });
    }
    kit.body(box(20.5, 0.42, 0.14), { at: [-0.4, 13.4, skin + 0.02 * side], m: 'accent' });
    kit.body(box(3.2, 1.0, 0.1), { at: [9.6, 11.6, skin + 0.17 * side], m: 'accent' });
    for (let index = 0; index < 9; index++) kit.glow(box(0.5, 0.16, 0.06), { at: [-9.6 + index * 2.2, 13.95, skin + 0.02 * side], c: 'lamp', gain: 0.45 }); // cabin windows
    hazardStripe(kit, [-0.4, EDGE + 0.2, (HALF - 0.02) * side], 21, 0.55, 0.08, 14);
    for (const posX of [-11.8, -5.4, 1, 7.4]) { // lamps along the edge that light what is below
      kit.body(box(0.8, 0.22, 0.7), { at: [posX, EDGE - 0.08, posZ], m: 'gun' });
      kit.glow(box(0.6, 0.06, 0.5), { at: [posX, EDGE - 0.22, posZ], c: 'lamp' });
    }
    kit.body(cyl(0.7, 0.7, 7.4, 12), { at: [-8.4, 15.4, (HALF + 0.9) * side], rot: ALONG, m: 'steel' }); // tanks on the shoulder
    kit.body(cyl(0.7, 0.7, 6.2, 12), { at: [0.2, 15.4, (HALF + 0.9) * side], rot: ALONG, m: 'plate' });
    kit.strut('body', [-14, 9.4, skin], [12, 9.4, skin], 0.14, { taper: 1, seg: 8, m: 'joint' }); // a pipe
    // tail
    kit.body(plate([[-22.4, 13.6], [-16.2, 14.6], [-19.6, 21.6], [-22.6, 21.6]], 0.5, 0.12), { at: [0, 0, 3.7 * side], rot: [0.2 * side, 0, 0], m: 'paint' });
    kit.body(plate([[-22.4, 18.6], [-18.1, 18.6], [-19.6, 21.7], [-22.7, 21.7]], 0.56, 0.12), { at: [0, 0, 3.7 * side], rot: [0.2 * side, 0, 0], m: 'accent' });
    kit.glow(box(0.2, 0.9, 0.16), { at: [-22.7, 20, 7.72 * side], c: 'eye' });
    kit.body(cyl(1.15, 1.35, 3.2, 16), { at: [-20.6, 12.4, 2.5 * side], rot: ALONG, m: 'gun' }); // the engines that push it on
    kit.glow(cyl(0.95, 0.95, 0.1, 16), { at: [-22.3, 12.4, 2.5 * side], rot: ALONG, c: 'eye' });
  });
}

/** An engine in its duct at each end of two broad pylons. */
export function engines(kit: Kit) {
  for (const posX of [AHEAD, -AHEAD]) kit.mirror((side) => {
    const posZ = OUT * side, root = HALF + 2.4, mid = ((root + OUT - 2.6) / 2) * side, long = OUT - 2.6 - root;
    kit.body(slab(5.6, 1.7, long + 1.2, 0.4), { at: [posX, 11.7, mid], m: 'plate' });
    kit.body(slab(4.2, 0.5, long + 1, 0.12), { at: [posX, 12.75, mid], m: 'armor' });
    kit.strut('body', [posX - 1.8, 9.2, root * side], [posX - 1.2, 10.6, (OUT - 2.8) * side], 0.3, { taper: 1, seg: 8, m: 'steel' });
    kit.strut('body', [posX + 1.8, 9.2, root * side], [posX + 1.2, 10.6, (OUT - 2.8) * side], 0.3, { taper: 1, seg: 8, m: 'steel' });
    kit.body(lathe([[2.5, 14.4], [3.0, 14.75], [3.42, 14.3], [3.5, 12.4], [3.4, 10.2], [2.95, 8.9]], 24), { at: [posX, 0, posZ], m: 'paint' });
    kit.body(lathe([[2.95, 8.95], [2.75, UNDER], [2.5, UNDER], [2.55, 9.2]], 24), { at: [posX, 0, posZ], m: 'gun' });
    kit.body(cyl(2.5, 2.5, 0.3, 20), { at: [posX, 13.6, posZ], m: 'joint' });
    kit.body(ball(0.8, 1), { at: [posX, 13.8, posZ], m: 'steel' }); // the hub, and the blades around it
    around(8, (angle) => kit.body(box(1.7, 0.1, 0.5), { at: [posX + Math.cos(angle) * 1.55, 13.9, posZ + Math.sin(angle) * 1.55], rot: [0.5, -angle, 0], m: 'steel' }));
    kit.body(ring(3.5, 0.16, 28), { at: [posX, 11.9, posZ], rot: LAID, m: 'accent' });
    kit.body(ring(3.2, 0.12, 28), { at: [posX, 9.6, posZ], rot: LAID, m: 'steel' });
    kit.glow(cyl(2.3, 2.42, 0.12, 22), { at: [posX, UNDER + 0.5, posZ], c: 'lamp', gain: 0.75 });
    around(6, (angle) => kit.body(box(0.34, 2.6, 0.5), { at: [posX + Math.cos(angle) * 3.42, 12, posZ + Math.sin(angle) * 3.42], rot: [0, -angle, 0], m: 'plate' }), 0.3);
    kit.glow(box(1.1, 0.14, 0.1), { at: [posX, 12.9, posZ + 3.6 * side] });
    kit.body(box(1.4, 0.5, 0.3), { at: [posX, 13.5, posZ + 3.45 * side], m: 'gun' });
  });
}

/** What holds the load: four jointed arms from the flanks, and the winches in the roof between them. */
function arms(kit: Kit) {
  for (const posX of [2.7, -2.7]) kit.mirror((side) => {
    kit.body(slab(1.5, 1.3, 0.8, 0.14), { at: [posX, 8.2, (HALF - 0.4) * side], m: 'gun' });
    kit.strut('body', [posX, 8.0, (HALF - 0.5) * side], [posX, 4.9, 4.25 * side], 0.36, { taper: 0.85, seg: 10, m: 'steel' });
    kit.body(ball(0.5, 1), { at: [posX, 4.85, 4.25 * side], m: 'joint' });
    kit.strut('body', [posX, 4.9, 4.25 * side], [posX, 1.9, 3.75 * side], 0.32, { taper: 0.9, seg: 10, m: 'plate' });
    kit.body(slab(1.5, 0.9, 0.42, 0.1), { at: [posX, 1.8, 3.5 * side], m: 'accent' });
    kit.glow(box(0.7, 0.1, 0.08), { at: [posX, 2.45, 3.95 * side], c: 'eye' });
  });
  for (const posX of [1.7, -1.7]) {
    kit.body(cyl(0.62, 0.62, 3.6, 14), { at: [posX, ROOF - 0.95, 0], rot: ACROSS, m: 'steel' });
    kit.mirror((side) => kit.body(cyl(0.82, 0.82, 0.26, 16), { at: [posX, ROOF - 0.95, 1.85 * side], rot: ACROSS, m: 'accent' }));
  }
  for (const posX of [-8.5, 8.5]) kit.glow(cyl(0.7, 0.7, 0.1, 14), { at: [posX, ROOF - 0.42, 0], c: 'lamp' }); // the lamps of the bay
}

/** Step generator. */
export function* buildCarrierModel() {
  return yield* collect(friendly(), 1, (kit) => {
    keel(kit);
    flanks(kit);
    engines(kit);
    arms(kit);
  }).build();
}

/** Step generator: a cable 1 m long, hanging from y = 0 down, and the hook at the end of one, whose own cable ends at its origin. */
export function* buildCableModel() {
  return yield* collect(friendly(), 0, (kit) => {
    kit.body(cyl(0.034, 0.034, 1, 6), { at: [0, -0.5, 0], m: 'joint' });
  }).build({ height: 1 });
}
export function* buildHookModel() {
  return yield* collect(friendly(), 1, (kit) => {
    kit.body(cyl(0.16, 0.26, 0.5, 10), { at: [0, -0.2, 0], m: 'steel' });
    kit.body(slab(0.62, 0.5, 0.42, 0.08), { at: [0, -0.62, 0], m: 'accent' });
    for (const side of [1, -1]) kit.body(
      plate([[0.1, 0], [0.36, -0.12], [0.42, -0.62], [0.14, -0.8], [0.22, -0.55], [0.16, -0.25]].map(([posX, posY]) => [posX * side, posY]), 0.3, 0.05),
      { at: [0, -0.8, 0], m: 'steel' }
    );
    kit.glow(ball(0.09, 1), { at: [0, -0.6, 0.24], c: 'eye' });
    kit.glow(ball(0.09, 1), { at: [0, -0.6, -0.24], c: 'eye' });
  }).build({ height: 1 });
}
