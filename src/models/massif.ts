import type { Kit } from './kit.ts';
// 산괴: a strip mine that got up and walked. Terraces of dug-out rock ride on a smelter drum whose furnaces burn through its belly, six pylon legs carry it, and the excavator that dug here has grown into it
// (massif/excavator.ts). It glows only where it can be hurt: the furnaces and the hot cracks of the belt around them (`belt` in VISUALS.giants). Its work lights are cold and faint, for scale. One model unit is 15 m, so that every rail, lamp and catwalk keeps a human scale against the 135 m of its back (VISUALS.giants `top`; the masts stand higher).
import * as THREE from 'three';
import { VISUALS } from '../config/index.ts';
import { createRng } from '../core/rng.ts';
import { TAU } from '../core/math.ts';
import { ball, box, cone, cyl, plate, ring, tube } from './kit.ts';
import { excavator } from './massif/excavator.ts';
import { girder } from './massif/girder.ts';

const PI = Math.PI;
const { feet: FEET, foot: FOOT, stacks: STACKS, launchers: LAUNCHERS } = VISUALS.giants.massif;

const BELLY = { y: 4.65, h: 1.9, x: 2.15, z: 1.62 }; // the smelter drum: middle, height, half length and half width
const HATCH_Y = BELLY.y - 0.78; // sill of the furnace mouths, where the gates hinge
const MOUTHS = [1.02, -1.02]; // furnace mouths on each flank, in the gaps between the legs
// terraces of the mountain from the drum up: [height of its foot, thickness, half length, half width, shift back]
const TERRACES = [[5.42, 0.7, 2.85, 2.3, 0.1], [6.08, 0.6, 2.3, 1.85, 0.2], [6.64, 0.58, 1.9, 1.5, 0.34],
  [7.18, 0.55, 1.5, 1.18, 0.5], [7.7, 0.5, 1.06, 0.84, 0.66]];
// what the diggers left of the old summit and its shoulders: [x, z, foot, height, half length, half width]
const CRAGS = [[-1.35, 0.55, 7.4, 1.55, 0.62, 0.5], [-1.95, -0.35, 6.6, 1.5, 0.75, 0.8], [-2.45, 0.9, 5.9, 1.25, 0.7, 0.75],
  [-0.6, 1.75, 5.9, 0.95, 0.8, 0.45], [1.5, -1.6, 5.85, 0.8, 0.75, 0.5], [-2.3, -1.4, 5.8, 1.0, 0.6, 0.6]];

