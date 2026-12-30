import * as pigment from '../../theme/effects.ts';
import type { Kit } from '../kit.ts';
// 길막이 더미: what shuts the convoy's road, across which it lies (the road runs along X, the column comes from −X): wrecks that were dragged onto one another with slabs and poles
// between them, and over all of it what the swarm has grown since: roots that tie it down, claws that close over it, sacs in the gaps, where it glows. Three bodies.
import { createRng } from '../../core/rng.ts';
import { ENEMIES } from '../../config/index.ts';
import { ball, box, cone, dome, ring } from '../kit.ts';
import { bulge, facing, horn } from '../shapes.ts';
import { bus, car, concrete, lampPost, lorry, mast, piece } from './wrecks.ts';

const PI = Math.PI;
const unit = 1 / ENEMIES.heap.radius; // laid out in units of the simulation, like the vehicles
const at = (list: number[]) => list.map((value) => value * unit);
const RED = pigment.red380, BLUE = pigment.denim420, CREAM = pigment.stone627, GREEN = pigment.sage425, OCHRE = pigment.amber568, BURNT = pigment.clay301;

/** How high the wrecks of a heap with its ridge at `top` lie at (x, z), about: what grows over them follows it. */
const over = (top: number, x: number, z: number) => top * Math.max(0, 1 - (x / 88) ** 2) * Math.max(0, 1 - (z / 112) ** 2);

/** Broken road, stone and tyres that everything is stuck in: a bank across the road, `high` in its middle, steep toward whoever comes. */
function bank(kit: Kit, seed: number, high: number) {
  const rng = createRng(seed);
  kit.body(ball(1, 1), { at: at([4, -8, 0]), scale: at([54, high, 90]), m: 'hull' });
  for (let index = 0; index < 48; index++) {
    const z = rng.range(-96, 96), x = rng.range(-1, 1) * 70 * Math.sqrt(1 - (z / 104) ** 2), y = over(high, x, z) * 0.8 - 3, radius = rng.range(7, 18);
    if (index % 9 === 4) kit.body(ring(5.4 * unit, 2.4 * unit, 9), { at: at([x, y + 5, z]), rot: [index, index * 0.7, 0], m: 'rubber' });
    else kit.body(
      box(radius * unit, radius * rng.range(0.3, 0.8) * unit, radius * rng.range(0.8, 1.6) * unit),
      { at: at([x, y, z]), rot: [index * 1.7, index * 2.3, index * 0.9], m: index % 6 ? 'rock' : 'rust' }
    );
  }
}

/** A root that lies over the wrecks from the ground at `from` to `to` ([x, z]), w thick where it comes out, `bend` to one side on its way, toes at its foot. */
function root(kit: Kit, top: number, from: number[], to: number[], width: number, bend = 0) {
  const count = 9, [dx, dz] = [to[0] - from[0], to[1] - from[1]], length = Math.hypot(dx, dz), line = [];
  for (let index = 0; index <= count; index++) {
    const progress = index / count, off = bend * Math.sin(progress * PI) + width * 0.8 * Math.sin(index * 1.5 + width), x = from[0] + dx * progress - (dz / length) * off, z = from[1] + dz * progress + (dx / length) * off;
    line.push([x, index ? over(top, x, z) + width * (0.5 + 0.5 * Math.sin(index * 1.4 + bend)) : -6, z]);
  }
  horn(kit, line.map(at), width * unit, { tip: 0.2, seg: 6, m: width > 6 ? 'hull' : 'plate' });
  for (const side of [-1, 1]) {
    const angle = Math.atan2(-dz, -dx) + side * (0.6 + (width % 1) * 0.6), out = (radius: number, y: number) => [from[0] + Math.cos(angle) * radius, y, from[1] + Math.sin(angle) * radius];
    horn(kit, [out(-width * 0.6, width * 1.7), out(width * 1.2, width * 0.8), out(width * (2.8 + side * 0.5), -4)].map(at), width * 0.62 * unit, { tip: 0.2, seg: 5, m: 'hull' });
  }
  for (let index = 1; index < count; index += 2) {
    const [x, y, z] = line[index], long = width * (2.2 - index * 0.13);
    kit.body(cone(width * 0.28 * unit, long * unit, 5), { at: at([x, y + width * 0.6 + long * 0.3, z]), quat: facing(Math.sin(index * 5) * 0.4, 1, Math.cos(index * 3) * 0.4), m: 'armor' });
  }
}

/** A claw that stands up out of the ground at (x, z), `high`, and closes over the middle. */
function claw(kit: Kit, x: number, z: number, high: number, width: number) {
  const by = (side: number, y: number) => at([x * side, y, z * side]);
  horn(kit, [by(1, -6), by(1.08, high * 0.35), by(0.98, high * 0.72), by(0.72, high * 0.96), by(0.42, high * 0.94)], width * unit, { tip: 0.1, seg: 7, m: 'armor' });
  bulge(kit, by(1.12, -6), by(1.02, high * 0.26), width * 1.35 * unit, { m: 'hull' });
}

