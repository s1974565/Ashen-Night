// 등대, the watch ship over the battlefield: a long arrowhead of a hull with a knife edge, a second prow under it that holds the guns, and a
// raked mast at the stern with the lamp that gives the ship its name in its fork. Ship space as in config/ship.js; what moves or lights up is
// marked by `ship` (aShip, see render/sky/ship.js).
import { SHIP } from '../../config/index.js';
import { box, collect, slab } from './kit.js';
import { armour, body, clad, frameAt } from './plating.js';
import { ROOMS, WORKS, listBays, listHangar, listLamp, listRail, listSlot, listTurrets } from './shipparts.js';

const PI = Math.PI, { lamp: [[X, LANTERN]], bays: BAYS, hangar: [HANGAR] } = SHIP.ports;
// Frames from bow to stern: [x, [top, edge above, edge below, belly]], each [y, z].
const BLADE = [
  [1060, [[10, 2], [3, 9], [-5, 9], [-16, 2]]],
  [820, [[36, 20], [11, 66], [-3, 66], [-32, 32]]],
  [640, [[46, 28], [15, 100], [1, 100], [-38, 54]]],
  [140, [[62, 40], [20, 158], [4, 158], [-46, 88]]],
  [-430, [[84, 60], [26, 250], [6, 250], [-62, 140]]],
  [-640, [[88, 62], [26, 236], [6, 236], [-62, 136]]],
  [-800, [[70, 50], [22, 170], [4, 170], [-44, 100]]],
];
const JAW = [
  [760, [[-34, 4], [-66, 14], [-92, 3]]],
  [440, [[-38, 40], [-84, 66], [-124, 36]]],
  [-60, [[-44, 74], [-92, 100], [-138, 58]]],
  [-520, [[-50, 80], [-92, 104], [-120, 62]]],
  [-660, [[-40, 60], [-76, 76], [-92, 40]]],
];

/** The hull: two bodies of dark machinery under plates of armour, with gaps where it shows. */
function listHull(k) {
  const tone = (a, b) => (n) => (n % 3 === 1 ? b : a);
  clad(k, BLADE, { ship: WORKS, cuts: [1050, 830, 520, 330, 120, -20, -210, -420, -640, -790], plate: { lift: 7, gap: 3, bevel: 7 },
    faces: [tone('plate', 'white'), null, (n) => (n === 4 ? null : n === 7 ? 'plate' : 'hull')] });
  clad(k, JAW, { ship: WORKS, cuts: [745, 450, 240, -60, -180, -400, -520, -650], plate: { lift: 6, gap: 3, bevel: 6 },
    faces: [(n) => (n === 2 || n === 3 ? null : 'hull'), (n) => (n === 2 || n === 3 ? 'plate' : 'hull')] });
  // the lit deck along the knife edge
  for (const [x0, x1] of [[560, 130], [60, -200], [-230, -520]]) {
    const a = frameAt(BLADE, x0), b = frameAt(BLADE, x1), at = (x, o, y, by) => [x, y, o[1][1] + by];
    k.mirror((s) => k.body(body([[x0, a], [x1, b]].map(([x, o]) => [at(x, o, 19, 2), at(x, o, 6, 2), at(x, o, 6, -16), at(x, o, 19, -16)].map(([px, y, z]) => [px, y, z * s]))), { m: 'dark', ship: ROOMS }));
  }
  // red flashes on the prow
  k.mirror((s) => {
    const a = frameAt(BLADE, 850), b = frameAt(BLADE, 800);
    k.body(armour([850, a[2][0], s * a[2][1]], [800, b[2][0], s * b[2][1]], [770, b[3][0] - 1, s * b[3][1]], [820, a[3][0], s * a[3][1]], [820, 0, 0], { lift: 9, gap: 0, bevel: 3 }), { m: 'red' });
  });
  // fins under the wing tips, swept back
  k.mirror((s) => {
    const root = (x, z) => [x, -6, s * z], tip = (x) => [x, -96, s * 318];
    k.body(body([[root(-400, 222), root(-400, 240), root(-700, 226), root(-700, 208)], [tip(-740), [-740, -93, s * 324], [-920, -93, s * 324], tip(-920)]]), { m: 'plate' });
    k.body(body([[[-420, 60, s * 100], [-420, 60, s * 112], [-700, 60, s * 112], [-700, 60, s * 100]], [[-790, 196, s * 164], [-790, 196, s * 170], [-920, 196, s * 170], [-920, 196, s * 164]]]), { m: 'hull' });
  });
  // low deck houses running into the mast
  k.body(body([[-60, 30], [-560, 60], [-700, 46]].map(([x, z], i) => [[x, 74, -z], [x, 74, z], [x, [84, 128, 104][i], z * 0.55], [x, [84, 128, 104][i], -z * 0.55]])), { m: 'dark', ship: ROOMS });
  k.body(slab(300, 10, 66, 4), { at: [-430, 126, 0], rot: [0, 0, -0.07], m: 'plate' });
}

