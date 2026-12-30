import type { Player, World } from '../types.ts';
import type { Obstacle, GameMap } from '../terrain.ts';
import type { Point } from '../../core/math.ts';
// Over the walls of Reedwater (map.crown): from the top of a wall that is `free` the player steps or jumps down on its outside, and comes back over it with their feet high enough. The inner wall
// is free from the start, for both sides of it are ours; the outer one from the moment its first piece has fallen. A wall that is not holds everybody back at its brim (RAMPART.crown), however high they fly.
import { RAMPART as R } from '../../config/index.ts';
import { NORTH, angleDiff, clamp } from '../../core/math.ts';
import { heightAt } from '../terrain.ts';

const RING: Record<string, 'outer' | 'inner'> = { rampart: 'outer', gatehouse: 'outer', bulwark: 'inner' }, { over, rail, brim } = R.crown;

/** Is this obstacle what stands before the brim of a wall that is free? */
export const isFree = ({ crown }: GameMap) => (crown ? (obstacle: Obstacle) => !!crown.free[RING[obstacle.style!]] : null);

/** So many times as far from the middle of the rings. */
function putAt(player: Player, { x: worldX, y: worldY }: Point, factor: number) {
  player.x = worldX + (player.x - worldX) * factor;
  player.y = worldY + (player.y - worldY) * factor;
}

/** The face of such a wall: down there it stands farther out than on top, and nobody walks into it. One that is not free ends the way at its brim. */
export function heldByFace({ map }: World, player: Player) {
  const { crown } = map;
  if (!crown) return;
  const dx = player.x - crown.x, dy = player.y - crown.y, distance = Math.hypot(dx, dy);
  if (dy > 0) return;
  for (const ring of ['outer', 'inner'] as const) {
    const { r: radius, hh, each, reach, thick, foot, height } = R[ring], brow = radius + rail - hh, out = radius + thick + foot;
    if (distance <= brow || distance >= out || !crown[ring][Math.round(angleDiff(NORTH, Math.atan2(dy, dx)) / each) + reach]) continue;
    if (!crown.free[ring]) return putAt(player, crown, (brow - brim) / distance);
    const below = R.terrace[ring] + over - heightAt(map, player.x, player.y) - player.z, least = brow + (out - brow) * clamp(below / (height * 0.8), 0, 1);
    if (distance < least) putAt(player, crown, least / distance);
    return;
  }
}
