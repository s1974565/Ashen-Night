// First-person models in camera space (−Z forward): the mech's arms, shoulders and hull lip, and the pilot's sidearm (main guns: guns.js).
import * as THREE from 'three';
import { VISUALS } from '../../config/index.js';
import { ball, box, collect, cyl, dome, mergeParts } from './kit.js';
import { ARM, friendly, hazardStripe } from './paint.js';

const PI = Math.PI;
const ALONG = [PI / 2, 0, 0]; // turns a cylinder from +Y to the view axis (Z)

/** Cannon arm housing in worn olive paint. */
function listArm(k) {
  k.body(cyl(2.6, 2.9, 7.5, 10), { at: [0, 0.4, 2.6], rot: ALONG, m: 'paint' }); // elbow drum
  k.body(cyl(2.75, 2.75, 0.5, 10), { at: [0, 0.4, -1.0], rot: ALONG, m: 'steel' });
  k.body(box(5.4, 1.1, 7.6), { at: [0, 3.1, 1.8], rot: [0.1, 0, 0], m: 'paint' }); // top plate
  k.mirror((s) => k.body(box(0.25, 1.15, 7.6), { at: [2.72 * s, 3.1, 1.8], rot: [0.1, 0, 0], m: 'steel' })); // worn edges
  k.body(box(1.2, 0.6, 7.2), { at: [0, 3.85, 1.6], rot: [0.1, 0, 0], m: 'steel' }); // spine ridge
  k.body(box(3.6, 3.2, 7.5), { at: [0, -0.2, -4], m: 'paint' }); // forearm
  k.body(box(4.2, 0.8, 7.0), { at: [0, 1.65, -4.2], rot: [0.05, 0, 0], m: 'paint' });
  k.body(box(4.3, 0.2, 0.25), { at: [0, 2.07, -7.6], m: 'steel' }); // chipped front edge
  k.mirror((s) => k.body(box(0.7, 2.7, 6.4), { at: [2.05 * s, -0.2, -4], rot: [0, 0, 0.12 * s], m: 'paint' }));
  for (let i = 0; i < 3; i++) k.body(box(0.08, 0.5, 0.9 - i * 0.2), { at: [-2.45, 0.4, -2.6 - i * 1.1], m: 'paint', color: '#a8a48e' }); // stencil marks
  hazardStripe(k, [0, 2.12, -6.6], 4.0, 0.12, 1.2, 8);
  k.strut('body', [2.6, -1.6, 3.5], [2.4, -1.0, -6.5], 0.38, { taper: 1, seg: 6, m: 'steel' }); // hydraulic piston
  k.strut('body', [2.6, -1.35, -1.0], [2.4, -1.0, -6.5], 0.6, { taper: 1, seg: 6, m: 'gun' });
  for (let i = 0; i < 4; i++) k.body(box(0.3, 0.55, 0.3), { at: [-2.5, 1.0 - i * 0.55, 0.5 - i * 1.4], m: 'joint' }); // cable clamps
  k.strut('body', [-2.4, 1.3, 4], [-2.4, -0.6, -6.5], 0.22, { taper: 1, m: 'rubber' }); // feed cable
  for (let i = 0; i < 4; i++) k.body(box(0.9, 0.1, 0.5), { at: [-1.2 + i * 0.8, 3.52, 4.6], m: 'joint' }); // vent slats
  k.glow(box(0.2, 0.12, 0.2), { at: [-1.5, 3.5, 3.0], c: 'hot', gain: 0.6 }); // status lamp
  k.glow(box(0.2, 0.12, 0.2), { at: [-1.1, 3.5, 3.0], c: 'glow', gain: 0.5 }); // ready lamp
  k.body(box(3.2, 1.6, 2.2), { at: [0, -2.3, -3], m: 'gun' }); // ammo feed
  k.body(cyl(1.1, 1.1, 4.6, 10), { at: [2.2, -2.0, 0.8], rot: ALONG, m: 'paint' }); // drum
  for (let i = 0; i < 3; i++) k.body(box(2.4, 0.12, 0.3), { at: [2.2, -2.0 + (i - 1) * 0.65, 0.8 - 2.35], m: 'steel' });
  k.body(cyl(2.0, 2.0, 1.6, 10), { at: [0, -0.2, -8.4], rot: ALONG, m: 'steel' }); // barrel mount collar
  for (let i = 0; i < 3; i++) k.body(box(4.3, 0.25, 0.35), { at: [0, -0.2, -7.4 - i * 0.5], m: 'joint' });
}

