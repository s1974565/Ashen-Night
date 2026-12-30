// What drops from orbit or stands on its own: turrets, drop pods and the supply station. Metres, +X forward,
// ground at y = 0.
import { VISUALS } from '../../config/index.js';
import { around, ball, box, collect, cone, cyl, dome, ring } from '../../models/kit.js';
import { TOWN, friendly, hazardStripe } from './paint.js';
import { rocketBox } from './robots.js';

const PI = Math.PI;
const ALONG = [0, 0, PI / 2], ACROSS = [PI / 2, 0, 0];
const { axis: AXIS, barrel: BARREL, town: { axis: TOWN_AXIS, tip: TOWN_TIP } } = VISUALS.sentries;
const RAISED = { cradle: [0, AXIS, 0] }; // the joint about which a turret's gun is raised

/** The turret's stand: four spread legs with claws, a drum and a slewing ring that carries the head. */
export function* buildSentryBase() {
  return yield* collect(friendly(), 1, (k) => {
    around(4, (a) => {
      const c = Math.cos(a), s = Math.sin(a), at = (r, y) => [c * r, y, s * r];
      k.strut('body', at(0.32, 1.2), at(1.1, 0.72), 0.13, { taper: 0.9, seg: 6, m: 'paint', open: false });
      k.strut('body', at(1.1, 0.72), at(1.66, 0.08), 0.11, { taper: 0.75, seg: 6, m: 'steel', open: false });
      k.strut('body', at(0.42, 0.62), at(1.12, 0.62), 0.05, { taper: 1, seg: 6, m: 'steel' }); // ram
      k.body(ball(0.15, 0), { at: at(1.1, 0.72), m: 'joint' });
      k.body(box(0.5, 0.1, 0.34), { at: at(1.68, 0.05), rot: [0, -a, 0], m: 'plate' }); // foot
      k.body(box(0.36, 0.22, 0.28), { at: at(0.86, 0.95), rot: [0, -a, -0.55], m: 'accent' });
      k.glow(box(0.05, 0.07, 0.16), { at: at(1.3, 0.62), rot: [0, -a, 0.8] });
    }, PI / 4);
    k.body(cyl(0.4, 0.55, 0.75, 10), { at: [0, 0.85, 0], m: 'plate' });
    k.body(cyl(0.62, 0.62, 0.12, 12), { at: [0, 1.3, 0], m: 'steel' });
    k.glow(ring(0.6, 0.035, 14), { at: [0, 1.4, 0], rot: ACROSS });
  }).build();
}

/** A turret's head of a kind ('gun' or 'rocket'), turned to its aim. The gun's barrels are a model of their own, so that they spin. */
export function* buildSentryHead(kind) {
  return yield* collect(friendly(), 1, (k) => {
    k.body(cyl(0.42, 0.5, 0.3, 10), { at: [0, 1.56, 0], m: 'joint' });
    if (kind === 'rocket') {
      k.mirror((s) => k.body(box(0.5, 0.7, 0.12), { at: [0, 1.95, 0.5 * s], m: 'plate' }));
      k.on(RAISED, () => {
        rocketBox(k, [0.1, AXIS, 0], 1.6, 0.84, 1.3);
        k.body(box(0.3, 0.24, 0.3), { at: [0.6, AXIS + 0.56, 0.3], m: 'armor' });
        k.glow(box(0.04, 0.12, 0.2), { at: [0.77, AXIS + 0.56, 0.3], c: 'eye' });
      });
    } else {
      k.mirror((s) => k.body(box(0.72, 1.0, 0.12), { at: [-0.05, 2.0, 0.46 * s], m: 'paint' })); // cradle
      k.on(RAISED, () => listGun(k));
    }
  }).build();
}

