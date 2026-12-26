// 산괴: a strip mine that got up and walked. Terraces of dug-out rock ride on a smelter drum whose furnaces burn through its belly,
// six pylon legs carry it, conveyors and a bucket wheel hang off its flanks. One model unit is 10 m, so that every rail, lamp and
// catwalk keeps a human scale against the 90 m of the whole.
import * as THREE from 'three';
import { VISUALS } from '../../config/index.js';
import { createRng } from '../../core/rng.js';
import { TAU } from '../../core/math.js';
import { ball, box, cone, cyl, ring, tube } from './kit.js';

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
const slab = (rx, rz, h, seed, { seg = 15, rows = 3, lean = 0.1, rough = 0.07 } = {}) => () => {
  const rng = createRng(seed), points = [];
  const at = (row, i) => points[row][i % seg];
  for (let row = 0; row <= rows; row++) {
    const v = row / rows;
    points.push(Array.from({ length: seg }, (_, i) => {
      const a = ((i + rng.range(-0.22, 0.22)) / seg) * TAU, k = 1 - lean * v + rng.range(-rough, rough);
      return [Math.cos(a) * rx * k, h * v + (row && row < rows ? rng.range(-0.1, 0.1) * h : 0), Math.sin(a) * rz * k];
    }));
  }
  const out = [];
  for (let i = 0; i < seg; i++) {
    for (let row = 0; row < rows; row++) out.push(at(row, i), at(row + 1, i), at(row, i + 1), at(row, i + 1), at(row + 1, i), at(row + 1, i + 1));
    out.push([0, h, 0], at(rows, i + 1), at(rows, i));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
};

/** A lattice girder from a to b: four chords `w` apart and a zigzag in between. o goes to every strut. */
function girder(k, a, b, w, bays, o = {}) {
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A);
  const side = new THREE.Vector3(-D.z, 0, D.x);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize().multiplyScalar(w / 2);
  const up = side.clone().cross(D).normalize().multiplyScalar(w / 2);
  const corner = (t, s, u) => A.clone().addScaledVector(D, t).addScaledVector(side, s).addScaledVector(up, u).toArray();
  const thin = { m: 'girder', taper: 1, ...o };
  for (const s of [1, -1]) for (const u of [1, -1]) k.strut('body', corner(0, s, u), corner(1, s, u), w * 0.09, thin);
  for (let i = 0; i < bays; i++) {
    const s = i % 2 ? 1 : -1;
    for (const u of [1, -1]) k.strut('body', corner(i / bays, s, u), corner((i + 1) / bays, -s, u), w * 0.06, thin);
    k.strut('body', corner(i / bays, s, 1), corner((i + 1) / bays, s, -1), w * 0.06, thin);
  }
}

/** A column of square section, h high about the origin, from w0 × d0 at its foot to w1 × d1 at its top; flat faces, bends along its length. */
const block = (w0, d0, w1, d1, h) => () => {
  const geometry = new THREE.BoxGeometry(1, h, 1, 1, 4, 1).toNonIndexed(), at = geometry.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const t = at.getY(i) / h + 0.5;
    at.setX(i, at.getX(i) * (w0 + (w1 - w0) * t));
    at.setZ(i, at.getZ(i) * (d0 + (d1 - d0) * t));
  }
  geometry.computeVertexNormals();
  return geometry;
};

