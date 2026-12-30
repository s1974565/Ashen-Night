import type { Kit } from '../../../models/kit.ts';
import type { ShipDesign, AddLight } from '../ship.ts';
import type { Frames } from '../plating.ts';
// The bearer of a lantern: two slim hulls joined at the stern, open between their prows but for the beam that carries the guns, and a great hook
// that sweeps from the stern up over the ship and holds the lamp under its tip.
import { box, slab } from '../../../models/kit.ts';
import { armour, body, clad } from '../plating.ts';
import { ROOMS, WORKS, listBays, listHangar, listSlot } from '../shipparts.ts';

const PI = Math.PI, SIDE = 176;
const PRONG: Frames = [
  [1040, [[12, 3], [4, 9], [-8, 9], [-26, 3]]],
  [720, [[44, 20], [18, 42], [-4, 42], [-46, 24]]],
  [160, [[62, 32], [30, 60], [0, 60], [-62, 40]]],
  [-520, [[74, 40], [36, 66], [0, 66], [-70, 44]]],
  [-820, [[52, 30], [24, 50], [-4, 50], [-46, 32]]],
];
const BRIDGE: Frames = [
  [60, [[30, 60], [6, 130], [-30, 130], [-60, 90]]],
  [-140, [[54, 80], [12, 160], [-40, 160], [-92, 100]]],
  [-620, [[84, 84], [14, 166], [-40, 166], [-98, 104]]],
  [-760, [[60, 70], [10, 140], [-30, 140], [-70, 86]]],
];
const BEAM: Frames = [
  [700, [[-6, 5], [-24, 12], [-58, 6]]],
  [560, [[4, 18], [-26, 32], [-78, 20]]],
  [10, [[14, 26], [-26, 42], [-82, 28]]],
];

function listHull(kit: Kit) {
  for (const side of [1, -1]) {
    clad(kit, PRONG, { off: SIDE * side, ship: WORKS, cuts: [1030, 780, 560, 330, 100, -60, -340, -560, -812], plate: { lift: 6, gap: 3, bevel: 6 },
      faces: [(count: number) => (count % 3 === 1 ? 'white' : 'plate'), null, (count: number) => (count === 5 ? null : count === 1 ? 'red' : count % 2 ? 'plate' : 'hull')] });
    for (const [posX, width, out] of [[640, 200, 44], [210, 300, 62], [-200, 360, 62]]) for (const offset of [out, -out]) kit.body(
      slab(width, 15, 10, 2), { at: [posX, 12, SIDE * side + offset], m: 'dark', ship: ROOMS }
    );
  }
  clad(kit, BRIDGE, { ship: WORKS, cuts: [54, -140, -400, -620, -755], plate: { lift: 7, gap: 3, bevel: 7 },
    faces: [() => 'plate', null, (count: number) => (count === 1 ? null : 'hull')] });
  // spars that hold the prows apart
  for (const posX of [330, 600]) kit.body(
    body([[[posX + 34, 8, -SIDE], [posX + 34, -14, -SIDE], [posX - 34, -14, -SIDE], [posX - 34, 8, -SIDE]], [[posX + 6, 8, 0], [posX + 6, -10, 0], [posX - 40, -10, 0], [posX - 40, 8, 0]], [[posX + 34, 8, SIDE], [posX + 34, -14, SIDE], [posX - 34, -14, SIDE], [posX - 34, 8, SIDE]]]),
    { m: 'hull' }
  );
  // the beam that carries the guns, from the bridge to ahead of the second spar
  clad(kit, BEAM, { ship: WORKS, cuts: [690, 520, 330, 170, 20], plate: { lift: 5, gap: 3, bevel: 5 }, faces: [() => 'plate', (count: number) => (count === 1 ? 'red' : 'hull')] });
  // deck house
  kit.body(body([[[-60, 54, -50], [-60, 54, 50], [-560, 84, 64], [-560, 84, -64]], [[-120, 100, -34], [-120, 100, 34], [-540, 138, 46], [-540, 138, -46]]]), { m: 'dark', ship: ROOMS });
}

