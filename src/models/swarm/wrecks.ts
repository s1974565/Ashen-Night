import * as pigment from '../../theme/effects.ts';
import type { Kit, PartOptions, GeometryFactory } from '../kit.ts';
// What people left on a road, for the heaps the swarm has made of it (heaps.ts): cars, a bus, a lorry, slabs and poles, true to the size of those that stand
// about in the scenery (props/vehicles.ts). Each is a piece of its own that a wreck sheds whole. Units: those of the simulation (10 cm), length along X.
import * as THREE from 'three';
import { box, cyl, plate, slab } from '../kit.ts';

const PI = Math.PI, ONE = [1, 1, 1];
/** Lies across, along Z: what a wheel and an axle stand like. */
const ACROSS = [PI / 2, 0, 0];

/**
 * A piece that lies at `at`, turned by `rot`, `size` model units to one of its own: add(make, {at, rot, m, color, scale, glow}) places a part in its frame. All of its parts
 * share one pivot, `mid` (its middle).
 */
export function piece(kit: Kit, size: number, at: number[], rot: number[], mid = [0, 8, 0]) {
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), point = new THREE.Vector3(), own = new THREE.Euler();
  const place = ([x, y, z]: number[]) => point.set(x, y, z).applyQuaternion(turn).add({ x: at[0], y: at[1], z: at[2] }).multiplyScalar(size).toArray();
  const pivot = place(mid);
  return (
    make: GeometryFactory,
    { at: to = [0, 0, 0], rot: rotation = [0, 0, 0], scale = ONE, glow, ...options }: PartOptions & { glow?: boolean } = {}
  ) => kit[glow ? 'glow' : 'body'](make, {
    ...options, at: place(to), quat: turn.clone().multiply(new THREE.Quaternion().setFromEuler(own.set(rotation[0], rotation[1], rotation[2]))), scale: scale.map((side) => side * size), pivot,
  });
}

/** Wheels with their rims at the axles xs, `half` the track; seen from below the axles show. flat: how many are gone. */
function wheels(add: ReturnType<typeof piece>, xs: number[], half: number, radius: number, width: number, gone = 0) {
  xs.forEach((x, index) => {
    add(cyl(0.9, 0.9, half * 2, 5), { at: [x, radius, 0], rot: ACROSS, m: 'girder' });
    for (const side of [-1, 1]) {
      if ((index * 2 + (side > 0 ? 1 : 0)) < gone) continue;
      add(cyl(radius, radius, width, 9), { at: [x, radius, side * half], rot: ACROSS, m: 'rubber' });
      add(cyl(radius * 0.55, radius * 0.5, 0.6, 7), { at: [x, radius, side * (half + width / 2)], rot: ACROSS, m: 'steel' });
    }
  });
}

const CAR: Record<string, { body: number[][]; glass: number[][] }> = {
  sedan: { body: [[-22, 3], [-22.4, 6], [-21.6, 9.1], [-13.6, 9.9], [9.6, 9.8], [21.3, 8.3], [22.4, 5.7], [22, 3]], glass: [[-14, 9.6], [-8.6, 15], [2, 15.2], [10, 9.6]] },
  estate: { body: [[-22, 3], [-22.4, 6], [-22, 9.8], [9.6, 9.8], [21.3, 8.3], [22.4, 5.7], [22, 3]], glass: [[-21.6, 9.6], [-19, 15.4], [2, 15.6], [10, 9.6]] },
};

/** A car: the side of its body under a dark greenhouse, roof on pillars, lamps, and the floor that shows when it lies on its back. */
export function car(add: ReturnType<typeof piece>, color: string, { kind = 'sedan', gone = 1, m: paint = 'paint' } = {}) {
  const { body, glass } = CAR[kind], track = 21, [rear, back, front, nose] = glass, coat = { m: paint, color };
  add(plate(body, track, 1.4), coat);
  add(plate(glass, track - 3, 0.8), { m: 'glass' });
  add(box(front[0] - back[0] + 1.5, 1, track - 3.6), { at: [(front[0] + back[0]) / 2, back[1], 0], ...coat });
  for (const side of [-1, 1]) {
    const z = side * (track / 2 - 1.7);
    for (const [start, end] of [[rear, back], [nose, front], [[-3.4, 9.6], [-3.4, 15]]]) {
      add(
        box(1.2, Math.hypot(end[0] - start[0], end[1] - start[1]), 1),
        { at: [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2, z], rot: [0, 0, Math.atan2(start[0] - end[0], end[1] - start[1])], ...coat }
      );
    }
    add(box(0.8, 2.2, 4), { at: [22, 6.8, side * 7], m: 'steel' });
    add(box(0.8, 2.2, 3.6), { at: [-22.2, 7, side * 7.4], color: pigment.red315, m: 'paint' });
    add(box(15, 5, 0.5), { at: [side * 13 - 0.5, 4.4, side * (track / 2 - 0.1)], m: 'rust' }); // where it was hit
  }
  add(box(34, 1.6, track - 5), { at: [0, 2.6, 0], m: 'rust' });
  add(cyl(1, 1, 26, 5), { at: [-6, 1.7, 3], rot: [0, 0, PI / 2], m: 'girder' });
  wheels(add, [13, -12.5], track / 2 - 1.4, 4, 3.4, gone);
}