/** A slab of quarried rock: an uneven polygon with a battered face, standing on y = 0 (half length rx, half width rz, height h). */
const slab = (
  rx: number, rz: number, height: number, seed: number,
  { seg = 15, rows = 3, lean = 0.1, rough = 0.07 }: { seg?: number; rows?: number; lean?: number; rough?: number } = {}
) => () => {
  const rng = createRng(seed), points: number[][][] = [];
  const at = (row: number, index: number) => points[row][index % seg];
  for (let row = 0; row <= rows; row++) {
    const value = row / rows;
    points.push(Array.from({ length: seg }, (_, index) => {
      const angle = ((index + rng.range(-0.22, 0.22)) / seg) * TAU, kit = 1 - lean * value + rng.range(-rough, rough);
      return [Math.cos(angle) * rx * kit, height * value + (row && row < rows ? rng.range(-0.1, 0.1) * height : 0), Math.sin(angle) * rz * kit];
    }));
  }
  const out = [];
  for (let index = 0; index < seg; index++) {
    for (let row = 0; row < rows; row++) out.push(at(row, index), at(row + 1, index), at(row, index + 1), at(row, index + 1), at(row + 1, index), at(row + 1, index + 1));
    out.push([0, height, 0], at(rows, index + 1), at(rows, index));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
};

/** A column of square section, h high about the origin, from w0 × d0 at its foot to w1 × d1 at its top; flat faces, bends along its length. */
const block = (w0: number, d0: number, w1: number, d1: number, height: number) => () => {
  const geometry = new THREE.BoxGeometry(1, height, 1, 1, 4, 1).toNonIndexed(), at = geometry.attributes.position;
  for (let index = 0; index < at.count; index++) {
    const progress = at.getY(index) / height + 0.5;
    at.setX(index, at.getX(index) * (w0 + (w1 - w0) * progress));
    at.setZ(index, at.getZ(index) * (d0 + (d1 - d0) * progress));
  }
  geometry.computeVertexNormals();
  return geometry;
};

/** Six legs like the piers of a drilling rig: a crusted shoulder, a plated thigh, a braced shin and a flared foot. The front ones can rear. */
function legs(kit: Kit) {
  FEET.forEach(([x, z, phase, raise], indexOfLeg) => {
    const side = Math.sign(z), out = Math.sign(x);
    const hip = [x * 0.72, 5.15, 1.2 * side], knee = [x * 1.04 + 0.26 * out, 3.45, z * 1.05], ankle = [x, 0.6, z];
    const legData = { phase, hip, raise, w: 1 }, KNEE = 0.36, FOOT_W = 0.95;
    /** A part on the segment a → b, whose weights run w0 → w1. */
    const along = (start: number[], end: number[], w0: number, w1: number) => {
      const line = new THREE.Vector3(...start).sub(new THREE.Vector3(...end)); // up the leg
      return { h: line.length(), at: start.map((value, index) => (value + end[index]) / 2),
        quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), line.normalize()), leg: { ...legData, seg: [start, end, w0, w1] as [number[], number[], number, number] } };
    };
    const on = (progress: number) => ({
      at: knee.map((value, index) => value + (ankle[index] - value) * progress),
      leg: { ...legData, w: KNEE + (FOOT_W - KNEE) * progress }
    }); // t down the shin
    const thigh = along(hip, knee, 0, KNEE), shin = along(knee, ankle, KNEE, FOOT_W);
    kit.body(slab(0.86, 0.72, 1.05, 60 + indexOfLeg, { seg: 9, rows: 2, lean: 0.28, rough: 0.12 }), { at: [hip[0] + 0.12 * out, 4.95, hip[2] + 0.42 * side], m: 'rock' });
    kit.body(block(0.62, 0.62, 0.86, 0.72, thigh.h), { ...thigh, m: 'plate' });
    kit.body(block(0.72, 0.44, 0.98, 0.5, thigh.h * 0.62), { ...thigh, m: 'armor' });
    // the knee: an axle between two cheeks under a hood
    const joint = on(0);
    kit.body(cyl(0.4, 0.4, 0.86, 10), { ...joint, rot: [PI / 2, 0, 0], m: 'steel' });
    for (const side of [0.36, -0.36]) kit.body(cyl(0.52, 0.52, 0.16, 10), { ...joint, at: [knee[0], knee[1], knee[2] + side], rot: [PI / 2, 0, 0], m: 'armor' });
    kit.body(block(0.95, 0.9, 0.55, 0.62, 0.4), { ...joint, at: [knee[0], knee[1] + 0.42, knee[2]], m: 'plate' });
    // the shin: a pier in a cage of braces, a ram behind it and a ladder of lamps up its side
    kit.body(block(0.46, 0.46, 0.7, 0.62, shin.h), { ...shin, m: 'hull' });
    for (const [progress, width] of [[0.16, 0.92], [0.42, 0.8], [0.68, 0.74], [0.92, 0.86]]) {
      kit.body(block(width, width * 0.92, width * 0.94, width * 0.86, 0.13), { ...on(progress), quat: shin.quat, m: 'armor' });
    }
    for (const dx of [-0.4, 0.4]) {
      for (const dz of [-0.36, 0.36]) {
        const top = on(0.14).at, foot = on(0.94).at;
        kit.strut('body', [top[0] + dx, top[1], top[2] + dz], [foot[0] + dx * 1.05, foot[1], foot[2] + dz * 1.05], 0.05,
          { m: 'girder', taper: 1, leg: { ...legData, w0: on(0.14).leg.w, w1: on(0.94).leg.w } });
      }
      for (const [progress, offset] of [[0.17, 0.42], [0.43, 0.68], [0.69, 0.91]]) {
        const from = on(progress).at, to = on(offset).at;
        for (const dz of [-0.36, 0.36]) {
          kit.strut('body', [from[0] + dx, from[1], from[2] + dz], [to[0] - dx, to[1], to[2] + dz], 0.028,
            { m: 'girder', taper: 1, leg: { ...legData, w0: on(progress).leg.w, w1: on(offset).leg.w } });
        }
      }
    }
    for (const progress of [0.3, 0.56, 0.8]) kit.glow(
      box(0.045, 0.045, 0.045),
      { ...on(progress), at: on(progress).at.map((value, index) => value + [0, 0, 0.44 * side][index]), c: 'lamp' }
    );
    kit.strut('body', [x * 0.35, 4.35, 1.25 * side], on(0.3).at, 0.12, { m: 'steel', taper: 0.75, seg: 6, leg: { ...legData, w0: 0, w1: on(0.3).leg.w } });
    // the foot: a flared pad with spades, earth caked over it
    kit.body(block(FOOT.r * 1.7, FOOT.r * 1.6, 0.62, 0.6, 0.5), { at: [x, 0.47, z], m: 'armor', leg: legData });
    kit.body(slab(FOOT.r * 1.06, FOOT.r, 0.3, 80 + indexOfLeg, { seg: 11, rows: 2, lean: 0.14 }), { at: [x, 0, z], m: 'rock', leg: legData });
    for (let index = 0; index < 5; index++) {
      const angle = (index - 2) * 0.55 + (out > 0 ? 0 : out < 0 ? PI : (PI / 2) * side);
      kit.body(block(0.62, 0.3, 0.3, 0.24, 0.3), { at: [x + Math.cos(angle) * FOOT.r, 0.15, z + Math.sin(angle) * FOOT.r], rot: [0, -angle, 0], m: 'steel', leg: legData });
    }
  });
}

