import * as pigment from '../../theme/effects.ts';
import type { Kit } from '../../models/kit.ts';
// What belongs to a gun that people have mounted (units/mounts.ts): the plates of armour around it, whole, torn and of scrap; what holds a patched one together; how a great gun is loaded; and the
// ammunition beside a small one. Metres, +X forward, ground at y = 0; a plate is 1 wide (Z) and 1 high, its face toward +X, and is stretched to its place.
import { around, ball, box, collect, cone, cyl, plate } from '../../models/kit.ts';
import { HAZARD, TOWN, friendly, hazardStripe } from './paint.ts';

const PI = Math.PI, ALONG = [0, 0, PI / 2], ACROSS = [PI / 2, 0, 0], FACING = [0, PI / 2, 0];
const RUST = pigment.umber434, SHEET = pigment.stone558, TIN = pigment.steel496, BRASS = pigment.amber658, SHELL = pigment.khaki482, OLIVE = pigment.sage433;

const kit = (list: (kit: Kit) => void, extra?: Parameters<Kit['build']>[0]) => collect(friendly(TOWN), 1, list).build(extra);

/** What holds a plate up from behind: a frame, and two struts down to the floor. */
function frame(inputKit: Kit) {
  for (const side of [-1, 1]) {
    inputKit.strut('body', [-0.05, 0.74, 0.3 * side], [-0.36, 0.02, 0.3 * side], 0.032, { taper: 1, seg: 5, m: 'steel', open: false });
    inputKit.body(box(0.05, 0.86, 0.06), { at: [-0.06, 0.45, 0.3 * side], m: 'joint' });
    inputKit.body(box(0.12, 0.05, 0.12), { at: [-0.36, 0.02, 0.3 * side], m: 'plate' });
  }
  for (const posY of [0.16, 0.7]) inputKit.body(box(0.045, 0.06, 0.8), { at: [-0.055, posY, 0], m: 'joint' });
}

/** A plate as it was set up: two layers of steel with cut corners, a stripe, bolts, a slit to look through. */
export function* buildGunPlate() {
  return yield* kit((inputKit) => {
    inputKit.body(plate([[-0.47, 0], [0.47, 0], [0.47, 0.8], [0.35, 1], [-0.35, 1], [-0.47, 0.8]], 0.075, 0.02), { rot: FACING, m: 'plate' });
    inputKit.body(plate([[-0.39, 0.1], [0.39, 0.1], [0.39, 0.66], [0.31, 0.76], [-0.31, 0.76], [-0.39, 0.66]], 0.06, 0.018), { at: [0.055, 0, 0], rot: FACING, m: 'armor' });
    inputKit.body(box(0.02, 0.045, 0.74), { at: [0.088, 0.2, 0], m: 'accent' });
    inputKit.body(box(0.03, 0.05, 0.34), { at: [0.035, 0.87, 0], m: 'joint' });
    for (const posZ of [-0.41, 0.41]) for (const posY of [0.06, 0.78]) inputKit.body(cyl(0.022, 0.022, 0.04, 6), { at: [0.05, posY, posZ], rot: ALONG, m: 'steel' });
    frame(inputKit);
  });
}

/** The same one shot through: a corner is gone, the outer layer hangs, holes with bent rims. */
export function* buildTornPlate() {
  return yield* kit((inputKit) => {
    inputKit.body(plate([[-0.47, 0], [0.47, 0], [0.46, 0.44], [0.3, 0.5], [0.33, 0.7], [0.12, 0.76], [0.05, 0.96], [-0.3, 1], [-0.47, 0.8]], 0.075, 0.02), { rot: FACING, m: 'plate' });
    inputKit.body(
      plate([[-0.39, 0.08], [0.02, 0.1], [0.1, 0.34], [-0.04, 0.46], [0.02, 0.62], [-0.31, 0.74], [-0.39, 0.62]], 0.06, 0.018),
      { at: [0.085, -0.03, 0.02], rot: [0.1, PI / 2 + 0.1, 0], m: 'armor' }
    );
    inputKit.body(plate([[0.12, 0.02], [0.4, 0], [0.42, 0.3], [0.2, 0.26]], 0.05, 0.015), { at: [0.12, 0.02, 0], rot: [-0.24, PI / 2 - 0.12, 0], m: 'armor' });
    for (const [posY, posZ, radius] of [[0.58, -0.12, 0.1], [0.32, 0.27, 0.075], [0.82, 0.18, 0.055]]) {
      inputKit.body(cyl(radius, radius * 0.8, 0.1, 7), { at: [0.03, posY, posZ], rot: ALONG, m: 'joint' });
      around(5, (angle) => inputKit.body(
        cone(radius * 0.34, radius * 1.1, 3),
        { at: [0.09, posY + Math.cos(angle) * radius, posZ + Math.sin(angle) * radius], rot: [angle, 0, -1.1], m: 'steel' }
      ));
    }
    frame(inputKit);
  });
}

