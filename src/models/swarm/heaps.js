// 길막이 더미: what shuts the convoy's road, across which it lies (the road runs along X, the column comes from −X): wrecks that were dragged onto one another with slabs and poles
// between them, and over all of it what the swarm has grown since: roots that tie it down, claws that close over it, sacs in the gaps, where it glows. Three bodies.
import { createRng } from '../../core/rng.js';
import { ENEMIES } from '../../config/index.js';
import { ball, box, cone, dome, ring } from '../kit.js';
import { bulge, facing, horn } from '../shapes.js';
import { bus, car, concrete, lampPost, lorry, mast, piece } from './wrecks.js';

const PI = Math.PI;
const U = 1 / ENEMIES.heap.radius; // laid out in units of the simulation, like the vehicles
const at = (list) => list.map((v) => v * U);
const RED = '#6d2a20', BLUE = '#33506a', CREAM = '#8d8875', GREEN = '#45543a', OCHRE = '#94702a', BURNT = '#3a2a22';

/** How high the wrecks of a heap with its ridge at `top` lie at (x, z), about: what grows over them follows it. */
const over = (top, x, z) => top * Math.max(0, 1 - (x / 88) ** 2) * Math.max(0, 1 - (z / 112) ** 2);

/** Broken road, stone and tyres that everything is stuck in: a bank across the road, `high` in its middle, steep toward whoever comes. */
function bank(k, seed, high) {
  const rng = createRng(seed);
  k.body(ball(1, 1), { at: at([4, -8, 0]), scale: at([54, high, 90]), m: 'hull' });
  for (let i = 0; i < 48; i++) {
    const z = rng.range(-96, 96), x = rng.range(-1, 1) * 70 * Math.sqrt(1 - (z / 104) ** 2), y = over(high, x, z) * 0.8 - 3, r = rng.range(7, 18);
    if (i % 9 === 4) k.body(ring(5.4 * U, 2.4 * U, 9), { at: at([x, y + 5, z]), rot: [i, i * 0.7, 0], m: 'rubber' });
    else k.body(box(r * U, r * rng.range(0.3, 0.8) * U, r * rng.range(0.8, 1.6) * U), { at: at([x, y, z]), rot: [i * 1.7, i * 2.3, i * 0.9], m: i % 6 ? 'rock' : 'rust' });
  }
}

/** A root that lies over the wrecks from the ground at `from` to `to` ([x, z]), w thick where it comes out, `bend` to one side on its way, toes at its foot. */
function root(k, top, from, to, w, bend = 0) {
  const n = 9, [dx, dz] = [to[0] - from[0], to[1] - from[1]], l = Math.hypot(dx, dz), line = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, off = bend * Math.sin(t * PI) + w * 0.8 * Math.sin(i * 1.5 + w), x = from[0] + dx * t - (dz / l) * off, z = from[1] + dz * t + (dx / l) * off;
    line.push([x, i ? over(top, x, z) + w * (0.5 + 0.5 * Math.sin(i * 1.4 + bend)) : -6, z]);
  }
  horn(k, line.map(at), w * U, { tip: 0.2, seg: 6, m: w > 6 ? 'hull' : 'plate' });
  for (const s of [-1, 1]) {
    const a = Math.atan2(-dz, -dx) + s * (0.6 + (w % 1) * 0.6), out = (r, y) => [from[0] + Math.cos(a) * r, y, from[1] + Math.sin(a) * r];
    horn(k, [out(-w * 0.6, w * 1.7), out(w * 1.2, w * 0.8), out(w * (2.8 + s * 0.5), -4)].map(at), w * 0.62 * U, { tip: 0.2, seg: 5, m: 'hull' });
  }
  for (let i = 1; i < n; i += 2) {
    const [x, y, z] = line[i], long = w * (2.2 - i * 0.13);
    k.body(cone(w * 0.28 * U, long * U, 5), { at: at([x, y + w * 0.6 + long * 0.3, z]), quat: facing(Math.sin(i * 5) * 0.4, 1, Math.cos(i * 3) * 0.4), m: 'armor' });
  }
}

