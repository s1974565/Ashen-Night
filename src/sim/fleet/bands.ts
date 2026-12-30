import type { Fleet, World } from '../types.ts';
import type { Point } from '../../core/math.ts';
// Who of the fleet strikes where (ARMADA.bands): one band before another, measured northward, where the swarm comes from, from a line that goes along with the player. The
// shells keep to no band: focus.ts.
import { ARMADA } from '../../config/index.ts';
import { clamp, dist2 } from '../../core/math.ts';

const { bands: { town: TOWN, forth: FORTH, follow: FOLLOW }, keep: KEEP } = ARMADA;

/** The y the bands are measured from: where the player is, but never so far south that the town would lie in one, nor all too far north. */
export const frontOf = ({ player, map: { plateau } }: World) => (plateau ? clamp(player.y, plateau.y - TOWN - FORTH, plateau.y - TOWN) : player.y);

/** It follows them slowly: what is on its way was meant for where they were. */
export function followPlayer(world: World, fleet: Fleet, dt: number) {
  fleet.line += clamp(frontOf(world) - fleet.line, -FOLLOW * dt, FOLLOW * dt);
}

/** Where somebody who walks on as they do will be in `t` s. */
export const placeIn = ({ x: worldX, y: worldY, vx, vy }: Point & { vx: number; vy: number }, time: number) => ({ x: worldX + vx * time, y: worldY + vy * time });

/** Is a place too near the player's side for something that lands in `ahead` s? */
export function isOurs(world: World, worldX: number, worldY: number, ahead = 0, { clear, allies }: Pick<typeof KEEP, 'clear' | 'allies'> = KEEP) {
  const player = world.player;
  return dist2(worldX, worldY, player.x + player.vx * ahead, player.y + player.vy * ahead) < clear ** 2 || dist2(worldX, worldY, player.x, player.y) < clear ** 2
    || world.allies.some((ally) => !ally.dead && dist2(worldX, worldY, ally.x, ally.y) < allies ** 2);
}
