// The bearer of a lantern: two slim hulls joined at the stern, open between their prows but for the beam that carries the guns, and a great hook
// that sweeps from the stern up over the ship and holds the lamp under its tip.
import { box, slab } from '../../../models/kit.js';
import { armour, body, clad } from '../plating.js';
import { ROOMS, WORKS, listBays, listHangar, listSlot } from '../shipparts.js';

const PI = Math.PI, SIDE = 176;
const PRONG = [
  [1040, [[12, 3], [4, 9], [-8, 9], [-26, 3]]],
  [720, [[44, 20], [18, 42], [-4, 42], [-46, 24]]],
  [160, [[62, 32], [30, 60], [0, 60], [-62, 40]]],
  [-520, [[74, 40], [36, 66], [0, 66], [-70, 44]]],
  [-820, [[52, 30], [24, 50], [-4, 50], [-46, 32]]],
];
const BRIDGE = [
  [60, [[30, 60], [6, 130], [-30, 130], [-60, 90]]],
  [-140, [[54, 80], [12, 160], [-40, 160], [-92, 100]]],
  [-620, [[84, 84], [14, 166], [-40, 166], [-98, 104]]],
  [-760, [[60, 70], [10, 140], [-30, 140], [-70, 86]]],
];
const BEAM = [
  [700, [[-6, 5], [-24, 12], [-58, 6]]],
  [560, [[4, 18], [-26, 32], [-78, 20]]],
  [10, [[14, 26], [-26, 42], [-82, 28]]],
];

function listHull(k) {
  for (const s of [1, -1]) {
    clad(k, PRONG, { off: SIDE * s, ship: WORKS, cuts: [1030, 780, 560, 330, 100, -60, -340, -560, -812], plate: { lift: 6, gap: 3, bevel: 6 },
      faces: [(n) => (n % 3 === 1 ? 'white' : 'plate'), null, (n) => (n === 5 ? null : n === 1 ? 'red' : n % 2 ? 'plate' : 'hull')] });
    for (const [x, w, out] of [[640, 200, 44], [210, 300, 62], [-200, 360, 62]]) for (const o of [out, -out]) k.body(slab(w, 15, 10, 2), { at: [x, 12, SIDE * s + o], m: 'dark', ship: ROOMS });
  }
  clad(k, BRIDGE, { ship: WORKS, cuts: [54, -140, -400, -620, -755], plate: { lift: 7, gap: 3, bevel: 7 },
    faces: [() => 'plate', null, (n) => (n === 1 ? null : 'hull')] });
  // spars that hold the prows apart
  for (const x of [330, 600]) k.body(body([[[x + 34, 8, -SIDE], [x + 34, -14, -SIDE], [x - 34, -14, -SIDE], [x - 34, 8, -SIDE]], [[x + 6, 8, 0], [x + 6, -10, 0], [x - 40, -10, 0], [x - 40, 8, 0]], [[x + 34, 8, SIDE], [x + 34, -14, SIDE], [x - 34, -14, SIDE], [x - 34, 8, SIDE]]]), { m: 'hull' });
  // the beam that carries the guns, from the bridge to ahead of the second spar
  clad(k, BEAM, { ship: WORKS, cuts: [690, 520, 330, 170, 20], plate: { lift: 5, gap: 3, bevel: 5 }, faces: [() => 'plate', (n) => (n === 1 ? 'red' : 'hull')] });
  // deck house
  k.body(body([[[-60, 54, -50], [-60, 54, 50], [-560, 84, 64], [-560, 84, -64]], [[-120, 100, -34], [-120, 100, 34], [-540, 138, 46], [-540, 138, -46]]]), { m: 'dark', ship: ROOMS });
}

