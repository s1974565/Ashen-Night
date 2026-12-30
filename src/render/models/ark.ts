// The ark: { body, glow, lights } and where on it its lamp, the mouth of its gun and its hangars (bays) are, in ark space.
import { ARK } from '../../config/index.ts';
import { createBricks } from './ark/bricks.ts';
import { listArk } from './ark/hull.ts';

export function buildArk() {
  const bricks = createBricks(ARK.look.palette, ARK.look.gain), ports = listArk(bricks);
  return { ...bricks.make(), ...ports };
}
