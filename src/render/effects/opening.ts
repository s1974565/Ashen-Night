// The opening drop from the seat: the air rushing past, how the ground takes the landing, and the ship that jumps to its place. The engines are effects/platform.ts.
import type { World } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Ev } from '../types.ts';
import { OPENING } from '../../config/index.ts';
import { createShipJump } from './shipjump.ts';
import { rgb } from './util.ts';

const { wind } = OPENING;

/** v wrapped into ±size / 2. */
const wrap = (value: number, size: number) => value - size * Math.round(value / size);

/** fx: the effect toolkit; ground: createGround's. */
export function createOpening(fx: Toolkit, ground: ReturnType<typeof import('./ground.ts').createGround>) {
  const { streaks, tracers, camPos } = fx, drawJump = createShipJump(fx, tracers);
  const colors = { wind: rgb(wind.color) };
  const seeds = Float32Array.from({ length: wind.lines * 3 }, Math.random);
  let lastY = 0; // the eye's height a frame ago

  /** Streaks that stand in the air, in a box that goes along with the eye: it falls past them. */
  function drawWind(speed: number) {
    const [wide, high] = wind.box, gain = Math.min(1, speed / wind.full), long = speed * wind.blur;
    if (gain < wind.from) return;
    for (let index = 0; index < seeds.length; index += 3) {
      const dx = wrap(seeds[index] * wide - camPos.x, wide), dz = wrap(seeds[index + 2] * wide - camPos.z, wide);
      if (dx * dx + dz * dz < wind.near * wind.near) continue;
      const posX = camPos.x + dx, posZ = camPos.z + dz, posY = camPos.y + wrap(seeds[index + 1] * high - camPos.y, high);
      streaks.add(posX, posY + long, posZ, posX, posY, posZ, wind.width, colors.wind, wind.gain * gain * gain);
    }
  }

  return {
    handlers: {
      dropLand(ev: Ev<'dropLand'>) { ground.footstep(ev, OPENING.landing.step); },
    },
    draw({ opening, ship }: World, dt: number) {
      drawJump(ship, fx.env.ship.berth);
      const fallen = lastY - camPos.y;
      lastY = camPos.y;
      if (!opening || dt <= 0) return;
      drawWind(fallen / dt);
    },
  };
}
