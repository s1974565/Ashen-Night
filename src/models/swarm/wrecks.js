// What people left on a road, for the heaps the swarm has made of it (heaps.js): cars, a bus, a lorry, slabs and poles, true to the size of those that stand
// about in the scenery (props/vehicles.js). Each is a piece of its own that a wreck sheds whole. Units: those of the simulation (10 cm), length along X.
import * as THREE from 'three';
import { box, cyl, plate, slab } from '../kit.js';

const PI = Math.PI, ONE = [1, 1, 1];
/** Lies across, along Z: what a wheel and an axle stand like. */
const ACROSS = [PI / 2, 0, 0];

/**
 * A piece that lies at `at`, turned by `rot`, `size` model units to one of its own: add(make, {at, rot, m, color, scale, glow}) places a part in its frame. All of its parts
 * share one pivot, `mid` (its middle).
 */
export function piece(k, size, at, rot, mid = [0, 8, 0]) {
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), v = new THREE.Vector3(), own = new THREE.Euler();
  const place = ([x, y, z]) => v.set(x, y, z).applyQuaternion(turn).add({ x: at[0], y: at[1], z: at[2] }).multiplyScalar(size).toArray();
  const pivot = place(mid);
  return (make, { at: to = [0, 0, 0], rot: r = [0, 0, 0], scale = ONE, glow, ...o } = {}) => k[glow ? 'glow' : 'body'](make, {
    ...o, at: place(to), quat: turn.clone().multiply(new THREE.Quaternion().setFromEuler(own.set(...r))), scale: scale.map((s) => s * size), pivot,
  });
}

/** Wheels with their rims at the axles xs, `half` the track; seen from below the axles show. flat: how many are gone. */
function wheels(add, xs, half, r, w, gone = 0) {
  xs.forEach((x, i) => {
    add(cyl(0.9, 0.9, half * 2, 5), { at: [x, r, 0], rot: ACROSS, m: 'girder' });
    for (const s of [-1, 1]) {
      if ((i * 2 + (s > 0 ? 1 : 0)) < gone) continue;
      add(cyl(r, r, w, 9), { at: [x, r, s * half], rot: ACROSS, m: 'rubber' });
      add(cyl(r * 0.55, r * 0.5, 0.6, 7), { at: [x, r, s * (half + w / 2)], rot: ACROSS, m: 'steel' });
    }
  });
}

const CAR = {
  sedan: { body: [[-22, 3], [-22.4, 6], [-21.6, 9.1], [-13.6, 9.9], [9.6, 9.8], [21.3, 8.3], [22.4, 5.7], [22, 3]], glass: [[-14, 9.6], [-8.6, 15], [2, 15.2], [10, 9.6]] },
  estate: { body: [[-22, 3], [-22.4, 6], [-22, 9.8], [9.6, 9.8], [21.3, 8.3], [22.4, 5.7], [22, 3]], glass: [[-21.6, 9.6], [-19, 15.4], [2, 15.6], [10, 9.6]] },
};

/** A car: the side of its body under a dark greenhouse, roof on pillars, lamps, and the floor that shows when it lies on its back. */
export function car(add, color, { kind = 'sedan', gone = 1, m = 'paint' } = {}) {
  const { body, glass } = CAR[kind], T = 21, [rear, back, front, nose] = glass, coat = { m, color };
  add(plate(body, T, 1.4), coat);
  add(plate(glass, T - 3, 0.8), { m: 'glass' });
  add(box(front[0] - back[0] + 1.5, 1, T - 3.6), { at: [(front[0] + back[0]) / 2, back[1], 0], ...coat });
  for (const s of [-1, 1]) {
    const z = s * (T / 2 - 1.7);
    for (const [a, b] of [[rear, back], [nose, front], [[-3.4, 9.6], [-3.4, 15]]]) {
      add(box(1.2, Math.hypot(b[0] - a[0], b[1] - a[1]), 1), { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z], rot: [0, 0, Math.atan2(a[0] - b[0], b[1] - a[1])], ...coat });
    }
    add(box(0.8, 2.2, 4), { at: [22, 6.8, s * 7], m: 'steel' });
    add(box(0.8, 2.2, 3.6), { at: [-22.2, 7, s * 7.4], color: '#5a1610', m: 'paint' });
    add(box(15, 5, 0.5), { at: [s * 13 - 0.5, 4.4, s * (T / 2 - 0.1)], m: 'rust' }); // where it was hit
  }
  add(box(34, 1.6, T - 5), { at: [0, 2.6, 0], m: 'rust' });
  add(cyl(1, 1, 26, 5), { at: [-6, 1.7, 3], rot: [0, 0, PI / 2], m: 'girder' });
  wheels(add, [13, -12.5], T / 2 - 1.4, 4, 3.4, gone);
}

