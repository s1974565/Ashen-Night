import * as pigment from '../../theme/effects.ts';
import type { Kit } from '../../models/kit.ts';
// What drops from orbit or stands on its own: turrets, drop pods and the supply station. Metres, +X forward,
// ground at y = 0.
import { VISUALS } from '../../config/index.ts';
import { around, ball, box, collect, cone, cyl, dome, ring } from '../../models/kit.ts';
import { TOWN, friendly, hazardStripe } from './paint.ts';
import { rocketBox } from './robots.ts';

const PI = Math.PI;
const ALONG = [0, 0, PI / 2], ACROSS = [PI / 2, 0, 0];
const { axis: AXIS, barrel: BARREL, town: { axis: TOWN_AXIS, tip: TOWN_TIP } } = VISUALS.sentries;
const RAISED = { cradle: [0, AXIS, 0] }; // the joint about which a turret's gun is raised

/** The turret's stand: four spread legs with claws, a drum and a slewing ring that carries the head. */
export function* buildSentryBase() {
  return yield* collect(friendly(), 1, (kit) => {
    around(4, (angle) => {
      const cosine = Math.cos(angle), sine = Math.sin(angle), at = (radius: number, posY: number) => [cosine * radius, posY, sine * radius];
      kit.strut('body', at(0.32, 1.2), at(1.1, 0.72), 0.13, { taper: 0.9, seg: 6, m: 'paint', open: false });
      kit.strut('body', at(1.1, 0.72), at(1.66, 0.08), 0.11, { taper: 0.75, seg: 6, m: 'steel', open: false });
      kit.strut('body', at(0.42, 0.62), at(1.12, 0.62), 0.05, { taper: 1, seg: 6, m: 'steel' }); // ram
      kit.body(ball(0.15, 0), { at: at(1.1, 0.72), m: 'joint' });
      kit.body(box(0.5, 0.1, 0.34), { at: at(1.68, 0.05), rot: [0, -angle, 0], m: 'plate' }); // foot
      kit.body(box(0.36, 0.22, 0.28), { at: at(0.86, 0.95), rot: [0, -angle, -0.55], m: 'accent' });
      kit.glow(box(0.05, 0.07, 0.16), { at: at(1.3, 0.62), rot: [0, -angle, 0.8] });
    }, PI / 4);
    kit.body(cyl(0.4, 0.55, 0.75, 10), { at: [0, 0.85, 0], m: 'plate' });
    kit.body(cyl(0.62, 0.62, 0.12, 12), { at: [0, 1.3, 0], m: 'steel' });
    kit.glow(ring(0.6, 0.035, 14), { at: [0, 1.4, 0], rot: ACROSS });
  }).build();
}

/** A turret's head of a kind ('gun' or 'rocket'), turned to its aim. The gun's barrels are a model of their own, so that they spin. */
export function* buildSentryHead(kind: string) {
  return yield* collect(friendly(), 1, (kit) => {
    kit.body(cyl(0.42, 0.5, 0.3, 10), { at: [0, 1.56, 0], m: 'joint' });
    if (kind === 'rocket') {
      kit.mirror((side) => kit.body(box(0.5, 0.7, 0.12), { at: [0, 1.95, 0.5 * side], m: 'plate' }));
      kit.on(RAISED, () => {
        rocketBox(kit, [0.1, AXIS, 0], 1.6, 0.84, 1.3);
        kit.body(box(0.3, 0.24, 0.3), { at: [0.6, AXIS + 0.56, 0.3], m: 'armor' });
        kit.glow(box(0.04, 0.12, 0.2), { at: [0.77, AXIS + 0.56, 0.3], c: 'eye' });
      });
    } else {
      kit.mirror((side) => kit.body(box(0.72, 1.0, 0.12), { at: [-0.05, 2.0, 0.46 * side], m: 'paint' })); // cradle
      kit.on(RAISED, () => listGun(kit));
    }
  }).build();
}

