import type { Toolkit } from './toolkit.ts';
import type { Giant, Place } from './giants.ts';
import { FX } from '../../config/index.ts';
import { lerp, TAU } from '../../core/math.ts';
import { count, emits, memo, pick, rand, rgb } from './util.ts';

const giantsLook = FX.giants;

/** place(g, ahead, up, right): of giants.ts. */
export function createBulk(fx: Toolkit, place: Place) {
  const { smokePuff, em, ground } = fx;
  const color = memo((css: string) => rgb(css));

  /** Its waist stands in a bank of haze of its own. */
  function mist(giant: Giant, dt: number) {
    const mistLook = giantsLook.mist, [wx, wz] = fx.wind();
    for (let index = emits(mistLook.rate * em * dt); index > 0; index--) {
      const angle = Math.random() * TAU, distance = pick(mistLook.off), [posX, posY, posZ] = place(giant, Math.cos(angle) * distance, pick(mistLook.up), Math.sin(angle) * distance), size = pick(mistLook.size);
      smokePuff(
        posX, posY, posZ, wx + rand(-1, 1) * mistLook.drift, 0, wz + rand(-1, 1) * mistLook.drift,
        color(mistLook.color), size * 0.7, size, pick(mistLook.life), 0, 0.2, 0, 0, 0, null, mistLook.opacity
      );
    }
  }
  /** Ash and snow slide off its back in sheets as a foot comes down. */
  function slide(giant: Giant) {
    const slideLook = giantsLook.slide;
    for (let index = 0; index < slideLook.places; index++) {
      const angle = Math.random() * TAU, up = pick(slideLook.up), out = lerp(...slideLook.out, (up - slideLook.up[0]) / (slideLook.up[1] - slideLook.up[0]));
      for (let slot = count(slideLook.puffs * em, 2); slot > 0; slot--) {
        const second = angle + rand(-1, 1) * slideLook.wide, [posX, posY, posZ] = place(giant, Math.cos(second) * out * 1.25, up, Math.sin(second) * out), size = pick(slideLook.size);
        smokePuff(
          posX, posY, posZ, 0, -rand(0.3, 1) * slideLook.speed, 0, color(slideLook.color), size * 0.3, size,
          pick(slideLook.life), -slideLook.fall, 0.3, rand(0, 0.7), ground(posX, posZ), 0, null,
          slideLook.opacity
        );
      }
    }
  }

  return { mist, slide };
}