/** The town's bus: a row of windows between pillars, some of them blind, wheels, a door, hatches on the roof and a wide windscreen. */
export function bus(add, color) {
  const L = 108, T = 27, coat = { m: 'paint', color }, pale = { m: 'paint', color: '#7d7a70' };
  add(slab(L, 13.4, T, 1), { at: [0, 10.4, 0], ...coat });
  add(box(L - 2.4, 10, T - 2.2), { at: [0, 22, 0], m: 'glass' });
  add(slab(L, 5, T, 1.4), { at: [0, 29.2, 0], ...pale });
  add(box(L - 12, 3.4, T - 8), { at: [0, 3.2, 0], m: 'girder' });
  for (const s of [-1, 1]) {
    const z = s * (T / 2 - 0.6);
    for (let i = 0; i <= 8; i++) add(box(i % 8 ? 2 : 4.4, 10.4, 1.4), { at: [-L / 2 + 2.2 + i * 12.95, 22, z], ...coat });
    add(box(11, 10, 0.8), { at: [-L / 2 + 2 + 12.95 * (s > 0 ? 3.5 : 5.5), 22, z], m: 'rust' }); // boarded up
    add(box(L - 3, 1.6, 0.5), { at: [0, 14.6, s * (T / 2 + 0.05)], ...pale });
    add(box(10, 20, 0.7), { at: [s * 40 + 1, 14.4, s * (T / 2)], m: 'glass' }); // the doors
    add(box(0.9, 20, 1), { at: [s * 40 + 1, 14.4, s * (T / 2)], ...coat });
    for (const x of [-32, 33]) add(cyl(7.4, 7.4, 1, 9), { at: [x, 6, s * (T / 2 - 0.2)], rot: ACROSS, m: 'rubber' }); // arches
    add(box(1, 3, 4.4), { at: [L / 2, 8, s * 9], m: 'steel' });
    add(box(1, 4, 3), { at: [-L / 2, 9, s * 10.6], color: '#5a1610', m: 'paint' });
    add(box(1.4, 10, 1.6), { at: [L / 2 - 0.6, 22, s * (T / 2 - 0.9)], ...coat });
  }
  add(box(0.8, 3.4, 18), { at: [L / 2 + 0.2, 29, 0], m: 'rubber' }); // where it went
  for (const x of [-34, 2, 30]) add(box(13, 2, 13), { at: [x, 32.2, 0], m: x === 2 ? 'steel' : 'rust' });
  wheels(add, [33, -32], T / 2 - 1.6, 5.6, 4);
}

/** A lorry with a box: cab, rails, ribbed walls, three axles. */
export function lorry(add, color, load = '#6b5a48') {
  const T = 26, coat = { m: 'paint', color }, side = { m: 'rust', color: load };
  add(slab(17, 21, T - 1, 1.4), { at: [31, 15.5, 0], ...coat });
  add(box(15.6, 7.6, T - 0.2), { at: [32, 20, 0], m: 'glass' });
  for (const s of [-1, 1]) {
    add(box(78, 3.4, 2.4), { at: [-1, 6.6, s * 6], m: 'girder' });
    for (const x of [24.4, 38.6]) add(box(2, 9, 1.4), { at: [x, 20, s * (T / 2 - 0.4)], ...coat });
    for (let i = 0; i < 9; i++) add(box(2, 24, 1.2), { at: [-37 + i * 7, 22, s * (T / 2 + 0.2)], ...side });
    add(box(0.8, 3, 4), { at: [40, 9, s * 8.6], m: 'steel' });
  }
  add(box(1.6, 5, T), { at: [40, 6.4, 0], m: 'girder' });
  add(box(60, 26, T), { at: [-10, 22, 0], ...side });
  add(box(1, 24, 1.2), { at: [-40.2, 22, 0], m: 'girder' });
  wheels(add, [28, -15, -28], T / 2 - 2, 5.4, 4.4);
}

/** A slab of road or wall, w along Z, h high, with the steel that held it. */
export function concrete(add, w, h, d = 5) {
  add(slab(d, h, w, 1), { m: 'rock' });
  for (const z of [-0.3, 0.02, 0.36]) add(cyl(0.5, 0.5, 13, 4), { at: [z * 4, h / 2 + 4, z * w], rot: [z * 0.7, 0, 0.3 - z], m: 'rust' });
}

/** A mast of the power line, along Y, with its cross-arms. */
export function mast(add, tall) {
  add(cyl(1.7, 2.4, tall, 7), { at: [0, tall / 2, 0], m: 'wood' });
  for (const [y, w] of [[tall - 8, 34], [tall - 20, 26]]) {
    add(box(2, 2.4, w), { at: [2, y, 0], m: 'wood' });
    for (const s of [-1, 1]) add(cyl(1, 1.4, 4, 5), { at: [2, y + 3, s * (w / 2 - 3)], m: 'steel' });
  }
}

/** A street lamp, along Y. */
export function lampPost(add, tall) {
  add(cyl(0.9, 1.7, tall, 6), { at: [0, tall / 2, 0], m: 'girder' });
  add(cyl(0.7, 0.8, 18, 5), { at: [7, tall + 2, 0], rot: [0, 0, -1.25], m: 'girder' });
  add(box(9, 2, 4.4), { at: [18, tall + 5, 0], rot: [0, 0, 0.3], m: 'steel' });
}
