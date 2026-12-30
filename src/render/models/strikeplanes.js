// The planes that fly the strikes, of one family with those of the ark (gunship.js): hard plates with a knife edge, heavy engines, the lamp in a fork at the stern. The bomber is
// broad, with an open bay along its belly; the fighter slim, with guns under its wings. What they come for glows underneath, in the colour of their strike. Sim units, +X forward.
import { FLEET, SHIP, STRIKES } from '../../config/index.js';
import { ALONG, engine, lampFork } from './craft.js';
import { box, collect, cyl, slab } from '../../models/kit.js';
import { armour, body, clad } from './plating.js';

const BOMBER = [ // frames from bow to stern: [x, [[y, z], ...]] from the top down one side
  [226, [[4, 5], [-2, 12], [-10, 12], [-17, 5]]],
  [150, [[25, 17], [6, 42], [-12, 42], [-29, 24]]],
  [10, [[37, 27], [9, 57], [-13, 57], [-33, 36]]],
  [-120, [[33, 23], [9, 47], [-11, 47], [-30, 29]]],
  [-186, [[16, 10], [5, 22], [-4, 22], [-14, 12]]],
];
const FIGHTER = [
  [184, [[2, 2], [-2, 4], [-6, 4], [-10, 2]]],
  [92, [[15, 8], [3, 18], [-6, 18], [-16, 9]]],
  [-20, [[21, 12], [6, 25], [-5, 25], [-19, 14]]],
  [-104, [[17, 10], [5, 19], [-3, 19], [-14, 10]]],
  [-132, [[9, 5], [3, 10], [-2, 10], [-8, 6]]],
];

/**
 * A wing on either side: outlines [front, back] in x at its root and at its tip, z of both, y of both, how thick; white plates along its front edge, a lit seam before them,
 * and `mark`, a strip in the colour of the strike underneath.
 */
function wings(k, { root, tip, z: [z0, z1], y: [y0, y1], thick: [t0, t1], mark }) {
  const at = (u, w) => [root[0] + (tip[0] - root[0]) * u + ((root[1] - root[0]) * (1 - u) + (tip[1] - tip[0]) * u) * w, y0 + (y1 - y0) * u, z0 + (z1 - z0) * u];
  k.mirror((s) => {
    const P = (u, w, dy = 0) => { const [x, y, z] = at(u, w); return [x, y + dy, z * s]; }, half = (u) => (t0 + (t1 - t0) * u) / 2;
    k.body(body([0, 1].map((u) => [P(u, 0), P(u, 0.35, half(u)), P(u, 1), P(u, 0.35, -half(u))])), { m: 'hull' });
    for (const [a, b, m] of [[0.03, 0.47, 'white'], [0.5, 0.94, 'plate']]) for (const up of [1, -1]) {
      const q = (u, w) => P(u, w, up * half(u) * (w < 0.35 ? w / 0.35 : (1 - w) / 0.65)), from = P((a + b) / 2, 0.4);
      k.body(armour(q(a, 0.06), q(b, 0.06), q(b, 0.33), q(a, 0.33), from, { lift: 2.4, gap: 1, bevel: 1.6 }), { m });
      k.body(armour(q(a, 0.38), q(b, 0.38), q(b, 0.86), q(a, 0.86), from, { lift: 2.4, gap: 1, bevel: 1.6 }), { m: 'plate' });
    }
    k.strut('glow', P(0.08, -0.01), P(0.92, -0.01), 1.3, { c: 'line' });
    k.strut('glow', P(0.3, 0.36, -half(0.3) - 3.2), P(0.86, 0.36, -half(0.86) - 3.2), 2.6, { color: mark });
    k.body(slab((tip[0] - tip[1]) * 1.15, 13, 5, 1.5), { at: P(1, 0.5), m: 'red' });
  });
}

const paint = () => ({ ...SHIP.look.palette, gain: FLEET.planes.model.gain });

