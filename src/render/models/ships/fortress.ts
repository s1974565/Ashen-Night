import type { Kit } from '../../../models/kit.ts';
import type { ShipDesign, AddLight } from '../ship.ts';
import type { Frames } from '../plating.ts';
// A fortress of a hull: a deep slab that ends in a tall cutwater, two belts of armour with a lit gallery between them, and a citadel that climbs
// over the stern to the lamp.
import { box, slab } from '../../../models/kit.ts';
import { armour, body, clad, frameAt } from '../plating.ts';
import { ROOMS, WORKS, listBays, listHangar, listSlot } from '../shipparts.ts';

const PI = Math.PI;
const rib = (top: number, half: number, up: number, low: number, belly: number, keel: number, groove = 20) => [
  [top, half * 0.56], [up, half], [16, half], [2, half - groove], [-24, half - groove], [-38, half + 6], [low, half + 6], [belly, keel],
];
const HULL: Frames = [
  [1080, rib(26, 8, 21, -122, -206, 5, 3)],
  [880, rib(52, 84, 40, -116, -212, 24, 9)],
  [560, rib(96, 168, 74, -88, -178, 84)],
  [-330, rib(122, 214, 92, -72, -152, 120, 24)],
  [-780, rib(128, 224, 96, -70, -146, 124, 24)],
  [-880, rib(104, 190, 76, -62, -118, 100, 20)],
];

/** The stem leans: its foot runs ahead of the deck. */
const rake = (posX: number, posY: number) => posX - Math.max(0, (posX - 560) / 520) * (posY + 40) * 0.95;

function listHull(kit: Kit) {
  clad(kit, HULL, { rake, ship: WORKS, cuts: [1072, 890, 690, 560, 260, 130, -180, -330, -560, -776, -876], plate: { lift: 11, gap: 4, bevel: 8 },
    faces: [
      () => 'plate', (count: number) => (count === 4 ? 'red' : count === 6 ? 'hull' : 'plate'), null, null, null,
      (count: number) => (count === 5 ? null : count === 4 ? 'red' : count % 2 ? 'plate' : 'hull'),
      (count: number) => (count === 3 || count === 5 ? null : 'hull')
    ] });
  // the raised deck over the after half, stepping down toward the bow
  clad(kit, [
    [330, [[128, 60], [104, 108], [90, 112]]], [210, [[168, 92], [150, 128], [100, 140]]],
    [-790, [[178, 100], [158, 150], [110, 170]]]
  ], { ship: WORKS, cuts: [326, 210, -40, -300, -784],
    plate: { lift: 8, gap: 4, bevel: 7 }, faces: [() => 'plate', (count: number) => (count === 2 ? null : 'hull')] });
  // the gallery between the belts: rooms, and posts that carry the upper belt
  for (const [x0, x1] of [[840, 580], [540, -320], [-340, -470]]) {
    const startFrame = frameAt(HULL, x0), endFrame = frameAt(HULL, x1);
    kit.mirror((side) => kit.body(
      body(([[x0, startFrame], [x1, endFrame]] as const).map(([posX, outline]) => [[posX, -2, side * (outline[3][1] + 3)], [posX, -21, side * (outline[3][1] + 3)], [posX, -21, side * (outline[3][1] - 20)], [posX, -2, side * (outline[3][1] - 20)]])),
      { m: 'dark', ship: ROOMS }
    ));
  }
  for (const posX of [690, 560, 260, 130, -180, -330]) { const outline = frameAt(HULL, posX)[1][1]; kit.mirror((side) => kit.body(slab(30, 60, 26, 7), { at: [posX, -10, side * (outline - 6)], m: 'steel' })); }
  // cheeks of thicker armour over the cutwater
  kit.mirror((side) => {
    const outline = frameAt(HULL, 960), localOutline = frameAt(HULL, 720), center = [840, -40, 0];
    const reflect = ([posX, posY, posZ]: readonly number[]) => [rake(posX, posY), posY, posZ];
    kit.body(armour(
      ...[[960, outline[1][0] - 6, side * (outline[1][1] + 8)], [720, localOutline[1][0] - 6, side * (localOutline[1][1] + 8)], [770, -96, side * (frameAt(HULL, 770)[6][1] + 10)], [1000, -118, side * (frameAt(HULL, 1000)[6][1] + 10)]].map(reflect) as [number[], number[], number[], number[]],
      center, { lift: 20, gap: 0, bevel: 12 }
    ), { m: 'plate' });
    kit.body(slab(420, 40, 18, 7), { at: [-560, 118, 196 * side], rot: [-0.9 * side, 0, 0], m: 'hull' });
  });
  // the keel the turrets hang from
  kit.body(slab(640, 26, 150, 8), { at: [230, -160, 0], m: 'dark', ship: WORKS });
}