/** One of whatever was at hand: corrugated sheet over a piece of an old plate, a strip of a road barrier, reinforcing bars welded across. */
export function* buildScrapPlate() {
  return yield* kit((inputKit) => {
    inputKit.body(plate([[-0.44, 0], [0.38, 0], [0.44, 0.62], [0.2, 0.9], [-0.36, 0.84]], 0.05, 0.01), { rot: [0.03, PI / 2, 0.05], m: 'plate', color: RUST });
    for (let index = 0; index < 8; index++) inputKit.body(
      cyl(0.042, 0.042, 0.72, 5),
      { at: [0.05, 0.4, -0.4 + index * 0.09], rot: [0.05, 0, 0.03], m: 'steel', color: index % 3 ? SHEET : TIN }
    );
    inputKit.body(box(0.05, 0.42, 0.4), { at: [0.075, 0.6, 0.26], rot: [0.22, 0, 0.05], m: 'paint', color: TIN });
    hazardStripe(inputKit, [0.12, 0.33, 0.02], 0.8, 0.13, 0.02, 7, [0, PI / 2, 0]);
    for (const [y0, y1] of [[0.1, 0.72], [0.62, 0.24]]) inputKit.strut('body', [0.13, y0, -0.44], [0.13, y1, 0.46], 0.016, { taper: 1, seg: 4, m: 'joint', color: RUST });
    frame(inputKit);
  });
}

/** What holds the turret of a patched great gun together, about the pivot of its guns: sheets over the holes, a splint around one barrel, chains, cables that hang out of it, a drum, a work lamp. */
export function* buildCannonPatch() {
  return yield* collect({ ...friendly(TOWN), glow: pigment.amber854 }, 1, (inputKit) => {
    inputKit.body(box(1.7, 1.1, 0.1), { at: [0.1, -0.35, 1.76], rot: [0.12, 0, 0.13], m: 'plate', color: RUST });
    inputKit.body(box(1.1, 0.8, 0.1), { at: [-1.1, -0.55, 1.79], rot: [0.12, 0, -0.2], m: 'steel', color: TIN });
    inputKit.body(box(2.0, 0.9, 0.1), { at: [-0.5, -0.4, -1.78], rot: [-0.12, 0, -0.1], m: 'steel', color: SHEET });
    inputKit.body(box(1.5, 0.09, 1.5), { at: [-0.35, 0.47, -0.35], rot: [0.05, 0.3, 0.06], m: 'plate', color: RUST });
    hazardStripe(inputKit, [0.1, -0.2, 1.86], 1.5, 0.2, 0.05, 7, [0.12, 0, 0.13]);
    inputKit.body(box(0.09, 1.0, 1.2), { at: [2.2, -0.45, 0.8], rot: [0, 0.1, 0.32], m: 'plate', color: TIN });
    around(
      3,
      (angle) => inputKit.body(cyl(0.045, 0.045, 2.3, 5), { at: [3.3, Math.cos(angle) * 0.32, 0.52 + Math.sin(angle) * 0.32], rot: ALONG, m: 'joint', color: RUST }),
      0.4
    ); // the splint
    for (const posX of [2.5, 3.3, 4.1]) inputKit.body(cyl(0.38, 0.38, 0.13, 9), { at: [posX, 0, 0.52], rot: ALONG, m: 'steel' });
    for (const [posZ, sag] of [[1.35, -1.5], [0.4, -1.25], [-1.1, -1.7]]) { // cables
      inputKit.strut('body', [-2.7, 0.3, posZ], [-2.95, sag * 0.6, posZ + 0.12], 0.055, { taper: 1, seg: 5, m: 'rubber' });
      inputKit.strut('body', [-2.95, sag * 0.6, posZ + 0.12], [-2.5, sag, posZ + 0.3], 0.055, { taper: 0.9, seg: 5, m: 'rubber' });
    }
    inputKit.strut('body', [1.6, 0.62, -0.9], [-2.2, 0.75, -1.2], 0.05, { taper: 1, seg: 4, m: 'steel' }); // a chain, drawn tight
    inputKit.body(cyl(0.42, 0.42, 1.0, 10), { at: [-2.2, 1.05, 0.62], rot: ACROSS, m: 'paint', color: HAZARD[0] });
    inputKit.strut('body', [-1.2, 0.6, 1.1], [-1.35, 2.0, 1.25], 0.05, { taper: 1, seg: 5, m: 'steel', open: false });
    inputKit.body(box(0.3, 0.34, 0.5), { at: [-1.3, 2.05, 1.25], rot: [0, 0, 0.3], m: 'joint' });
    inputKit.glow(box(0.04, 0.24, 0.4), { at: [-1.47, 2.0, 1.25], rot: [0, 0, 0.3] });
  }).build();
}