/** Six legs like the piers of a drilling rig: a crusted shoulder, a plated thigh, a braced shin and a flared foot. The front ones can rear. */
function legs(k) {
  FEET.forEach(([x, z, phase, raise], n) => {
    const s = Math.sign(z), out = Math.sign(x);
    const hip = [x * 0.72, 5.15, 1.2 * s], knee = [x * 1.04 + 0.26 * out, 3.45, z * 1.05], ankle = [x, 0.6, z];
    const L = { phase, hip, raise, w: 1 }, KNEE = 0.36, FOOT_W = 0.95;
    /** A part on the segment a → b, whose weights run w0 → w1. */
    const along = (a, b, w0, w1) => {
      const line = new THREE.Vector3(...a).sub(new THREE.Vector3(...b)); // up the leg
      return { h: line.length(), at: a.map((v, i) => (v + b[i]) / 2),
        quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), line.normalize()), leg: { ...L, seg: [a, b, w0, w1] } };
    };
    const on = (t) => ({ at: knee.map((v, i) => v + (ankle[i] - v) * t), leg: { ...L, w: KNEE + (FOOT_W - KNEE) * t } }); // t down the shin
    const thigh = along(hip, knee, 0, KNEE), shin = along(knee, ankle, KNEE, FOOT_W);
    k.body(slab(0.86, 0.72, 1.05, 60 + n, { seg: 9, rows: 2, lean: 0.28, rough: 0.12 }), { at: [hip[0] + 0.12 * out, 4.95, hip[2] + 0.42 * s], m: 'rock' });
    k.body(block(0.62, 0.62, 0.86, 0.72, thigh.h), { ...thigh, m: 'plate' });
    k.body(block(0.72, 0.44, 0.98, 0.5, thigh.h * 0.62), { ...thigh, m: 'armor' });
    // the knee: an axle between two cheeks under a hood
    const joint = on(0);
    k.body(cyl(0.4, 0.4, 0.86, 10), { ...joint, rot: [PI / 2, 0, 0], m: 'steel' });
    for (const side of [0.36, -0.36]) k.body(cyl(0.52, 0.52, 0.16, 10), { ...joint, at: [knee[0], knee[1], knee[2] + side], rot: [PI / 2, 0, 0], m: 'armor' });
    k.glow(ring(0.2, 0.022, 12), { ...joint, at: [knee[0], knee[1], knee[2] + 0.46 * s], c: 'seam' });
    k.body(block(0.95, 0.9, 0.55, 0.62, 0.4), { ...joint, at: [knee[0], knee[1] + 0.42, knee[2]], m: 'plate' });
    // the shin: a pier in a cage of braces, a ram behind it and a ladder of lamps up its side
    k.body(block(0.46, 0.46, 0.7, 0.62, shin.h), { ...shin, m: 'hull' });
    for (const [t, w] of [[0.16, 0.92], [0.42, 0.8], [0.68, 0.74], [0.92, 0.86]]) {
      k.body(block(w, w * 0.92, w * 0.94, w * 0.86, 0.13), { ...on(t), quat: shin.quat, m: 'armor' });
    }
    for (const dx of [-0.4, 0.4]) {
      for (const dz of [-0.36, 0.36]) {
        const top = on(0.14).at, foot = on(0.94).at;
        k.strut('body', [top[0] + dx, top[1], top[2] + dz], [foot[0] + dx * 1.05, foot[1], foot[2] + dz * 1.05], 0.05,
          { m: 'girder', taper: 1, leg: { ...L, w0: on(0.14).leg.w, w1: on(0.94).leg.w } });
      }
      for (const [t, u] of [[0.17, 0.42], [0.43, 0.68], [0.69, 0.91]]) {
        const from = on(t).at, to = on(u).at;
        for (const dz of [-0.36, 0.36]) {
          k.strut('body', [from[0] + dx, from[1], from[2] + dz], [to[0] - dx, to[1], to[2] + dz], 0.028,
            { m: 'girder', taper: 1, leg: { ...L, w0: on(t).leg.w, w1: on(u).leg.w } });
        }
      }
    }
    for (const t of [0.3, 0.56, 0.8]) k.glow(box(0.045, 0.045, 0.045), { ...on(t), at: on(t).at.map((v, i) => v + [0, 0, 0.44 * s][i]), c: 'lamp' });
    k.strut('body', [x * 0.35, 4.35, 1.25 * s], on(0.3).at, 0.12, { m: 'steel', taper: 0.75, seg: 6, leg: { ...L, w0: 0, w1: on(0.3).leg.w } });
    // the foot: a flared pad with spades, earth caked over it
    k.body(block(FOOT.r * 1.7, FOOT.r * 1.6, 0.62, 0.6, 0.5), { at: [x, 0.47, z], m: 'armor', leg: L });
    k.body(slab(FOOT.r * 1.06, FOOT.r, 0.3, 80 + n, { seg: 11, rows: 2, lean: 0.14 }), { at: [x, 0, z], m: 'rock', leg: L });
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.55 + (out > 0 ? 0 : out < 0 ? PI : (PI / 2) * s);
      k.body(block(0.62, 0.3, 0.3, 0.24, 0.3), { at: [x + Math.cos(a) * FOOT.r, 0.15, z + Math.sin(a) * FOOT.r], rot: [0, -a, 0], m: 'steel', leg: L });
    }
  });
}