/** The mast: two raked blades that part into a fork around the lamp, the watch room under it. */
function listMast(k) {
  const lean = (y) => X - 74 + (y - 110) * 0.18, top = LANTERN - 64;
  const blade = (s, y0, y1, m, by = 0) => {
    const cut = (y) => {
      const u = (y - 110) / (top - 110), x = lean(y), fore = 92 - 58 * u + by, aft = 96 - 62 * u + by, z0 = 7 + 5 * u, z1 = 30 - 12 * u + by;
      return [[x + fore, y, s * z0], [x + fore * 0.4, y, s * z1], [x - aft * 0.6, y, s * z1], [x - aft, y, s * z0]];
    };
    k.body(body([cut(y1), cut(y0)]), { m });
  };
  for (const s of [1, -1]) {
    blade(s, 96, top, 'dark');
    for (const [a, b, m] of [[150, 236, 'hull'], [244, 352, 'plate'], [360, 372, 'red'], [380, top - 8, 'white']]) blade(s, a, b, m, 3);
  }
  k.glow(box(16, top - 130, 6), { at: [lean((top + 130) / 2) + 26, (top + 130) / 2, 0], rot: [0, 0, -0.18], c: 'line', ship: [0, 0, 0, 1] });
  // the watch room, a wedge that looks forward, and the fork
  const y = top - 4;
  k.body(body([[[X + 66, y - 8, 0.1], [X - 40, y - 8, 34], [X - 70, y - 8, 0.1], [X - 40, y - 8, -34]], [[X + 78, y + 14, 6], [X - 44, y + 14, 42], [X - 84, y + 14, 0.1], [X - 44, y + 14, -42]]]), { m: 'dark', ship: ROOMS });
  k.body(slab(150, 7, 84, 3), { at: [X - 6, y + 18, 0], m: 'plate' });
  for (const s of [1, -1]) k.body(body([[[X - 30, y + 16, s * 40], [X - 78, y + 16, s * 40], [X - 78, y + 16, s * 50], [X - 30, y + 16, s * 50]], [[X - 62, y + 190, s * 26], [X - 74, y + 190, s * 26], [X - 74, y + 190, s * 30], [X - 62, y + 190, s * 30]]]), { m: 'hull' });
}

function listEngines(k) {
  // main engines: two tiers of long slots across the stern
  k.body(slab(70, 96, 260, 14), { at: [-806, 20, 0], m: 'dark', ship: WORKS });
  for (const z of [-84, 0, 84]) listSlot(k, [-846, 26, z], 34, 70, [0, 0, -PI / 2]);
  k.mirror((s) => { // lift: slots in the belly of the wings and the prow
    listSlot(k, [-330, -26, 188 * s], 170, 22, [-0.5 * s, 0, 0]);
    listSlot(k, [560, -14, 82 * s], 120, 14, [-0.7 * s, 0, 0]);
  });
}

const PARTS = [listHull, listMast, listLamp, listTurrets, listRail, (k) => listBays(k, [58, 84], 20), (k) => listHangar(k, 170, 62, 80), listEngines];

/** Its position lights, [x, y, z, size, colour (SHIP.look.beacons), blinks per second, phase]. */
export function shipLights() {
  const lights = [], add = (at, size, color, rate = 0, late = 0) => lights.push([...at, size, color, rate, late]);
  for (const x of [860, 620, 340, 60, -220]) { const o = frameAt(BLADE, x); add([x, o[1][0] + 4, o[1][1] + 3], 3.5, 'run'); }
  add([1062, 0, 0], 9, 'starboard', 0.8); add([-920, -92, 322], 10, 'port', 0.8, 0.5); add([-920, 197, 168], 8, 'port', 0.8, 0.2);
  add([X - 68, LANTERN + 128, 28], 7, 'port', 0.5, 0.5);
  for (const [bx, by, bz] of BAYS) add([bx, by + 6, bz], 12, 'bay');
  add([HANGAR[0], HANGAR[1] + 10, HANGAR[2] - 30], 20, 'bay');
  return lights;
}

/** Step generator: { body, glow } geometries of the ship, with aShip for what moves (render/sky/ship.js). */
export function* buildShipModel() {
  const model = yield* collect({ ...SHIP.look.palette, gain: SHIP.look.gain }, 1, (k) => { for (const list of PARTS) list(k); }).build();
  for (const geometry of [model.body, model.glow]) {
    geometry.setAttribute('aShip', geometry.attributes.aLeg);
    for (const name of ['aLeg', 'aPivot', 'aMat']) geometry.deleteAttribute(name); // joints and surfaces of units
  }
  return model;
}