/** The citadel: terraces that climb to the watch room, and the lamp between two buttresses. */
function listCitadel(kit: Kit, [centerX]: readonly number[]) {
  const tier = (x0: number, x1: number, y0: number, y1: number, posZ: number, material: string, ship?: number[], cut = 14) => kit.body(body([
    [[x0, y0, -posZ], [x0, y0, posZ], [x1, y0, posZ], [x1, y0, -posZ]], [
      [x0 - cut, y1, -posZ + cut], [x0 - cut, y1, posZ - cut], [x1 + cut * 0.5, y1, posZ - cut],
      [x1 + cut * 0.5, y1, -posZ + cut]
    ]]), { m: material, ship });
  tier(-300, -770, 172, 206, 92, 'dark', ROOMS, 6);
  tier(-290, -780, 202, 214, 100, 'plate');
  tier(-350, -720, 196, 262, 92, 'hull', undefined, 26);
  tier(-352, -724, 256, 268, 80, 'steel', undefined, 4);
  tier(-376, -640, 268, 326, 62, 'dark', ROOMS, 8);
  tier(-366, -650, 320, 334, 70, 'plate');
  tier(-420, -580, 334, 470, 44, 'plate', undefined, 16);
  tier(centerX + 58, centerX - 74, 470, 512, 46, 'dark', ROOMS, -10); // the watch room
  tier(centerX + 74, centerX - 86, 508, 522, 62, 'plate', undefined, 8);
  for (const side of [1, -1]) {
    // buttresses, from the terraces up past the lamp
    kit.body(body([[[-440, 196, side * 84], [-440, 196, side * 104], [-640, 196, side * 104], [-640, 196, side * 84]], [
      [centerX + 26, 470, side * 60], [centerX + 26, 470, side * 76], [centerX - 70, 470, side * 76],
      [centerX - 70, 470, side * 60]
    ],
      [[centerX + 14, 660, side * 52], [centerX + 14, 660, side * 62], [centerX - 34, 660, side * 62], [centerX - 34, 660, side * 52]]]), { m: 'hull' });
    kit.body(slab(20, 230, 6, 2), { at: [centerX + 22, 366, side * 86], rot: [-0.09 * side, 0, 0.13], m: 'red' });
  }
  kit.body(slab(70, 12, 126, 4), { at: [centerX - 8, 664, 0], m: 'plate' });
  kit.glow(box(10, 130, 12), { at: [-407, 402, 0], rot: [0, 0, 0.1], c: 'line', ship: [0, 0, 0, 1] });
  kit.strut('body', [-700, 262, 30], [-730, 470, 36], 5, { m: 'steel', taper: 0.4 });
  kit.strut('body', [-680, 262, -36], [-690, 410, -46], 4, { m: 'steel', taper: 0.4 });
}

function listEngines(kit: Kit) {
  kit.body(slab(60, 180, 300, 16), { at: [-866, -4, 0], m: 'dark', ship: WORKS });
  for (const posY of [44, -44]) for (const posZ of [-92, 0, 92]) listSlot(kit, [-900, posY, posZ], 56, 66, [0, 0, -PI / 2]);
  kit.mirror((side) => {
    listSlot(kit, [-420, -110, 180 * side], 190, 30, [-0.72 * side, 0, 0]);
    listSlot(kit, [420, -124, 146 * side], 150, 24, [-0.86 * side, 0, 0]);
  });
}

/** Lists the parts of the hull of a ship of this design. */
export function listShip(kit: Kit, { ports }: ShipDesign) {
  listHull(kit);
  listCitadel(kit, ports.lamp[0]);
  listBays(kit, ports.bays, [64, 120], 34);
  listHangar(kit, ports.hangar[0], [200, 74, 80]);
  listEngines(kit);
}

/** Its position lights: add([x, y, z], size, colour, blinks per second, phase). */
export function listLights(add: AddLight, { ports: { lamp: [[centerX]] } }: ShipDesign) {
  for (let index = 0; index < 5; index++) for (const side of [1, -1]) add([400 - index * 170, 46, 146 * side], 3.5, 'run');
  add([1160, -150, 0], 11, 'starboard', 0.8); add([-730, 474, 36], 8, 'port', 0.5);
  for (const side of [1, -1]) { add([-862, 70, 176 * side], 11, 'port', 0.8, 0.5); add([centerX - 8, 674, 62 * side], 8, 'port', 0.5, 0.5); }
}
