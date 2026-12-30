// What comes out of the swarm's machines when they are hit: lit droplets that fall, and the fine mist they leave in the air.
import type { Toolkit, Color } from '../toolkit.ts';
import { FX } from '../../../config/index.ts';
import { TAU } from '../../../core/math.ts';
import { rand, pick } from '../util.ts';

export type Wound = ReturnType<typeof createIchor>;

const ichorLook = FX.hit.ichor;

/** Returns {ichor, mist} on the shared toolkit. */
export function createIchor({ droplet, varied }: Toolkit) {
  /** Spurt of n lit ichor droplets from three (x, y, z), falling to floor; (bx, bz) leans it back toward the shooter. */
  function ichor(posX: number, posY: number, posZ: number, count: number, speed: number, floor: number, size: number, color: Color, bx = 0, bz = 0) {
    for (let index = 0; index < count; index++) {
      const angle = Math.random() * TAU, progress = rand(0.15, 0.85), sp = speed * rand(0.4, 1.1), scale = pick(ichorLook.size) * size;
      droplet(posX, posY, posZ, (Math.cos(angle) * (1 - progress * 0.5) + bx) * sp, progress * sp, (Math.sin(angle) * (1 - progress * 0.5) + bz) * sp,
        varied(color, rand(0.7, 1.2)), scale * 0.6, scale, pick(ichorLook.life), 0, 1.2, 0, floor, 0, ichorLook.gravity);
    }
  }

  /** Fine ichor mist hanging where a round went in. */
  function mist(posX: number, posY: number, posZ: number, count: number, size: number, color: Color, floor: number) {
    for (let index = 0; index < count; index++) {
      const scale = pick(ichorLook.mistSize) * size;
      droplet(posX + rand(-2, 2), posY, posZ + rand(-2, 2), rand(-12, 12), rand(4, 16), rand(-12, 12), color, scale * 0.4, scale, pick(ichorLook.mistLife), 4, 2.2, 0, floor, 0, null, 0.6);
    }
  }

  return { ichor, mist };
}
