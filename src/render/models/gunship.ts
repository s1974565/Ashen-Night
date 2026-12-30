import type { Kit } from '../../models/kit.ts';
import type { Frames } from './plating.ts';
// The planes of the ark: a short arrowhead with the knife edge and the lamp in a fork at the stern that the ships have, two heavy
// engines on stub wings, boxes of rockets under them and a pair of guns in the chin. Sim units, +X forward, the origin in its middle.
import { FLEET, SHIP } from '../../config/index.ts';
import { ALONG, engine, lampFork } from './craft.ts';
import { ball, box, collect, cyl, slab } from '../../models/kit.ts';
import { body, clad } from './plating.ts';

const { gun: GUN, rockets: ROCKETS, engines: ENGINES, lamp: LAMP } = FLEET.planes.model;
const HULL: Frames = [
  [140, [[2, 2], [-2, 4], [-7, 4], [-12, 2]]],
  [78, [[17, 9], [4, 22], [-5, 22], [-18, 11]]],
  [-20, [[24, 15], [7, 33], [-5, 33], [-23, 18]]],
  [-86, [[21, 13], [7, 25], [-3, 25], [-17, 14]]],
  [-118, [[12, 7], [5, 13], [-1, 13], [-9, 8]]],
];

function listHull(kit: Kit) {
  clad(kit, HULL, { cuts: [136, 80, 38, -24, -74, -114], plate: { lift: 2.6, gap: 1.2, bevel: 2.4 },
    faces: [(count: number) => (count === 1 ? null : count % 2 ? 'white' : 'plate'), null, (count: number) => (count === 1 ? 'red' : count === 3 ? 'hull' : 'plate')] });
  kit.body(body([[[74, 18, -7], [74, 18, 7], [38, 22, 11], [38, 22, -11]], [[62, 28, -4], [62, 28, 4], [34, 33, 6], [34, 33, -6]]]), { m: 'dark' }); // canopy
  kit.mirror((side) => kit.glow(box(20, 2, 1.6), { at: [55, 24.5, 7.6 * side], rot: [0, 0.1 * side, 0.28], c: 'line' }));
  kit.mirror((side) => kit.glow(box(52, 2, 1.6), { at: [28, 1, 29.5 * side], rot: [0, 0.112 * side, 0], c: 'line' })); // the lit seam along the knife edge
  lampFork(kit, [LAMP[0] + 54, LAMP[1] - 60]);
}

/** Stub wings, the engines at their ends and what hangs under them. */
function listWings(kit: Kit) {
  kit.mirror((side) => {
    kit.body(body([
      [[8, 8, side * 26], [8, 2, side * 26], [-64, 2, side * 26], [-64, 8, side * 26]],
      [[-14, 14, side * 78], [-14, 9, side * 78], [-66, 9, side * 78], [-66, 14, side * 78]]
    ]), { m: 'hull' });
    engine(kit, [ENGINES[0], ENGINES[1], ENGINES[2] * side]);
    const [rx, ry, rz] = ROCKETS;
    kit.body(slab(44, 17, 21, 3), { at: [rx - 22, ry, rz * side], m: 'dark' });
    kit.body(slab(36, 5, 23, 1.5), { at: [rx - 22, ry + 8, rz * side], m: 'hull' });
    for (const dy of [-4, 4]) for (const dz of [-5, 5]) kit.glow(box(1, 4.4, 4.4), { at: [rx, ry + dy, rz * side + dz], c: 'muzzle', gain: 0.5 });
  });
}

/** The pair of guns in the chin. */
function listGun(kit: Kit) {
  const [posX, posY, posZ] = GUN;
  kit.body(ball(10, 0), { at: [posX - 46, posY + 4, 0], m: 'dark' });
  kit.body(slab(30, 10, 18, 2), { at: [posX - 36, posY, 0], m: 'hull' });
  kit.mirror((side) => {
    kit.body(cyl(1.9, 2.4, 40, 6), { at: [posX - 20, posY, posZ * side], rot: ALONG, m: 'steel' });
    kit.body(cyl(3.2, 3.2, 7, 6), { at: [posX - 4, posY, posZ * side], rot: ALONG, m: 'dark' });
  });
}

export function* buildGunshipModel() {
  const { palette } = SHIP.look, { gain } = FLEET.planes.model;
  return yield* collect({ ...palette, gain }, 0, (kit) => { listHull(kit); listWings(kit); listGun(kit); }).build();
}