/** A claw that stands up out of the ground at (x, z), `high`, and closes over the middle. */
function claw(k, x, z, high, w) {
  const by = (s, y) => at([x * s, y, z * s]);
  horn(k, [by(1, -6), by(1.08, high * 0.35), by(0.98, high * 0.72), by(0.72, high * 0.96), by(0.42, high * 0.94)], w * U, { tip: 0.1, seg: 7, m: 'armor' });
  bulge(k, by(1.12, -6), by(1.02, high * 0.26), w * 1.35 * U, { m: 'hull' });
}

/** Shells grown shut over a gap at (x, z), r wide, one over the other, a thorn on the topmost. */
function crust(k, top, x, z, r) {
  for (const [dx, dz, s, m] of [[0, 0, 1, 'plate'], [-0.5, 0.75, 0.72, 'armor'], [-0.35, -0.8, 0.62, 'armor']]) {
    const c = [x + dx * r, over(top, x + dx * r, z + dz * r) - r * 0.25, z + dz * r];
    k.body(dome(s * r * U, 7, 2), { at: at(c), quat: facing(c[0] * 0.02 - 0.5, 1, c[2] * 0.012), scale: [1, 0.62, 1.1], m });
    k.body(cone(r * 0.12 * U, r * 0.7 * U, 5), { at: at([c[0] - s * r * 0.3, c[1] + s * r * 0.75, c[2]]), quat: facing(-0.6, 1, dz * 0.4), m: 'armor' });
  }
}

/** Sacs in a gap at (x, y, z), the largest r across, held by two thorns: the light that shows from afar what has to go. */
function sacs(k, x, y, z, r) {
  for (const [dx, dy, dz, s] of [[0, 0, 0, 1], [0.5, 0.9, 0.9, 0.6], [0.3, -0.3, -1.2, 0.7], [-0.3, -0.8, 0.8, 0.5]]) {
    const c = at([x + dx * r, y + dy * r, z + dz * r]);
    k.glow(ball(s * r * U, 1), { at: c, scale: [0.85, 1.1, 1], c: 'core', pulse: { pivot: c, k: 0.14, phase: z + dz * 3 } });
  }
  k.glow(ball(0.5 * r * U, 1), { at: at([x - r * 0.5, y + r * 0.2, z]), c: 'hot', pulse: { pivot: at([x, y, z]), k: 0.14, phase: z } }); // brightest where the skin is thin
  for (const s of [-1, 1]) {
    horn(k, [[x + r, y - r, z + s * r * 1.8], [x - r * 0.9, y - r * 0.2, z + s * r * 1.6], [x - r * 1.5, y + r * 0.9, z + s * r * 0.4]].map(at), r * 0.4 * U, { tip: 0.15, seg: 5, m: 'armor' });
  }
}

/** The bus: driven across, tipped back onto what lay there already, its windows to whoever comes. */
function busHeap(k) {
  const put = (to, rot, mid) => piece(k, U, to, rot, mid);
  bank(k, 5, 24);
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
  root(k, 62, [-34, -100], [16, 30], 8, 12);
  root(k, 60, [-52, 98], [10, -30], 7.5, -14);
  root(k, 58, [-84, 22], [30, -20], 5.5, 10);
  root(k, 60, [-78, -44], [20, -6], 5, -9);
  root(k, 62, [74, -30], [-30, 20], 7, 12);
  claw(k, -26, -96, 92, 6.5);
  claw(k, 40, 84, 100, 7);
  crust(k, 44, -34, -84, 13);
  crust(k, 50, 16, -70, 15);
  crust(k, 34, 58, -2, 17);
  sacs(k, -42, 27, 30, 5);
  sacs(k, -30, 50, -40, 5);
  sacs(k, -52, 12, -12, 5);
  sacs(k, 26, 60, 6, 6);
}

