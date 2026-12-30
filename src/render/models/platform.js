// The landing platform a machine rides down on (config/opening.js PLATFORM): an open frame with a plate under the machine's feet, four braking engines at its corners, four flaps that come
// down as ramps, and the clamps that hold the machine by its feet. Metres (10 units), +X the way the machine faces; y = 0 is the ground.
import { PLATFORM, VISUALS } from '../../config/index.js';
import { around, ball, box, collect, cyl, lathe, plate, ring, slab } from '../../models/kit.js';
import { ALLY, friendly } from './paint.js';

const PI = Math.PI, DECK = PLATFORM.deck / 10, FLAT = PLATFORM.flat / 10, RAMP = PLATFORM.ramp / 10;
const { nozzle: [OUT, LOW], hinge: HINGE } = VISUALS.platform;
const STAND = 1.75, CUT = FLAT * 0.62, WAY = 1.05, GRATE = [2.9, 4.1]; // m: radius of the plate under the feet; half the rim over a flap; how far from the middle of the way off it each plank lies; how far out the bars run between the beams
const PAINT = { ...ALLY, paint: '#7a8083', plate: '#3f464b', armor: '#8b9194', hull: '#33393d', accent: '#c9851f' };
const LAID = [PI / 2, 0, 0]; // an outline in x and y laid flat: its y becomes z

/** A point `r` out and `side` across from the direction `a`. */
const at = (a, r, y, side = 0) => [Math.cos(a) * r - Math.sin(a) * side, y, Math.sin(a) * r + Math.cos(a) * side];
const facing = (a) => [0, -a, 0];

/** A beam that lies on the deck's level, from one point [x, z] to another. */
function beam(k, [x0, z0], [x1, z1], wide, high, m, top = DECK) {
  const dx = x1 - x0, dz = z1 - z0;
  k.body(box(Math.hypot(dx, dz), high, wide), { at: [(x0 + x1) / 2, top - high / 2, (z0 + z1) / 2], rot: [0, -Math.atan2(dz, dx), 0], m });
}

/** An open frame: solid only where the machine stands, for its eye has to see the land between the beams. */
function deck(k) {
  k.body(cyl(STAND, STAND + 0.1, 0.3, 24), { at: [0, DECK - 0.15, 0], m: 'plate' });
  k.body(ring(STAND, 0.09, 28), { at: [0, DECK + 0.02, 0], rot: LAID, m: 'accent' });
  k.body(cyl(STAND * 0.7, STAND * 0.7, 0.08, 20), { at: [0, DECK + 0.02, 0], m: 'gun' });
  around(4, (a) => {
    const on = (r, side) => { const [x, , z] = at(a, r, 0, side); return [x, z]; };
    beam(k, on(FLAT - 0.2, -CUT), on(FLAT - 0.2, CUT), 0.4, 0.42, 'paint'); // the rim over the flap
    beam(k, on(FLAT - 0.2, CUT), on(CUT, FLAT - 0.2), 0.34, 0.42, 'plate'); // and across the corner
    for (const s of [1, -1]) beam(k, on(STAND * 0.8, WAY * s), on(FLAT - 0.3, WAY * s), 0.26, 0.26, 'plate'); // the way off it: two planks, a foot on each
    for (const r of GRATE) beam(k, on(r, -r), on(r, r), 0.07, 0.16, 'joint', DECK - 0.03);
    for (let i = -3; i <= 3; i++) k.body(box(0.34, 0.06, 0.52), { at: at(a, FLAT - 0.2, DECK + 0.02, i * 0.98), rot: facing(a), m: 'paint', color: '#b8952a' });
    for (const s of [1, -1]) k.glow(box(0.1, 0.07, 0.5), { at: at(a, FLAT + 0.02, DECK - 0.1, 2.9 * s), rot: facing(a), c: 'lamp' });
  });
  around(4, (a) => { // what carries it all: from the middle to the engines
    k.body(box(OUT - STAND - 1.4, 0.5, 0.28), { at: at(a, (OUT + STAND - 1.6) / 2, DECK - 0.27), rot: facing(a), m: 'armor' });
    k.body(slab(0.9, 0.12, 0.8, 0.04), { at: at(a, STAND + 0.35, DECK - 0.02), rot: facing(a), m: 'gun' });
  }, PI / 4);
}

