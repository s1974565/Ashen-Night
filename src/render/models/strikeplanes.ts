import type { Kit } from '../../models/kit.ts';
import type { Frames } from './plating.ts';
// The planes that fly the strikes, of one family with those of the ark (gunship.ts): hard plates with a knife edge, heavy engines, the lamp in a fork at the stern. The bomber is
// broad, with an open bay along its belly; the fighter slim, with guns under its wings. What they come for glows underneath, in the colour of their strike. Sim units, +X forward.
import { FLEET, SHIP, STRIKES } from '../../config/index.ts';
import { ALONG, engine, lampFork } from './craft.ts';
import { box, collect, cyl, slab } from '../../models/kit.ts';
import { armour, body, clad } from './plating.ts';

interface WingProfile { root: number[]; tip: number[]; z: number[]; y: number[]; thick: number[]; mark: string }

const BOMBER: Frames = [ // frames from bow to stern: [x, [[y, z], ...]] from the top down one side
  [226, [[4, 5], [-2, 12], [-10, 12], [-17, 5]]],
  [150, [[25, 17], [6, 42], [-12, 42], [-29, 24]]],
  [10, [[37, 27], [9, 57], [-13, 57], [-33, 36]]],
  [-120, [[33, 23], [9, 47], [-11, 47], [-30, 29]]],
  [-186, [[16, 10], [5, 22], [-4, 22], [-14, 12]]],
];
const FIGHTER: Frames = [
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
function wings(kit: Kit, { root, tip, z: [z0, z1], y: [y0, y1], thick: [t0, t1], mark }: WingProfile) {
  const at = (along: number, width: number) => [
    root[0] + (tip[0] - root[0]) * along + ((root[1] - root[0]) * (1 - along) + (tip[1] - tip[0]) * along) * width,
    y0 + (y1 - y0) * along, z0 + (z1 - z0) * along
  ];
  kit.mirror((side) => {
    const pointAt = (along: number, width: number, dy = 0) => { const [posX, posY, posZ] = at(along, width); return [posX, posY + dy, posZ * side]; }, half = (along: number) => (t0 + (t1 - t0) * along) / 2;
    kit.body(body([0, 1].map((along) => [pointAt(along, 0), pointAt(along, 0.35, half(along)), pointAt(along, 1), pointAt(along, 0.35, -half(along))])), { m: 'hull' });
    for (const [angle, second, material] of [[0.03, 0.47, 'white'], [0.5, 0.94, 'plate']] as const) for (const up of [1, -1]) {
      const positionAt = (along: number, width: number) => pointAt(along, width, up * half(along) * (width < 0.35 ? width / 0.35 : (1 - width) / 0.65)), from = pointAt((angle + second) / 2, 0.4);
      kit.body(armour(positionAt(angle, 0.06), positionAt(second, 0.06), positionAt(second, 0.33), positionAt(angle, 0.33), from, { lift: 2.4, gap: 1, bevel: 1.6 }), { m: material });
      kit.body(armour(positionAt(angle, 0.38), positionAt(second, 0.38), positionAt(second, 0.86), positionAt(angle, 0.86), from, { lift: 2.4, gap: 1, bevel: 1.6 }), { m: 'plate' });
    }
    kit.strut('glow', pointAt(0.08, -0.01), pointAt(0.92, -0.01), 1.3, { c: 'line' });
    kit.strut('glow', pointAt(0.3, 0.36, -half(0.3) - 3.2), pointAt(0.86, 0.36, -half(0.86) - 3.2), 2.6, { color: mark });
    kit.body(slab((tip[0] - tip[1]) * 1.15, 13, 5, 1.5), { at: pointAt(1, 0.5), m: 'red' });
  });
}

const paint = () => ({ ...SHIP.look.palette, gain: FLEET.planes.model.gain });

export function* buildBomberModel() {
  const { color } = STRIKES.airstrike;
  return yield* collect(paint(), 0, (kit) => {
    clad(kit, BOMBER, { cuts: [220, 150, 84, 14, -56, -118, -180], plate: { lift: 3.4, gap: 1.6, bevel: 3 },
      faces: [
        (count: number) => (count === 1 ? null : count % 2 ? 'white' : 'plate'),
        (count: number) => (count === 2 ? 'red' : 'hull'), (count: number) => (count % 2 ? 'hull' : 'plate')
      ] });
    kit.body(body([[[146, 25, -10], [146, 25, 10], [92, 31, 18], [92, 31, -18]], [[130, 38, -6], [130, 38, 6], [90, 44, 10], [90, 44, -10]]]), { m: 'dark' }); // canopy
    kit.mirror((side) => kit.glow(box(34, 2.6, 2), { at: [112, 36.5, 11.5 * side], rot: [0, 0.14 * side, 0.18], c: 'line' }));
    wings(kit, { root: [96, -112], tip: [-52, -112], z: [44, 232], y: [2, 18], thick: [26, 9], mark: color });
    kit.mirror((side) => { engine(kit, [-124, -6, 98 * side], 1.7); engine(kit, [-116, 6, 160 * side], 1.1, false); });
    lampFork(kit, [-128, 24], 1.5);
    // the bay: a lit shaft along the belly, doors open to both sides, bombs on their racks
    kit.glow(box(150, 3, 44), { at: [16, -33.5, 0], color, gain: 0.7 });
    for (const [posX, long] of [[126, 60], [-96, 66]]) kit.body(slab(long, 4, 44, 1.5), { at: [posX, -31, 0], m: 'plate' });
    kit.mirror((side) => {
      kit.body(slab(156, 3, 24, 1), { at: [16, -45, 31 * side], rot: [-1.15 * side, 0, 0], m: 'plate' });
      kit.body(slab(156, 5, 5, 1), { at: [16, -35, 24 * side], m: 'red' });
    });
    for (let index = 0; index < 4; index++) kit.mirror((side) => kit.body(cyl(5, 5, 27, 6), { at: [70 - index * 36, -39, 10 * side], rot: ALONG, m: 'dark' }));
  }).build();
}

export function* buildFighterModel() {
  const { color } = STRIKES.strafe;
  return yield* collect(paint(), 0, (kit) => {
    clad(kit, FIGHTER, { cuts: [178, 94, 40, -24, -84, -128], plate: { lift: 2.4, gap: 1.2, bevel: 2.2 },
      faces: [
        (count: number) => (count === 1 ? null : count % 2 ? 'white' : 'plate'),
        (count: number) => (count === 2 ? 'red' : null), (count: number) => (count === 3 ? 'hull' : 'plate')
      ] });
    kit.body(body([[[90, 16, -6], [90, 16, 6], [44, 20, 9], [44, 20, -9]], [[76, 25, -3.5], [76, 25, 3.5], [40, 29, 5], [40, 29, -5]]]), { m: 'dark' }); // canopy
    kit.mirror((side) => kit.glow(box(26, 1.8, 1.4), { at: [58, 23.5, 6 * side], rot: [0, 0.08 * side, 0.1], c: 'line' }));
    wings(kit, { root: [46, -92], tip: [-64, -100], z: [18, 126], y: [0, -8], thick: [14, 4], mark: color });
    kit.mirror((side) => {
      engine(kit, [-122, 5, 34 * side], 1.05);
      const gun = [20, -15, 60 * side]; // a pod with the gun under each wing
      kit.body(slab(58, 12, 13, 2.5), { at: [gun[0] - 34, gun[1], gun[2]], m: 'dark' });
      kit.body(cyl(2.6, 3.2, 52, 6), { at: gun, rot: ALONG, m: 'steel' });
      kit.body(cyl(4.2, 4.2, 9, 6), { at: [gun[0] + 24, gun[1], gun[2]], rot: ALONG, m: 'dark' });
    });
    lampFork(kit, [-92, 13], 0.8);
  }).build();
}