/** The town's bus: a row of windows between pillars, some of them blind, wheels, a door, hatches on the roof and a wide windscreen. */
export function bus(add: ReturnType<typeof piece>, color: string) {
  const length = 108, track = 27, coat = { m: 'paint', color }, pale = { m: 'paint', color: pigment.stone579 };
  add(slab(length, 13.4, track, 1), { at: [0, 10.4, 0], ...coat });
  add(box(length - 2.4, 10, track - 2.2), { at: [0, 22, 0], m: 'glass' });
  add(slab(length, 5, track, 1.4), { at: [0, 29.2, 0], ...pale });
  add(box(length - 12, 3.4, track - 8), { at: [0, 3.2, 0], m: 'girder' });
  for (const side of [-1, 1]) {
    const z = side * (track / 2 - 0.6);
    for (let index = 0; index <= 8; index++) add(box(index % 8 ? 2 : 4.4, 10.4, 1.4), { at: [-length / 2 + 2.2 + index * 12.95, 22, z], ...coat });
    add(box(11, 10, 0.8), { at: [-length / 2 + 2 + 12.95 * (side > 0 ? 3.5 : 5.5), 22, z], m: 'rust' }); // boarded up
    add(box(length - 3, 1.6, 0.5), { at: [0, 14.6, side * (track / 2 + 0.05)], ...pale });
    add(box(10, 20, 0.7), { at: [side * 40 + 1, 14.4, side * (track / 2)], m: 'glass' }); // the doors
    add(box(0.9, 20, 1), { at: [side * 40 + 1, 14.4, side * (track / 2)], ...coat });
    for (const x of [-32, 33]) add(cyl(7.4, 7.4, 1, 9), { at: [x, 6, side * (track / 2 - 0.2)], rot: ACROSS, m: 'rubber' }); // arches
    add(box(1, 3, 4.4), { at: [length / 2, 8, side * 9], m: 'steel' });
    add(box(1, 4, 3), { at: [-length / 2, 9, side * 10.6], color: pigment.red315, m: 'paint' });
    add(box(1.4, 10, 1.6), { at: [length / 2 - 0.6, 22, side * (track / 2 - 0.9)], ...coat });
  }
  add(box(0.8, 3.4, 18), { at: [length / 2 + 0.2, 29, 0], m: 'rubber' }); // where it went
  for (const x of [-34, 2, 30]) add(box(13, 2, 13), { at: [x, 32.2, 0], m: x === 2 ? 'steel' : 'rust' });
  wheels(add, [33, -32], track / 2 - 1.6, 5.6, 4);
}

/** A lorry with a box: cab, rails, ribbed walls, three axles. */
export function lorry(add: ReturnType<typeof piece>, color: string, load = pigment.umber480) {
  const track = 26, coat = { m: 'paint', color }, rust = { m: 'rust', color: load };
  add(slab(17, 21, track - 1, 1.4), { at: [31, 15.5, 0], ...coat });
  add(box(15.6, 7.6, track - 0.2), { at: [32, 20, 0], m: 'glass' });
  for (const side of [-1, 1]) {
    add(box(78, 3.4, 2.4), { at: [-1, 6.6, side * 6], m: 'girder' });
    for (const x of [24.4, 38.6]) add(box(2, 9, 1.4), { at: [x, 20, side * (track / 2 - 0.4)], ...coat });
    for (let index = 0; index < 9; index++) add(box(2, 24, 1.2), { at: [-37 + index * 7, 22, side * (track / 2 + 0.2)], ...rust });
    add(box(0.8, 3, 4), { at: [40, 9, side * 8.6], m: 'steel' });
  }
  add(box(1.6, 5, track), { at: [40, 6.4, 0], m: 'girder' });
  add(box(60, 26, track), { at: [-10, 22, 0], ...rust });
  add(box(1, 24, 1.2), { at: [-40.2, 22, 0], m: 'girder' });
  wheels(add, [28, -15, -28], track / 2 - 2, 5.4, 4.4);
}

/** A slab of road or wall, w along Z, h high, with the steel that held it. */
export function concrete(add: ReturnType<typeof piece>, width: number, height: number, depth = 5) {
  add(slab(depth, height, width, 1), { m: 'rock' });
  for (const z of [-0.3, 0.02, 0.36]) add(cyl(0.5, 0.5, 13, 4), { at: [z * 4, height / 2 + 4, z * width], rot: [z * 0.7, 0, 0.3 - z], m: 'rust' });
}

/** A mast of the power line, along Y, with its cross-arms. */
export function mast(add: ReturnType<typeof piece>, tall: number) {
  add(cyl(1.7, 2.4, tall, 7), { at: [0, tall / 2, 0], m: 'wood' });
  for (const [y, width] of [[tall - 8, 34], [tall - 20, 26]]) {
    add(box(2, 2.4, width), { at: [2, y, 0], m: 'wood' });
    for (const side of [-1, 1]) add(cyl(1, 1.4, 4, 5), { at: [2, y + 3, side * (width / 2 - 3)], m: 'steel' });
  }
}

/** A street lamp, along Y. */
export function lampPost(add: ReturnType<typeof piece>, tall: number) {
  add(cyl(0.9, 1.7, tall, 6), { at: [0, tall / 2, 0], m: 'girder' });
  add(cyl(0.7, 0.8, 18, 5), { at: [7, tall + 2, 0], rot: [0, 0, -1.25], m: 'girder' });
  add(box(9, 2, 4.4), { at: [18, tall + 5, 0], rot: [0, 0, 0.3], m: 'steel' });
}
