import type { Rng } from '../../core/rng.ts';
import type { Kit } from '../../models/kit.ts';
// What stands on the ground of a swarm base: crooked pylons of ash and scrap, and the cables slung between them. One model unit is a
// pylon's height; a cable spans one unit along +X. Thin on purpose: nothing here is cover.
import { VISUALS } from '../../config/index.ts';
import { createRng } from '../../core/rng.ts';
import { TAU } from '../../core/math.ts';
import { ball, box, collect, cone, cyl, ring } from '../../models/kit.ts';

const PI = Math.PI;

/** A pylon's crooked spine: points from the ground up, wandering more the higher they get. */
function spine(rng: Rng, count: number, wander: number) {
  const points = [[0, -0.04, 0]];
  for (let index = 1; index <= count; index++) {
    const [posX, , posZ] = points[index - 1];
    points.push([posX + rng.range(-wander, wander), index / count, posZ + rng.range(-wander, wander)]);
  }
  return points;
}

/** Slag mound at the foot, with embers in its cracks. */
function mound(kit: Kit, rng: Rng, radius: number) {
  for (let index = 0; index < 6; index++) {
    const angle = (index / 6) * TAU + rng.range(-0.3, 0.3), depth = radius * rng.range(0.4, 0.8);
    kit.body(ball(radius * rng.range(0.4, 0.62)), { at: [Math.cos(angle) * depth, 0, Math.sin(angle) * depth], scale: [1, 0.62, 1], rot: [index, angle, 0], m: 'rock' });
    if (index % 2) kit.glow(box(radius * 0.5, 0.008, 0.014), { at: [Math.cos(angle + 0.5) * depth, radius * 0.27, Math.sin(angle + 0.5) * depth], rot: [0.2, angle, 0.3], c: 'seam' });
  }
}

const PARTS = {
  /** A mast grown round a girder, scrap plates riveted on, a lantern of embers caged at its top. */
  mast(kit: Kit) {
    const rng = createRng(5), line = spine(rng, 6, 0.045);
    mound(kit, rng, 0.15);
    for (let index = 1; index < line.length; index++) {
      const width = 0.052 - index * 0.0055;
      kit.strut('body', line[index - 1], line[index], width, { m: index % 2 ? 'rock' : 'rust', taper: 0.82, seg: 6 });
      kit.body(box(width * 3.2, 0.085, width * 0.5), { at: [line[index][0], line[index][1] - 0.07, line[index][2] + width * 0.8],
        rot: [rng.range(-0.3, 0.3), rng.range(0, PI), rng.range(-0.5, 0.5)], m: 'steel' });
      kit.glow(box(0.012, 0.06, 0.012), { at: [line[index][0] + width * 0.9, line[index][1] - 0.1, line[index][2]], rot: [0, 0, 0.1], c: 'seam' });
    }
    const [posX, posY, posZ] = line[6];
    kit.glow(ball(0.034, 1), { at: [posX, posY, posZ], scale: [1, 1.35, 1], c: 'hot' });
    for (let index = 0; index < 5; index++) {
      const angle = (index / 5) * TAU;
      kit.strut('body', [posX + Math.cos(angle) * 0.045, posY - 0.07, posZ + Math.sin(angle) * 0.045],
        [posX + Math.cos(angle) * 0.02, posY + 0.11, posZ + Math.sin(angle) * 0.02], 0.009, { m: 'joint', taper: 0.5 });
    }
    kit.body(ring(0.05, 0.008, 9), { at: [posX, posY - 0.03, posZ], rot: [PI / 2, 0, 0], m: 'steel' });
    // broken arms
    for (const [progress, side] of [[4, 1], [3, -1]]) {
      kit.strut('body', line[progress], [line[progress][0] + 0.13 * side, line[progress][1] + 0.05, line[progress][2] + 0.03], 0.012, { m: 'girder', taper: 0.4 });
    }
  },
  /** Ribs of burnt steel bent together over a pit of embers. */
  claw(kit: Kit) {
    const rng = createRng(9);
    mound(kit, rng, 0.24);
    for (let index = 0; index < 4; index++) {
      const angle = (index / 4) * TAU + rng.range(-0.25, 0.25), top = rng.range(0.75, 1), at = (depth: number, posY: number) => [Math.cos(angle) * depth, posY * top, Math.sin(angle) * depth];
      const rib = [at(0.24, -0.04), at(0.34, 0.38), at(0.27, 0.74), at(0.1, 1)];
      for (let row = 1; row < rib.length; row++) kit.strut('body', rib[row - 1], rib[row], 0.052 - row * 0.012, { m: row === 2 ? 'rust' : 'plate', taper: 0.72, seg: 5 });
      kit.body(cone(0.016, 0.12, 5), { at: rib[3], rot: [rng.range(-0.4, 0.4), 0, rng.range(-0.4, 0.4)], m: 'steel' });
      kit.glow(box(0.012, 0.12, 0.012), { at: at(0.318, 0.42), rot: [0, -angle, 0.1], c: 'seam' });
    }
    kit.glow(ball(0.085, 1), { at: [0, 0.12, 0], scale: [1.2, 0.6, 1.2], c: 'hot' });
    kit.body(cyl(0.05, 0.12, 0.12, 7), { at: [0, 0.03, 0], m: 'rock' });
  },
  /** A sagging cable with a few sparks of light along it. */
  cable(kit: Kit) {
    const count = 8, at = (progress: number) => [progress, -4 * VISUALS.bases.cable.sag * progress * (1 - progress), 0];
    for (let index = 0; index < count; index++) kit.strut('body', at(index / count), at((index + 1) / count), 0.011, { m: 'joint', taper: 1, seg: 5 });
    for (const progress of [0.25, 0.5, 0.75]) {
      kit.body(cyl(0.016, 0.016, 0.05, 6), { at: at(progress), rot: [0, 0, PI / 2], m: 'steel' });
      kit.glow(ball(0.012), { at: [at(progress)[0], at(progress)[1] - 0.018, 0], c: 'seam' });
    }
  },
};

/** The names of everything a base is built of. */
export const BASE_PARTS = Object.keys(PARTS);
/** Step generator: {body, glow, height} of one part. */
export function* buildBaseModel(part: string, tess = 0) {
  return yield* collect({ ...VISUALS.bases.palette, gain: VISUALS.material.enemyGlow }, tess, PARTS[part as keyof typeof PARTS])
    .build({ height: part === 'cable' ? 0.1 : undefined });
}