/** What goes up and down in the cradle: receiver, motor, ammunition drum with its feed, a shield and the targeting eye. */
function listGun(k) {
  k.mirror((s) => {
    k.body(cyl(0.2, 0.2, 0.08, 10), { at: [0, AXIS, 0.55 * s], rot: ACROSS, m: 'steel' });
    k.body(box(0.08, 0.86, 0.44), { at: [0.66, AXIS + 0.04, 0.6 * s], rot: [0, 0.32 * s, -0.1], m: 'armor' }); // shield
    k.body(box(0.07, 0.14, 0.4), { at: [0.7, AXIS + 0.24, 0.6 * s], rot: [0, 0.32 * s, -0.1], m: 'accent' });
    k.glow(box(0.04, 0.26, 0.07), { at: [-0.98, AXIS, 0.2 * s] }); // tail lamps
  });
  k.body(box(1.3, 0.6, 0.62), { at: [-0.12, AXIS, 0], m: 'gun' }); // receiver
  k.body(box(0.9, 0.14, 0.66), { at: [-0.2, AXIS + 0.36, 0], m: 'accent' });
  k.body(cyl(0.34, 0.34, 0.4, 12), { at: [0.62, AXIS, 0], rot: ALONG, m: 'steel' }); // rotor housing
  k.body(cyl(0.17, 0.17, 0.5, 9), { at: [-0.9, AXIS - 0.1, 0], rot: ALONG, m: 'joint' }); // motor
  k.body(cyl(0.6, 0.6, 0.56, 14), { at: [-0.5, AXIS - 0.35, 0.92], rot: ACROSS, m: 'plate' }); // drum
  k.body(cyl(0.62, 0.62, 0.08, 14), { at: [-0.5, AXIS - 0.35, 0.7], rot: ACROSS, m: 'accent' });
  k.body(cyl(0.62, 0.62, 0.08, 14), { at: [-0.5, AXIS - 0.35, 1.14], rot: ACROSS, m: 'accent' });
  k.body(cyl(0.16, 0.16, 0.62, 9), { at: [-0.5, AXIS - 0.35, 0.93], rot: ACROSS, m: 'steel' });
  k.strut('body', [-0.4, AXIS + 0.2, 0.86], [0.1, AXIS + 0.12, 0.34], 0.13, { taper: 0.9, seg: 5, m: 'joint' }); // feed chute
  k.body(box(0.46, 0.3, 0.36), { at: [0.1, AXIS + 0.58, -0.22], m: 'armor' }); // targeting head
  k.glow(ball(0.12, 1), { at: [0.34, AXIS + 0.58, -0.22], scale: [0.5, 1, 1], c: 'eye' });
  k.strut('body', [-0.5, AXIS + 0.4, -0.2], [-0.5, AXIS + 1.0, -0.2], 0.03, { taper: 0.7, seg: 5, m: 'steel' });
  k.glow(ball(0.075, 0), { at: [-0.5, AXIS + 1.04, -0.2] }); // status lamp
}

/** The gun's six long barrels about their own axis (y = 0). Its glow layer is the heat in the steel, black when cold. */
export function* buildSentryBarrels() {
  const { count, from, length, spread, r } = BARREL;
  return yield* collect({ ...friendly(), glow: BARREL.hot, gain: {} }, 1, (k) => {
    around(count, (a) => {
      const at = (x) => [x, Math.cos(a) * spread, Math.sin(a) * spread];
      k.body(cyl(r, r, length, 8), { at: at(from + length / 2), rot: ALONG, m: 'gun' });
      k.body(cyl(r * 1.35, r * 1.35, 0.16, 8), { at: at(from + length), rot: ALONG, m: 'steel' });
      for (let i = 0; i < 8; i++) {
        k.glow(cyl(r * 1.05, r * 1.05, length * 0.06, 8), { at: at(from + length * (0.49 + i * 0.06)), rot: ALONG, gain: 0.03 + 0.97 * (i / 7) ** 2 });
      }
    });
    for (const [t, w] of [[0.06, 0.1], [0.44, 0.08], [0.93, 0.08]]) {
      k.body(cyl(spread + r * 1.5, spread + r * 1.5, w, 14), { at: [from + length * t, 0, 0], rot: ALONG, m: 'steel' });
    }
    k.body(cyl(spread * 0.4, spread * 0.4, length, 7), { at: [from + length / 2, 0, 0], rot: ALONG, m: 'joint' });
  }).build();
}

