// The planes of the ark: a short arrowhead with the knife edge and the lamp in a fork at the stern that the ships have, two heavy
// engines on stub wings, boxes of rockets under them and a pair of guns in the chin. Sim units, +X forward, the origin in its middle.
import { FLEET, SHIP } from '../../config/index.js';
import { ALONG, engine, lampFork } from './craft.js';
import { ball, box, collect, cyl, slab } from '../../models/kit.js';
import { body, clad } from './plating.js';

const { gun: GUN, rockets: ROCKETS, engines: ENGINES, lamp: LAMP } = FLEET.planes.model;
const HULL = [
  [140, [[2, 2], [-2, 4], [-7, 4], [-12, 2]]],
  [78, [[17, 9], [4, 22], [-5, 22], [-18, 11]]],
  [-20, [[24, 15], [7, 33], [-5, 33], [-23, 18]]],
  [-86, [[21, 13], [7, 25], [-3, 25], [-17, 14]]],
  [-118, [[12, 7], [5, 13], [-1, 13], [-9, 8]]],
];

function listHull(k) {
  clad(k, HULL, { cuts: [136, 80, 38, -24, -74, -114], plate: { lift: 2.6, gap: 1.2, bevel: 2.4 },
    faces: [(n) => (n === 1 ? null : n % 2 ? 'white' : 'plate'), null, (n) => (n === 1 ? 'red' : n === 3 ? 'hull' : 'plate')] });
  k.body(body([[[74, 18, -7], [74, 18, 7], [38, 22, 11], [38, 22, -11]], [[62, 28, -4], [62, 28, 4], [34, 33, 6], [34, 33, -6]]]), { m: 'dark' }); // canopy
  k.mirror((s) => k.glow(box(20, 2, 1.6), { at: [55, 24.5, 7.6 * s], rot: [0, 0.1 * s, 0.28], c: 'line' }));
  k.mirror((s) => k.glow(box(52, 2, 1.6), { at: [28, 1, 29.5 * s], rot: [0, 0.112 * s, 0], c: 'line' })); // the lit seam along the knife edge
  lampFork(k, [LAMP[0] + 54, LAMP[1] - 60]);
}

/** Stub wings, the engines at their ends and what hangs under them. */
function listWings(k) {
  k.mirror((s) => {
    k.body(body([[[8, 8, s * 26], [8, 2, s * 26], [-64, 2, s * 26], [-64, 8, s * 26]], [[-14, 14, s * 78], [-14, 9, s * 78], [-66, 9, s * 78], [-66, 14, s * 78]]]), { m: 'hull' });
    engine(k, [ENGINES[0], ENGINES[1], ENGINES[2] * s]);
    const [rx, ry, rz] = ROCKETS;
    k.body(slab(44, 17, 21, 3), { at: [rx - 22, ry, rz * s], m: 'dark' });
    k.body(slab(36, 5, 23, 1.5), { at: [rx - 22, ry + 8, rz * s], m: 'hull' });
    for (const dy of [-4, 4]) for (const dz of [-5, 5]) k.glow(box(1, 4.4, 4.4), { at: [rx, ry + dy, rz * s + dz], c: 'muzzle', gain: 0.5 });
  });
}

/** The pair of guns in the chin. */
function listGun(k) {
  const [x, y, z] = GUN;
  k.body(ball(10, 0), { at: [x - 46, y + 4, 0], m: 'dark' });
  k.body(slab(30, 10, 18, 2), { at: [x - 36, y, 0], m: 'hull' });
  k.mirror((s) => {
    k.body(cyl(1.9, 2.4, 40, 6), { at: [x - 20, y, z * s], rot: ALONG, m: 'steel' });
    k.body(cyl(3.2, 3.2, 7, 6), { at: [x - 4, y, z * s], rot: ALONG, m: 'dark' });
  });
}

export function* buildGunshipModel() {
  const { palette } = SHIP.look, { gain } = FLEET.planes.model;
  return yield* collect({ ...palette, gain }, 0, (k) => { listHull(k); listWings(k); listGun(k); }).build();
}