/** Shells grown shut over a gap at (x, z), r wide, one over the other, a thorn on the topmost. */
function crust(kit: Kit, top: number, x: number, z: number, radius: number) {
  for (const [dx, dz, side, material] of [[0, 0, 1, 'plate'], [-0.5, 0.75, 0.72, 'armor'], [-0.35, -0.8, 0.62, 'armor']] as const) {
    const center = [x + dx * radius, over(top, x + dx * radius, z + dz * radius) - radius * 0.25, z + dz * radius];
    kit.body(dome(side * radius * unit, 7, 2), { at: at(center), quat: facing(center[0] * 0.02 - 0.5, 1, center[2] * 0.012), scale: [1, 0.62, 1.1], m: material });
    kit.body(
      cone(radius * 0.12 * unit, radius * 0.7 * unit, 5),
      { at: at([center[0] - side * radius * 0.3, center[1] + side * radius * 0.75, center[2]]), quat: facing(-0.6, 1, dz * 0.4), m: 'armor' }
    );
  }
}

/** Sacs in a gap at (x, y, z), the largest r across, held by two thorns: the light that shows from afar what has to go. */
function sacs(kit: Kit, x: number, y: number, z: number, radius: number) {
  for (const [dx, dy, dz, side] of [[0, 0, 0, 1], [0.5, 0.9, 0.9, 0.6], [0.3, -0.3, -1.2, 0.7], [-0.3, -0.8, 0.8, 0.5]]) {
    const center = at([x + dx * radius, y + dy * radius, z + dz * radius]);
    kit.glow(ball(side * radius * unit, 1), { at: center, scale: [0.85, 1.1, 1], c: 'core', pulse: { pivot: center, k: 0.14, phase: z + dz * 3 } });
  }
  kit.glow(
    ball(0.5 * radius * unit, 1),
    { at: at([x - radius * 0.5, y + radius * 0.2, z]), c: 'hot', pulse: { pivot: at([x, y, z]), k: 0.14, phase: z } }
  ); // brightest where the skin is thin
  for (const side of [-1, 1]) {
    horn(
      kit,
      [[x + radius, y - radius, z + side * radius * 1.8], [x - radius * 0.9, y - radius * 0.2, z + side * radius * 1.6], [x - radius * 1.5, y + radius * 0.9, z + side * radius * 0.4]].map(at),
      radius * 0.4 * unit, { tip: 0.15, seg: 5, m: 'armor' }
    );
  }
}

/** The bus: driven across, tipped back onto what lay there already, its windows to whoever comes. */
function busHeap(kit: Kit) {
  const put = (to: number[], rot: number[], mid?: number[]) => piece(kit, unit, to, rot, mid);
  bank(kit, 5, 24);
  bus(put([-12, 12, 2], [-0.3, PI / 2 + 0.16, 0.13], [0, 16, 0]), OCHRE);
  car(put([-58, 19, -46], [PI + 0.2, 0.75, 0.08]), RED, { gone: 0 }); // on its back
  car(put([-54, 2, 48], [0.1, -0.5, 0.12]), CREAM, { kind: 'estate' });
  car(put([-10, 52, 26], [0.5, 2.5, -0.4]), BLUE);
  car(put([38, 12, -50], [0.3, 1.9, 0.5]), BURNT, { m: 'rust' });
  lorry(put([44, 10, 34], [-0.5, 1.2, 0.2], [0, 16, 0]), GREEN);
  concrete(put([-60, 6, 10], [0.1, 0.3, 1.05]), 34, 28);
  concrete(put([10, 52, -34], [0.4, -0.5, 0.9]), 32, 40);
  mast(put([-66, 6, 84], [-1.02, 0.3, 0], [0, 50, 0]), 128);
  lampPost(put([52, 0, -84], [0.78, 0.2, 0.3], [0, 50, 0]), 96);
  root(kit, 62, [-34, -100], [16, 30], 8, 12);
  root(kit, 60, [-52, 98], [10, -30], 7.5, -14);
  root(kit, 58, [-84, 22], [30, -20], 5.5, 10);
  root(kit, 60, [-78, -44], [20, -6], 5, -9);
  root(kit, 62, [74, -30], [-30, 20], 7, 12);
  claw(kit, -26, -96, 92, 6.5);
  claw(kit, 40, 84, 100, 7);
  crust(kit, 44, -34, -84, 13);
  crust(kit, 50, 16, -70, 15);
  crust(kit, 34, 58, -2, 17);
  sacs(kit, -42, 27, 30, 5);
  sacs(kit, -30, 50, -40, 5);
  sacs(kit, -52, 12, -12, 5);
  sacs(kit, 26, 60, 6, 6);
}

