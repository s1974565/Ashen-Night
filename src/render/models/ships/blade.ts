import type { Kit } from '../../../models/kit.ts';
import type { ShipDesign, AddLight } from '../ship.ts';
import type { Frames } from '../plating.ts';
// The hull of our own 등대: a long arrowhead with a knife edge, a second prow under it that holds the guns, and a raked mast at the stern with the
// lamp that gives the ship its name in its fork.
import { box, slab } from '../../../models/kit.ts';
import { armour, body, clad, frameAt } from '../plating.ts';
import { ROOMS, WORKS, listBays, listHangar, listSlot } from '../shipparts.ts';

const PI = Math.PI;
// Frames from bow to stern: [x, [top, edge above, edge below, belly]], each [y, z].
const BLADE: Frames = [
  [1060, [[10, 2], [3, 9], [-5, 9], [-16, 2]]],
  [820, [[36, 20], [11, 66], [-3, 66], [-32, 32]]],
  [640, [[46, 28], [15, 100], [1, 100], [-38, 54]]],
  [140, [[62, 40], [20, 158], [4, 158], [-46, 88]]],
  [-430, [[84, 60], [26, 250], [6, 250], [-62, 140]]],
  [-640, [[88, 62], [26, 236], [6, 236], [-62, 136]]],
  [-800, [[70, 50], [22, 170], [4, 170], [-44, 100]]],
];
const JAW: Frames = [
  [760, [[-34, 4], [-66, 14], [-92, 3]]],
  [440, [[-38, 40], [-84, 66], [-124, 36]]],
  [-60, [[-44, 74], [-92, 100], [-138, 58]]],
  [-520, [[-50, 80], [-92, 104], [-120, 62]]],
  [-660, [[-40, 60], [-76, 76], [-92, 40]]],
];

/** The hull: two bodies of dark machinery under plates of armour, with gaps where it shows. */
function listHull(kit: Kit) {
  const tone = (first: string, text: string) => (count: number) => (count % 3 === 1 ? text : first);
  clad(kit, BLADE, { ship: WORKS, cuts: [1050, 830, 520, 330, 120, -20, -210, -420, -640, -790], plate: { lift: 7, gap: 3, bevel: 7 },
    faces: [tone('plate', 'white'), null, (count: number) => (count === 4 ? null : count === 7 ? 'plate' : 'hull')] });
  clad(kit, JAW, { ship: WORKS, cuts: [745, 450, 240, -60, -180, -400, -520, -650], plate: { lift: 6, gap: 3, bevel: 6 },
    faces: [(count: number) => (count === 2 || count === 3 ? null : 'hull'), (count: number) => (count === 2 || count === 3 ? 'plate' : 'hull')] });
  // the lit deck along the knife edge
  for (const [x0, x1] of [[560, 130], [60, -200], [-230, -520]]) {
    const startFrame = frameAt(BLADE, x0), endFrame = frameAt(BLADE, x1), at = (posX: number, outline: readonly (readonly number[])[], posY: number, by: number) => [posX, posY, outline[1][1] + by];
    kit.mirror((side) => kit.body(
      body(([[x0, startFrame], [x1, endFrame]] as const).map(([posX, profile]) => [at(posX, profile, 19, 2), at(posX, profile, 6, 2), at(posX, profile, 6, -16), at(posX, profile, 19, -16)].map(([px, posY, posZ]) => [px, posY, posZ * side]))),
      { m: 'dark', ship: ROOMS }
    ));
  }
  // red flashes on the prow
  kit.mirror((side) => {
    const startFrame = frameAt(BLADE, 850), endFrame = frameAt(BLADE, 800);
    kit.body(armour(
      [850, startFrame[2][0], side * startFrame[2][1]], [800, endFrame[2][0], side * endFrame[2][1]],
      [770, endFrame[3][0] - 1, side * endFrame[3][1]], [820, startFrame[3][0], side * startFrame[3][1]],
      [820, 0, 0], { lift: 9, gap: 0, bevel: 3 }
    ), { m: 'red' });
  });
  // fins under the wing tips, swept back
  kit.mirror((side) => {
    const root = (posX: number, posZ: number) => [posX, -6, side * posZ], tip = (posX: number) => [posX, -96, side * 318];
    kit.body(body([[root(-400, 222), root(-400, 240), root(-700, 226), root(-700, 208)], [tip(-740), [-740, -93, side * 324], [-920, -93, side * 324], tip(-920)]]), { m: 'plate' });
    kit.body(body([
      [[-420, 60, side * 100], [-420, 60, side * 112], [-700, 60, side * 112], [-700, 60, side * 100]],
      [[-790, 196, side * 164], [-790, 196, side * 170], [-920, 196, side * 170], [-920, 196, side * 164]]
    ]), { m: 'hull' });
  });
  // low deck houses running into the mast
  kit.body(
    body([[-60, 30], [-560, 60], [-700, 46]].map(([posX, posZ], index) => [[posX, 74, -posZ], [posX, 74, posZ], [posX, [84, 128, 104][index], posZ * 0.55], [posX, [84, 128, 104][index], -posZ * 0.55]])),
    { m: 'dark', ship: ROOMS }
  );
  kit.body(slab(300, 10, 66, 4), { at: [-430, 126, 0], rot: [0, 0, -0.07], m: 'plate' });
}