/** The hook: two parallel ribs from the stern, up and over the ship, with the feed of the lamp between them. */
function listHook(k, [X, LANTERN]) {
  const cx = -190, cy = 300, n = 5, a0 = -2.35, a1 = -5.35; // from low at the stern, back and up, over, down to the lamp
  const spine = (t) => {
    const a = a0 + (a1 - a0) * t, r = 372 - 60 * t;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, w: 104 * (1 - t) ** 0.8 + 16, a };
  };
  const cut = (t, s, by) => {
    const { x, y, w, a } = spine(t), c = Math.cos(a), d = Math.sin(a), z0 = 9, z1 = 24 + 26 * (1 - t) + by, o = w / 2 + by, i = -w / 2 - by * 0.4;
    return [[x + c * o, y + d * o, s * z0], [x + c * o * 0.7, y + d * o * 0.7, s * z1], [x + c * i, y + d * i, s * z1 * 0.8], [x + c * i, y + d * i, s * z0]];
  };
  for (const s of [1, -1]) for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, gap = 0.008;
    k.body(body([cut(t0, s, 0), cut(t1, s, 0)]), { m: 'dark' });
    k.body(body([cut(t0 + gap, s, 5), cut(t1 - gap, s, 5)]), { m: i === 0 ? 'hull' : i === 4 ? 'white' : 'plate' });
  }
  for (let i = 0; i < 26; i++) {
    const { x, y, a, w } = spine((i + 0.5) / 26);
    k.glow(box(w * 0.3, 34, 7), { at: [x - Math.cos(a) * w * 0.2, y - Math.sin(a) * w * 0.2, 0], rot: [0, 0, a], c: 'line', ship: [0, 0, 0, 1] });
  }
  // the lamp hangs from the tip, over a watch room on a stalk of its own
  const tip = spine(1);
  k.strut('body', [tip.x, tip.y + 6, 0], [X, LANTERN + 40, 0], 9, { m: 'steel', taper: 0.7 });
  k.body(slab(64, 12, 64, 4), { at: [X, LANTERN + 46, 0], m: 'plate' });
}

function listWatch(k) {
  // the watch room on the root of the hook, looking out ahead
  k.body(body([[[-330, 138, -46], [-330, 138, 46], [-500, 138, 46], [-500, 138, -46]], [[-286, 176, -60], [-286, 176, 60], [-500, 176, 60], [-500, 176, -60]]]), { m: 'dark', ship: ROOMS });
  k.body(slab(236, 10, 134, 4), { at: [-392, 182, 0], m: 'plate' });
}

function listEngines(k) {
  k.body(slab(60, 80, 190, 14), { at: [-764, 0, 0], m: 'dark', ship: WORKS });
  listSlot(k, [-800, 4, 0], 46, 150, [0, 0, -PI / 2]);
  k.mirror((s) => {
    listSlot(k, [-840, -4, SIDE * s], 54, 56, [0, 0, -PI / 2]);
    listSlot(k, [-430, -66, (SIDE + 26) * s], 190, 22, [-0.75 * s, 0, 0]);
    listSlot(k, [800, -26, (SIDE + 20) * s], 120, 13, [-0.8 * s, 0, 0]);
    k.body(armour([-560, 60, s * 216], [-800, 44, s * 210], [-900, 150, s * 262], [-740, 170, s * 266], [-700, 100, 0], { lift: 9, gap: 0, bevel: 3 }), { m: 'hull' });
    k.body(armour([-560, 60, s * 214], [-800, 44, s * 208], [-900, 150, s * 260], [-740, 170, s * 264], [-700, 100, s * 900], { lift: 3, gap: 0, bevel: 3 }), { m: 'hull' });
  });
}

/** Lists the parts of the hull of a ship of this design. */
export function listShip(k, { ports }) {
  listHull(k);
  listHook(k, ports.lamp[0]);
  listWatch(k);
  listBays(k, ports.bays, [60, 96], 22);
  listHangar(k, ports.hangar[0], [170, 60, 60]);
  listEngines(k);
}

/** Its position lights: add([x, y, z], size, colour, blinks per second, phase). */
export function listLights(add) {
  for (const x of [860, 480, 60, -340]) for (const s of [1, -1]) add([x, 24, (SIDE + 58) * s], 3.5, 'run');
  for (const s of [1, -1]) { add([1042, -6, SIDE * s], 9, 'starboard', 0.8, s > 0 ? 0 : 0.5); add([-890, 152, 262 * s], 10, 'port', 0.8, 0.5); }
  add([-190, 648, 0], 8, 'port', 0.5);
}
