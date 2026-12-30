import type { Kit, PartOptions } from '../kit.ts';
// The excavator that ate its way into the ground where the giant slept, and was eaten: its masts, the boom with the wheel, the arm of buckets and the counterweight have grown into the mountain
// (../massif.ts) and are its limbs now, held by sinews and lumps of flesh. The places are in the model units of the whole.
import * as THREE from 'three';
import { TAU } from '../../core/math.ts';
import { createRng } from '../../core/rng.ts';
import { ball, box, cone, cyl, ring } from '../kit.ts';
import { girder } from './girder.ts';

const PI = Math.PI;

/** Flesh that has grown from a to b: a cord of `n` pieces that hangs `sag` low and is thickest at its ends. */
function sinew(kit: Kit, start: number[], end: number[], radius: number, sag: number, options: PartOptions = {}, count = 5) {
  const at = (progress: number, up = 0) => start.map((value, index) => value + (end[index] - value) * progress - (index === 1 ? sag * 4 * progress * (1 - progress) - up : 0));
  const thick = (progress: number) => radius * (0.55 + 1.8 * (progress - 0.5) ** 2);
  for (let index = 0; index < count; index++) {
    kit.strut('body', at(index / count), at((index + 1) / count), thick(index / count), { m: 'membrane', taper: thick((index + 1) / count) / thick(index / count), seg: 6, ...options });
  }
}

/** Lumps of flesh about a place where iron goes into the body. */
function growth(kit: Kit, [x, y, z]: number[], radius: number, seed: number, count = 5, options: PartOptions = {}) {
  const rng = createRng(seed);
  for (let index = 0; index < count; index++) {
    const angle = (index / count) * TAU + rng.range(-0.4, 0.4), distance = radius * rng.range(0.35, 0.75), size = radius * rng.range(0.45, 0.8);
    kit.body(ball(size, 1), {
      at: [x + Math.cos(angle) * distance, y + rng.range(-0.4, 0.4) * radius, z + Math.sin(angle) * distance],
      scale: [1, rng.range(0.7, 1.2), 1], rot: [index, angle, 0], m: index % 3 ? 'membrane' : 'rock', ...options
    });
  }
}

/** The great wheel at the end of the boom, `r` in radius: it never stops digging. Buckets with teeth all round it, spokes with sinew between them. */
function wheel(kit: Kit, [x, y, z]: number[], radius: number, yaw: number) {
  const spin = { spin: { pivot: [x, y, z], yaw, rate: -0.42 } }, cosine = Math.cos(yaw), sine = Math.sin(yaw);
  /** So far out from the hub at angle a, `side` along the axle. */
  const at = (angle: number, distance: number, side = 0) => [
    x + Math.cos(angle) * distance * cosine + side * sine, y + Math.sin(angle) * distance,
    z - Math.cos(angle) * distance * sine + side * cosine
  ];
  const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), turned = (angle: number) => flat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle));
  for (const side of [-0.17, 0.17]) kit.body(ring(radius * 0.86, radius * 0.055, 26), { at: at(0, 0, side), quat: flat, m: 'steel', ...spin });
  kit.body(ring(radius * 0.5, radius * 0.04, 18), { at: [x, y, z], quat: flat, m: 'rust', ...spin });
  kit.body(
    cyl(radius * 0.2, radius * 0.2, 0.62, 12),
    { at: [x, y, z], quat: flat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), PI / 2)), m: 'paint', ...spin }
  );
  const count = 12;
  for (let index = 0; index < count; index++) {
    const angle = (index / count) * TAU;
    kit.strut('body', at(angle, radius * 0.16, index % 2 ? 0.14 : -0.14), at(angle + 0.09, radius * 0.86, 0), radius * 0.045, { m: index % 4 ? 'girder' : 'paint', taper: 1, ...spin });
    if (index % 3 === 0) sinew(kit, at(angle, radius * 0.3), at(angle + (TAU / count) * 2, radius * 0.8), radius * 0.07, 0, spin, 3);
    kit.body(box(radius * 0.3, radius * 0.3, 0.52), { at: at(angle, radius * 1.0), quat: turned(angle + 0.35), m: index % 5 === 2 ? 'paint' : 'steel', ...spin });
    for (const side of [-0.18, 0, 0.18]) kit.body(cone(radius * 0.055, radius * 0.3, 4), { at: at(angle + 0.17, radius * 1.13, side), quat: turned(angle + 0.62), m: 'steel', ...spin });
  }
}

