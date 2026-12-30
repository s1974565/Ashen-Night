// The ark: { body, glow, lights } and where on it its lamp, the mouth of its gun and its hangars (bays) are, in ark space.
import { ARK } from '../../config/index.js';
import { createBricks } from './ark/bricks.js';
import { listArk } from './ark/hull.js';

export function buildArk() {
  const k = createBricks(ARK.look.palette, ARK.look.gain), ports = listArk(k);
  return { ...k.make(), ...ports };
}