/** One furnace mouth in the hull at (x, z) facing `yaw`: the fire, its arch, bars across it and the heat on its sill. */
function furnace(kit: Kit, x: number, z: number, yaw: number, width: number, height: number, phase: number) {
  const cosine = Math.cos(yaw), sine = Math.sin(yaw);
  const put = (side: number, up: number, out: number) => [x + cosine * out - sine * side, BELLY.y + up, z + sine * out + cosine * side];
  const facing = { rot: [0, -yaw, 0] }, pulse = { pivot: put(0, 0, -0.3), k: 0.05, phase };
  kit.glow(box(0.06, height, width), { at: put(0, 0, 0), ...facing, c: 'fire', pulse });
  kit.glow(ball(0.34, 1), { at: put(0, -0.12, -0.02), scale: [0.55, height * 1.15, width * 1.2], rot: facing.rot, c: 'hot', pulse: { ...pulse, k: 0.22 } });
  for (const side of [-1, 1]) kit.body(box(0.3, height + 0.3, 0.14), { at: put(side * (width / 2 + 0.06), 0, 0.08), ...facing, m: 'armor' });
  kit.body(box(0.42, 0.18, width + 0.42), { at: put(0, height / 2 + 0.1, 0.1), ...facing, m: 'armor' });
  kit.body(box(0.46, 0.14, width + 0.42), { at: put(0, -height / 2 - 0.08, 0.14), ...facing, m: 'plate' });
  kit.glow(box(0.03, 0.05, width * 0.9), { at: put(0, -height / 2 + 0.0, 0.36), ...facing, c: 'seam' });
  for (let index = 0; index < 5; index++) kit.body(box(0.06, height, 0.05), { at: put((index / 4 - 0.5) * width * 0.86, 0, 0.12), ...facing, m: 'joint' });
}

// the jaws from the side, shut, [ahead, up]; hinge: where each turns, opens: how far (rad), wide: across, teeth: how many, from: where they stand, rake: how far they lean back into the maw (rad)
const JAWS = [
  {
    hinge: [2.12, 5.5], opens: 0.78, wide: 2.1, teeth: 5, rake: 0.36, from: [2.6, 4.86], points: -1,
    side: [[2.1, 5.62], [2.22, 5.05], [2.46, 4.77], [2.74, 4.81], [2.94, 5.18], [2.84, 5.62]]
  },
  {
    hinge: [2.12, 3.68], opens: -1.18, wide: 1.8, teeth: 4, rake: -0.1, from: [2.46, 3.94], points: 1,
    side: [[2.1, 3.52], [2.5, 3.46], [2.7, 3.68], [2.62, 3.98], [2.36, 4.0], [2.2, 3.88]]
  },
];

