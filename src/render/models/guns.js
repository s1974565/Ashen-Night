// The main guns on the mech's arms (camera space, −Z forward, origin where the gun leaves the arm). Each has a sleeve fixed to the
// arm and barrels that spin or run back in it; what glows is lit by the gun's own heat (VISUALS.viewModel.guns).
import { box, collect, cone, cyl, around, ring } from './kit.js';
import { ARM, friendly } from './paint.js';

const PI = Math.PI;
const ALONG = [PI / 2, 0, 0]; // turns a cylinder from +Y to the view axis (Z), its bottom to the front

/** A cylinder along the barrel's axis: radius at the back and at the front, length, middle. */
const pipe = (k, back, front, len, z, o) => k.body(cyl(back, front, len, 10, o?.open), { at: [o?.x ?? 0, o?.y ?? 0, z], rot: ALONG, m: 'gun', ...o });
/** Slots along the sleeve that glow as the gun gets hot. */
const vents = (k, n, r, len, z) => around(n, (a) => k.glow(box(0.18, 0.12, len), { at: [Math.cos(a) * r, Math.sin(a) * r, z], rot: [0, 0, a] }), PI / n);

/** Both sides of the barrel: fn(side) with side = ±1 on X. */
const both = (fn) => { fn(1); fn(-1); };

