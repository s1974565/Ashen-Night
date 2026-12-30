// What stands on the ground of a swarm base: crooked pylons of ash and scrap, and the cables slung between them. One model unit is a
// pylon's height; a cable spans one unit along +X. Thin on purpose: nothing here is cover.
import { VISUALS } from '../../config/index.js';
import { createRng } from '../../core/rng.js';
import { TAU } from '../../core/math.js';
import { ball, box, collect, cone, cyl, ring } from '../../models/kit.js';

const PI = Math.PI;

/** A pylon's crooked spine: points from the ground up, wandering more the higher they get. */
function spine(rng, n, wander) {
  const points = [[0, -0.04, 0]];
  for (let i = 1; i <= n; i++) {
    const [x, , z] = points[i - 1];
    points.push([x + rng.range(-wander, wander), i / n, z + rng.range(-wander, wander)]);
  }
  return points;
}

/** Slag mound at the foot, with embers in its cracks. */
function mound(k, rng, r) {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + rng.range(-0.3, 0.3), d = r * rng.range(0.4, 0.8);
    k.body(ball(r * rng.range(0.4, 0.62)), { at: [Math.cos(a) * d, 0, Math.sin(a) * d], scale: [1, 0.62, 1], rot: [i, a, 0], m: 'rock' });
    if (i % 2) k.glow(box(r * 0.5, 0.008, 0.014), { at: [Math.cos(a + 0.5) * d, r * 0.27, Math.sin(a + 0.5) * d], rot: [0.2, a, 0.3], c: 'seam' });
  }
}

const PARTS = {
  /** A mast grown round a girder, scrap plates riveted on, a lantern of embers caged at its top. */
  mast(k) {
    const rng = createRng(5), line = spine(rng, 6, 0.045);
    mound(k, rng, 0.15);
    for (let i = 1; i < line.length; i++) {
      const w = 0.052 - i * 0.0055;
      k.strut('body', line[i - 1], line[i], w, { m: i % 2 ? 'rock' : 'rust', taper: 0.82, seg: 6 });
      k.body(box(w * 3.2, 0.085, w * 0.5), { at: [line[i][0], line[i][1] - 0.07, line[i][2] + w * 0.8],
        rot: [rng.range(-0.3, 0.3), rng.range(0, PI), rng.range(-0.5, 0.5)], m: 'steel' });
      k.glow(box(0.012, 0.06, 0.012), { at: [line[i][0] + w * 0.9, line[i][1] - 0.1, line[i][2]], rot: [0, 0, 0.1], c: 'seam' });
    }
    const [x, y, z] = line[6];
    k.glow(ball(0.034, 1), { at: [x, y, z], scale: [1, 1.35, 1], c: 'hot' });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      k.strut('body', [x + Math.cos(a) * 0.045, y - 0.07, z + Math.sin(a) * 0.045],
        [x + Math.cos(a) * 0.02, y + 0.11, z + Math.sin(a) * 0.02], 0.009, { m: 'joint', taper: 0.5 });
    }
    k.body(ring(0.05, 0.008, 9), { at: [x, y - 0.03, z], rot: [PI / 2, 0, 0], m: 'steel' });
    // broken arms
    for (const [t, s] of [[4, 1], [3, -1]]) {
      k.strut('body', line[t], [line[t][0] + 0.13 * s, line[t][1] + 0.05, line[t][2] + 0.03], 0.012, { m: 'girder', taper: 0.4 });
    }
  },
  /** Ribs of burnt steel bent together over a pit of embers. */
  claw(k) {
    const rng = createRng(9);
    mound(k, rng, 0.24);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + rng.range(-0.25, 0.25), top = rng.range(0.75, 1), at = (d, y) => [Math.cos(a) * d, y * top, Math.sin(a) * d];
      const rib = [at(0.24, -0.04), at(0.34, 0.38), at(0.27, 0.74), at(0.1, 1)];
      for (let j = 1; j < rib.length; j++) k.strut('body', rib[j - 1], rib[j], 0.052 - j * 0.012, { m: j === 2 ? 'rust' : 'plate', taper: 0.72, seg: 5 });
      k.body(cone(0.016, 0.12, 5), { at: rib[3], rot: [rng.range(-0.4, 0.4), 0, rng.range(-0.4, 0.4)], m: 'steel' });
      k.glow(box(0.012, 0.12, 0.012), { at: at(0.318, 0.42), rot: [0, -a, 0.1], c: 'seam' });
    }
    k.glow(ball(0.085, 1), { at: [0, 0.12, 0], scale: [1.2, 0.6, 1.2], c: 'hot' });
    k.body(cyl(0.05, 0.12, 0.12, 7), { at: [0, 0.03, 0], m: 'rock' });
  },
  /** A sagging cable with a few sparks of light along it. */
  cable(k) {
    const n = 8, at = (t) => [t, -4 * VISUALS.bases.cable.sag * t * (1 - t), 0];
    for (let i = 0; i < n; i++) k.strut('body', at(i / n), at((i + 1) / n), 0.011, { m: 'joint', taper: 1, seg: 5 });
    for (const t of [0.25, 0.5, 0.75]) {
      k.body(cyl(0.016, 0.016, 0.05, 6), { at: at(t), rot: [0, 0, PI / 2], m: 'steel' });
      k.glow(ball(0.012), { at: [at(t)[0], at(t)[1] - 0.018, 0], c: 'seam' });
    }
  },
};

/** The names of everything a base is built of. */
export const BASE_PARTS = Object.keys(PARTS);
/** Step generator: {body, glow, height} of one part. */
export function* buildBaseModel(part, tess = 0) {
  return yield* collect({ ...VISUALS.bases.palette, gain: VISUALS.material.enemyGlow }, tess, PARTS[part])
    .build({ height: part === 'cable' ? 0.1 : undefined });
}