/** Shoulder rocket pod. */
function listRocketPod(k) {
  k.body(box(4.5, 3.2, 6), { m: 'paint' });
  k.body(box(4.9, 0.5, 6.4), { at: [0, 1.75, 0], m: 'steel' });
  for (let i = 0; i < 6; i++) k.body(cyl(0.45, 0.45, 0.2, 8), { at: [-1.4 + (i % 3) * 1.4, -0.65 + (i >> 1 & 1) * 1.3, -3.05], rot: ALONG, m: 'joint' });
  hazardStripe(k, [0, 1.2, -3.02], 4.2, 0.4, 0.06, 7);
  k.glow(box(0.2, 0.15, 0.15), { at: [1.9, 2.05, -1], c: 'hot', gain: 0.5 });
}

/** What the mech has in first person whatever gun it took out: the arm housing, the shoulders with the ram that ties them to it, the rocket pod. */
export function* buildMechArmsModel(tess = 0) {
  const c = friendly(ARM);
  return {
    arm: yield* collect(c, tess, listArm).build(),
    pod: yield* collect(c, tess, listRocketPod).build(),
    shoulders: yield* buildShoulders(c, tess),
  };
}

/**
 * Both shoulders in one mesh: a heavy pauldron at each lower screen corner and the upper-arm ram reaching down to an
 * elbow ball on the arm housing, so the player feels the mass the guns hang from. Model units at
 * VISUALS.viewModel.mech.scale, origin between the shoulders (x = ±shoulder[0]).
 */
function* buildShoulders(palette, tess) {
  const out = yield* collect(palette, tess, listShoulder).build();
  out.body = yield* mergeParts([out.body, mirrorX(out.body)]);
  return out;
}

/** The right shoulder. */
function listShoulder(k) {
  const V = VISUALS.viewModel.mech;
  const sc = V.scale, x0 = V.shoulder[0] / sc;
  const to = [(V.arm[0] - V.shoulder[0]) / sc, (V.arm[1] + 2 - V.shoulder[1]) / sc, (V.arm[2] + 5 - V.shoulder[2]) / sc]; // arm top
  k.body(ball(6, 1), { at: [x0, 0, 0], scale: [1.0, 0.8, 1.15], m: 'paint' }); // shoulder joint housing
  k.body(dome(8.5, 9, 4), { at: [x0 + 1.5, 2, 0], scale: [1.05, 0.62, 1.3], rot: [0, 0, -0.4], m: 'paint' }); // pauldron
  hazardStripe(k, [x0 - 1, 5.2, -8.8], 7, 0.45, 0.6, 6, [0.55, 0, 0]);
  const end = [x0 + to[0], to[1], to[2]];
  k.strut('body', [x0, -1, 0], end, 2.4, { taper: 0.8, seg: 10, m: 'paint' }); // upper-arm ram
  k.body(ball(2.3, 1), { at: end, m: 'steel' }); // elbow ball joint
}

/** A copy of a non-indexed geometry mirrored across x = 0, with its triangle winding restored. */
function mirrorX(geo) {
  const g = geo.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
  for (const attr of Object.values(g.attributes)) {
    const a = attr.array, n = attr.itemSize;
    for (let t = 0; t < attr.count; t += 3) { // swap the 2nd and 3rd vertex of every triangle
      for (let j = 0; j < n; j++) {
        const i1 = (t + 1) * n + j, i2 = (t + 2) * n + j;
        [a[i1], a[i2]] = [a[i2], a[i1]];
      }
    }
  }
  return g;
}