/** An engine at a corner: its housing on two beams, a tank beside it, the bell below. */
function engine(k, a) {
  k.body(slab(3.1, 0.62, 1.7, 0.16), { at: at(a, OUT - 1.7, DECK - 0.42), rot: facing(a), m: 'armor' });
  k.body(lathe([[0.02, 2.62], [0.5, 2.6], [1.02, 2.3], [1.16, 1.9], [1.16, 1.05], [0.98, 0.86], [0.02, 0.86]], 14), { at: at(a, OUT, 0), m: 'paint' });
  k.body(ring(1.17, 0.09, 18), { at: at(a, OUT, 1.84), rot: LAID, m: 'accent' });
  k.body(ring(1.12, 0.07, 18), { at: at(a, OUT, 1.18), rot: LAID, m: 'steel' });
  k.body(lathe([[0.62, 0.9], [0.8, 0.66], [1.02, LOW], [0.94, LOW], [0.7, 0.66], [0.5, 0.9]], 16), { at: at(a, OUT, 0), m: 'gun' });
  k.glow(cyl(0.72, 0.84, 0.1, 16), { at: at(a, OUT, LOW + 0.12), c: 'hot' });
  for (const s of [1, -1]) {
    k.strut('body', at(a, OUT - 1.1, 2.1, 0.5 * s), at(a, OUT - 2.7, DECK + 0.05, 0.9 * s), 0.12, { taper: 1, seg: 6, m: 'steel' });
    k.body(cyl(0.36, 0.36, 1.3, 10), { at: at(a, OUT - 0.55, 1.62, 1.28 * s), m: 'plate' });
    k.body(ball(0.36, 1), { at: at(a, OUT - 0.55, 2.27, 1.28 * s), m: 'plate' });
    k.body(box(0.5, 0.12, 0.14), { at: at(a, OUT + 1.12, 1.55, 0.35 * s), rot: facing(a), m: 'joint' });
  }
  k.body(slab(0.5, 0.5, 0.5, 0.08), { at: at(a, OUT, 2.75), rot: facing(a), m: 'gun' });
  k.glow(ball(0.14, 1), { at: at(a, OUT, 3.05), c: 'eye' });
  // the foot that takes the last of the fall
  k.strut('body', at(a, OUT - 2.1, DECK - 0.4), at(a, OUT - 2.3, 0.18), 0.2, { taper: 0.8, seg: 8, m: 'steel' });
  k.body(cyl(0.5, 0.72, 0.2, 12), { at: at(a, OUT - 2.3, 0.1), m: 'joint' });
}

/** A flap, as it lies once it is down: from the deck's edge to the ground. */
function ramp(k, a) {
  const long = RAMP - FLAT, slope = Math.atan2(HINGE - 0.06, long), mid = FLAT + long / 2;
  k.on({ petal: { pivot: at(a, FLAT, HINGE) } }, () => {
    const flat = [0, -a, -slope];
    for (const s of [1, -1]) k.body(box(Math.hypot(long, HINGE), 0.14, 0.4), { at: at(a, mid, HINGE / 2 + 0.03, WAY * s), rot: flat, m: 'plate' });
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.5) / 5;
      k.body(box(0.2, 0.14, 6.2), { at: at(a, FLAT + long * t, HINGE * (1 - t) + 0.1), rot: flat, m: i % 2 ? 'steel' : 'joint' });
    }
    for (const s of [1, -1]) {
      k.body(box(Math.hypot(long, HINGE), 0.24, 0.24), { at: at(a, mid, HINGE / 2 + 0.12, 3.12 * s), rot: flat, m: 'accent' });
      k.glow(box(0.5, 0.06, 0.08), { at: at(a, FLAT + long * 0.35, HINGE * 0.65 + 0.23, 3.12 * s), rot: flat, c: 'lamp' });
    }
  });
}

/** Step generator: all but the clamps. */
export function* buildPlatformModel() {
  return yield* collect(friendly(PAINT), 1, (k) => {
    deck(k);
    around(4, (a) => engine(k, a), PI / 4);
    around(4, (a) => ramp(k, a));
  }).build({ height: 3 });
}

/** Step generator: the clamps around the machine's feet, closed; opened they lie back on the deck. */
export function* buildPlatformClampsModel() {
  return yield* collect(friendly(PAINT), 1, (k) => around(4, (a) => {
    k.body(slab(0.7, 0.34, 1.2, 0.08), { at: at(a, 2.5, DECK + 0.16), rot: facing(a), m: 'gun' });
    k.on({ petal: { pivot: at(a, 2.45, DECK + 0.25) } }, () => {
      for (const s of [1, -1]) k.body(plate([[0.25, 0], [-0.25, 0], [-0.5, 0.9], [-1.15, 1.5], [-1.2, 1.85], [-0.75, 1.75], [0.05, 1.05]], 0.22, 0.05), { at: at(a, 2.45, DECK + 0.25, 0.36 * s), rot: facing(a), m: 'armor' });
      k.body(cyl(0.11, 0.11, 1.0, 8), { at: at(a, 1.75, DECK + 1.75), rot: [PI / 2, 0, a], m: 'steel' });
      k.body(slab(0.26, 0.4, 0.9, 0.06), { at: at(a, 1.32, DECK + 1.86), rot: facing(a), m: 'accent' });
      k.glow(box(0.07, 0.07, 0.4), { at: at(a, 2.4, DECK + 1.2), rot: facing(a), c: 'eye' });
    });
  })).build({ height: 2 });
}