/** The breech cover of a great gun, about its hinge on top of the opening: it swings up and back. */
export function* buildBreech() {
  return yield* kit((inputKit) => {
    inputKit.body(plate([[-0.5, 0], [0.5, 0], [0.5, -0.88], [0.36, -1.04], [-0.36, -1.04], [-0.5, -0.88]].reverse(), 0.18, 0.05), { at: [-0.1, 0, 0], rot: FACING, m: 'armor' });
    inputKit.body(cyl(0.32, 0.37, 0.14, 12), { at: [-0.24, -0.52, 0], rot: ALONG, m: 'steel' });
    around(6, (angle) => inputKit.body(ball(0.06), { at: [-0.31, -0.52 + Math.cos(angle) * 0.27, Math.sin(angle) * 0.27], m: 'joint' }));
    inputKit.body(box(0.06, 0.09, 0.7), { at: [-0.21, -0.94, 0], m: 'accent' });
    for (const side of [-1, 1]) inputKit.body(cyl(0.1, 0.1, 0.24, 8), { at: [0, 0, 0.32 * side], rot: ACROSS, m: 'joint' }); // hinges
  });
}

/** The cradle that rides up the rails behind the turret with a shell in its claws, the ram at its foot. About the middle of the shell. */
export function* buildLoader() {
  return yield* kit((inputKit) => {
    for (const side of [-1, 1]) {
      inputKit.body(box(1.5, 0.08, 0.16), { at: [-0.1, -0.27, 0.2 * side], rot: [0.6 * side, 0, 0], m: 'steel' });
      inputKit.body(box(0.34, 0.22, 0.16), { at: [0, -0.26, 0.36 * side], m: 'paint' }); // to the rail
      inputKit.body(cyl(0.15, 0.15, 0.1, 9), { at: [0, -0.26, 0.45 * side], rot: ACROSS, m: 'joint' });
      for (const posX of [-0.5, 0.3]) {
        inputKit.strut('body', [posX, -0.24, 0.3 * side], [posX, 0.1, 0.37 * side], 0.05, { taper: 0.9, seg: 5, m: 'plate', open: false });
        inputKit.strut('body', [posX, 0.1, 0.37 * side], [posX, 0.3, 0.16 * side], 0.045, { taper: 0.6, seg: 5, m: 'accent', open: false }); // claws
      }
    }
    inputKit.body(box(0.12, 0.42, 0.46), { at: [-0.92, -0.04, 0], m: 'accent' });
    inputKit.body(cyl(0.1, 0.1, 0.4, 8), { at: [-1.1, -0.02, 0], rot: ALONG, m: 'steel' });
  });
}