/** What goes up and down in the cradle: receiver, motor, ammunition drum with its feed, a shield and the targeting eye. */
function listGun(kit: Kit) {
  kit.mirror((side) => {
    kit.body(cyl(0.2, 0.2, 0.08, 10), { at: [0, AXIS, 0.55 * side], rot: ACROSS, m: 'steel' });
    kit.body(box(0.08, 0.86, 0.44), { at: [0.66, AXIS + 0.04, 0.6 * side], rot: [0, 0.32 * side, -0.1], m: 'armor' }); // shield
    kit.body(box(0.07, 0.14, 0.4), { at: [0.7, AXIS + 0.24, 0.6 * side], rot: [0, 0.32 * side, -0.1], m: 'accent' });
    kit.glow(box(0.04, 0.26, 0.07), { at: [-0.98, AXIS, 0.2 * side] }); // tail lamps
  });
  kit.body(box(1.3, 0.6, 0.62), { at: [-0.12, AXIS, 0], m: 'gun' }); // receiver
  kit.body(box(0.9, 0.14, 0.66), { at: [-0.2, AXIS + 0.36, 0], m: 'accent' });
  kit.body(cyl(0.34, 0.34, 0.4, 12), { at: [0.62, AXIS, 0], rot: ALONG, m: 'steel' }); // rotor housing
  kit.body(cyl(0.17, 0.17, 0.5, 9), { at: [-0.9, AXIS - 0.1, 0], rot: ALONG, m: 'joint' }); // motor
  kit.body(cyl(0.6, 0.6, 0.56, 14), { at: [-0.5, AXIS - 0.35, 0.92], rot: ACROSS, m: 'plate' }); // drum
  kit.body(cyl(0.62, 0.62, 0.08, 14), { at: [-0.5, AXIS - 0.35, 0.7], rot: ACROSS, m: 'accent' });
  kit.body(cyl(0.62, 0.62, 0.08, 14), { at: [-0.5, AXIS - 0.35, 1.14], rot: ACROSS, m: 'accent' });
  kit.body(cyl(0.16, 0.16, 0.62, 9), { at: [-0.5, AXIS - 0.35, 0.93], rot: ACROSS, m: 'steel' });
  kit.strut('body', [-0.4, AXIS + 0.2, 0.86], [0.1, AXIS + 0.12, 0.34], 0.13, { taper: 0.9, seg: 5, m: 'joint' }); // feed chute
  kit.body(box(0.46, 0.3, 0.36), { at: [0.1, AXIS + 0.58, -0.22], m: 'armor' }); // targeting head
  kit.glow(ball(0.12, 1), { at: [0.34, AXIS + 0.58, -0.22], scale: [0.5, 1, 1], c: 'eye' });
  kit.strut('body', [-0.5, AXIS + 0.4, -0.2], [-0.5, AXIS + 1.0, -0.2], 0.03, { taper: 0.7, seg: 5, m: 'steel' });
  kit.glow(ball(0.075, 0), { at: [-0.5, AXIS + 1.04, -0.2] }); // status lamp
}

/** The gun's six long barrels about their own axis (y = 0). Its glow layer is the heat in the steel, black when cold. */
export function* buildSentryBarrels() {
  const { count, from, length, spread, r: radius } = BARREL;
  return yield* collect({ ...friendly(), glow: BARREL.hot, gain: {} }, 1, (kit) => {
    around(count, (angle) => {
      const at = (posX: number) => [posX, Math.cos(angle) * spread, Math.sin(angle) * spread];
      kit.body(cyl(radius, radius, length, 8), { at: at(from + length / 2), rot: ALONG, m: 'gun' });
      kit.body(cyl(radius * 1.35, radius * 1.35, 0.16, 8), { at: at(from + length), rot: ALONG, m: 'steel' });
      for (let index = 0; index < 8; index++) {
        kit.glow(cyl(radius * 1.05, radius * 1.05, length * 0.06, 8), { at: at(from + length * (0.49 + index * 0.06)), rot: ALONG, gain: 0.03 + 0.97 * (index / 7) ** 2 });
      }
    });
    for (const [progress, width] of [[0.06, 0.1], [0.44, 0.08], [0.93, 0.08]]) {
      kit.body(cyl(spread + radius * 1.5, spread + radius * 1.5, width, 14), { at: [from + length * progress, 0, 0], rot: ALONG, m: 'steel' });
    }
    kit.body(cyl(spread * 0.4, spread * 0.4, length, 7), { at: [from + length / 2, 0, 0], rot: ALONG, m: 'joint' });
  }).build();
}

