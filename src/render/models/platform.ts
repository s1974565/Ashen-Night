import * as pigment from '../../theme/effects.ts';
import type { Kit } from '../../models/kit.ts';
// The landing platform a machine rides down on (config/fleet/opening.ts PLATFORM): an open frame with a plate under the machine's feet, four braking engines at its corners, four flaps that come
// down as ramps, and the clamps that hold the machine by its feet. Metres (10 units), +X the way the machine faces; y = 0 is the ground.
import { PLATFORM, VISUALS } from '../../config/index.ts';
import { around, ball, box, collect, cyl, lathe, plate, ring, slab } from '../../models/kit.ts';
import { ALLY, friendly } from './paint.ts';

const PI = Math.PI, DECK = PLATFORM.deck / 10, FLAT = PLATFORM.flat / 10, RAMP = PLATFORM.ramp / 10;
const { nozzle: [OUT, LOW], hinge: HINGE } = VISUALS.platform;
const STAND = 1.75, CUT = FLAT * 0.62, WAY = 1.05, GRATE = [2.9, 4.1]; // m: radius of the plate under the feet; half the rim over a flap; how far from the middle of the way off it each plank lies; how far out the bars run between the beams
const PAINT = { ...ALLY, paint: pigment.steel596, plate: pigment.steel390, armor: pigment.steel653, hull: pigment.steel341, accent: pigment.amber671 };
const LAID = [PI / 2, 0, 0]; // an outline in x and y laid flat: its y becomes z

/** A point `r` out and `side` across from the direction `a`. */
const at = (angle: number, radius: number, posY: number, side = 0) => [Math.cos(angle) * radius - Math.sin(angle) * side, posY, Math.sin(angle) * radius + Math.cos(angle) * side];
const facing = (angle: number) => [0, -angle, 0];

/** A beam that lies on the deck's level, from one point [x, z] to another. */
function beam(kit: Kit, [x0, z0]: readonly number[], [x1, z1]: readonly number[], wide: number, high: number, material: string, top = DECK) {
  const dx = x1 - x0, dz = z1 - z0;
  kit.body(box(Math.hypot(dx, dz), high, wide), { at: [(x0 + x1) / 2, top - high / 2, (z0 + z1) / 2], rot: [0, -Math.atan2(dz, dx), 0], m: material });
}

/** An open frame: solid only where the machine stands, for its eye has to see the land between the beams. */
function deck(kit: Kit) {
  kit.body(cyl(STAND, STAND + 0.1, 0.3, 24), { at: [0, DECK - 0.15, 0], m: 'plate' });
  kit.body(ring(STAND, 0.09, 28), { at: [0, DECK + 0.02, 0], rot: LAID, m: 'accent' });
  kit.body(cyl(STAND * 0.7, STAND * 0.7, 0.08, 20), { at: [0, DECK + 0.02, 0], m: 'gun' });
  around(4, (angle) => {
    const on = (radius: number, side: number) => { const [posX, , posZ] = at(angle, radius, 0, side); return [posX, posZ]; };
    beam(kit, on(FLAT - 0.2, -CUT), on(FLAT - 0.2, CUT), 0.4, 0.42, 'paint'); // the rim over the flap
    beam(kit, on(FLAT - 0.2, CUT), on(CUT, FLAT - 0.2), 0.34, 0.42, 'plate'); // and across the corner
    for (const side of [1, -1]) beam(kit, on(STAND * 0.8, WAY * side), on(FLAT - 0.3, WAY * side), 0.26, 0.26, 'plate'); // the way off it: two planks, a foot on each
    for (const radius of GRATE) beam(kit, on(radius, -radius), on(radius, radius), 0.07, 0.16, 'joint', DECK - 0.03);
    for (let index = -3; index <= 3; index++) kit.body(box(0.34, 0.06, 0.52), { at: at(angle, FLAT - 0.2, DECK + 0.02, index * 0.98), rot: facing(angle), m: 'paint', color: pigment.gold684 });
    for (const side of [1, -1]) kit.glow(box(0.1, 0.07, 0.5), { at: at(angle, FLAT + 0.02, DECK - 0.1, 2.9 * side), rot: facing(angle), c: 'lamp' });
  });
  around(4, (angle) => { // what carries it all: from the middle to the engines
    kit.body(box(OUT - STAND - 1.4, 0.5, 0.28), { at: at(angle, (OUT + STAND - 1.6) / 2, DECK - 0.27), rot: facing(angle), m: 'armor' });
    kit.body(slab(0.9, 0.12, 0.8, 0.04), { at: at(angle, STAND + 0.35, DECK - 0.02), rot: facing(angle), m: 'gun' });
  }, PI / 4);
}