/** One furnace mouth in the hull at (x, z) facing `yaw`: the fire, its arch, bars across it and the heat on its sill. */
function furnace(k, x, z, yaw, w, h, phase) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const put = (side, up, out) => [x + c * out - s * side, BELLY.y + up, z + s * out + c * side];
  const facing = { rot: [0, -yaw, 0] }, pulse = { pivot: put(0, 0, -0.3), k: 0.05, phase };
  k.glow(box(0.06, h, w), { at: put(0, 0, 0), ...facing, c: 'fire', pulse });
  k.glow(ball(0.34, 1), { at: put(0, -0.12, -0.02), scale: [0.55, h * 1.15, w * 1.2], rot: facing.rot, c: 'hot', pulse: { ...pulse, k: 0.22 } });
  for (const side of [-1, 1]) k.body(box(0.3, h + 0.3, 0.14), { at: put(side * (w / 2 + 0.06), 0, 0.08), ...facing, m: 'armor' });
  k.body(box(0.42, 0.18, w + 0.42), { at: put(0, h / 2 + 0.1, 0.1), ...facing, m: 'armor' });
  k.body(box(0.46, 0.14, w + 0.42), { at: put(0, -h / 2 - 0.08, 0.14), ...facing, m: 'plate' });
  k.glow(box(0.03, 0.05, w * 0.9), { at: put(0, -h / 2 + 0.0, 0.36), ...facing, c: 'seam' });
  for (let i = 0; i < 5; i++) k.body(box(0.06, h, 0.05), { at: put((i / 4 - 0.5) * w * 0.86, 0, 0.12), ...facing, m: 'joint' });
}

