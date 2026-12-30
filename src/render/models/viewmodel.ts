import * as pigment from '../../theme/effects.ts';
import type * as Three from 'three';
import type { Kit } from '../../models/kit.ts';
// First-person models in camera space (−Z forward): the mech's arms and shoulders, and the pilot's sidearm (main guns: guns.ts, hull and legs: hull.ts).
import * as THREE from 'three';
import { VISUALS } from '../../config/index.ts';
import { ball, box, collect, cyl, dome, mergeParts } from '../../models/kit.ts';
import { ARM, friendly, hazardStripe } from './paint.ts';

const PI = Math.PI;
const ALONG = [PI / 2, 0, 0]; // turns a cylinder from +Y to the view axis (Z)

/** Cannon arm housing in worn olive paint. */
function listArm(kit: Kit) {
  kit.body(cyl(2.6, 2.9, 7.5, 10), { at: [0, 0.4, 2.6], rot: ALONG, m: 'paint' }); // elbow drum
  kit.body(cyl(2.75, 2.75, 0.5, 10), { at: [0, 0.4, -1.0], rot: ALONG, m: 'steel' });
  kit.body(box(5.4, 1.1, 7.6), { at: [0, 3.1, 1.8], rot: [0.1, 0, 0], m: 'paint' }); // top plate
  kit.mirror((side) => kit.body(box(0.25, 1.15, 7.6), { at: [2.72 * side, 3.1, 1.8], rot: [0.1, 0, 0], m: 'steel' })); // worn edges
  kit.body(box(1.2, 0.6, 7.2), { at: [0, 3.85, 1.6], rot: [0.1, 0, 0], m: 'steel' }); // spine ridge
  kit.body(box(3.6, 3.2, 7.5), { at: [0, -0.2, -4], m: 'paint' }); // forearm
  kit.body(box(4.2, 0.8, 7.0), { at: [0, 1.65, -4.2], rot: [0.05, 0, 0], m: 'paint' });
  kit.body(box(4.3, 0.2, 0.25), { at: [0, 2.07, -7.6], m: 'steel' }); // chipped front edge
  kit.mirror((side) => kit.body(box(0.7, 2.7, 6.4), { at: [2.05 * side, -0.2, -4], rot: [0, 0, 0.12 * side], m: 'paint' }));
  for (let index = 0; index < 3; index++) kit.body(box(0.08, 0.5, 0.9 - index * 0.2), { at: [-2.45, 0.4, -2.6 - index * 1.1], m: 'paint', color: pigment.stone716 }); // stencil marks
  hazardStripe(kit, [0, 2.12, -6.6], 4.0, 0.12, 1.2, 8);
  kit.strut('body', [2.6, -1.6, 3.5], [2.4, -1.0, -6.5], 0.38, { taper: 1, seg: 6, m: 'steel' }); // hydraulic piston
  kit.strut('body', [2.6, -1.35, -1.0], [2.4, -1.0, -6.5], 0.6, { taper: 1, seg: 6, m: 'gun' });
  for (let index = 0; index < 4; index++) kit.body(box(0.3, 0.55, 0.3), { at: [-2.5, 1.0 - index * 0.55, 0.5 - index * 1.4], m: 'joint' }); // cable clamps
  kit.strut('body', [-2.4, 1.3, 4], [-2.4, -0.6, -6.5], 0.22, { taper: 1, m: 'rubber' }); // feed cable
  for (let index = 0; index < 4; index++) kit.body(box(0.9, 0.1, 0.5), { at: [-1.2 + index * 0.8, 3.52, 4.6], m: 'joint' }); // vent slats
  kit.glow(box(0.2, 0.12, 0.2), { at: [-1.5, 3.5, 3.0], c: 'hot', gain: 0.6 }); // status lamp
  kit.glow(box(0.2, 0.12, 0.2), { at: [-1.1, 3.5, 3.0], c: 'glow', gain: 0.5 }); // ready lamp
  kit.body(box(3.2, 1.6, 2.2), { at: [0, -2.3, -3], m: 'gun' }); // ammo feed
  kit.body(cyl(1.1, 1.1, 4.6, 10), { at: [2.2, -2.0, 0.8], rot: ALONG, m: 'paint' }); // drum
  for (let index = 0; index < 3; index++) kit.body(box(2.4, 0.12, 0.3), { at: [2.2, -2.0 + (index - 1) * 0.65, 0.8 - 2.35], m: 'steel' });
  kit.body(cyl(2.0, 2.0, 1.6, 10), { at: [0, -0.2, -8.4], rot: ALONG, m: 'steel' }); // barrel mount collar
  for (let index = 0; index < 3; index++) kit.body(box(4.3, 0.25, 0.35), { at: [0, -0.2, -7.4 - index * 0.5], m: 'joint' });
}

