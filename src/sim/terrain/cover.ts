import type { Pair } from '../types.ts';
import type { GameMap, Obstacle } from './types.ts';
// What stands between a giant and whoever it strikes at: the ground, a flood door under its bridge, rock, the walls of a fortress and whatever is built large enough. What is small, thin or low is none.
import { ENEMY_AI } from '../../config/index.ts';
import { lerp } from '../../core/math.ts';
import { heightAt } from './ground.ts';
import { bucket, GEOMETRY_STRIDE, segSpan } from './obstacles.ts';

const COVER = ENEMY_AI.cover, WALLS = new Set(COVER.walls), HALVINGS = 5;

const isCover = (obstacle: Obstacle) => (obstacle.style !== undefined && WALLS.has(obstacle.style) || (obstacle.blocksShots && obstacle.height >= COVER.height && Math.min(
  obstacle.r ?? Infinity, obstacle.hw ?? Infinity, obstacle.hh ?? Infinity
) >= COVER.half));

/** The share of the way from origin to target, both [x, y, height], at which the ground rises over it before `end`, or 1. */
function groundOn(map: GameMap, origin: readonly number[], target: readonly number[], length: number, end: number) {
  const over = (fraction: number) => heightAt(map, lerp(origin[0], target[0], fraction), lerp(origin[1], target[1], fraction)) > lerp(origin[2], target[2], fraction);
  for (let distance = COVER.step; distance < end; distance += COVER.step) {
    if (!over(distance / length)) continue;
    let lo = (distance - COVER.step) / length, hi = distance / length;
    for (let index = 0; index < HALVINGS; index++) { const mid = (lo + hi) / 2; if (over(mid)) hi = mid; else lo = mid; }
    return hi;
  }
  return 1;
}

/** The same for what stands on it, but for `but`. */
function builtOn(map: GameMap, origin: readonly number[], target: readonly number[], length: number, end: number, but: Obstacle | null) {
  const obstacleIndex = map.index, tick = ++obstacleIndex.tick, count = Math.max(1, Math.ceil(length / (obstacleIndex.cell / 2))), most = end / length;
  let first = 1;
  for (let step = 0; step <= count && (step - 1) / count < Math.min(first, most); step++) {
    const bucketIndex = bucket(obstacleIndex, lerp(origin[0], target[0], step / count), lerp(origin[1], target[1], step / count));
    if (bucketIndex < 0) continue;
    for (let offset = obstacleIndex.start[bucketIndex], index = offset + obstacleIndex.count[bucketIndex]; offset < index; offset++) {
      const slot = obstacleIndex.items[offset], obstacle = obstacleIndex.objs[slot];
      if (obstacleIndex.stamp[slot] === tick) continue;
      obstacleIndex.stamp[slot] = tick;
      if (obstacle === but || !isCover(obstacle)) continue;
      const span = segSpan(obstacleIndex.geo, slot * GEOMETRY_STRIDE, origin[0], origin[1], target[0], target[1]);
      if (!span) continue;
      const top = (obstacle.base ?? heightAt(map, obstacle.x, obstacle.y)) + obstacle.height, [from, to] = span, fall = target[2] - origin[2];
      const fraction = origin[2] + fall * from < top ? from : fall < 0 ? (top - origin[2]) / fall : 1; // it comes in over the top and goes down into it
      if (fraction <= to && fraction < most) first = Math.min(first, fraction);
    }
  }
  return first;
}

/** The share of the straight way from origin to target, both [x, y, height], at which something stops it; 1 for nothing. spare: so near to the target nothing counts any more (whoever stands there may lean on it); but: an obstacle that is no cover, the one it is for. */
export function coverOn(map: GameMap, origin: readonly number[], target: readonly number[], { spare = 0, but = null }: { spare?: number, but?: Obstacle | null } = {}) {
  const length = Math.hypot(target[0] - origin[0], target[1] - origin[1]), end = length - spare;
  if (end <= 0) return 1;
  return Math.min(groundOn(map, origin, target, length, end), builtOn(map, origin, target, length, end, but));
}

/** Where what flies in a high arc from (x0, y0) to (x, y) comes down: there, or on the first ridge or roof in the last of its way (ENEMY_AI.cover.lob). [x, y] */
export function landsAt(map: GameMap, x0: number, y0: number, positionX: number, positionY: number): Pair {
  const { back, steep } = COVER.lob, distance = Math.hypot(positionX - x0, positionY - y0), count = Math.min(back, distance) / (distance || 1), height = heightAt(map, positionX, positionY), from = [lerp(positionX, x0, count), lerp(positionY, y0, count), height + count * distance * steep];
  const fraction = coverOn(map, from, [positionX, positionY, height], { spare: COVER.step });
  return fraction < 1 ? [lerp(from[0], positionX, fraction), lerp(from[1], positionY, fraction)] : [positionX, positionY];
}