/** The hook: two parallel ribs from the stern, up and over the ship, with the feed of the lamp between them. */
function listHook(kit: Kit, [centerX, LANTERN]: readonly number[]) {
  const cx = -190, cy = 300, count = 5, a0 = -2.35, a1 = -5.35; // from low at the stern, back and up, over, down to the lamp
  const spine = (progress: number) => {
    const angle = a0 + (a1 - a0) * progress, radius = 372 - 60 * progress;
    return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius, w: 104 * (1 - progress) ** 0.8 + 16, a: angle };
  };
  const cut = (progress: number, side: number, by: number) => {
    const { x: posX, y: posY, w: width, a: angle } = spine(progress), cosine = Math.cos(angle), sine = Math.sin(angle), z0 = 9, z1 = 24 + 26 * (1 - progress) + by, offset = width / 2 + by, index = -width / 2 - by * 0.4;
    return [
      [posX + cosine * offset, posY + sine * offset, side * z0],
      [posX + cosine * offset * 0.7, posY + sine * offset * 0.7, side * z1],
      [posX + cosine * index, posY + sine * index, side * z1 * 0.8],
      [posX + cosine * index, posY + sine * index, side * z0]
    ];
  };
  for (const side of [1, -1]) for (let index = 0; index < count; index++) {
    const t0 = index / count, t1 = (index + 1) / count, gap = 0.008;
    kit.body(body([cut(t0, side, 0), cut(t1, side, 0)]), { m: 'dark' });
    kit.body(body([cut(t0 + gap, side, 5), cut(t1 - gap, side, 5)]), { m: index === 0 ? 'hull' : index === 4 ? 'white' : 'plate' });
  }
  for (let index = 0; index < 26; index++) {
    const { x: posX, y: posY, a: angle, w: width } = spine((index + 0.5) / 26);
    kit.glow(box(width * 0.3, 34, 7), { at: [posX - Math.cos(angle) * width * 0.2, posY - Math.sin(angle) * width * 0.2, 0], rot: [0, 0, angle], c: 'line', ship: [0, 0, 0, 1] });
  }
  // the lamp hangs from the tip, over a watch room on a stalk of its own
  const tip = spine(1);
  kit.strut('body', [tip.x, tip.y + 6, 0], [centerX, LANTERN + 40, 0], 9, { m: 'steel', taper: 0.7 });
  kit.body(slab(64, 12, 64, 4), { at: [centerX, LANTERN + 46, 0], m: 'plate' });
}

function listWatch(kit: Kit) {
  // the watch room on the root of the hook, looking out ahead
  kit.body(
    body([[[-330, 138, -46], [-330, 138, 46], [-500, 138, 46], [-500, 138, -46]], [[-286, 176, -60], [-286, 176, 60], [-500, 176, 60], [-500, 176, -60]]]),
    { m: 'dark', ship: ROOMS }
  );
  kit.body(slab(236, 10, 134, 4), { at: [-392, 182, 0], m: 'plate' });
}

function listEngines(kit: Kit) {
  kit.body(slab(60, 80, 190, 14), { at: [-764, 0, 0], m: 'dark', ship: WORKS });
  listSlot(kit, [-800, 4, 0], 46, 150, [0, 0, -PI / 2]);
  kit.mirror((side) => {
    listSlot(kit, [-840, -4, SIDE * side], 54, 56, [0, 0, -PI / 2]);
    listSlot(kit, [-430, -66, (SIDE + 26) * side], 190, 22, [-0.75 * side, 0, 0]);
    listSlot(kit, [800, -26, (SIDE + 20) * side], 120, 13, [-0.8 * side, 0, 0]);
    kit.body(armour([-560, 60, side * 216], [-800, 44, side * 210], [-900, 150, side * 262], [-740, 170, side * 266], [-700, 100, 0], { lift: 9, gap: 0, bevel: 3 }), { m: 'hull' });
    kit.body(armour([-560, 60, side * 214], [-800, 44, side * 208], [-900, 150, side * 260], [-740, 170, side * 264], [-700, 100, side * 900], { lift: 3, gap: 0, bevel: 3 }), { m: 'hull' });
  });
}

/** Lists the parts of the hull of a ship of this design. */
export function listShip(kit: Kit, { ports }: ShipDesign) {
  listHull(kit);
  listHook(kit, ports.lamp[0]);
  listWatch(kit);
  listBays(kit, ports.bays, [60, 96], 22);
  listHangar(kit, ports.hangar[0], [170, 60, 60]);
  listEngines(kit);
}

/** Its position lights: add([x, y, z], size, colour, blinks per second, phase). */
export function listLights(add: AddLight) {
  for (const posX of [860, 480, 60, -340]) for (const side of [1, -1]) add([posX, 24, (SIDE + 58) * side], 3.5, 'run');
  for (const side of [1, -1]) { add([1042, -6, SIDE * side], 9, 'starboard', 0.8, side > 0 ? 0 : 0.5); add([-890, 152, 262 * side], 10, 'port', 0.8, 0.5); }
  add([-190, 648, 0], 8, 'port', 0.5);
}