/** Its jaws, plates as thick as a house: shut they hang over the maw and leave a slit between their teeth, for the beam they swing wide open. */
function jaws(kit: Kit) {
  for (const { hinge, opens, wide, teeth, rake, from: [x, y], points, side } of JAWS) {
    const gape = { pivot: [...hinge, 0], k: opens };
    kit.body(plate(side, wide, 0.07), { m: 'armor', gape });
    for (const z of [-0.36, 0, 0.36]) kit.body(
      plate(side.map(([angle, end]) => [hinge[0] + (angle - hinge[0]) * 1.07, hinge[1] + (end - hinge[1]) * 1.04]), 0.13, 0.03),
      { at: [0, 0, z * wide], m: 'rust', gape }
    ); // its ribs
    for (let index = 0; index < teeth; index++) {
      const offset = (2 * index) / (teeth - 1) - 1, long = Math.abs(offset) === 1 ? 0.9 : 0.6; // tusks at the corners
      kit.body(
        cone(0.16, long, 5),
        { at: [x - long * 0.42 * Math.sin(rake), y + points * long * 0.42 * Math.cos(rake), offset * (wide / 2 - 0.16)], rot: [points < 0 ? PI : 0, 0, rake], m: 'steel', gape }
      );
    }
    kit.mirror((side) => {
      kit.strut(
        'body', [hinge[0] - 0.2, hinge[1], (wide / 2 + 0.1) * side],
        [x, y - points * 0.24, (wide / 2 + 0.02) * side], 0.1, { m: 'steel', taper: 0.8, seg: 6, gape }
      ); // the arms it hangs on
      kit.body(cyl(0.19, 0.19, 0.24, 9), { at: [...hinge, (wide / 2 + 0.12) * side], rot: [PI / 2, 0, 0], m: 'plate' });
    });
  }
}

/** The smelter: a riveted drum, furnace mouths on every side, the hopper under it that drips slag. */
function smelter(kit: Kit) {
  const { y, h: height, x, z } = BELLY;
  kit.body(tube(1, 0.93, height, 14), { at: [0, y, 0], scale: [x, 1, z], m: 'hull' });
  for (const up of [-0.5, 0.5]) kit.body(ring(1.01, 0.05, 20), { at: [0, y + up * (height - 0.1), 0], rot: [PI / 2, 0, 0], scale: [x, z, 1.6], m: 'armor' });
  kit.mirror((side) => {
    MOUTHS.forEach((mx, index) => {
      furnace(kit, mx, 1.5 * side, (PI / 2) * side, 0.86, 1.0, index + side);
      // gates: barred ramps that fall open onto the ground side when a pack is let out
      const hinge = { petal: { pivot: [0, HATCH_Y, 1.72 * side], k: 2.1 } };
      for (let stepIndex = 0; stepIndex < 4; stepIndex++) kit.body(box(0.15, 0.95, 0.07), { at: [mx + (stepIndex / 3 - 0.5) * 0.84, HATCH_Y + 0.42, 1.78 * side], m: 'steel', ...hinge });
      for (const up of [0.12, 0.72]) kit.body(box(1.02, 0.09, 0.1), { at: [mx, HATCH_Y + up, 1.82 * side], m: 'plate', ...hinge });
    });
    // pipes that run round the drum between the mouths
    for (const [px, radius] of [[0.32, 0.09], [-0.36, 0.07], [0.0, 0.11]]) {
      kit.strut('body', [px, y - 1.1, 1.5 * side], [px, y + 1.2, 1.66 * side], radius, { m: 'rust', taper: 1, seg: 6 });
    }
  });
  furnace(kit, 1.98, 0, 0, 1.35, 1.15, 2); // the maw in front: the beam comes out of it
  furnace(kit, -1.98, 0, PI, 0.9, 0.9, 3);
  const maw = { pivot: [2.1, y, 0], k: 0.5 };
  kit.glow(ball(0.3, 1), { at: [2.12, y, 0], c: 'hot', pulse: maw });
  jaws(kit);
  // the hopper below
  kit.body(cyl(1.32, 0.62, 0.95, 10), { at: [0, y - height / 2 - 0.4, 0], scale: [1.35, 1, 1], m: 'plate' });
  kit.body(cyl(0.6, 0.34, 0.5, 8), { at: [0, y - height / 2 - 1.05, 0], scale: [1.35, 1, 1], m: 'rust' });
  kit.body(ring(0.34, 0.07, 10), { at: [0, y - height / 2 - 1.28, 0], rot: [PI / 2, 0, 0], scale: [1.35, 1, 1], m: 'steel' });
}