/** Shoulder rocket pod. */
function listRocketPod(kit: Kit) {
  kit.body(box(4.5, 3.2, 6), { m: 'paint' });
  kit.body(box(4.9, 0.5, 6.4), { at: [0, 1.75, 0], m: 'steel' });
  for (let index = 0; index < 6; index++) kit.body(cyl(0.45, 0.45, 0.2, 8), { at: [-1.4 + (index % 3) * 1.4, -0.65 + (index >> 1 & 1) * 1.3, -3.05], rot: ALONG, m: 'joint' });
  hazardStripe(kit, [0, 1.2, -3.02], 4.2, 0.4, 0.06, 7);
  kit.glow(box(0.2, 0.15, 0.15), { at: [1.9, 2.05, -1], c: 'hot', gain: 0.5 });
}

/** What the mech has in first person whatever gun it took out: the arm housing, the shoulders with the ram that ties them to it, the rocket pod. */
export function* buildMechArmsModel(tess = 0) {
  const palette = friendly(ARM);
  return {
    arm: yield* collect(palette, tess, listArm).build(),
    pod: yield* collect(palette, tess, listRocketPod).build(),
    shoulders: yield* buildShoulders(palette, tess),
  };
}

/**
 * Both shoulders in one mesh: a heavy pauldron at each lower screen corner and the upper-arm ram reaching down to an
 * elbow ball on the arm housing, so the player feels the mass the guns hang from. Model units at
 * VISUALS.viewModel.mech.scale, origin between the shoulders (x = ±shoulder[0]).
 */
function* buildShoulders(palette: Parameters<typeof collect>[0], tess: number) {
  const out = yield* collect(palette, tess, listShoulder).build();
  out.body = yield* mergeParts([out.body, mirrorX(out.body)]);
  return out;
}

/** The right shoulder. */
function listShoulder(kit: Kit) {
  const mech = VISUALS.viewModel.mech;
  const sc = mech.scale, x0 = mech.shoulder[0] / sc;
  const to = [(mech.arm[0] - mech.shoulder[0]) / sc, (mech.arm[1] + 2 - mech.shoulder[1]) / sc, (mech.arm[2] + 5 - mech.shoulder[2]) / sc]; // arm top
  kit.body(ball(6, 1), { at: [x0, 0, 0], scale: [1.0, 0.8, 1.15], m: 'paint' }); // shoulder joint housing
  kit.body(dome(8.5, 9, 4), { at: [x0 + 1.5, 2, 0], scale: [1.05, 0.62, 1.3], rot: [0, 0, -0.4], m: 'paint' }); // pauldron
  hazardStripe(kit, [x0 - 1, 5.2, -8.8], 7, 0.45, 0.6, 6, [0.55, 0, 0]);
  const end = [x0 + to[0], to[1], to[2]];
  kit.strut('body', [x0, -1, 0], end, 2.4, { taper: 0.8, seg: 10, m: 'paint' }); // upper-arm ram
  kit.body(ball(2.3, 1), { at: end, m: 'steel' }); // elbow ball joint
}

/** A copy of a non-indexed geometry mirrored across x = 0, with its triangle winding restored. */
function mirrorX(geo: Three.BufferGeometry) {
  const geometry = geo.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
  for (const attr of Object.values(geometry.attributes)) {
    const values = attr.array, count = attr.itemSize;
    for (let offset = 0; offset < attr.count; offset += 3) { // swap the 2nd and 3rd vertex of every triangle
      for (let row = 0; row < count; row++) {
        const i1 = (offset + 1) * count + row, i2 = (offset + 2) * count + row;
        [values[i1], values[i2]] = [values[i2], values[i1]];
      }
    }
  }
  return geometry;
}

/** First-person pilot sidearm (camera space, −Z forward, ≈ 8 units long): blackened steel, polymer frame, tritium dots. */
export function* buildPistolModel(tess = 0) {
  return yield* collect(friendly(ARM), tess, (kit) => {
    kit.body(box(1.1, 1.2, 6.2), { at: [0, 0.4, -2.1], m: 'gun' }); // slide
    for (let index = 0; index < 6; index++) kit.body(box(1.14, 0.75, 0.12), { at: [0, 0.45, 0.4 - index * 0.28], m: 'joint' }); // serrations
    kit.body(box(1.0, 0.7, 4.2), { at: [0, -0.2, -2.4], m: 'rubber' }); // frame
    kit.body(box(0.9, 3, 1.4), { at: [0, -1.5, 0.2], rot: [-0.25, 0, 0], m: 'rubber' });
    kit.body(box(0.7, 0.9, 0.3), { at: [0, -0.8, -1.3], m: 'rubber' }); // trigger guard
    kit.body(cyl(0.32, 0.32, 1.2, 8), { at: [0, 0.45, -5.6], rot: [PI / 2, 0, 0], m: 'steel' });
    kit.body(box(0.2, 0.4, 3.2), { at: [0.56, 0.5, -2.6], m: 'steel' }); // worn slide edge
    kit.glow(box(0.12, 0.12, 0.12), { at: [-0.25, 1.06, 0.1], c: 'hot', gain: 0.6 });
    kit.glow(box(0.12, 0.12, 0.12), { at: [0.25, 1.06, 0.1], c: 'hot', gain: 0.6 });
    kit.glow(box(0.12, 0.14, 0.12), { at: [0, 1.06, -5.0], c: 'hot', gain: 0.7 });
  }).build();
}
