// The opening drop from the seat: the air rushing past, how the ground takes the landing, and the ship that jumps to its place. The engines are effects/platform.js.
import { OPENING } from '../../config/index.js';
import { createShipJump } from './shipjump.js';
import { rgb } from './util.js';

const { wind: W } = OPENING;

/** v wrapped into ±size / 2. */
const wrap = (v, size) => v - size * Math.round(v / size);

/** fx: the effect toolkit; ground: createGround's. */
export function createOpening(fx, ground) {
  const { streaks, tracers, camPos } = fx, drawJump = createShipJump(fx, tracers);
  const C = { wind: rgb(W.color) };
  const seeds = Float32Array.from({ length: W.lines * 3 }, Math.random);
  let lastY = 0; // the eye's height a frame ago

  /** Streaks that stand in the air, in a box that goes along with the eye: it falls past them. */
  function drawWind(speed) {
    const [wide, high] = W.box, k = Math.min(1, speed / W.full), long = speed * W.blur;
    if (k < W.from) return;
    for (let i = 0; i < seeds.length; i += 3) {
      const dx = wrap(seeds[i] * wide - camPos.x, wide), dz = wrap(seeds[i + 2] * wide - camPos.z, wide);
      if (dx * dx + dz * dz < W.near * W.near) continue;
      const x = camPos.x + dx, z = camPos.z + dz, y = camPos.y + wrap(seeds[i + 1] * high - camPos.y, high);
      streaks.add(x, y + long, z, x, y, z, W.width, C.wind, W.gain * k * k);
    }
  }

  return {
    handlers: {
      dropLand(ev) { ground.footstep(ev, OPENING.landing.step); },
    },
    draw({ opening: o, ship }, dt) {
      drawJump(ship, fx.env.ship.berth);
      const fallen = lastY - camPos.y;
      lastY = camPos.y;
      if (!o || dt <= 0) return;
      drawWind(fallen / dt);
    },
  };
}
