// The excavator that ate its way into the ground where the giant slept, and was eaten: its masts, the boom with the wheel, the arm of buckets and the counterweight have grown into the mountain
// (../massif.js) and are its limbs now, held by sinews and lumps of flesh. The places are in the model units of the whole.
import * as THREE from 'three';
import { TAU } from '../../core/math.js';
import { createRng } from '../../core/rng.js';
import { ball, box, cone, cyl, ring } from '../kit.js';
import { girder } from './girder.js';

const PI = Math.PI;

/** Flesh that has grown from a to b: a cord of `n` pieces that hangs `sag` low and is thickest at its ends. */
function sinew(k, a, b, r, sag, o = {}, n = 5) {
  const at = (t, up = 0) => a.map((v, i) => v + (b[i] - v) * t - (i === 1 ? sag * 4 * t * (1 - t) - up : 0));
  const thick = (t) => r * (0.55 + 1.8 * (t - 0.5) ** 2);
  for (let i = 0; i < n; i++) {
    k.strut('body', at(i / n), at((i + 1) / n), thick(i / n), { m: 'membrane', taper: thick((i + 1) / n) / thick(i / n), seg: 6, ...o });
  }
}

/** Lumps of flesh about a place where iron goes into the body. */
function growth(k, [x, y, z], r, seed, n = 5, o = {}) {
  const rng = createRng(seed);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rng.range(-0.4, 0.4), d = r * rng.range(0.35, 0.75), s = r * rng.range(0.45, 0.8);
    k.body(ball(s, 1), { at: [x + Math.cos(a) * d, y + rng.range(-0.4, 0.4) * r, z + Math.sin(a) * d], scale: [1, rng.range(0.7, 1.2), 1], rot: [i, a, 0], m: i % 3 ? 'membrane' : 'rock', ...o });
  }
}

/** The great wheel at the end of the boom, `r` in radius: it never stops digging. Buckets with teeth all round it, spokes with sinew between them. */
function wheel(k, [x, y, z], r, yaw) {
  const spin = { spin: { pivot: [x, y, z], yaw, rate: -0.42 } }, c = Math.cos(yaw), s = Math.sin(yaw);
  /** So far out from the hub at angle a, `side` along the axle. */
  const at = (a, d, side = 0) => [x + Math.cos(a) * d * c + side * s, y + Math.sin(a) * d, z - Math.cos(a) * d * s + side * c];
  const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), turned = (a) => flat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a));
  for (const side of [-0.17, 0.17]) k.body(ring(r * 0.86, r * 0.055, 26), { at: at(0, 0, side), quat: flat, m: 'steel', ...spin });
  k.body(ring(r * 0.5, r * 0.04, 18), { at: [x, y, z], quat: flat, m: 'rust', ...spin });
  k.body(cyl(r * 0.2, r * 0.2, 0.62, 12), { at: [x, y, z], quat: flat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), PI / 2)), m: 'paint', ...spin });
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    k.strut('body', at(a, r * 0.16, i % 2 ? 0.14 : -0.14), at(a + 0.09, r * 0.86, 0), r * 0.045, { m: i % 4 ? 'girder' : 'paint', taper: 1, ...spin });
    if (i % 3 === 0) sinew(k, at(a, r * 0.3), at(a + (TAU / n) * 2, r * 0.8), r * 0.07, 0, spin, 3);
    k.body(box(r * 0.3, r * 0.3, 0.52), { at: at(a, r * 1.0), quat: turned(a + 0.35), m: i % 5 === 2 ? 'paint' : 'steel', ...spin });
    for (const side of [-0.18, 0, 0.18]) k.body(cone(r * 0.055, r * 0.3, 4), { at: at(a + 0.17, r * 1.13, side), quat: turned(a + 0.62), m: 'steel', ...spin });
  }
}

