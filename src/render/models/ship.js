// 등대, the watch ship over the battlefield: a long keel hung under a ring, with a banded lighthouse tower through its middle, guns
// and drop bays on the belly and a hangar at the stern. Ship space as in config/ship.js; the ports there are the ends of the barrels.
import { SHIP } from '../../config/index.js';
import { around, ball, box, collect, cyl, dome, ring } from './kit.js';

const PI = Math.PI;
const BOW = [0, 0, -PI / 2], FLAT = [PI / 2, 0, 0]; // cylinders with their top toward the bow; rings lying level
const { ports: PORTS, look: { palette, gain } } = SHIP;

const TOWER = { x: PORTS.lamp[0][0], foot: 30, top: 600, r: [60, 27] };
const RING = { y: 245, r: 372, tube: 25, rooms: 12, spokes: 6 };
const LANTERN = PORTS.lamp[0][1];

const towerRadius = (y) => TOWER.r[0] + ((y - TOWER.foot) / (TOWER.top - TOWER.foot)) * (TOWER.r[1] - TOWER.r[0]);

/** Spine of the ship from stern to bow, with frames, tanks on the far flank, a sensor mast and antennas. */
function listKeel(k) {
  k.body(cyl(46, 46, 940, 8), { at: [30, 0, 0], rot: BOW, scale: [1, 1, 1.15] });
  k.body(cyl(13, 46, 300, 8), { at: [650, 0, 0], rot: BOW, scale: [1, 1, 1.15] });
  k.body(cyl(46, 30, 180, 8), { at: [-530, 0, 0], rot: BOW, scale: [1, 1, 1.15], m: 'dark' });
  k.body(box(1080, 26, 34), { at: [20, 50, 0], m: 'plate' });
  k.body(box(620, 16, 66), { at: [190, 62, 0], m: 'dark' });
  for (let x = -420; x <= 500; x += 92) k.body(cyl(53, 53, 12, 8), { at: [x, 0, 0], rot: BOW, scale: [1, 1, 1.15], m: 'plate' });
  for (let i = 0; i < 5; i++) k.body(cyl(27, 27, 96, 8), { at: [-60 + i * 108, 26, -72], rot: BOW, m: i % 2 ? 'white' : 'steel' });
  k.strut('body', [775, 0, 0], [1010, -14, 0], 7, { m: 'steel', taper: 0.3 });
  k.strut('body', [690, 4, 0], [842, 152, 0], 5, { m: 'steel', taper: 0.4 });
  k.strut('body', [640, -20, 0], [604, -262, 0], 8, { m: 'steel', taper: 0.5 });
  k.body(cyl(30, 12, 22, 8), { at: [604, -266, 0], m: 'white' }); // the sensor dish looking down
  for (let i = 0; i < 3; i++) k.body(box(118, 172, 6), { at: [-430 - i * 74, 128, -10 + i * 10], rot: [0.1, 0, -0.42], m: 'dark' }); // radiators
}

/** The lighthouse: a white tower with two red bands, a gallery and the glazed lantern. */
function listTower(k) {
  const { x, foot, top } = TOWER, bands = 6, h = (top - foot) / bands;
  for (let i = 0; i < bands; i++) {
    const y = foot + i * h;
    k.body(cyl(towerRadius(y + h), towerRadius(y), h, 12), { at: [x, y + h / 2, 0], m: i === 2 || i === 4 ? 'red' : 'white' });
  }
  k.body(cyl(86, 104, 40, 10), { at: [x, 60, 0], m: 'plate' });
  k.body(cyl(56, 34, 18, 12), { at: [x, top + 6, 0], m: 'dark' });
  k.body(cyl(58, 58, 5, 12), { at: [x, top + 34, 0], m: 'steel' });
  k.glow(cyl(26, 26, 66, 12), { at: [x, LANTERN, 0], c: 'lamp' });
  around(6, (a) => k.body(box(5, 74, 5), { at: [x + Math.cos(a) * 34, LANTERN, Math.sin(a) * 34], m: 'dark' }));
  k.body(dome(46, 12, 3), { at: [x, LANTERN + 36, 0], scale: [1, 0.8, 1], m: 'red' });
  k.strut('body', [x, LANTERN + 66, 0], [x, LANTERN + 150, 0], 4, { m: 'steel', taper: 0.4 });
}

/** The ring around the tower: a level tube with rooms on it, spokes inward and stays down to the keel. */
function listRing(k) {
  const { y, r, tube, rooms, spokes } = RING, { x } = TOWER;
  k.body(ring(r, tube, 48), { at: [x, y, 0], rot: FLAT, scale: [1, 1, 0.8] });
  k.glow(ring(r + tube * 0.97, 3, 48), { at: [x, y, 0], rot: FLAT });
  around(rooms, (a, i) => {
    const at = (d, dy) => [x + Math.cos(a) * d, y + dy, Math.sin(a) * d], rot = [0, -a, 0];
    k.body(box(i % 3 ? 58 : 82, i % 3 ? 44 : 60, 96), { at: at(r, 4), rot, m: i % 3 ? 'plate' : 'white' });
    k.glow(box(3, 9, 62), { at: at(r + (i % 3 ? 30 : 42), 10), rot });
    if (i % 3 === 0) k.body(cyl(13, 20, 60, 6), { at: at(r, -52), m: 'dark' });
  });
  around(spokes, (a) => {
    const c = Math.cos(a), s = Math.sin(a), hub = towerRadius(y);
    k.strut('body', [x + c * hub, y, s * hub], [x + c * r, y, s * r], 11, { m: 'steel', taper: 0.8 });
  }, PI / 6);
  for (const [ax, az, kx] of [[0.93, 0.37, 480], [0.93, -0.37, 480], [-0.93, 0.37, -480], [-0.93, -0.37, -480]]) {
    k.strut('body', [x + ax * r, y - 14, az * r], [kx, 44, 0], 5, { m: 'steel', taper: 1 });
  }
}