/** The stand of a town's gun: three welded pipes and a post, with ammunition crates beside it. */
export function* buildTownGunBase() {
  return yield* collect(friendly(TOWN), 1, (kit) => {
    around(3, (angle) => {
      const at = (radius: number, posY: number) => [Math.cos(angle) * radius, posY, Math.sin(angle) * radius];
      kit.strut('body', at(0.06, 1.25), at(1.15, 0.04), 0.07, { taper: 0.9, seg: 6, m: 'steel', open: false });
      kit.strut('body', at(0.1, 0.5), at(0.74, 0.5), 0.035, { taper: 1, seg: 5, m: 'steel' });
      kit.body(box(0.3, 0.06, 0.22), { at: at(1.15, 0.03), rot: [0, -angle, 0], m: 'plate' });
    }, PI);
    kit.body(cyl(0.09, 0.11, TOWN_AXIS - 0.6, 8), { at: [0, TOWN_AXIS / 2 + 0.05, 0], m: 'joint' });
    for (const [posX, posY, posZ, turn] of [[-0.75, 0.2, 0.95, 0.3], [-0.7, 0.58, 0.98, 0.1], [-0.2, 0.2, 1.35, -0.4]]) {
      kit.body(box(0.62, 0.36, 0.34), { at: [posX, posY, posZ], rot: [0, turn, 0], m: 'paint' });
      kit.body(box(0.1, 0.38, 0.36), { at: [posX, posY, posZ], rot: [0, turn, 0], m: 'accent' });
    }
  }).build();
}

/** The gun itself, about its pivot (y = 0): two thin barrels through a sheet of steel, a box of rounds and a lamp. */
export function* buildTownGunHead() {
  return yield* collect(friendly(TOWN), 1, (kit) => {
    const from = 0.3, length = TOWN_TIP - from;
    kit.mirror((side) => {
      const posZ = 0.17 * side;
      kit.body(cyl(0.05, 0.05, length, 7), { at: [from + length / 2, 0, posZ], rot: ALONG, m: 'gun' });
      kit.body(cyl(0.085, 0.085, 0.85, 8), { at: [from + 0.55, 0, posZ], rot: ALONG, m: 'steel' }); // cooling sleeve
      kit.body(cone(0.1, 0.24, 8), { at: [TOWN_TIP - 0.1, 0, posZ], rot: ALONG, m: 'joint' }); // flash hider
      kit.body(box(0.05, 0.95, 0.46), { at: [0.42, 0.12, 0.52 * side], rot: [0, 0.2 * side, 0.1], m: 'armor' }); // shield, open in the middle
      kit.body(box(0.06, 0.12, 0.4), { at: [0.46, -0.18, 0.52 * side], rot: [0, 0.2 * side, 0.1], m: 'accent' });
      kit.strut('body', [-0.55, -0.02, 0.12 * side], [-0.95, 0.06, 0.2 * side], 0.035, { taper: 1, seg: 5, m: 'joint' }); // grips
    });
    kit.body(box(0.95, 0.28, 0.5), { at: [-0.12, 0, 0], m: 'paint' }); // breeches
    kit.body(box(0.3, 0.3, 0.3), { at: [0, -0.24, 0], m: 'steel' }); // cradle
    kit.body(box(0.5, 0.42, 0.3), { at: [-0.15, 0.06, 0.44], m: 'hull' }); // box of rounds
    kit.body(box(0.54, 0.06, 0.34), { at: [-0.15, 0.29, 0.44], m: 'accent' });
    kit.strut('body', [-0.4, 0.12, -0.18], [-0.4, 0.82, -0.18], 0.025, { taper: 1, seg: 5, m: 'steel' });
    kit.glow(ball(0.11, 1), { at: [-0.4, 0.88, -0.18] });
  }).build();
}