/** The smelter: a riveted drum, furnace mouths on every side, the hopper under it that drips slag. */
function smelter(k) {
  const { y, h, x, z } = BELLY;
  k.body(tube(1, 0.93, h, 14), { at: [0, y, 0], scale: [x, 1, z], m: 'hull' });
  for (const up of [-0.5, 0.5]) k.body(ring(1.01, 0.05, 20), { at: [0, y + up * (h - 0.1), 0], rot: [PI / 2, 0, 0], scale: [x, z, 1.6], m: 'armor' });
  k.mirror((s) => {
    MOUTHS.forEach((mx, i) => {
      furnace(k, mx, 1.5 * s, (PI / 2) * s, 0.86, 1.0, i + s);
      // gates: barred ramps that fall open onto the ground side when a pack is let out
      const hinge = { petal: { pivot: [0, HATCH_Y, 1.72 * s], k: 2.1 } };
      for (let j = 0; j < 4; j++) k.body(box(0.15, 0.95, 0.07), { at: [mx + (j / 3 - 0.5) * 0.84, HATCH_Y + 0.42, 1.78 * s], m: 'steel', ...hinge });
      for (const up of [0.12, 0.72]) k.body(box(1.02, 0.09, 0.1), { at: [mx, HATCH_Y + up, 1.82 * s], m: 'plate', ...hinge });
    });
    // pipes that run round the drum between the mouths
    for (const [px, r] of [[0.32, 0.09], [-0.36, 0.07], [0.0, 0.11]]) {
      k.strut('body', [px, y - 1.1, 1.5 * s], [px, y + 1.2, 1.66 * s], r, { m: 'rust', taper: 1, seg: 6 });
    }
  });
  furnace(k, 1.98, 0, 0, 1.35, 1.15, 2); // the maw in front: the beam comes out of it
  furnace(k, -1.98, 0, PI, 0.9, 0.9, 3);
  const maw = { pivot: [2.1, y, 0], k: 0.9 };
  k.glow(ball(0.3, 1), { at: [2.12, y, 0], c: 'hot', pulse: maw });
  for (const s of [1, -1]) { // brow and chin plates part when it charges the beam
    const lip = { pivot: [1.9, y + 0.62 * s, 0], k: 0.55 * s };
    k.body(box(0.72, 0.26, 1.75), { at: [2.35, y + 0.66 * s, 0], rot: [0, 0, -0.22 * s], m: 'armor', head: lip });
    for (let i = 0; i < 4; i++) k.body(cone(0.1, 0.42, 5), { at: [2.6, y + 0.44 * s, (i - 1.5) * 0.4], rot: [s > 0 ? PI : 0, 0, 0], m: 'steel', head: lip });
  }
  // the hopper below, cooling slag glowing in its seams
  k.body(cyl(1.32, 0.62, 0.95, 10), { at: [0, y - h / 2 - 0.4, 0], scale: [1.35, 1, 1], m: 'plate' });
  k.body(cyl(0.6, 0.34, 0.5, 8), { at: [0, y - h / 2 - 1.05, 0], scale: [1.35, 1, 1], m: 'rust' });
  k.glow(ring(0.34, 0.07, 10), { at: [0, y - h / 2 - 1.28, 0], rot: [PI / 2, 0, 0], scale: [1.35, 1, 1], c: 'hot' });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    k.glow(box(0.035, 0.7, 0.05), { at: [Math.cos(a) * 1.36, y - h / 2 - 0.42, Math.sin(a) * 1.0],
      rot: [0.32 * Math.sin(a), -a, -0.32 * Math.cos(a)], c: 'seam' });
  }
}

/** The dug-out mountain: rock terraces with haul roads, lamps along their lips and rubble at their foot. */
function mountain(k) {
  const rng = createRng(77);
  TERRACES.forEach(([y, h, rx, rz, back], i) => {
    k.body(slab(rx, rz, h + 0.06, 31 + i, { seg: 17 - i }), { at: [-back, y, 0], m: 'rock', pivot: [-back, y, 0] });
    const lamps = 13 - i * 2;
    for (let j = 0; j < lamps; j++) { // work lights along the bench
      const a = ((j + 0.3 * (i % 3)) / lamps) * TAU;
      k.glow(box(0.045, 0.045, 0.045), { at: [-back + Math.cos(a) * rx * 0.93, y + h + 0.1, Math.sin(a) * rz * 0.93], c: 'lamp' });
      if (j % 2) {
        k.strut('body', [-back + Math.cos(a) * rx * 0.93, y + h - 0.05, Math.sin(a) * rz * 0.93],
          [-back + Math.cos(a) * rx * 0.93, y + h + 0.1, Math.sin(a) * rz * 0.93], 0.012, { m: 'girder' });
      }
    }
    for (let j = 0; j < 5 - (i >> 1); j++) { // blocks left lying on the bench
      const a = rng.range(0, TAU), r = rng.range(0.13, 0.26);
      k.body(ball(r), { at: [-back + Math.cos(a) * rx * 0.86, y + h, Math.sin(a) * rz * 0.86], scale: [1.2, 0.8, 1], rot: [j, a, i], m: 'rock' });
    }
  });
  CRAGS.forEach(([x, z, y, h, rx, rz], i) => k.body(slab(rx, rz, h, 11 + i, { seg: 9, rows: 4, lean: 0.62, rough: 0.1 }),
    { at: [x, y, z], m: 'rock', pivot: [x, y, z] }));
  // the roots: rock torn out of the ground with it, hanging round the drum
  for (let i = 0; i < 17; i++) {
    const a = ((i + rng.range(-0.3, 0.3)) / 17) * TAU, h = rng.range(0.35, 1.0), r = rng.range(0.3, 0.5);
    k.body(slab(r, r * 0.8, h, 101 + i, { seg: 7, rows: 2, lean: 0.75, rough: 0.12 }),
      { at: [-0.1 + Math.cos(a) * 2.45, 5.5, Math.sin(a) * 1.98], rot: [PI, a, 0], m: 'rock' });
  }
  // ore seams still smouldering in the faces
  for (let i = 0; i < 9; i++) {
    const [y, h, rx, rz, back] = TERRACES[i % 4], a = i * 2.4 + 0.5;
    k.glow(box(0.03, h * 0.42, 0.34), { at: [-back + Math.cos(a) * rx * 0.985, y + h * 0.42, Math.sin(a) * rz * 0.985], rot: [0.35, -a, 0], c: 'seam' });
  }
}