/** An engine at a corner: its housing on two beams, a tank beside it, the bell below. */
function engine(kit: Kit, angle: number) {
  kit.body(slab(3.1, 0.62, 1.7, 0.16), { at: at(angle, OUT - 1.7, DECK - 0.42), rot: facing(angle), m: 'armor' });
  kit.body(lathe([[0.02, 2.62], [0.5, 2.6], [1.02, 2.3], [1.16, 1.9], [1.16, 1.05], [0.98, 0.86], [0.02, 0.86]], 14), { at: at(angle, OUT, 0), m: 'paint' });
  kit.body(ring(1.17, 0.09, 18), { at: at(angle, OUT, 1.84), rot: LAID, m: 'accent' });
  kit.body(ring(1.12, 0.07, 18), { at: at(angle, OUT, 1.18), rot: LAID, m: 'steel' });
  kit.body(lathe([[0.62, 0.9], [0.8, 0.66], [1.02, LOW], [0.94, LOW], [0.7, 0.66], [0.5, 0.9]], 16), { at: at(angle, OUT, 0), m: 'gun' });
  kit.glow(cyl(0.72, 0.84, 0.1, 16), { at: at(angle, OUT, LOW + 0.12), c: 'hot' });
  for (const side of [1, -1]) {
    kit.strut('body', at(angle, OUT - 1.1, 2.1, 0.5 * side), at(angle, OUT - 2.7, DECK + 0.05, 0.9 * side), 0.12, { taper: 1, seg: 6, m: 'steel' });
    kit.body(cyl(0.36, 0.36, 1.3, 10), { at: at(angle, OUT - 0.55, 1.62, 1.28 * side), m: 'plate' });
    kit.body(ball(0.36, 1), { at: at(angle, OUT - 0.55, 2.27, 1.28 * side), m: 'plate' });
    kit.body(box(0.5, 0.12, 0.14), { at: at(angle, OUT + 1.12, 1.55, 0.35 * side), rot: facing(angle), m: 'joint' });
  }
  kit.body(slab(0.5, 0.5, 0.5, 0.08), { at: at(angle, OUT, 2.75), rot: facing(angle), m: 'gun' });
  kit.glow(ball(0.14, 1), { at: at(angle, OUT, 3.05), c: 'eye' });
  // the foot that takes the last of the fall
  kit.strut('body', at(angle, OUT - 2.1, DECK - 0.4), at(angle, OUT - 2.3, 0.18), 0.2, { taper: 0.8, seg: 8, m: 'steel' });
  kit.body(cyl(0.5, 0.72, 0.2, 12), { at: at(angle, OUT - 2.3, 0.1), m: 'joint' });
}

/** A flap, as it lies once it is down: from the deck's edge to the ground. */
function ramp(kit: Kit, angle: number) {
  const long = RAMP - FLAT, slope = Math.atan2(HINGE - 0.06, long), mid = FLAT + long / 2;
  kit.on({ petal: { pivot: at(angle, FLAT, HINGE) } }, () => {
    const flat = [0, -angle, -slope];
    for (const side of [1, -1]) kit.body(box(Math.hypot(long, HINGE), 0.14, 0.4), { at: at(angle, mid, HINGE / 2 + 0.03, WAY * side), rot: flat, m: 'plate' });
    for (let index = 0; index < 5; index++) {
      const progress = (index + 0.5) / 5;
      kit.body(box(0.2, 0.14, 6.2), { at: at(angle, FLAT + long * progress, HINGE * (1 - progress) + 0.1), rot: flat, m: index % 2 ? 'steel' : 'joint' });
    }
    for (const side of [1, -1]) {
      kit.body(box(Math.hypot(long, HINGE), 0.24, 0.24), { at: at(angle, mid, HINGE / 2 + 0.12, 3.12 * side), rot: flat, m: 'accent' });
      kit.glow(box(0.5, 0.06, 0.08), { at: at(angle, FLAT + long * 0.35, HINGE * 0.65 + 0.23, 3.12 * side), rot: flat, c: 'lamp' });
    }
  });
}

/** Step generator: all but the clamps. */
export function* buildPlatformModel() {
  return yield* collect(friendly(PAINT), 1, (kit) => {
    deck(kit);
    around(4, (angle) => engine(kit, angle), PI / 4);
    around(4, (angle) => ramp(kit, angle));
  }).build({ height: 3 });
}

/** Step generator: the clamps around the machine's feet, closed; opened they lie back on the deck. */
export function* buildPlatformClampsModel() {
  return yield* collect(friendly(PAINT), 1, (kit) => around(4, (angle) => {
    kit.body(slab(0.7, 0.34, 1.2, 0.08), { at: at(angle, 2.5, DECK + 0.16), rot: facing(angle), m: 'gun' });
    kit.on({ petal: { pivot: at(angle, 2.45, DECK + 0.25) } }, () => {
      for (const side of [1, -1]) kit.body(
        plate([[0.25, 0], [-0.25, 0], [-0.5, 0.9], [-1.15, 1.5], [-1.2, 1.85], [-0.75, 1.75], [0.05, 1.05]], 0.22, 0.05),
        { at: at(angle, 2.45, DECK + 0.25, 0.36 * side), rot: facing(angle), m: 'armor' }
      );
      kit.body(cyl(0.11, 0.11, 1.0, 8), { at: at(angle, 1.75, DECK + 1.75), rot: [PI / 2, 0, angle], m: 'steel' });
      kit.body(slab(0.26, 0.4, 0.9, 0.06), { at: at(angle, 1.32, DECK + 1.86), rot: facing(angle), m: 'accent' });
      kit.glow(box(0.07, 0.07, 0.4), { at: at(angle, 2.4, DECK + 1.2), rot: facing(angle), c: 'eye' });
    });
  })).build({ height: 2 });
}