/** What is left of the machine that ate its way into the ground here, and was eaten: a bucket-wheel excavator, whose booms the mountain uses as limbs. */
export function excavator(k) {
  // masts that lean apart, the tallest thing on it, with stays to all that hangs out over the field
  const mast = [[-0.15, 11.6, 0.95], [-1.35, 11.1, -0.75]], feet = [[0.35, 7.3, 0.7], [-0.9, 7.6, -0.45]];
  mast.forEach((top, i) => {
    girder(k, feet[i], top, 0.36, 9);
    girder(k, [feet[i][0] - 1.0, feet[i][1] - 0.2, feet[i][2] * 0.4], top, 0.24, 8);
    growth(k, feet[i], 0.55, 301 + i, 5);
    k.body(box(0.5, 0.1, 0.5), { at: top, m: 'paint' });
  });
  k.strut('body', mast[0], mast[1], 0.05, { m: 'girder', taper: 1 });
  // the boom with the wheel, out over its right foreleg
  const root = [0.75, 7.15, 1.3], tip = [5.1, 6.15, 3.0], on = (t, up = 0, off = 0) => root.map((v, i) => v + (tip[i] - v) * t + (i === 1 ? up : i === 2 ? off : 0));
  girder(k, root, tip, 0.62, 10, { m: 'girder' });
  growth(k, root, 0.8, 311, 7);
  growth(k, on(0.42, -0.2), 0.42, 312, 5);
  sinew(k, [0.3, 5.9, 1.9], on(0.5, -0.3), 0.2, 0.25, {});
  sinew(k, [0.9, 5.7, 1.7], on(0.8, -0.3), 0.13, 0.45, {}, 7);
  for (const [t, len, side] of [[0.2, 0.9, 1], [0.6, 0.7, 1], [0.78, 0.5, -1], [0.34, 0.6, -1]]) { // what is left of its cladding, in the yellow it once had
    const a = Math.atan2(tip[2] - root[2], tip[0] - root[0]);
    k.body(box(len, 0.42, 0.035), { at: on(t, 0, 0.35 * side), rot: [0.08 * side, -a, -0.22 + t * 0.1], m: 'paint' });
  }
  for (const t of [0.25, 0.5, 0.75]) k.glow(box(0.05, 0.05, 0.05), { at: on(t, 0.42), c: 'lamp' });
  for (const t of [0.45, 0.72, 0.97]) k.strut('body', mast[0], on(t, 0.3), 0.028, { m: 'joint', taper: 1 });
  wheel(k, [tip[0] + 0.25, tip[1] - 0.05, tip[2] + 0.1], 1.18, 0.95);
  // the cab the driver sat in, half grown over
  const cab = [1.75, 7.55, 1.95];
  k.body(box(0.42, 0.36, 0.34), { at: cab, rot: [0, 0.3, 0.12], m: 'paint' });
  k.glow(box(0.02, 0.17, 0.26), { at: [cab[0] + 0.21, cab[1] + 0.06, cab[2] - 0.06], rot: [0, 0.3, 0.12], c: 'lamp' });
  growth(k, [cab[0] - 0.2, cab[1] - 0.2, cab[2]], 0.28, 313, 4);
  // the arm on the other side: a chain of buckets for a forelimb, bent like an insect's; it lifts as the mountain draws breath to strike
  const arm = { head: { pivot: [0.9, 6.5, -1.5], k: 0.24 } }, shoulder = [0.9, 6.5, -1.5], elbow = [2.9, 8.7, -3.0], wrist = [4.9, 5.75, -2.75];
  girder(k, shoulder, elbow, 0.55, 7, arm);
  girder(k, elbow, wrist, 0.42, 9, arm);
  growth(k, shoulder, 0.75, 321, 7);
  growth(k, elbow, 0.5, 322, 6, arm);
  sinew(k, [0.6, 7.3, -1.3], [2.5, 8.6, -2.75], 0.24, -0.2, arm);
  sinew(k, [2.5, 8.4, -2.8], [4.3, 6.4, -2.8], 0.15, 0.35, arm, 6);
  k.body(box(0.9, 0.5, 0.04), { at: [2.1, 7.9, -2.75], rot: [0, 0.64, 0.75], m: 'paint', ...arm });
  k.body(box(0.6, 0.4, 0.04), { at: [3.75, 7.4, -3.12], rot: [0, 0, -0.95], m: 'paint', ...arm });
  const run = wrist.map((v, i) => v - elbow[i]), slope = Math.atan2(run[1], run[0]);
  for (let i = 0; i < 9; i++) { // the buckets, in a row under the forearm like teeth
    const t = 0.1 + (i / 8) * 0.88, [x, y, z] = elbow.map((v, c) => v + run[c] * t), u = -Math.sin(slope) * -0.42, w = Math.cos(slope) * -0.42;
    k.body(box(0.27, 0.3, 0.46), { at: [x + u, y + w, z], rot: [0, 0, slope + 0.3], m: i % 4 === 1 ? 'paint' : 'steel', ...arm });
    for (const side of [-0.15, 0.15]) k.body(cone(0.055, 0.26, 4), { at: [x + u * 1.6 + 0.05, y + w * 1.6, z + side], rot: [0, 0, slope + PI], m: 'steel', ...arm });
  }
  for (let i = 0; i < 4; i++) { // and a hand of shovels
    const a = (i - 1.5) * 0.34;
    k.strut('body', wrist, [wrist[0] + 0.62, wrist[1] - 0.85 - (i % 2) * 0.12, wrist[2] + a * 1.7], 0.13, { m: 'steel', taper: 0.15, ...arm });
  }
  // the counterweight behind: the concrete of it is still there, in a tumour that breathes
  const heel = [-1.5, 7.3, 0.1], end = [-4.7, 8.3, -0.35];
  girder(k, heel, end, 0.6, 8);
  growth(k, heel, 0.8, 331, 6);
  for (const [x, z] of [[-0.25, 0.42], [0.35, -0.4]]) k.body(box(0.85, 0.8, 0.7), { at: [end[0] + x, end[1] - 0.5, end[2] + z], rot: [0.1, x, 0.12], m: 'rust' });
  const rng = createRng(341);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4, up = 1 - (i / 12) * 2, d = Math.sqrt(1 - up * up * 0.9) * 0.72, at = [end[0] + Math.cos(a) * d * 1.15, end[1] - 0.6 + up * 0.75, end[2] + Math.sin(a) * d], r = rng.range(0.42, 0.72);
    k.body(ball(r, 1), { at, rot: [i, a, 0], m: i % 4 ? 'membrane' : 'rock', pulse: { pivot: at, k: 0.1, phase: i * 0.4 } });
  }
  sinew(k, [-2.2, 6.4, 0.9], [end[0] + 0.3, end[1] - 0.8, end[2] + 0.5], 0.17, 0.5, {}, 7);
  sinew(k, [-2.3, 6.3, -0.9], [end[0] + 0.3, end[1] - 0.9, end[2] - 0.5], 0.2, 0.6, {}, 7);
  for (let i = 0; i < 5; i++) k.strut('body', [end[0] + 0.5 - i * 0.28, end[1] - 1.2, end[2] + (i % 2 ? 0.4 : -0.4)], [end[0] + 0.5 - i * 0.3, end[1] - 2.3 - (i * 7 % 5) * 0.22, end[2] + (i % 2 ? 0.45 : -0.5)], 0.03, { m: 'joint', taper: 1 });
  for (const t of [0.55, 0.95]) k.strut('body', mast[1], heel.map((v, i) => v + (end[i] - v) * t), 0.03, { m: 'joint', taper: 1 });
  k.mirror((s) => k.body(box(0.6, 0.5, 0.05), { at: [1.3, 6.75, 1.62 * s], rot: [-0.25 * s, 0.35 * s, 0.1], m: 'paint' }));
}
