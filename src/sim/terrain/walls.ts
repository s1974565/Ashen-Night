import type { GameMap, Obstacle } from './types.ts';
// The walls a line of fire has to get over. Most of what is built stops rounds wherever they meet it (collision.ts: shotBlocked, lineOfSight); the walls, housings and gate towers of a fortress let
// them pass, for people shoot from on top of them, and what fires from beside or behind one has to look over it by itself. A gun that stands fast keeps the list of those around it.
import { dist2 } from '../../core/math.ts';
import { shapeDist } from '../../core/geom.ts';

/** So far around it a gun up on a wall stands on one and the same wall. */
const OWN = 300;
const topOf = (obstacle: Obstacle) => obstacle.base + obstacle.height;

/** The walls within r of a gun at (x, y) that rounds would fly through, but for what it stands on or in. on: height of its feet if it stands on the brow of a wall, whose edge it looks over (sentries.ts), or null. */
export function wallsAround(map: GameMap, positionX: number, positionY: number, radius: number, on: number | null = null) {
  return map.obstacles.filter((obstacle) => obstacle.kind === 'wall' && !obstacle.blocksShots && dist2(obstacle.x, obstacle.y, positionX, positionY) < (radius + obstacle.hw!) ** 2 && shapeDist(obstacle.x, obstacle.y, Math.cos(obstacle.rot), Math.sin(obstacle.rot), obstacle.hw!, obstacle.hh!, 0, positionX, positionY) > 0
    && !(on !== null && topOf(obstacle) <= on + 1 && dist2(obstacle.x, obstacle.y, positionX, positionY) < OWN * OWN));
}

/** Does one of `walls` that still stands rise into the straight line from (x0, y0) at height z0 to (x1, y1) at height z1? */
export function wallBetween(walls: Obstacle[], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  return walls.some((obstacle) => {
    if (obstacle.dead || topOf(obstacle) < Math.min(z0, z1)) return false;
    const cosine = Math.cos(obstacle.rot), sine = Math.sin(obstacle.rot), at = [
      (x0 - obstacle.x) * cosine + (y0 - obstacle.y) * sine,
      (y0 - obstacle.y) * cosine - (x0 - obstacle.x) * sine
    ], way = [(x1 - x0) * cosine + (y1 - y0) * sine, (y1 - y0) * cosine - (x1 - x0) * sine];
    let from = 0, to = 1;
    for (const [index, half] of [obstacle.hw!, obstacle.hh!].entries()) {
      const distance = Math.abs(way[index]) < 1e-9 ? 1e-9 : way[index], angle = (-half - at[index]) / distance, other = (half - at[index]) / distance;
      from = Math.max(from, Math.min(angle, other));
      to = Math.min(to, Math.max(angle, other));
    }
    return from < to && Math.min(z0 + (z1 - z0) * from, z0 + (z1 - z0) * to) < topOf(obstacle);
  });
}