/** The mast: two raked blades that part into a fork around the lamp, the watch room under it. */
function listMast(kit: Kit, [centerX, LANTERN]: readonly number[]) {
  const lean = (posY: number) => centerX - 74 + (posY - 110) * 0.18, top = LANTERN - 64;
  const blade = (side: number, y0: number, y1: number, material: string, by = 0) => {
    const cut = (posY: number) => {
      const along = (posY - 110) / (top - 110), posX = lean(posY), fore = 92 - 58 * along + by, aft = 96 - 62 * along + by, z0 = 7 + 5 * along, z1 = 30 - 12 * along + by;
      return [[posX + fore, posY, side * z0], [posX + fore * 0.4, posY, side * z1], [posX - aft * 0.6, posY, side * z1], [posX - aft, posY, side * z0]];
    };
    kit.body(body([cut(y1), cut(y0)]), { m: material });
  };
  for (const side of [1, -1]) {
    blade(side, 96, top, 'dark');
    for (const [angle, second, material] of [[150, 236, 'hull'], [244, 352, 'plate'], [360, 372, 'red'], [380, top - 8, 'white']] as const) blade(side, angle, second, material, 3);
  }
  kit.glow(box(16, top - 130, 6), { at: [lean((top + 130) / 2) + 26, (top + 130) / 2, 0], rot: [0, 0, -0.18], c: 'line', ship: [0, 0, 0, 1] });
  // the watch room, a wedge that looks forward, and the fork
  const posY = top - 4;
  kit.body(
    body([[[centerX + 66, posY - 8, 0.1], [centerX - 40, posY - 8, 34], [centerX - 70, posY - 8, 0.1], [centerX - 40, posY - 8, -34]], [[centerX + 78, posY + 14, 6], [centerX - 44, posY + 14, 42], [centerX - 84, posY + 14, 0.1], [centerX - 44, posY + 14, -42]]]),
    { m: 'dark', ship: ROOMS }
  );
  kit.body(slab(150, 7, 84, 3), { at: [centerX - 6, posY + 18, 0], m: 'plate' });
  for (const side of [1, -1]) kit.body(
    body([[[centerX - 30, posY + 16, side * 40], [centerX - 78, posY + 16, side * 40], [centerX - 78, posY + 16, side * 50], [centerX - 30, posY + 16, side * 50]], [[centerX - 62, posY + 190, side * 26], [centerX - 74, posY + 190, side * 26], [centerX - 74, posY + 190, side * 30], [centerX - 62, posY + 190, side * 30]]]),
    { m: 'hull' }
  );
}

function listEngines(kit: Kit) {
  // main engines: two tiers of long slots across the stern
  kit.body(slab(70, 96, 260, 14), { at: [-806, 20, 0], m: 'dark', ship: WORKS });
  for (const posZ of [-84, 0, 84]) listSlot(kit, [-846, 26, posZ], 34, 70, [0, 0, -PI / 2]);
  kit.mirror((side) => { // lift: slots in the belly of the wings and the prow
    listSlot(kit, [-330, -26, 188 * side], 170, 22, [-0.5 * side, 0, 0]);
    listSlot(kit, [560, -14, 82 * side], 120, 14, [-0.7 * side, 0, 0]);
  });
}

/** Lists the parts of the hull of a ship of this design. */
export function listShip(kit: Kit, { ports }: ShipDesign) {
  listHull(kit);
  listMast(kit, ports.lamp[0]);
  listBays(kit, ports.bays, [58, 84], 20);
  listHangar(kit, ports.hangar[0], [170, 62, 80]);
  listEngines(kit);
}

/** Its position lights: add([x, y, z], size, colour, blinks per second, phase). */
export function listLights(add: AddLight, { ports: { lamp: [[centerX, LANTERN]] } }: ShipDesign) {
  for (const posX of [860, 620, 340, 60, -220]) { const outline = frameAt(BLADE, posX); add([posX, outline[1][0] + 4, outline[1][1] + 3], 3.5, 'run'); }
  add([1062, 0, 0], 9, 'starboard', 0.8); add([-920, -92, 322], 10, 'port', 0.8, 0.5); add([-920, 197, 168], 8, 'port', 0.8, 0.2);
  add([centerX - 68, LANTERN + 128, 28], 7, 'port', 0.5, 0.5);
}
