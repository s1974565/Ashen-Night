// What comes out of the swarm's machines when they are hit: lit droplets that fall, and the fine mist they leave in the air.
import { FX } from '../../../config/index.js';
import { TAU } from '../../../core/math.js';
import { rand, pick } from '../util.js';

const I = FX.hit.ichor;

/** Returns {ichor, mist} on the shared toolkit. */
export function createIchor({ droplet, varied }) {
  /** Spurt of n lit ichor droplets from three (x, y, z), falling to floor; (bx, bz) leans it back toward the shooter. */
  function ichor(x, y, z, n, speed, floor, size, c, bx = 0, bz = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, u = rand(0.15, 0.85), sp = speed * rand(0.4, 1.1), s = pick(I.size) * size;
      droplet(x, y, z, (Math.cos(a) * (1 - u * 0.5) + bx) * sp, u * sp, (Math.sin(a) * (1 - u * 0.5) + bz) * sp,
        varied(c, rand(0.7, 1.2)), s * 0.6, s, pick(I.life), 0, 1.2, 0, floor, 0, I.gravity);
    }
  }

  /** Fine ichor mist hanging where a round went in. */
  function mist(x, y, z, n, size, c, floor) {
    for (let i = 0; i < n; i++) {
      const s = pick(I.mistSize) * size;
      droplet(x + rand(-2, 2), y, z + rand(-2, 2), rand(-12, 12), rand(4, 16), rand(-12, 12), c, s * 0.4, s, pick(I.mistLife), 4, 2.2, 0, floor, 0, null, 0.6);
    }
  }

  return { ichor, mist };
}