/** The dug-out mountain: rock terraces with haul roads, lamps along their lips and rubble at their foot. */
function mountain(kit: Kit) {
  const rng = createRng(77);
  TERRACES.forEach(([y, height, rx, rz, back], index) => {
    kit.body(slab(rx, rz, height + 0.06, 31 + index, { seg: 17 - index }), { at: [-back, y, 0], m: 'rock', pivot: [-back, y, 0] });
    kit.body(
      slab(rx * 0.93, rz * 0.93, 0.07, 51 + index, { seg: 17 - index, rows: 1, rough: 0.05 }),
      { at: [-back, y + height + 0.04, 0], m: 'ash', pivot: [-back, y, 0] }
    ); // what falls here lies on every step
    const lamps = 13 - index * 2;
    for (let stepIndex = 0; stepIndex < lamps; stepIndex++) { // work lights along the bench
      const angle = ((stepIndex + 0.3 * (index % 3)) / lamps) * TAU;
      kit.glow(box(0.045, 0.045, 0.045), { at: [-back + Math.cos(angle) * rx * 0.93, y + height + 0.1, Math.sin(angle) * rz * 0.93], c: 'lamp' });
      if (stepIndex % 2) {
        kit.strut('body', [-back + Math.cos(angle) * rx * 0.93, y + height - 0.05, Math.sin(angle) * rz * 0.93],
          [-back + Math.cos(angle) * rx * 0.93, y + height + 0.1, Math.sin(angle) * rz * 0.93], 0.012, { m: 'girder' });
      }
    }
    for (let stepIndex = 0; stepIndex < 5 - (index >> 1); stepIndex++) { // blocks left lying on the bench
      const angle = rng.range(0, TAU), radius = rng.range(0.13, 0.26);
      kit.body(ball(radius), { at: [-back + Math.cos(angle) * rx * 0.86, y + height, Math.sin(angle) * rz * 0.86], scale: [1.2, 0.8, 1], rot: [stepIndex, angle, index], m: 'rock' });
    }
  });
  CRAGS.forEach(([x, z, y, height, rx, rz], index) => kit.body(slab(rx, rz, height, 11 + index, { seg: 9, rows: 4, lean: 0.62, rough: 0.1 }),
    { at: [x, y, z], m: 'rock', pivot: [x, y, z] }));
  // the roots: rock torn out of the ground with it, hanging round the drum
  for (let index = 0; index < 17; index++) {
    const angle = ((index + rng.range(-0.3, 0.3)) / 17) * TAU, height = rng.range(0.35, 1.0), radius = rng.range(0.3, 0.5);
    kit.body(slab(radius, radius * 0.8, height, 101 + index, { seg: 7, rows: 2, lean: 0.75, rough: 0.12 }),
      { at: [-0.1 + Math.cos(angle) * 2.45, 5.5, Math.sin(angle) * 1.98], rot: [PI, angle, 0], m: 'rock' });
  }
}

