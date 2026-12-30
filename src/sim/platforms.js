// The landing platforms that machines have come down on (config/opening.js PLATFORM). They stay where they stand, and nothing but the player's feet minds them
// (player/jump.js): world.platforms [{x, y, yaw, at (world.time as it stood), held (s its clamps hold on)}].
import { PLATFORM } from '../config/index.js';
import { dist2 } from '../core/math.js';

/** One stands at (x, y); held: s for which its clamps still hold what it brought, before the battle's clock runs. */
export function setPlatform(world, x, y, yaw, held = 0) {
  const { platforms: list } = world, there = list.findIndex((o) => dist2(o.x, o.y, x, y) < (2 * PLATFORM.ramp) ** 2);
  if (there >= 0) list.splice(there, 1); // it came down on top of another
  else if (list.length >= PLATFORM.most) list.splice(1, 1); // never the one the player came with
  list.push({ x, y, yaw, at: world.time - held, held });
}
