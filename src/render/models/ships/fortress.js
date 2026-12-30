// A fortress of a hull: a deep slab that ends in a tall cutwater, two belts of armour with a lit gallery between them, and a citadel that climbs
// over the stern to the lamp.
import { box, slab } from '../../../models/kit.js';
import { armour, body, clad, frameAt } from '../plating.js';
import { ROOMS, WORKS, listBays, listHangar, listSlot } from '../shipparts.js';

const PI = Math.PI;
const rib = (top, half, up, low, belly, keel, groove = 20) => [
  [top, half * 0.56], [up, half], [16, half], [2, half - groove], [-24, half - groove], [-38, half + 6], [low, half + 6], [belly, keel],
];
const HULL = [
  [1080, rib(26, 8, 21, -122, -206, 5, 3)],
  [880, rib(52, 84, 40, -116, -212, 24, 9)],
  [560, rib(96, 168, 74, -88, -178, 84)],
  [-330, rib(122, 214, 92, -72, -152, 120, 24)],
  [-780, rib(128, 224, 96, -70, -146, 124, 24)],
  [-880, rib(104, 190, 76, -62, -118, 100, 20)],
];

/** The stem leans: its foot runs ahead of the deck. */
const rake = (x, y) => x - Math.max(0, (x - 560) / 520) * (y + 40) * 0.95;

function listHull(k) {
  clad(k, HULL, { rake, ship: WORKS, cuts: [1072, 890, 690, 560, 260, 130, -180, -330, -560, -776, -876], plate: { lift: 11, gap: 4, bevel: 8 },
    faces: [() => 'plate', (n) => (n === 4 ? 'red' : n === 6 ? 'hull' : 'plate'), null, null, null, (n) => (n === 5 ? null : n === 4 ? 'red' : n % 2 ? 'plate' : 'hull'), (n) => (n === 3 || n === 5 ? null : 'hull')] });
  // the raised deck over the after half, stepping down toward the bow
  clad(k, [[330, [[128, 60], [104, 108], [90, 112]]], [210, [[168, 92], [150, 128], [100, 140]]], [-790, [[178, 100], [158, 150], [110, 170]]]], { ship: WORKS, cuts: [326, 210, -40, -300, -784],
    plate: { lift: 8, gap: 4, bevel: 7 }, faces: [() => 'plate', (n) => (n === 2 ? null : 'hull')] });
  // the gallery between the belts: rooms, and posts that carry the upper belt
  for (const [x0, x1] of [[840, 580], [540, -320], [-340, -470]]) {
    const a = frameAt(HULL, x0), b = frameAt(HULL, x1);
    k.mirror((s) => k.body(body([[x0, a], [x1, b]].map(([x, o]) => [[x, -2, s * (o[3][1] + 3)], [x, -21, s * (o[3][1] + 3)], [x, -21, s * (o[3][1] - 20)], [x, -2, s * (o[3][1] - 20)]])), { m: 'dark', ship: ROOMS }));
  }
  for (const x of [690, 560, 260, 130, -180, -330]) { const z = frameAt(HULL, x)[1][1]; k.mirror((s) => k.body(slab(30, 60, 26, 7), { at: [x, -10, s * (z - 6)], m: 'steel' })); }
  // cheeks of thicker armour over the cutwater
  k.mirror((s) => {
    const o = frameAt(HULL, 960), i = frameAt(HULL, 720), c = [840, -40, 0];
    const r = ([x, y, z]) => [rake(x, y), y, z];
    k.body(armour(...[[960, o[1][0] - 6, s * (o[1][1] + 8)], [720, i[1][0] - 6, s * (i[1][1] + 8)], [770, -96, s * (frameAt(HULL, 770)[6][1] + 10)], [1000, -118, s * (frameAt(HULL, 1000)[6][1] + 10)]].map(r), c, { lift: 20, gap: 0, bevel: 12 }), { m: 'plate' });
    k.body(slab(420, 40, 18, 7), { at: [-560, 118, 196 * s], rot: [-0.9 * s, 0, 0], m: 'hull' });
  });
  // the keel the turrets hang from
  k.body(slab(640, 26, 150, 8), { at: [230, -160, 0], m: 'dark', ship: WORKS });
}