/** Smoke stacks, the headframe on the summit and the slag mortars. */
function works(kit: Kit) {
  for (const [x, z, top, radius] of STACKS) {
    kit.body(cyl(radius * 0.82, radius * 1.25, 2.3, 9), { at: [x, top - 1.15, z], m: 'rust' });
    for (const depth of [0.12, 0.9]) kit.body(ring(radius * (0.9 + depth * 0.18), 0.035, 9), { at: [x, top - depth, z], rot: [PI / 2, 0, 0], m: 'steel' });
  }
  // headframe over the shaft, its wheel still turning ore up from inside
  const head = [-0.7, 9.0, 0];
  for (const [dx, dz] of [[0.42, 0.34], [0.42, -0.34], [-0.42, 0.34], [-0.42, -0.34]]) {
    kit.strut('body', [head[0] + dx, 8.0, dz], [head[0] + dx * 0.25, 8.85, dz * 0.5], 0.045, { m: 'girder', taper: 1 });
  }
  kit.strut('body', [0.55, 7.9, 0], [head[0] + 0.1, 8.8, 0], 0.05, { m: 'girder', taper: 1 });
  kit.body(ring(0.2, 0.035, 14), { at: [head[0], 8.78, 0], m: 'steel' });
  for (const [x, z] of LAUNCHERS) {
    const tilt = [z * 0.35, 0, -0.3];
    kit.body(cyl(0.17, 0.2, 0.72, 8), { at: [x, 6.98, z], rot: tilt, m: 'joint' });
    kit.body(ring(0.19, 0.04, 9), { at: [x + 0.1, 7.32, z * 1.13], rot: [PI / 2 + z * 0.35, 0.3, 0], m: 'steel' });
  }
}

/** Two conveyors that trail behind, scaffolding and catwalks on the flanks. */
function gear(kit: Kit) {
  // conveyors
  for (const [from, to] of [[[-1.9, 6.1, -1.1], [-4.0, 5.2, -1.95]], [[-1.7, 6.5, 0.9], [-3.45, 7.35, 1.55]]]) {
    girder(kit, from, to, 0.3, 7);
    const mid = (progress: number, up: number) => from.map((value, index) => value + (to[index] - value) * progress + (index === 1 ? up : 0));
    kit.strut('body', mid(0.05, 0.17), mid(0.98, 0.17), 0.05, { m: 'rust', taper: 1 });
    kit.strut('body', mid(0.75, 0.1), [from[0] * 0.6, from[1] + 1.1, from[2] * 0.7], 0.03, { m: 'joint', taper: 1 });
  }
  kit.mirror((side) => { // scaffolds against the terraces, a lamp on each deck
    for (const [x, base, top, z] of [[1.55, 5.45, 7.0, 1.75], [-0.75, 5.45, 7.5, 1.88]]) {
      girder(kit, [x, base, z * side], [x, top, (z - 0.42) * side], 0.42, 5);
      for (const progress of [0.25, 0.55, 0.85]) {
        const y = base + (top - base) * progress, deck = (z - 0.42 * progress + 0.2) * side;
        kit.body(box(0.8, 0.025, 0.26), { at: [x, y, deck], m: 'rust' });
        kit.glow(box(0.04, 0.04, 0.04), { at: [x + 0.36, y + 0.1, deck], c: 'lamp' });
      }
    }
    kit.body(box(3.7, 0.03, 0.16), { at: [0, 5.62, 1.98 * side], m: 'rust' }); // the catwalk above the furnaces
    for (let index = 0; index < 9; index++) kit.strut('body', [-1.8 + index * 0.45, 5.62, 2.05 * side], [-1.8 + index * 0.45, 5.75, 2.05 * side], 0.009, { m: 'girder', taper: 1 });
    kit.strut('body', [-1.85, 5.75, 2.05 * side], [1.85, 5.75, 2.05 * side], 0.01, { m: 'girder', taper: 1 });
    // hanging chains
    for (let index = 0; index < 4; index++) kit.strut('body', [-1.5 + index, 3.72, 1.3 * side], [-1.4 + index, 2.55 - (index % 2) * 0.35, 1.36 * side], 0.022, { m: 'joint', taper: 1 });
  });
}

/** Lists every part of the walking mountain on the kit. */
export function massif(kit: Kit) {
  legs(kit);
  smelter(kit);
  mountain(kit);
  works(kit);
  excavator(kit);
  gear(kit);
}