/** Smoke stacks, the headframe on the summit and the slag mortars. */
function works(k) {
  for (const [x, z, top, r] of STACKS) {
    k.body(cyl(r * 0.82, r * 1.25, 2.3, 9), { at: [x, top - 1.15, z], m: 'rust' });
    for (const d of [0.12, 0.9]) k.body(ring(r * (0.9 + d * 0.18), 0.035, 9), { at: [x, top - d, z], rot: [PI / 2, 0, 0], m: 'steel' });
    k.glow(cyl(r * 0.66, r * 0.66, 0.05, 9), { at: [x, top, z], c: 'hot' });
    k.glow(box(0.06, 0.06, 0.06), { at: [x, top - 0.35, z + r], c: 'beacon' });
  }
  // headframe over the shaft, its wheel still turning ore up from inside
  const head = [-0.7, 9.0, 0];
  for (const [dx, dz] of [[0.42, 0.34], [0.42, -0.34], [-0.42, 0.34], [-0.42, -0.34]]) {
    k.strut('body', [head[0] + dx, 8.0, dz], [head[0] + dx * 0.25, 8.85, dz * 0.5], 0.045, { m: 'girder', taper: 1 });
  }
  k.strut('body', [0.55, 7.9, 0], [head[0] + 0.1, 8.8, 0], 0.05, { m: 'girder', taper: 1 });
  k.body(ring(0.2, 0.035, 14), { at: [head[0], 8.78, 0], m: 'steel' });
  k.glow(box(0.07, 0.07, 0.07), { at: [head[0], 8.96, 0], c: 'beacon' });
  for (const [x, z] of LAUNCHERS) {
    const tilt = [z * 0.35, 0, -0.3];
    k.body(cyl(0.17, 0.2, 0.72, 8), { at: [x, 6.98, z], rot: tilt, m: 'joint' });
    k.body(ring(0.19, 0.04, 9), { at: [x + 0.1, 7.32, z * 1.13], rot: [PI / 2 + z * 0.35, 0.3, 0], m: 'steel' });
    k.glow(ball(0.13), { at: [x + 0.1, 7.28, z * 1.13], c: 'hot', pulse: { pivot: [x + 0.1, 7.28, z * 1.13], k: 0.8 } });
  }
}