/** The citadel: terraces that climb to the watch room, and the lamp between two buttresses. */
function listCitadel(k, [X]) {
  const tier = (x0, x1, y0, y1, z, m, ship, cut = 14) => k.body(body([
    [[x0, y0, -z], [x0, y0, z], [x1, y0, z], [x1, y0, -z]], [[x0 - cut, y1, -z + cut], [x0 - cut, y1, z - cut], [x1 + cut * 0.5, y1, z - cut], [x1 + cut * 0.5, y1, -z + cut]]]), { m, ship });
  tier(-300, -770, 172, 206, 92, 'dark', ROOMS, 6);
  tier(-290, -780, 202, 214, 100, 'plate');
  tier(-350, -720, 196, 262, 92, 'hull', undefined, 26);
  tier(-352, -724, 256, 268, 80, 'steel', undefined, 4);
  tier(-376, -640, 268, 326, 62, 'dark', ROOMS, 8);
  tier(-366, -650, 320, 334, 70, 'plate');
  tier(-420, -580, 334, 470, 44, 'plate', undefined, 16);
  tier(X + 58, X - 74, 470, 512, 46, 'dark', ROOMS, -10); // the watch room
  tier(X + 74, X - 86, 508, 522, 62, 'plate', undefined, 8);
  for (const s of [1, -1]) {
    // buttresses, from the terraces up past the lamp
    k.body(body([[[-440, 196, s * 84], [-440, 196, s * 104], [-640, 196, s * 104], [-640, 196, s * 84]], [[X + 26, 470, s * 60], [X + 26, 470, s * 76], [X - 70, 470, s * 76], [X - 70, 470, s * 60]],
      [[X + 14, 660, s * 52], [X + 14, 660, s * 62], [X - 34, 660, s * 62], [X - 34, 660, s * 52]]]), { m: 'hull' });
    k.body(slab(20, 230, 6, 2), { at: [X + 22, 366, s * 86], rot: [-0.09 * s, 0, 0.13], m: 'red' });
  }
  k.body(slab(70, 12, 126, 4), { at: [X - 8, 664, 0], m: 'plate' });
  k.glow(box(10, 130, 12), { at: [-407, 402, 0], rot: [0, 0, 0.1], c: 'line', ship: [0, 0, 0, 1] });
  k.strut('body', [-700, 262, 30], [-730, 470, 36], 5, { m: 'steel', taper: 0.4 });
  k.strut('body', [-680, 262, -36], [-690, 410, -46], 4, { m: 'steel', taper: 0.4 });
}

function listEngines(k) {
  k.body(slab(60, 180, 300, 16), { at: [-866, -4, 0], m: 'dark', ship: WORKS });
  for (const y of [44, -44]) for (const z of [-92, 0, 92]) listSlot(k, [-900, y, z], 56, 66, [0, 0, -PI / 2]);
  k.mirror((s) => {
    listSlot(k, [-420, -110, 180 * s], 190, 30, [-0.72 * s, 0, 0]);
    listSlot(k, [420, -124, 146 * s], 150, 24, [-0.86 * s, 0, 0]);
  });
}

/** Lists the parts of the hull of a ship of this design. */
export function listShip(k, { ports }) {
  listHull(k);
  listCitadel(k, ports.lamp[0]);
  listBays(k, ports.bays, [64, 120], 34);
  listHangar(k, ports.hangar[0], [200, 74, 80]);
  listEngines(k);
}

/** Its position lights: add([x, y, z], size, colour, blinks per second, phase). */
export function listLights(add, { ports: { lamp: [[X]] } }) {
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) add([400 - i * 170, 46, 146 * s], 3.5, 'run');
  add([1160, -150, 0], 11, 'starboard', 0.8); add([-730, 474, 36], 8, 'port', 0.5);
  for (const s of [1, -1]) { add([-862, 70, 176 * s], 11, 'port', 0.8, 0.5); add([X - 8, 674, 62 * s], 8, 'port', 0.5, 0.5); }
}