const BORE = pigment.gray121; // as dark as the inside of a barrel
const { tip: CANNON_TIP } = VISUALS.sentries.siege;

/** The bed of a large gun of the fortress: a plinth of concrete, the slewing ring, ammunition hoists. */
export function* buildCannonBase() {
  return yield* collect(friendly(TOWN), 1, (kit) => {
    kit.body(cyl(2.7, 2.95, 0.55, 12), { at: [0, 0.1, 0], m: 'plate' });
    kit.body(cyl(2.1, 2.3, 0.9, 16), { at: [0, 0.8, 0], m: 'steel' });
    kit.glow(ring(2.12, 0.06, 24), { at: [0, 1.28, 0], rot: ACROSS });
    around(6, (angle) => {
      const cosine = Math.cos(angle), sine = Math.sin(angle);
      kit.body(box(0.7, 0.62, 0.8), { at: [cosine * 2.35, 0.48, sine * 2.35], rot: [0, -angle, 0.18], m: 'armor' }); // low enough for the barrels to pass over
      kit.body(box(0.12, 0.26, 0.84), { at: [cosine * 2.76, 0.5, sine * 2.76], rot: [0, -angle, 0.18], m: 'accent' });
    });
  }).build();
}

/** Its turret, about the pivot of the guns (y = 0): a wedge of armour, the mantlet, a rangefinder across the roof. */
export function* buildCannonTurret() {
  return yield* collect(friendly(TOWN), 1, (kit) => {
    kit.body(box(3.6, 1.7, 2.9), { at: [-0.5, -0.45, 0], m: 'hull' });
    kit.body(box(1.5, 1.25, 2.5), { at: [1.35, -0.5, 0], rot: [0, 0, -0.32], m: 'armor' });
    kit.body(box(1.7, 0.6, 2.4), { at: [-1.9, 0.35, 0], m: 'plate' });
    kit.body(cyl(0.62, 0.62, 2.1, 14), { at: [1.35, 0, 0], rot: ACROSS, m: 'joint' });
    kit.mirror((side) => {
      kit.body(box(3.2, 1.5, 0.22), { at: [-0.35, -0.4, 1.58 * side], rot: [0.12 * side, 0, 0], m: 'armor' });
      kit.body(box(2.4, 0.2, 0.26), { at: [-0.4, 0.12, 1.66 * side], m: 'accent' });
      kit.glow(box(0.9, 0.07, 0.05), { at: [-1.2, -0.5, 1.75 * side] });
      kit.body(cyl(0.2, 0.2, 0.5, 9), { at: [0.2, 0.72, 1.5 * side], rot: ACROSS, m: 'steel' });
      kit.glow(ball(0.15, 1), { at: [0.36, 0.72, 1.74 * side], c: 'eye' });
    });
    kit.body(cyl(0.16, 0.16, 3.2, 8), { at: [0.2, 0.72, 0], rot: ACROSS, m: 'steel' });
    kit.body(box(1.0, 0.36, 0.9), { at: [-0.8, 0.6, 0.5], m: 'paint' });
    kit.body(box(0.06, 0.92, 1.96), { at: [-2.74, 0.14, 0], m: 'joint' }); // the open breeches, and the rails that shells come up on
    kit.body(box(0.12, 3.1, 0.1), { at: [-3.02, -0.75, 0], m: 'steel' });
    kit.mirror((side) => {
      kit.body(cyl(0.36, 0.36, 0.1, 12), { at: [-2.76, 0.14, 0.52 * side], rot: ALONG, m: 'rubber' });
      kit.body(box(0.12, 3.1, 0.14), { at: [-3.02, -0.75, 1.06 * side], m: 'steel' });
      for (const posY of [-0.55, 0.45]) kit.body(box(0.6, 0.12, 0.12), { at: [-2.74, posY, 1.06 * side], m: 'joint' });
    });
    kit.strut('body', [-1.6, 0.6, -0.8], [-1.6, 2.1, -0.8], 0.05, { taper: 0.6, seg: 5, m: 'steel' });
    kit.glow(ball(0.12, 0), { at: [-1.6, 2.15, -0.8] });
  }).build();
}