/** A bucket wheel on a boom ahead, two conveyors that trail behind, scaffolding and catwalks on the flanks. */
function gear(k) {
  const boom = { head: { pivot: [1.9, 5.9, 0.95], k: 0.28 } };
  girder(k, [1.7, 6.0, 0.95], [4.0, 5.1, 1.35], 0.34, 7, boom);
  k.strut('body', [1.3, 7.4, 0.8], [3.7, 5.45, 1.3], 0.03, { m: 'joint', taper: 1, ...boom });
  k.strut('body', [1.3, 7.4, 0.8], [2.7, 5.8, 1.12], 0.03, { m: 'joint', taper: 1, ...boom });
  k.body(ring(0.55, 0.08, 16), { at: [4.15, 5.0, 1.38], m: 'steel', ...boom });
  k.body(cyl(0.2, 0.2, 0.4, 8), { at: [4.15, 5.0, 1.38], rot: [PI / 2, 0, 0], m: 'rust', ...boom });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    k.body(box(0.24, 0.2, 0.34), { at: [4.15 + Math.cos(a) * 0.62, 5.0 + Math.sin(a) * 0.62, 1.38], rot: [0, 0, a + 0.5], m: 'steel', ...boom });
    if (i % 3 === 0) k.strut('body', [4.15, 5.0, 1.38], [4.15 + Math.cos(a) * 0.55, 5.0 + Math.sin(a) * 0.55, 1.38], 0.05, { m: 'girder', ...boom });
  }
  for (const t of [0.3, 0.65, 1]) k.glow(box(0.06, 0.06, 0.06), { at: [1.7 + 2.3 * t, 6.24 - 0.9 * t, 0.95 + 0.4 * t], c: 'lamp', ...boom });
  // conveyors: ore glowing on the belt
  for (const [from, to] of [[[-1.9, 6.1, -1.1], [-4.0, 5.2, -1.95]], [[-1.7, 6.5, 0.9], [-3.45, 7.35, 1.55]]]) {
    girder(k, from, to, 0.3, 7);
    const mid = (t, up) => from.map((v, i) => v + (to[i] - v) * t + (i === 1 ? up : 0));
    k.strut('glow', mid(0.05, 0.17), mid(0.98, 0.17), 0.05, { c: 'seam', taper: 1 });
    k.glow(box(0.07, 0.07, 0.07), { at: mid(1, 0.26), c: 'beacon' });
    k.strut('body', mid(0.75, 0.1), [from[0] * 0.6, from[1] + 1.1, from[2] * 0.7], 0.03, { m: 'joint', taper: 1 });
  }
  k.mirror((s) => { // scaffolds against the terraces, a lamp on each deck
    for (const [x, base, top, z] of [[1.55, 5.45, 7.0, 1.75], [-0.75, 5.45, 7.5, 1.88]]) {
      girder(k, [x, base, z * s], [x, top, (z - 0.42) * s], 0.42, 5);
      for (const t of [0.25, 0.55, 0.85]) {
        const y = base + (top - base) * t, deck = (z - 0.42 * t + 0.2) * s;
        k.body(box(0.8, 0.025, 0.26), { at: [x, y, deck], m: 'rust' });
        k.glow(box(0.04, 0.04, 0.04), { at: [x + 0.36, y + 0.1, deck], c: 'lamp' });
      }
    }
    k.body(box(3.7, 0.03, 0.16), { at: [0, 5.62, 1.98 * s], m: 'rust' }); // the catwalk above the furnaces
    for (let i = 0; i < 9; i++) k.strut('body', [-1.8 + i * 0.45, 5.62, 2.05 * s], [-1.8 + i * 0.45, 5.75, 2.05 * s], 0.009, { m: 'girder', taper: 1 });
    k.strut('body', [-1.85, 5.75, 2.05 * s], [1.85, 5.75, 2.05 * s], 0.01, { m: 'girder', taper: 1 });
    // hanging chains
    for (let i = 0; i < 4; i++) k.strut('body', [-1.5 + i, 3.72, 1.3 * s], [-1.4 + i, 2.55 - (i % 2) * 0.35, 1.36 * s], 0.022, { m: 'joint', taper: 1 });
  });
}

/** Lists every part of the walking mountain on the kit. */
export function massif(k) {
  legs(k);
  smelter(k);
  mountain(k);
  works(k);
  gear(k);
}