/** The stand of a town's gun: three welded pipes and a post, with ammunition crates beside it. */
export function* buildTownGunBase() {
  return yield* collect(friendly(TOWN), 1, (k) => {
    around(3, (a) => {
      const at = (r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
      k.strut('body', at(0.06, 1.25), at(1.15, 0.04), 0.07, { taper: 0.9, seg: 6, m: 'steel', open: false });
      k.strut('body', at(0.1, 0.5), at(0.74, 0.5), 0.035, { taper: 1, seg: 5, m: 'steel' });
      k.body(box(0.3, 0.06, 0.22), { at: at(1.15, 0.03), rot: [0, -a, 0], m: 'plate' });
    }, PI);
    k.body(cyl(0.09, 0.11, TOWN_AXIS - 0.6, 8), { at: [0, TOWN_AXIS / 2 + 0.05, 0], m: 'joint' });
    for (const [x, y, z, turn] of [[-0.75, 0.2, 0.95, 0.3], [-0.7, 0.58, 0.98, 0.1], [-0.2, 0.2, 1.35, -0.4]]) {
      k.body(box(0.62, 0.36, 0.34), { at: [x, y, z], rot: [0, turn, 0], m: 'paint' });
      k.body(box(0.1, 0.38, 0.36), { at: [x, y, z], rot: [0, turn, 0], m: 'accent' });
    }
  }).build();
}

/** The gun itself, about its pivot (y = 0): two thin barrels through a sheet of steel, a box of rounds and a lamp. */
export function* buildTownGunHead() {
  return yield* collect(friendly(TOWN), 1, (k) => {
    const from = 0.3, length = TOWN_TIP - from;
    k.mirror((s) => {
      const z = 0.17 * s;
      k.body(cyl(0.05, 0.05, length, 7), { at: [from + length / 2, 0, z], rot: ALONG, m: 'gun' });
      k.body(cyl(0.085, 0.085, 0.85, 8), { at: [from + 0.55, 0, z], rot: ALONG, m: 'steel' }); // cooling sleeve
      k.body(cone(0.1, 0.24, 8), { at: [TOWN_TIP - 0.1, 0, z], rot: ALONG, m: 'joint' }); // flash hider
      k.body(box(0.05, 0.95, 0.46), { at: [0.42, 0.12, 0.52 * s], rot: [0, 0.2 * s, 0.1], m: 'armor' }); // shield, open in the middle
      k.body(box(0.06, 0.12, 0.4), { at: [0.46, -0.18, 0.52 * s], rot: [0, 0.2 * s, 0.1], m: 'accent' });
      k.strut('body', [-0.55, -0.02, 0.12 * s], [-0.95, 0.06, 0.2 * s], 0.035, { taper: 1, seg: 5, m: 'joint' }); // grips
    });
    k.body(box(0.95, 0.28, 0.5), { at: [-0.12, 0, 0], m: 'paint' }); // breeches
    k.body(box(0.3, 0.3, 0.3), { at: [0, -0.24, 0], m: 'steel' }); // cradle
    k.body(box(0.5, 0.42, 0.3), { at: [-0.15, 0.06, 0.44], m: 'hull' }); // box of rounds
    k.body(box(0.54, 0.06, 0.34), { at: [-0.15, 0.29, 0.44], m: 'accent' });
    k.strut('body', [-0.4, 0.12, -0.18], [-0.4, 0.82, -0.18], 0.025, { taper: 1, seg: 5, m: 'steel' });
    k.glow(ball(0.11, 1), { at: [-0.4, 0.88, -0.18] });
  }).build();
}

const BORE = '#050607'; // as dark as the inside of a barrel
const { axis: CANNON_AXIS, tip: CANNON_TIP } = VISUALS.sentries.siege;

/** The bed of a large gun of the fortress: a plinth of concrete, the slewing ring, ammunition hoists. */
export function* buildCannonBase() {
  return yield* collect(friendly(TOWN), 1, (k) => {
    k.body(cyl(2.7, 2.95, 0.55, 12), { at: [0, 0.1, 0], m: 'plate' });
    k.body(cyl(2.1, 2.3, 0.9, 16), { at: [0, 0.8, 0], m: 'steel' });
    k.glow(ring(2.12, 0.06, 24), { at: [0, 1.28, 0], rot: ACROSS });
    around(6, (a) => {
      const c = Math.cos(a), s = Math.sin(a);
      k.body(box(0.7, 0.62, 0.8), { at: [c * 2.35, 0.48, s * 2.35], rot: [0, -a, 0.18], m: 'armor' }); // low enough for the barrels to pass over
      k.body(box(0.12, 0.26, 0.84), { at: [c * 2.76, 0.5, s * 2.76], rot: [0, -a, 0.18], m: 'accent' });
    });
  }).build();
}

/** Its turret, about the pivot of the guns (y = 0): a wedge of armour, the mantlet, a rangefinder across the roof. */
export function* buildCannonTurret() {
  return yield* collect(friendly(TOWN), 1, (k) => {
    k.body(box(3.6, 1.7, 2.9), { at: [-0.5, -0.45, 0], m: 'hull' });
    k.body(box(1.5, 1.25, 2.5), { at: [1.35, -0.5, 0], rot: [0, 0, -0.32], m: 'armor' });
    k.body(box(1.7, 0.6, 2.4), { at: [-1.9, 0.35, 0], m: 'plate' });
    k.body(cyl(0.62, 0.62, 2.1, 14), { at: [1.35, 0, 0], rot: ACROSS, m: 'joint' });
    k.mirror((s) => {
      k.body(box(3.2, 1.5, 0.22), { at: [-0.35, -0.4, 1.58 * s], rot: [0.12 * s, 0, 0], m: 'armor' });
      k.body(box(2.4, 0.2, 0.26), { at: [-0.4, 0.12, 1.66 * s], m: 'accent' });
      k.glow(box(0.9, 0.07, 0.05), { at: [-1.2, -0.5, 1.75 * s] });
      k.body(cyl(0.2, 0.2, 0.5, 9), { at: [0.2, 0.72, 1.5 * s], rot: ACROSS, m: 'steel' });
      k.glow(ball(0.15, 1), { at: [0.36, 0.72, 1.74 * s], c: 'eye' });
    });
    k.body(cyl(0.16, 0.16, 3.2, 8), { at: [0.2, 0.72, 0], rot: ACROSS, m: 'steel' });
    k.body(box(1.0, 0.36, 0.9), { at: [-0.8, 0.6, 0.5], m: 'paint' });
    k.body(box(0.06, 0.92, 1.96), { at: [-2.74, 0.14, 0], m: 'joint' }); // the open breeches, and the rails that shells come up on
    k.body(box(0.12, 3.1, 0.1), { at: [-3.02, -0.75, 0], m: 'steel' });
    k.mirror((s) => {
      k.body(cyl(0.36, 0.36, 0.1, 12), { at: [-2.76, 0.14, 0.52 * s], rot: ALONG, m: 'rubber' });
      k.body(box(0.12, 3.1, 0.14), { at: [-3.02, -0.75, 1.06 * s], m: 'steel' });
      for (const y of [-0.55, 0.45]) k.body(box(0.6, 0.12, 0.12), { at: [-2.74, y, 1.06 * s], m: 'joint' });
    });
    k.strut('body', [-1.6, 0.6, -0.8], [-1.6, 2.1, -0.8], 0.05, { taper: 0.6, seg: 5, m: 'steel' });
    k.glow(ball(0.12, 0), { at: [-1.6, 2.15, -0.8] });
  }).build();
}

/** One of its two barrels, about the same pivot (VISUALS.sentries.apart to either side of it): it runs back when it fires. */
export function* buildCannonBarrel() {
  return yield* collect(friendly(TOWN), 1, (k) => {
    const z = 0, long = CANNON_TIP - 1.2;
    k.body(cyl(0.2, 0.27, long, 12), { at: [1.2 + long / 2, 0, z], rot: ALONG, m: 'gun' });
    k.body(cyl(0.36, 0.36, 1.3, 12), { at: [2.2, 0, z], rot: ALONG, m: 'steel' });
    k.body(cyl(0.3, 0.24, 0.16, 12), { at: [CANNON_TIP - 0.92, 0, z], rot: ALONG, m: 'steel' });
    k.body(cyl(0.36, 0.36, 0.84, 14), { at: [CANNON_TIP - 0.44, 0, z], rot: ALONG, m: 'joint' }); // the muzzle brake, with slots to the sides
    for (const s of [-1, 1]) for (const x of [0.36, 0.64]) k.body(box(0.15, 0.34, 0.06), { at: [CANNON_TIP - x, 0, z + 0.35 * s], m: 'rubber', color: BORE });
    k.body(ring(0.3, 0.075, 16), { at: [CANNON_TIP, 0, z], rot: [0, PI / 2, 0], m: 'steel' });
    k.body(cyl(0.25, 0.25, 0.03, 16), { at: [CANNON_TIP - 0.005, 0, z], rot: ALONG, m: 'rubber', color: BORE }); // the bore
    k.body(box(0.9, 0.12, 0.16), { at: [2.2, 0.38, z], m: 'accent' });
  }).build();
}

const POD = { sides: 6, r: 0.62, foot: 0.78, floor: 0.4, wall: 1.9 }; // metres

/** Drop pod: a heat shield, a core with lamps, and six petals that fold down when it opens. Its lamps take the instance's tint. */
export function* buildPodModel() {
  const { sides, r, foot, floor, wall } = POD;
  return yield* collect({ ...friendly(), glow: '#ffffff', gain: {} }, 1, (k) => {
    k.body(cyl(foot, foot * 0.72, 0.3, 12), { at: [0, 0.2, 0], m: 'joint' }); // scorched shield
    k.body(cyl(r * 1.08, foot, 0.14, 12), { at: [0, floor, 0], m: 'steel' });
    k.body(cyl(0.2, 0.26, wall * 0.9, 8), { at: [0, floor + wall * 0.45, 0], m: 'steel' }); // core
    around(3, (a) => k.glow(box(0.05, wall * 0.6, 0.09), { at: [Math.cos(a) * 0.23, floor + wall * 0.5, Math.sin(a) * 0.23], rot: [0, -a, 0] }));
    const wide = 2 * r * Math.tan(PI / sides);
    around(sides, (a, i) => {
      const c = Math.cos(a), s = Math.sin(a), rot = [0, -a, 0], at = (d, y) => [c * d, y, s * d];
      k.on({ petal: { pivot: at(r, floor + 0.05) } }, () => {
        k.body(box(0.09, wall, wide * 0.94), { at: at(r, floor + 0.05 + wall / 2), rot, m: i % 2 ? 'paint' : 'armor' });
        k.body(box(0.08, wall * 0.8, wide * 0.24), { at: at(r + 0.07, floor + 0.1 + wall / 2), rot, m: 'plate' }); // rib
        k.body(box(0.5, 0.08, wide * 0.7), { at: at(r * 0.66, floor + wall + 0.2), rot: [0, -a, -0.75], m: 'joint' }); // nose
        k.body(box(0.1, 0.2, wide * 0.95), { at: at(r + 0.005, floor + wall * 0.78), rot, m: 'accent' });
        k.glow(box(0.03, 0.34, 0.09), { at: at(r + 0.12, floor + wall * 0.45), rot });
        k.glow(box(0.03, wall * 0.5, 0.05), { at: at(r - 0.06, floor + wall * 0.5), rot, gain: 0.6 }); // inside, seen when open
      });
    });
  }).build({ height: floor + wall + 0.4 });
}

/** What rises from an opened supply pod: a beacon mast, ammunition racks and two repair arms. */
export function* buildStationModel() {
  return yield* collect({ ...friendly(), glow: '#ffffff', gain: {} }, 1, (k) => {
    k.body(cyl(0.12, 0.2, 3.4, 9), { at: [0, 2.6, 0], m: 'steel' });
    k.body(cyl(0.34, 0.34, 0.16, 12), { at: [0, 4.3, 0], m: 'plate' });
    k.glow(cyl(0.24, 0.24, 0.42, 12), { at: [0, 4.6, 0] }); // beacon
    k.body(dome(0.34, 12, 3), { at: [0, 4.82, 0], scale: [1, 0.55, 1], m: 'accent' });
    around(3, (a) => k.body(box(0.03, 0.44, 0.03), { at: [Math.cos(a) * 0.3, 4.6, Math.sin(a) * 0.3], m: 'steel' }));
    for (const y of [2.5, 3.1, 3.7]) k.glow(ring(0.2, 0.035, 12), { at: [0, y, 0], rot: ACROSS, gain: 0.7 });
    around(3, (a) => { // racks of rockets and belts around the core
      const c = Math.cos(a), s = Math.sin(a), at = (d, y, side = 0) => [c * d - s * side, y, s * d + c * side];
      k.body(box(0.34, 0.9, 0.62), { at: at(0.5, 0.95), rot: [0, -a, 0], m: 'plate' });
      for (let i = -1; i <= 1; i++) {
        k.body(cyl(0.075, 0.075, 0.7, 8), { at: at(0.66, 1.2, i * 0.19), m: 'paint' });
        k.body(cone(0.075, 0.2, 8), { at: at(0.66, 1.65, i * 0.19), m: 'steel' });
      }
      k.glow(box(0.03, 0.07, 0.5), { at: at(0.68, 0.62), rot: [0, -a, 0] });
    }, PI / 6);
    k.mirror((s) => { // repair arms
      k.strut('body', [0, 2.1, 0.1 * s], [0.1, 3.0, 0.95 * s], 0.08, { taper: 0.9, seg: 6, m: 'paint', open: false });
      k.strut('body', [0.1, 3.0, 0.95 * s], [0.2, 2.2, 1.6 * s], 0.065, { taper: 0.7, seg: 6, m: 'steel', open: false });
      k.body(ball(0.12, 0), { at: [0.1, 3.0, 0.95 * s], m: 'joint' });
      k.glow(ball(0.07, 0), { at: [0.2, 2.14, 1.62 * s] });
    });
    hazardStripe(k, [0, 0.52, 0], 1.0, 0.05, 1.0, 6);
  }).build();
}