/** One of its two barrels, about the same pivot (VISUALS.sentries.apart to either side of it): it runs back when it fires. */
export function* buildCannonBarrel() {
  return yield* collect(friendly(TOWN), 1, (kit) => {
    const posZ = 0, long = CANNON_TIP - 1.2;
    kit.body(cyl(0.2, 0.27, long, 12), { at: [1.2 + long / 2, 0, posZ], rot: ALONG, m: 'gun' });
    kit.body(cyl(0.36, 0.36, 1.3, 12), { at: [2.2, 0, posZ], rot: ALONG, m: 'steel' });
    kit.body(cyl(0.3, 0.24, 0.16, 12), { at: [CANNON_TIP - 0.92, 0, posZ], rot: ALONG, m: 'steel' });
    kit.body(cyl(0.36, 0.36, 0.84, 14), { at: [CANNON_TIP - 0.44, 0, posZ], rot: ALONG, m: 'joint' }); // the muzzle brake, with slots to the sides
    for (const side of [-1, 1]) for (const posX of [0.36, 0.64]) kit.body(box(0.15, 0.34, 0.06), { at: [CANNON_TIP - posX, 0, posZ + 0.35 * side], m: 'rubber', color: BORE });
    kit.body(ring(0.3, 0.075, 16), { at: [CANNON_TIP, 0, posZ], rot: [0, PI / 2, 0], m: 'steel' });
    kit.body(cyl(0.25, 0.25, 0.03, 16), { at: [CANNON_TIP - 0.005, 0, posZ], rot: ALONG, m: 'rubber', color: BORE }); // the bore
    kit.body(box(0.9, 0.12, 0.16), { at: [2.2, 0.38, posZ], m: 'accent' });
  }).build();
}

const POD = { sides: 6, r: 0.62, foot: 0.78, floor: 0.4, wall: 1.9 }; // metres

/** Drop pod: a heat shield, a core with lamps, and six petals that fold down when it opens. Its lamps take the instance's tint. */
export function* buildPodModel() {
  const { sides, r: radius, foot, floor, wall } = POD;
  return yield* collect({ ...friendly(), glow: pigment.white, gain: {} }, 1, (kit) => {
    kit.body(cyl(foot, foot * 0.72, 0.3, 12), { at: [0, 0.2, 0], m: 'joint' }); // scorched shield
    kit.body(cyl(radius * 1.08, foot, 0.14, 12), { at: [0, floor, 0], m: 'steel' });
    kit.body(cyl(0.2, 0.26, wall * 0.9, 8), { at: [0, floor + wall * 0.45, 0], m: 'steel' }); // core
    around(3, (angle) => kit.glow(box(0.05, wall * 0.6, 0.09), { at: [Math.cos(angle) * 0.23, floor + wall * 0.5, Math.sin(angle) * 0.23], rot: [0, -angle, 0] }));
    const wide = 2 * radius * Math.tan(PI / sides);
    around(sides, (angle, index) => {
      const cosine = Math.cos(angle), sine = Math.sin(angle), rot = [0, -angle, 0], at = (depth: number, posY: number) => [cosine * depth, posY, sine * depth];
      kit.on({ petal: { pivot: at(radius, floor + 0.05) } }, () => {
        kit.body(box(0.09, wall, wide * 0.94), { at: at(radius, floor + 0.05 + wall / 2), rot, m: index % 2 ? 'paint' : 'armor' });
        kit.body(box(0.08, wall * 0.8, wide * 0.24), { at: at(radius + 0.07, floor + 0.1 + wall / 2), rot, m: 'plate' }); // rib
        kit.body(box(0.5, 0.08, wide * 0.7), { at: at(radius * 0.66, floor + wall + 0.2), rot: [0, -angle, -0.75], m: 'joint' }); // nose
        kit.body(box(0.1, 0.2, wide * 0.95), { at: at(radius + 0.005, floor + wall * 0.78), rot, m: 'accent' });
        kit.glow(box(0.03, 0.34, 0.09), { at: at(radius + 0.12, floor + wall * 0.45), rot });
        kit.glow(box(0.03, wall * 0.5, 0.05), { at: at(radius - 0.06, floor + wall * 0.5), rot, gain: 0.6 }); // inside, seen when open
      });
    });
  }).build({ height: floor + wall + 0.4 });
}