/** Cars, one on top of the other as if tipped out, one standing on its nose. */
function carHeap(kit: Kit) {
  const put = (to: number[], rot: number[], mid?: number[]) => piece(kit, unit, to, rot, mid);
  bank(kit, 11, 38);
  car(put([-54, 5, -56], [0.12, 1.25, 0.1]), CREAM);
  car(put([-56, 7, -4], [-0.1, 1.75, -0.12]), RED, { kind: 'estate' });
  car(put([-50, 20, 50], [PI - 0.25, 1.4, 0.1]), GREEN, { gone: 0 });
  car(put([-30, 34, -30], [0.2, 0.5, 0.3]), BLUE);
  car(put([-26, 34, 24], [-0.12, 2.0, -0.16]), BURNT, { m: 'rust' });
  car(put([-6, 58, -4], [0.24, 1.2, -0.14]), OCHRE, { kind: 'estate' });
  car(put([8, 40, 60], [0.2, 0.4, -1.15]), CREAM);
  car(put([36, 14, -62], [0.4, 2.2, 0.5]), RED);
  lorry(put([40, 12, 4], [0.24, PI / 2 - 0.2, 0.1], [0, 16, 0]), BLUE, pigment.moss492);
  concrete(put([-20, 34, -74], [0.3, 0.5, 0.5]), 34, 46);
  concrete(put([-66, 12, 24], [0, -0.2, 0.95]), 30, 30);
  mast(put([20, 4, -96], [0.92, 0.2, 0.24], [0, 50, 0]), 124);
  root(kit, 64, [-46, 100], [8, -20], 8, 12);
  root(kit, 62, [-40, -100], [14, 24], 7, -12);
  root(kit, 60, [-86, -30], [10, 12], 5.5, 10);
  root(kit, 60, [-82, 30], [16, -34], 5, 8);
  root(kit, 66, [70, 40], [-24, -10], 7, 10);
  claw(kit, -30, 98, 96, 6.5);
  claw(kit, 44, -80, 104, 7);
  crust(kit, 52, -40, 4, 13);
  crust(kit, 50, 18, 66, 15);
  crust(kit, 34, 60, -26, 16);
  sacs(kit, -47, 27, -24, 5.5);
  sacs(kit, -40, 38, 34, 5);
  sacs(kit, -60, 14, 30, 5);
  sacs(kit, 22, 62, -28, 6);
}

/** A lorry on its side, wheels and rails to whoever comes, and the back of a bus up in the air; claws all round: the most of the swarm and the least of the road. */
function grownHeap(kit: Kit) {
  const put = (to: number[], rot: number[], mid?: number[]) => piece(kit, unit, to, rot, mid);
  bank(kit, 17, 42);
  lorry(put([-24, 20, -16], [-1.32, PI / 2 + 0.2, 0.06], [0, 16, 0]), CREAM, pigment.brick382);
  bus(put([18, 40, 22], [-0.2, 0.95, -0.52], [0, 16, 0]), pigment.mist452);
  car(put([-60, 4, 50], [0.1, 0.9, 0.16]), BURNT, { m: 'rust' });
  car(put([-62, 18, -62], [PI - 0.1, 1.9, 0.12]), BLUE, { gone: 0 });
  concrete(put([-50, 18, 22], [0.2, 0.2, 0.75]), 36, 40);
  concrete(put([4, 50, -52], [-0.3, -0.2, 0.6]), 36, 42);
  lampPost(put([-30, 2, 92], [-0.84, -0.3, 0], [0, 50, 0]), 100);
  root(kit, 72, [-50, -102], [10, 40], 10, 14);
  root(kit, 70, [-48, 102], [6, -44], 10, -12);
  root(kit, 66, [-90, 4], [14, -26], 7, 12);
  root(kit, 64, [-84, -48], [-10, 40], 6, -10);
  root(kit, 64, [-80, 52], [0, -10], 6, 8);
  root(kit, 72, [76, 0], [-34, 10], 9, 12);
  claw(kit, -34, -98, 112, 8);
  claw(kit, -30, 100, 104, 8);
  claw(kit, 48, -76, 118, 8);
  claw(kit, 52, 74, 110, 8);
  crust(kit, 50, -40, 34, 14);
  crust(kit, 60, -22, -50, 17);
  crust(kit, 60, -30, 50, 15);
  crust(kit, 64, 24, -20, 20);
  crust(kit, 44, 56, 40, 17);
  sacs(kit, -56, 32, 22, 6);
  sacs(kit, -50, 34, -34, 6);
  sacs(kit, -38, 40, 70, 5.5);
  sacs(kit, 0, 72, 6, 7);
}

/** By turns, so that no two of them in a row are the same. */
export const HEAPS = [busHeap, grownHeap, carHeap];