/** A gun whose muzzle is the port, its breech `length` back and up into the hull. */
function listGun(k, [x, y, z], length, w) {
  const breech = [x, y + length * 0.62, z - length * 0.78];
  k.strut('body', breech, [x, y, z], w, { m: 'steel', taper: 0.8, seg: 6 });
  k.strut('body', breech, [x, y + length * 0.34, z - length * 0.43], w * 1.8, { m: 'dark', taper: 0.85, seg: 6 });
  k.body(ball(w * 3.2, 0), { at: breech, m: 'plate' });
}

/** Belly: the deck of eight guns, the long rail cannon, the drop bays and the hangar. */
function listBelly(k) {
  const { guns, rail, bays, hangar: [[hx, hy, hz]] } = PORTS;
  const middle = (guns[0][0] + guns.at(-1)[0]) / 2, long = guns.at(-1)[0] - guns[0][0] + 90;
  k.body(box(long, 44, 84), { at: [middle, -52, 12], m: 'dark' });
  k.body(box(long - 40, 10, 96), { at: [middle, -30, 12], m: 'plate' });
  for (const gun of guns) listGun(k, gun, 92, 9);
  listGun(k, rail[0], 280, 17);
  k.body(box(150, 60, 92), { at: [rail[0][0], -52, 10], m: 'plate' });
  for (const [x, y] of bays) {
    k.body(cyl(38, 32, 104, 6), { at: [x, y + 56, 6], m: 'plate' });
    k.body(cyl(41, 41, 14, 6), { at: [x, y + 22, 6], m: 'red' });
    k.glow(cyl(27, 27, 4, 6), { at: [x, y + 2, 6], c: 'bay' });
  }
  k.body(box(250, 104, 150), { at: [hx, hy, 8] });
  k.body(box(270, 18, 176), { at: [hx, hy + 60, 8], m: 'plate' });
  k.body(box(230, 14, 60), { at: [hx, hy - 54, 96], m: 'steel' }); // the launch lip
  k.glow(box(190, 62, 4), { at: [hx, hy, hz - 12], c: 'bay' });
}

/** Four lift engines on outriggers, blowing down. */
function listLift(k) {
  for (const x of [470, -470]) {
    k.mirror((s) => {
      k.strut('body', [x, 14, 40 * s], [x, 20, 168 * s], 15, { m: 'steel', taper: 1 });
      k.body(cyl(38, 46, 118, 10), { at: [x, 8, 190 * s], m: 'plate' });
      k.body(cyl(48, 40, 26, 10), { at: [x, 74, 190 * s], m: 'dark' });
      k.glow(cyl(33, 33, 4, 10), { at: [x, -52, 190 * s], c: 'drive' });
    });
  }
}

/** Step generator: { body, glow } geometries of the ship. */
export function* buildShipModel() {
  const model = yield* collect({ ...palette, gain }, 1, (k) => {
    for (const list of [listKeel, listTower, listRing, listBelly, listLift]) list(k);
  }).build();
  // joints and surfaces of units
  for (const geometry of [model.body, model.glow]) for (const name of ['aLeg', 'aPivot', 'aMat']) geometry.deleteAttribute(name);
  return model;
}

/** Where its position lights hang: [x, y, z, size, colour name, blinks per second (0: steady), share of a blink it is late]. */
export function shipLights() {
  const lights = [], { x } = TOWER, { y, r } = RING;
  const add = (at, size, color, rate = 0, late = 0) => lights.push([...at, size, color, rate, late]);
  for (let i = 0; i <= 12; i++) add([-560 + i * 110, 72, 20], 9, 'run');
  around(16, (a, i) => add([x + Math.cos(a) * (r + 30), y, Math.sin(a) * (r + 30)], 10, 'run', 0.35, (i % 8) / 8));
  for (let i = 0; i < 4; i++) add([x, 130 + i * 120, 62], 8, 'run');
  add([1010, -14, 0], 17, 'starboard', 0.8);
  add([-770, 30, 0], 17, 'port', 0.8, 0.5);
  add([604, -284, 0], 14, 'port', 0.5);
  add([x, LANTERN + 152, 0], 13, 'port', 0.5, 0.5);
  for (const bx of [470, -470]) for (const s of [1, -1]) add([bx, -60, 190 * s], 34, 'drive');
  for (const [bx, by, bz] of PORTS.bays) add([bx, by - 4, bz], 26, 'bay');
  add(PORTS.hangar[0], 44, 'bay');
  return lights;
}