/** Cars, one on top of the other as if tipped out, one standing on its nose. */
function carHeap(k) {
  const put = (to, rot, mid) => piece(k, U, to, rot, mid);
  bank(k, 11, 38);
  car(put([-54, 5, -56], [0.12, 1.25, 0.1]), CREAM);
  car(put([-56, 7, -4], [-0.1, 1.75, -0.12]), RED, { kind: 'estate' });
  car(put([-50, 20, 50], [PI - 0.25, 1.4, 0.1]), GREEN, { gone: 0 });
  car(put([-30, 34, -30], [0.2, 0.5, 0.3]), BLUE);
  car(put([-26, 34, 24], [-0.12, 2.0, -0.16]), BURNT, { m: 'rust' });
  car(put([-6, 58, -4], [0.24, 1.2, -0.14]), OCHRE, { kind: 'estate' });
  car(put([8, 40, 60], [0.2, 0.4, -1.15]), CREAM);
  car(put([36, 14, -62], [0.4, 2.2, 0.5]), RED);
  lorry(put([40, 12, 4], [0.24, PI / 2 - 0.2, 0.1], [0, 16, 0]), BLUE, '#5c6455');
  concrete(put([-20, 34, -74], [0.3, 0.5, 0.5]), 34, 46);
  concrete(put([-66, 12, 24], [0, -0.2, 0.95]), 30, 30);
  mast(put([20, 4, -96], [0.92, 0.2, 0.24], [0, 50, 0]), 124);
  root(k, 64, [-46, 100], [8, -20], 8, 12);
  root(k, 62, [-40, -100], [14, 24], 7, -12);
  root(k, 60, [-86, -30], [10, 12], 5.5, 10);
  root(k, 60, [-82, 30], [16, -34], 5, 8);
  root(k, 66, [70, 40], [-24, -10], 7, 10);
  claw(k, -30, 98, 96, 6.5);
  claw(k, 44, -80, 104, 7);
  crust(k, 52, -40, 4, 13);
  crust(k, 50, 18, 66, 15);
  crust(k, 34, 60, -26, 16);
  sacs(k, -47, 27, -24, 5.5);
  sacs(k, -40, 38, 34, 5);
  sacs(k, -60, 14, 30, 5);
  sacs(k, 22, 62, -28, 6);
}

/** A lorry on its side, wheels and rails to whoever comes, and the back of a bus up in the air; claws all round: the most of the swarm and the least of the road. */
function grownHeap(k) {
  const put = (to, rot, mid) => piece(k, U, to, rot, mid);
  bank(k, 17, 42);
  lorry(put([-24, 20, -16], [-1.32, PI / 2 + 0.2, 0.06], [0, 16, 0]), CREAM, '#5a3a2c');
  bus(put([18, 40, 22], [-0.2, 0.95, -0.52], [0, 16, 0]), '#3c5a6e');
  car(put([-60, 4, 50], [0.1, 0.9, 0.16]), BURNT, { m: 'rust' });
  car(put([-62, 18, -62], [PI - 0.1, 1.9, 0.12]), BLUE, { gone: 0 });
  concrete(put([-50, 18, 22], [0.2, 0.2, 0.75]), 36, 40);
  concrete(put([4, 50, -52], [-0.3, -0.2, 0.6]), 36, 42);
  lampPost(put([-30, 2, 92], [-0.84, -0.3, 0], [0, 50, 0]), 100);
  root(k, 72, [-50, -102], [10, 40], 10, 14);
  root(k, 70, [-48, 102], [6, -44], 10, -12);
  root(k, 66, [-90, 4], [14, -26], 7, 12);
  root(k, 64, [-84, -48], [-10, 40], 6, -10);
  root(k, 64, [-80, 52], [0, -10], 6, 8);
  root(k, 72, [76, 0], [-34, 10], 9, 12);
  claw(k, -34, -98, 112, 8);
  claw(k, -30, 100, 104, 8);
  claw(k, 48, -76, 118, 8);
  claw(k, 52, 74, 110, 8);
  crust(k, 50, -40, 34, 14);
  crust(k, 60, -22, -50, 17);
  crust(k, 60, -30, 50, 15);
  crust(k, 64, 24, -20, 20);
  crust(k, 44, 56, 40, 17);
  sacs(k, -56, 32, 22, 6);
  sacs(k, -50, 34, -34, 6);
  sacs(k, -38, 40, 70, 5.5);
  sacs(k, 0, 72, 6, 7);
}

/** By turns, so that no two of them in a row are the same. */
export const HEAPS = [busHeap, grownHeap, carHeap];