/** One of its shells, about its middle: brass case, driving band, a dull green body with a ring of yellow. */
export function* buildShell() {
  return yield* kit((inputKit) => {
    inputKit.body(cyl(0.26, 0.27, 0.72, 12), { at: [-0.42, 0, 0], rot: ALONG, m: 'steel', color: BRASS });
    inputKit.body(cyl(0.3, 0.3, 0.06, 12), { at: [-0.78, 0, 0], rot: ALONG, m: 'steel', color: BRASS });
    inputKit.body(cyl(0.24, 0.24, 0.5, 12), { at: [0.18, 0, 0], rot: ALONG, m: 'paint', color: SHELL });
    inputKit.body(cyl(0.247, 0.247, 0.08, 12), { at: [0.3, 0, 0], rot: ALONG, m: 'paint', color: HAZARD[0] });
    inputKit.body(cone(0.24, 0.5, 12), { at: [0.68, 0, 0], rot: [0, 0, -PI / 2], m: 'paint', color: SHELL });
    inputKit.body(cyl(0.05, 0.09, 0.12, 8), { at: [0.93, 0, 0], rot: [0, 0, -PI / 2], m: 'steel' });
  });
}

/** What feeds a small gun, set up behind it: a large box with a belt that runs up into the gun, spare boxes, one of them open, and spent cases on the ground. */
export function* buildAmmo() {
  return yield* kit((inputKit) => {
    const crate = (posX: number, posY: number, posZ: number, turn: number, material = 'paint') => {
      inputKit.body(box(0.66, 0.4, 0.34), { at: [posX, posY, posZ], rot: [0, turn, 0], m: material, ...(material === 'paint' && { color: OLIVE }) });
      inputKit.body(box(0.7, 0.05, 0.38), { at: [posX, posY + 0.2, posZ], rot: [0, turn, 0], m: 'joint' });
      inputKit.body(box(0.08, 0.3, 0.36), { at: [posX, posY, posZ], rot: [0, turn, 0], m: 'accent' });
    };
    inputKit.body(box(0.95, 0.82, 0.62), { at: [-1.0, 0.44, 1.0], rot: [0, 0.12, 0], m: 'paint', color: OLIVE });
    inputKit.body(box(1.0, 0.07, 0.67), { at: [-1.0, 0.87, 1.0], rot: [0, 0.12, 0], m: 'joint' });
    for (const posX of [-0.3, 0.3]) inputKit.body(box(0.07, 0.84, 0.66), { at: [-1.0 + posX, 0.44, 1.0 - posX * 0.12], rot: [0, 0.12, 0], m: 'steel' });
    const way = [[-0.82, 0.86, 0.94], [-0.66, 1.2, 0.8], [-0.46, 1.48, 0.62], [-0.28, 1.62, 0.42], [-0.14, 1.66, 0.22]]; // the belt
    for (let index = 1; index < way.length; index++) inputKit.strut(
      'body', way[index - 1], way[index], 0.13,
      { taper: 1, seg: 4, m: 'steel', color: index % 2 ? BRASS : pigment.sand558, open: false }
    );
    crate(-1.5, 0.21, -0.35, 0.35);
    crate(-1.42, 0.62, -0.38, 0.12);
    crate(-0.98, 0.21, -1.05, -0.5);
    inputKit.body(box(0.66, 0.05, 0.34), { at: [-1.28, 0.34, -1.3], rot: [0.9, -0.5, 0], m: 'joint' }); // the lid of the open one
    for (let index = 0; index < 4; index++) inputKit.body(
      cyl(0.05, 0.05, 0.3, 5),
      { at: [-1.1 + index * 0.09, 0.42, -1.0 - index * 0.05], rot: [0.2, 0, 0.1 * index], m: 'steel', color: BRASS }
    );
    for (let index = 0; index < 16; index++) { // spent cases, always the same heap
      const angle = index * 2.4, radius = 0.55 + 0.07 * index;
      inputKit.body(
        cyl(0.035, 0.035, 0.2, 4),
        { at: [-0.35 + Math.cos(angle) * radius * 0.7, 0.035, -0.3 + Math.sin(angle) * radius], rot: [PI / 2, 0, angle * 1.7], m: 'steel', color: BRASS }
      );
    }
  });
}