/**
 * The mech's hull lip seen at the bottom of the view and when looking down: a sloped armour deck in the yaw-only
 * cockpit frame (camera units, origin at the eye, −Z forward), with chipped edges, hazard chevrons and vents.
 */
export function* buildCowlModel(tess = 0) {
  return yield* collect(friendly(ARM), tess, (k) => {
    const C = VISUALS.viewModel.cowl;
    const [y, z] = C.lip;
    const w = C.width, len = -z + C.back;
    const deck = [-C.slope, 0, 0];
    k.body(box(w, 1.0, len), { at: [0, y + 1.3 + Math.sin(C.slope) * len / 2, z + len / 2], rot: deck, m: 'paint' }); // top deck
    for (const t of [0.3, 0.62]) k.body(box(w + 0.1, 1.05, 0.25), { at: [0, y + 1.3 + Math.sin(C.slope) * len * t, z + len * t], rot: deck, m: 'joint' }); // plate seams
    k.body(box(w * 0.35, 1.2, 4), { at: [w * 0.18, y + 1.75 + Math.sin(C.slope) * len * 0.45, z + len * 0.45], rot: deck, m: 'steel' }); // hatch
    k.body(box(w + 0.4, 1.4, 1.0), { at: [0, y, z], m: 'steel' }); // chipped front lip
    hazardStripe(k, [0, y + 0.2, z - 0.55], w - 3, 0.7, 0.1, 10);
    for (const x of [-0.4, 0.4]) k.body(cyl(0.35, 0.35, 0.3, 8), { at: [x * w, y + 0.85, z + 0.6], m: 'steel' }); // bolts
    // glacis: the chest plate sloping down and back under the deck, and the hull sides, so the drop to the ground shows
    const [gy, gz] = C.glacis;
    const gl = Math.hypot(gy - y, gz - z);
    k.body(box(w * 0.9, gl, 1.2), { at: [0, (y + gy) / 2, (z + gz) / 2 - 0.4], rot: [Math.atan2(z - gz, y - gy), 0, 0], m: 'paint' });
    k.mirror((s) => k.body(box(1.2, -gy + y, len * 0.8), { at: [s * (w / 2 + 0.2), (y + gy) / 2 + 1, z + len * 0.45], m: 'paint' }));
  }).build();
}

/** First-person pilot sidearm (camera space, −Z forward, ≈ 8 units long): blackened steel, polymer frame, tritium dots. */
export function* buildPistolModel(tess = 0) {
  return yield* collect(friendly(ARM), tess, (k) => {
    k.body(box(1.1, 1.2, 6.2), { at: [0, 0.4, -2.1], m: 'gun' }); // slide
    for (let i = 0; i < 6; i++) k.body(box(1.14, 0.75, 0.12), { at: [0, 0.45, 0.4 - i * 0.28], m: 'joint' }); // serrations
    k.body(box(1.0, 0.7, 4.2), { at: [0, -0.2, -2.4], m: 'rubber' }); // frame
    k.body(box(0.9, 3, 1.4), { at: [0, -1.5, 0.2], rot: [-0.25, 0, 0], m: 'rubber' });
    k.body(box(0.7, 0.9, 0.3), { at: [0, -0.8, -1.3], m: 'rubber' }); // trigger guard
    k.body(cyl(0.32, 0.32, 1.2, 8), { at: [0, 0.45, -5.6], rot: [PI / 2, 0, 0], m: 'steel' });
    k.body(box(0.2, 0.4, 3.2), { at: [0.56, 0.5, -2.6], m: 'steel' }); // worn slide edge
    k.glow(box(0.12, 0.12, 0.12), { at: [-0.25, 1.06, 0.1], c: 'hot', gain: 0.6 });
    k.glow(box(0.12, 0.12, 0.12), { at: [0.25, 1.06, 0.1], c: 'hot', gain: 0.6 });
    k.glow(box(0.12, 0.14, 0.12), { at: [0, 1.06, -5.0], c: 'hot', gain: 0.7 });
  }).build();
}