const GUNS = {
  /** Three spinning barrels in a vented shroud. */
  gatling: {
    muzzle: 10.6,
    sleeve(k) {
      pipe(k, 1.55, 1.55, 6.5, -3.6, { open: true });
      vents(k, 8, 1.58, 5.2, -3.6);
    },
    barrels(k) {
      pipe(k, 1.25, 1.25, 0.6, -0.5, { m: 'steel' });
      pipe(k, 1.15, 1.15, 0.5, -8.6, { m: 'steel' });
      around(3, (a) => {
        const x = Math.cos(a) * 0.75, y = Math.sin(a) * 0.75;
        k.body(cyl(0.38, 0.42, 10.5, 8), { at: [x, y, -5.25], rot: ALONG, m: 'gun' });
        k.body(cyl(0.5, 0.5, 0.9, 8), { at: [x, y, -10.0], rot: ALONG, m: 'steel' });
        k.body(ring(0.32, 0.08, 7), { at: [x, y, -10.5], m: 'joint' }); // sooty muzzles
      });
    },
  },

  /** A short fat bell with a ring of pilot flames round its lip, fed by a bottle on top. */
  incendiary: {
    muzzle: 7.2,
    sleeve(k) {
      pipe(k, 1.9, 1.5, 3.2, -1.6, { m: 'paint' });
      for (const z of [-0.7, -2.5]) pipe(k, 2.0, 2.0, 0.35, z, { m: 'steel' });
      pipe(k, 0.7, 0.7, 3.4, -0.9, { x: -0.7, y: 2.05, m: 'paint', color: '#7a3522' }); // fuel bottle
      pipe(k, 0.4, 0.4, 0.5, -2.8, { x: -0.7, y: 2.05, m: 'steel' });
      k.strut('body', [-0.7, 2.05, -3.0], [0, 1.95, -6.2], 0.16, { taper: 1, m: 'joint' }); // fuel line to the lip
    },
    barrels(k) {
      pipe(k, 1.15, 1.15, 1.6, -3.7, { m: 'joint' });
      pipe(k, 1.2, 2.0, 2.6, -5.5, { open: true });
      pipe(k, 2.12, 2.12, 0.4, -6.8, { open: true, m: 'steel' });
      k.glow(ring(1.36, 0.16, 12), { at: [0, 0, -4.5] }); // the hot neck, seen from behind
      around(8, (a) => k.glow(cone(0.2, 0.9), { at: [Math.cos(a) * 2.25, Math.sin(a) * 2.25, -6.9], rot: [-PI / 2, 0, 0] }), PI / 8); // pilot flames
    },
  },

  /** Three wide bores abreast in one broad housing. */
  scatter: {
    muzzle: 8.4,
    sleeve(k) {
      k.body(box(5.4, 2.7, 3.6), { at: [0, 0, -1.8], m: 'paint' });
      k.body(box(5.7, 0.35, 3.8), { at: [0, 1.4, -1.8], m: 'steel' });
      for (let i = 0; i < 5; i++) k.glow(box(3.8, 0.1, 0.12), { at: [0, 1.62, -0.7 - i * 0.55] });
    },
    barrels(k) {
      for (const x of [-1.65, 0, 1.65]) {
        pipe(k, 0.78, 0.86, 7.4, -4.3, { x, open: true });
        k.body(ring(0.86, 0.14, 10), { at: [x, 0, -8.1], m: 'joint' }); // sooty bores
      }
      k.body(box(5.3, 0.45, 0.6), { at: [0, 0.95, -7.4], m: 'steel' }); // the clamp that holds them together
      k.body(box(5.3, 0.45, 0.6), { at: [0, -0.95, -7.4], m: 'steel' });
      k.body(box(0.25, 0.5, 0.9), { at: [0, 1.35, -7.4], m: 'steel' }); // bead sight
    },
  },

  /** Two long thin rails with a cold blue line between them. */
  piercing: {
    muzzle: 14.6,
    sleeve(k) {
      k.body(box(2.7, 2.3, 3.4), { at: [0, 0, -1.7], m: 'paint' });
      k.body(box(2.9, 0.3, 2.2), { at: [0, 1.25, -1.6], m: 'steel' });
      both((s) => k.body(cyl(0.42, 0.42, 3.0, 8), { at: [1.55 * s, -0.35, -2.3], rot: ALONG, m: 'joint' })); // charge cells
    },
    barrels(k) {
      both((s) => {
        k.body(box(0.42, 1.25, 12.6), { at: [0.62 * s, 0, -8.1], m: 'gun' });
        k.body(box(0.5, 0.18, 12.6), { at: [0.62 * s, 0.68, -8.1], m: 'steel' }); // polished top edge
        k.body(box(0.5, 0.95, 1.0), { at: [0.6 * s, 0, -14.0], rot: [0, 0.12 * s, 0], m: 'steel' });
      });
      for (let i = 0; i < 4; i++) k.body(box(1.95, 0.5, 0.4), { at: [0, -0.55, -4.6 - i * 2.7], m: 'joint' });
      k.glow(box(0.2, 0.2, 10.6), { at: [0, 0.42, -8.9] });
      for (let i = 0; i < 4; i++) k.glow(box(0.62, 0.1, 0.16), { at: [0, 0.6, -4.6 - i * 2.7] });
    },
  },

  /** One heavy barrel that runs back into its cradle, with a slotted muzzle brake. */
  autocannon: {
    muzzle: 11.6,
    sleeve(k) {
      pipe(k, 1.9, 1.75, 4.2, -2.1, { m: 'paint' });
      pipe(k, 1.95, 1.95, 0.5, -4.1, { m: 'steel' });
      both((s) => { // recoil cylinders on top
        k.body(cyl(0.42, 0.42, 4.6, 8), { at: [0.8 * s, 1.75, -2.6], rot: ALONG, m: 'steel' });
        k.body(cyl(0.26, 0.26, 1.6, 8), { at: [0.8 * s, 1.75, -5.4], rot: ALONG, m: 'gun' });
      });
      vents(k, 6, 1.88, 2.4, -2.2);
    },
    barrels(k) {
      pipe(k, 1.15, 0.9, 8.6, -4.8);
      pipe(k, 1.3, 1.3, 0.6, -5.6, { m: 'steel' });
      pipe(k, 0.95, 0.95, 2.6, -10.2, { m: 'joint' });
      for (let i = 0; i < 3; i++) {
        pipe(k, 1.5, 1.5, 0.5, -9.1 - i * 1.1, { m: i % 2 ? 'gun' : 'steel' }); // baffles of the brake
        if (i < 2) k.glow(ring(1.02, 0.1, 10), { at: [0, 0, -9.65 - i * 1.1] });
      }
      k.body(box(2.9, 0.5, 2.4), { at: [0, 0, -10.2], m: 'gun' });
    },
  },
};

/** Step generator: {sleeve, barrels} of a main gun (id: of WEAPONS) and how far its muzzle is ahead of where it leaves the arm. */
export function* buildMechGunModel(id, tess = 0) {
  const { muzzle, sleeve, barrels } = GUNS[id], palette = { ...friendly(ARM), glow: '#ffffff', gain: {} };
  return { sleeve: yield* collect(palette, tess, sleeve).build(), barrels: yield* collect(palette, tess, barrels).build(), muzzle };
}