/** What is left of the machine that ate its way into the ground here, and was eaten: a bucket-wheel excavator, whose booms the mountain uses as limbs. */
export function excavator(kit: Kit) {
  // masts that lean apart, the tallest thing on it, with stays to all that hangs out over the field
  const mast = [[-0.15, 11.6, 0.95], [-1.35, 11.1, -0.75]], feet = [[0.35, 7.3, 0.7], [-0.9, 7.6, -0.45]];
  mast.forEach((top, index) => {
    girder(kit, feet[index], top, 0.36, 9);
    girder(kit, [feet[index][0] - 1.0, feet[index][1] - 0.2, feet[index][2] * 0.4], top, 0.24, 8);
    growth(kit, feet[index], 0.55, 301 + index, 5);
    kit.body(box(0.5, 0.1, 0.5), { at: top, m: 'paint' });
  });
  kit.strut('body', mast[0], mast[1], 0.05, { m: 'girder', taper: 1 });
  // the boom with the wheel, out over its right foreleg
  const root = [0.75, 7.15, 1.3], tip = [5.1, 6.15, 3.0], on = (progress: number, up = 0, off = 0) => root.map((value, index) => value + (tip[index] - value) * progress + (index === 1 ? up : index === 2 ? off : 0));
  girder(kit, root, tip, 0.62, 10, { m: 'girder' });
  growth(kit, root, 0.8, 311, 7);
  growth(kit, on(0.42, -0.2), 0.42, 312, 5);
  sinew(kit, [0.3, 5.9, 1.9], on(0.5, -0.3), 0.2, 0.25, {});
  sinew(kit, [0.9, 5.7, 1.7], on(0.8, -0.3), 0.13, 0.45, {}, 7);
  for (const [progress, len, side] of [[0.2, 0.9, 1], [0.6, 0.7, 1], [0.78, 0.5, -1], [0.34, 0.6, -1]]) { // what is left of its cladding, in the yellow it once had
    const angle = Math.atan2(tip[2] - root[2], tip[0] - root[0]);
    kit.body(box(len, 0.42, 0.035), { at: on(progress, 0, 0.35 * side), rot: [0.08 * side, -angle, -0.22 + progress * 0.1], m: 'paint' });
  }
  for (const progress of [0.25, 0.5, 0.75]) kit.glow(box(0.05, 0.05, 0.05), { at: on(progress, 0.42), c: 'lamp' });
  for (const progress of [0.45, 0.72, 0.97]) kit.strut('body', mast[0], on(progress, 0.3), 0.028, { m: 'joint', taper: 1 });
  wheel(kit, [tip[0] + 0.25, tip[1] - 0.05, tip[2] + 0.1], 1.18, 0.95);
  // the cab the driver sat in, half grown over
  const cab = [1.75, 7.55, 1.95];
  kit.body(box(0.42, 0.36, 0.34), { at: cab, rot: [0, 0.3, 0.12], m: 'paint' });
  kit.glow(box(0.02, 0.17, 0.26), { at: [cab[0] + 0.21, cab[1] + 0.06, cab[2] - 0.06], rot: [0, 0.3, 0.12], c: 'lamp' });
  growth(kit, [cab[0] - 0.2, cab[1] - 0.2, cab[2]], 0.28, 313, 4);
  // the arm on the other side: a chain of buckets for a forelimb, bent like an insect's; it lifts as the mountain draws breath to strike
  const arm = { head: { pivot: [0.9, 6.5, -1.5], k: 0.24 } }, shoulder = [0.9, 6.5, -1.5], elbow = [2.9, 8.7, -3.0], wrist = [4.9, 5.75, -2.75];
  girder(kit, shoulder, elbow, 0.55, 7, arm);
  girder(kit, elbow, wrist, 0.42, 9, arm);
  growth(kit, shoulder, 0.75, 321, 7);
  growth(kit, elbow, 0.5, 322, 6, arm);
  sinew(kit, [0.6, 7.3, -1.3], [2.5, 8.6, -2.75], 0.24, -0.2, arm);
  sinew(kit, [2.5, 8.4, -2.8], [4.3, 6.4, -2.8], 0.15, 0.35, arm, 6);
  kit.body(box(0.9, 0.5, 0.04), { at: [2.1, 7.9, -2.75], rot: [0, 0.64, 0.75], m: 'paint', ...arm });
  kit.body(box(0.6, 0.4, 0.04), { at: [3.75, 7.4, -3.12], rot: [0, 0, -0.95], m: 'paint', ...arm });
  const run = wrist.map((value, index) => value - elbow[index]), slope = Math.atan2(run[1], run[0]);
  for (let index = 0; index < 9; index++) { // the buckets, in a row under the forearm like teeth
    const progress = 0.1 + (index / 8) * 0.88, [x, y, z] = elbow.map((value, cosine) => value + run[cosine] * progress), offsetX = -Math.sin(slope) * -0.42, offsetY = Math.cos(slope) * -0.42;
    kit.body(box(0.27, 0.3, 0.46), { at: [x + offsetX, y + offsetY, z], rot: [0, 0, slope + 0.3], m: index % 4 === 1 ? 'paint' : 'steel', ...arm });
    for (const side of [-0.15, 0.15]) kit.body(cone(0.055, 0.26, 4), { at: [x + offsetX * 1.6 + 0.05, y + offsetY * 1.6, z + side], rot: [0, 0, slope + PI], m: 'steel', ...arm });
  }
  for (let index = 0; index < 4; index++) { // and a hand of shovels
    const angle = (index - 1.5) * 0.34;
    kit.strut('body', wrist, [wrist[0] + 0.62, wrist[1] - 0.85 - (index % 2) * 0.12, wrist[2] + angle * 1.7], 0.13, { m: 'steel', taper: 0.15, ...arm });
  }
  // the counterweight behind: the concrete of it is still there, in a tumour that breathes
  const heel = [-1.5, 7.3, 0.1], end = [-4.7, 8.3, -0.35];
  girder(kit, heel, end, 0.6, 8);
  growth(kit, heel, 0.8, 331, 6);
  for (const [x, z] of [[-0.25, 0.42], [0.35, -0.4]]) kit.body(box(0.85, 0.8, 0.7), { at: [end[0] + x, end[1] - 0.5, end[2] + z], rot: [0.1, x, 0.12], m: 'rust' });
  const rng = createRng(341);
  for (let index = 0; index < 13; index++) {
    const angle = index * 2.4, up = 1 - (index / 12) * 2, distance = Math.sqrt(1 - up * up * 0.9) * 0.72, at = [
      end[0] + Math.cos(angle) * distance * 1.15, end[1] - 0.6 + up * 0.75, end[2] + Math.sin(angle) * distance
    ], radius = rng.range(0.42, 0.72);
    kit.body(ball(radius, 1), { at, rot: [index, angle, 0], m: index % 4 ? 'membrane' : 'rock', pulse: { pivot: at, k: 0.1, phase: index * 0.4 } });
  }
  sinew(kit, [-2.2, 6.4, 0.9], [end[0] + 0.3, end[1] - 0.8, end[2] + 0.5], 0.17, 0.5, {}, 7);
  sinew(kit, [-2.3, 6.3, -0.9], [end[0] + 0.3, end[1] - 0.9, end[2] - 0.5], 0.2, 0.6, {}, 7);
  for (let index = 0; index < 5; index++) kit.strut(
    'body', [end[0] + 0.5 - index * 0.28, end[1] - 1.2, end[2] + (index % 2 ? 0.4 : -0.4)],
    [end[0] + 0.5 - index * 0.3, end[1] - 2.3 - (index * 7 % 5) * 0.22, end[2] + (index % 2 ? 0.45 : -0.5)],
    0.03, { m: 'joint', taper: 1 }
  );
  for (const progress of [0.55, 0.95]) kit.strut('body', mast[1], heel.map((value, index) => value + (end[index] - value) * progress), 0.03, { m: 'joint', taper: 1 });
  kit.mirror((side) => kit.body(box(0.6, 0.5, 0.05), { at: [1.3, 6.75, 1.62 * side], rot: [-0.25 * side, 0.35 * side, 0.1], m: 'paint' }));
}
