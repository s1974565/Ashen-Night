import type { World } from './types.ts';
// The landing platforms that machines have come down on (config/fleet/opening.ts PLATFORM). They stay where they stand, and nothing but the player's feet minds them
// (player/jump.ts): world.platforms [{x, y, yaw, at (world.time as it stood), held (s its clamps hold on)}].
import { PLATFORM } from '../config/index.ts';
import { dist2 } from '../core/math.ts';

/** One stands at (x, y); held: s for which its clamps still hold what it brought, before the battle's clock runs. */
export function setPlatform(world: World, worldX: number, worldY: number, yaw: number, held = 0) {
  const { platforms: list } = world, there = list.findIndex((platform) => dist2(platform.x, platform.y, worldX, worldY) < (2 * PLATFORM.ramp) ** 2);
  if (there >= 0) list.splice(there, 1); // it came down on top of another
  else if (list.length >= PLATFORM.most) list.splice(1, 1); // never the one the player came with
  list.push({ x: worldX, y: worldY, yaw, at: world.time - held, held });
}