export function* buildBomberModel() {
  const { color } = STRIKES.airstrike;
  return yield* collect(paint(), 0, (k) => {
    clad(k, BOMBER, { cuts: [220, 150, 84, 14, -56, -118, -180], plate: { lift: 3.4, gap: 1.6, bevel: 3 },
      faces: [(n) => (n === 1 ? null : n % 2 ? 'white' : 'plate'), (n) => (n === 2 ? 'red' : 'hull'), (n) => (n % 2 ? 'hull' : 'plate')] });
    k.body(body([[[146, 25, -10], [146, 25, 10], [92, 31, 18], [92, 31, -18]], [[130, 38, -6], [130, 38, 6], [90, 44, 10], [90, 44, -10]]]), { m: 'dark' }); // canopy
    k.mirror((s) => k.glow(box(34, 2.6, 2), { at: [112, 36.5, 11.5 * s], rot: [0, 0.14 * s, 0.18], c: 'line' }));
    wings(k, { root: [96, -112], tip: [-52, -112], z: [44, 232], y: [2, 18], thick: [26, 9], mark: color });
    k.mirror((s) => { engine(k, [-124, -6, 98 * s], 1.7); engine(k, [-116, 6, 160 * s], 1.1, false); });
    lampFork(k, [-128, 24], 1.5);
    // the bay: a lit shaft along the belly, doors open to both sides, bombs on their racks
    k.glow(box(150, 3, 44), { at: [16, -33.5, 0], color, gain: 0.7 });
    for (const [x, long] of [[126, 60], [-96, 66]]) k.body(slab(long, 4, 44, 1.5), { at: [x, -31, 0], m: 'plate' });
    k.mirror((s) => {
      k.body(slab(156, 3, 24, 1), { at: [16, -45, 31 * s], rot: [-1.15 * s, 0, 0], m: 'plate' });
      k.body(slab(156, 5, 5, 1), { at: [16, -35, 24 * s], m: 'red' });
    });
    for (let i = 0; i < 4; i++) k.mirror((s) => k.body(cyl(5, 5, 27, 6), { at: [70 - i * 36, -39, 10 * s], rot: ALONG, m: 'dark' }));
  }).build();
}

export function* buildFighterModel() {
  const { color } = STRIKES.strafe;
  return yield* collect(paint(), 0, (k) => {
    clad(k, FIGHTER, { cuts: [178, 94, 40, -24, -84, -128], plate: { lift: 2.4, gap: 1.2, bevel: 2.2 },
      faces: [(n) => (n === 1 ? null : n % 2 ? 'white' : 'plate'), (n) => (n === 2 ? 'red' : null), (n) => (n === 3 ? 'hull' : 'plate')] });
    k.body(body([[[90, 16, -6], [90, 16, 6], [44, 20, 9], [44, 20, -9]], [[76, 25, -3.5], [76, 25, 3.5], [40, 29, 5], [40, 29, -5]]]), { m: 'dark' }); // canopy
    k.mirror((s) => k.glow(box(26, 1.8, 1.4), { at: [58, 23.5, 6 * s], rot: [0, 0.08 * s, 0.1], c: 'line' }));
    wings(k, { root: [46, -92], tip: [-64, -100], z: [18, 126], y: [0, -8], thick: [14, 4], mark: color });
    k.mirror((s) => {
      engine(k, [-122, 5, 34 * s], 1.05);
      const gun = [20, -15, 60 * s]; // a pod with the gun under each wing
      k.body(slab(58, 12, 13, 2.5), { at: [gun[0] - 34, gun[1], gun[2]], m: 'dark' });
      k.body(cyl(2.6, 3.2, 52, 6), { at: gun, rot: ALONG, m: 'steel' });
      k.body(cyl(4.2, 4.2, 9, 6), { at: [gun[0] + 24, gun[1], gun[2]], rot: ALONG, m: 'dark' });
    });
    lampFork(k, [-92, 13], 0.8);
  }).build();
}