/** What rises from an opened supply pod: a beacon mast, ammunition racks and two repair arms. */
export function* buildStationModel() {
  return yield* collect({ ...friendly(), glow: pigment.white, gain: {} }, 1, (kit) => {
    kit.body(cyl(0.12, 0.2, 3.4, 9), { at: [0, 2.6, 0], m: 'steel' });
    kit.body(cyl(0.34, 0.34, 0.16, 12), { at: [0, 4.3, 0], m: 'plate' });
    kit.glow(cyl(0.24, 0.24, 0.42, 12), { at: [0, 4.6, 0] }); // beacon
    kit.body(dome(0.34, 12, 3), { at: [0, 4.82, 0], scale: [1, 0.55, 1], m: 'accent' });
    around(3, (angle) => kit.body(box(0.03, 0.44, 0.03), { at: [Math.cos(angle) * 0.3, 4.6, Math.sin(angle) * 0.3], m: 'steel' }));
    for (const posY of [2.5, 3.1, 3.7]) kit.glow(ring(0.2, 0.035, 12), { at: [0, posY, 0], rot: ACROSS, gain: 0.7 });
    around(3, (angle) => { // racks of rockets and belts around the core
      const cosine = Math.cos(angle), sine = Math.sin(angle), at = (depth: number, posY: number, side = 0) => [cosine * depth - sine * side, posY, sine * depth + cosine * side];
      kit.body(box(0.34, 0.9, 0.62), { at: at(0.5, 0.95), rot: [0, -angle, 0], m: 'plate' });
      for (let index = -1; index <= 1; index++) {
        kit.body(cyl(0.075, 0.075, 0.7, 8), { at: at(0.66, 1.2, index * 0.19), m: 'paint' });
        kit.body(cone(0.075, 0.2, 8), { at: at(0.66, 1.65, index * 0.19), m: 'steel' });
      }
      kit.glow(box(0.03, 0.07, 0.5), { at: at(0.68, 0.62), rot: [0, -angle, 0] });
    }, PI / 6);
    kit.mirror((side) => { // repair arms
      kit.strut('body', [0, 2.1, 0.1 * side], [0.1, 3.0, 0.95 * side], 0.08, { taper: 0.9, seg: 6, m: 'paint', open: false });
      kit.strut('body', [0.1, 3.0, 0.95 * side], [0.2, 2.2, 1.6 * side], 0.065, { taper: 0.7, seg: 6, m: 'steel', open: false });
      kit.body(ball(0.12, 0), { at: [0.1, 3.0, 0.95 * side], m: 'joint' });
      kit.glow(ball(0.07, 0), { at: [0.2, 2.14, 1.62 * side] });
    });
    hazardStripe(kit, [0, 0.52, 0], 1.0, 0.05, 1.0, 6);
  }).build();
}
