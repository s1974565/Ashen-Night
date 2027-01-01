import type { Point } from '../../core/math.ts';
import type { Pair } from '../types.ts';
import type { GameMap, Obstacle } from './types.ts';
// Collision and sight against the obstacles of a map: pushing circles out, clear ground, shots and lines of sight.
import { MAP_RULES, OBSTACLE_RULES } from '../../config/index.ts';
import { clamp, lerp, TAU } from '../../core/math.ts';
import { objDist } from '../../core/geom.ts';
import { groundAt } from './ground.ts';
import { deckOver } from './decks.ts';
import { GEOMETRY_STRIDE, bucket, candidates, geoDist, obstaclesNear, CANDIDATES, segSpan } from './obstacles.ts';

const SHEER = new Set(OBSTACLE_RULES.sheer), { brow: BROW } = OBSTACLE_RULES;
const boundary = (map: GameMap, obstacle: Obstacle) => SHEER.has(obstacle.kind) || (!!map.crown && obstacle.kind === 'cliff');
const bears = (map: GameMap, obstacle: Obstacle) => !obstacle.vital && obstacle.kind !== BROW && obstacle.brim === undefined && !boundary(map, obstacle);

export const underFeet = (feet: number) => (obstacle: Obstacle) => obstacle.crest !== undefined && obstacle.crest <= feet;

/** Push a circle out of obstacles above its clearance. Returns the last obstacle that moved it. */
export function resolveObstacles(map: GameMap, obj: Point, wide: number, clear = -1, player = false, climbs = false, passes: ((obstacle: Obstacle) => boolean) | null = null) {
  const geometry = map.index.geo;
  let last = -1;
  const slots = candidates(map, obj.x, obj.y, wide);
  for (let offset = CANDIDATES.lo; offset < CANDIDATES.hi; offset++) {
    const index = slots[offset] * GEOMETRY_STRIDE;
    const obstacle = map.index.objs[slots[offset]], radius = obstacle.brim === undefined ? wide : Math.min(wide, obstacle.brim);
    if (climbs && obstacle.kind === BROW && obstacle.style !== 'sheer') continue;
    if (passes?.(obstacle)) continue;
    if (geometry[index + 8] <= clear && !(player && boundary(map, obstacle))) continue;
    const dx = obj.x - geometry[index], dy = obj.y - geometry[index + 1], rr = geometry[index + 6];
    if (rr > 0) {
      const d2 = dx * dx + dy * dy, lim = rr + radius;
      if (d2 >= lim * lim) continue;
      const distance = Math.sqrt(d2);
      if (distance < 1e-6) obj.x += lim;
      else { obj.x += (dx / distance) * (lim - distance); obj.y += (dy / distance) * (lim - distance); }
      last = slots[offset];
      continue;
    }
    const cosine = geometry[index + 2], sine = geometry[index + 3], hw = geometry[index + 4], hh = geometry[index + 5];
    const lx = dx * cosine + dy * sine, ly = dy * cosine - dx * sine;
    let ex = lx - clamp(lx, -hw, hw), ey = ly - clamp(ly, -hh, hh);
    const e2 = ex * ex + ey * ey;
    if (e2 >= radius * radius) continue;
    if (e2 > 1e-12) {
      const bucketIndex = (radius - Math.sqrt(e2)) / Math.sqrt(e2);
      ex *= bucketIndex; ey *= bucketIndex;
    } else if (hw - Math.abs(lx) < hh - Math.abs(ly)) {
      ex = (lx < 0 ? -1 : 1) * (hw + radius) - lx; ey = 0;
    } else {
      ex = 0; ey = (ly < 0 ? -1 : 1) * (hh + radius) - ly;
    }
    obj.x += ex * cosine - ey * sine;
    obj.y += ex * sine + ey * cosine;
    last = slots[offset];
  }
  return last < 0 ? null : map.index.objs[last];
}

/** The highest obstacle no higher than `top` under a circle (x, y, r), or null. What is `vital` bears nobody, and there is no standing on what only marks where the way ends. */
export function footing(map: GameMap, positionX: number, positionY: number, radius: number, top: number) {
  const obstacleIndex = map.index, geometry = obstacleIndex.geo, ground = map.decks ? groundAt(map, positionX, positionY) : 0;
  let best = -1, high = 0;
  const slots = candidates(map, positionX, positionY, radius);
  for (let offset = CANDIDATES.lo; offset < CANDIDATES.hi; offset++) {
    const slot = slots[offset], { crest } = obstacleIndex.objs[slot], height = crest === undefined ? geometry[slot * GEOMETRY_STRIDE + 8] : crest - ground;
    if (height > high && height <= top && bears(map, obstacleIndex.objs[slot]) && geoDist(geometry, slot * GEOMETRY_STRIDE, positionX, positionY) < radius) { best = slot; high = height; }
  }
  return best < 0 ? null : obstacleIndex.objs[best];
}

/** The vital obstacle under a circle (x, y, r) whose top is no higher than `top`, or null. */
export function vitalUnder(map: GameMap, positionX: number, positionY: number, radius: number, top: number) {
  const obstacleIndex = map.index, geometry = obstacleIndex.geo;
  const slots = candidates(map, positionX, positionY, radius);
  for (let offset = CANDIDATES.lo; offset < CANDIDATES.hi; offset++) {
    const slot = slots[offset];
    if (obstacleIndex.objs[slot].vital && geometry[slot * GEOMETRY_STRIDE + 8] <= top && geoDist(geometry, slot * GEOMETRY_STRIDE, positionX, positionY) < radius) return obstacleIndex.objs[slot];
  }
  return null;
}

/** True if a circle (x, y, r) overlaps any obstacle (spawn / drop placement checks). */
export function overlapsObstacle(map: GameMap, positionX: number, positionY: number, radius = 0, passes?: ((obstacle: Obstacle) => boolean) | null) {
  const geometry = map.index.geo;
  const slots = candidates(map, positionX, positionY, radius);
  for (let offset = CANDIDATES.lo; offset < CANDIDATES.hi; offset++) {
    const slot = slots[offset];
    if (geoDist(geometry, slot * GEOMETRY_STRIDE, positionX, positionY) < radius && !passes?.(map.index.objs[slot])) return true;
  }
  return false;
}

export function clearSurface(map: GameMap, x: number, y: number, radius: number) {
  const deck = map.decks && deckOver(map.decks, x, y);
  return !overlapsObstacle(map, x, y, radius, deck && underFeet(deck.top));
}

/** The nearest place around (x, y), in rings `step` apart, where a circle of radius r touches no obstacle and fits(x, y) holds; `none` if there is none: (x, y) itself. */
type Search = { step: number, reach: number };
export function openGround(map: GameMap, positionX: number, positionY: number, radius: number, search: Search, none?: Pair, fits?: (positionX: number, positionY: number) => boolean): Pair;
export function openGround(
  map: GameMap, positionX: number, positionY: number, radius: number, search: Search, none: Pair | null,
  fits?: (positionX: number, positionY: number) => boolean
): Pair | null;
export function openGround(
  map: GameMap, positionX: number, positionY: number, radius: number,
  { step, reach }: { step: number, reach: number }, none: Pair | null = [positionX, positionY],
  fits: (positionX: number, positionY: number) => boolean = () => true
): Pair | null {
  for (let direction = 0; direction <= reach; direction += step) {
    const count = Math.max(1, Math.ceil((TAU * direction) / step));
    for (let bucketIndex = 0; bucketIndex < count; bucketIndex++) {
      const px = positionX + Math.cos((bucketIndex / count) * TAU) * direction, py = positionY + Math.sin((bucketIndex / count) * TAU) * direction;
      if (px >= radius && py >= radius && px <= map.arena.w - radius && py <= map.arena.h - radius && clearSurface(map, px, py, radius) && fits(px, py)) return [px, py];
    }
  }
  return none;
}

/**
 * The shot-blocking obstacle containing (x, y), or null. With `z` (height above the ground), obstacles lower than z let
 * the shot pass over them; without it height is ignored.
 */
export function shotBlocked(map: GameMap, positionX: number, positionY: number, height?: number) {
  const obstacleIndex = map.index, geometry = obstacleIndex.geo;
  const slots = candidates(map, positionX, positionY, 0);
  for (let offset = CANDIDATES.lo; offset < CANDIDATES.hi; offset++) {
    const slot = slots[offset], index = slot * GEOMETRY_STRIDE;
    if (geometry[index + 7] > 0 && (height === undefined || !(height > geometry[index + 8])) && geoDist(geometry, index, positionX, positionY) <= 0) return obstacleIndex.objs[slot];
  }
  return null;
}

/** Is (x, y) up on a slope that machines keep out of (OBSTACLE_RULES.brow)? */
export function onBrow(map: GameMap, positionX: number, positionY: number) {
  const slots = candidates(map, positionX, positionY, 0);
  for (let offset = CANDIDATES.lo; offset < CANDIDATES.hi; offset++) {
    const obstacle = map.index.objs[slots[offset]];
    if (obstacle.kind === BROW && geoDist(map.index.geo, slots[offset] * GEOMETRY_STRIDE, positionX, positionY) <= 0) return true;
  }
  return false;
}

const { eyes: EYES, step: STEP } = MAP_RULES.sight;

/** Does the ground between the two rise over the line from one to the other? */
function overGround(map: GameMap, x0: number, y0: number, x1: number, y1: number, clear: number) {
  const up = EYES + Math.max(0, clear), z0 = groundAt(map, x0, y0) + up, z1 = groundAt(map, x1, y1) + up, count = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / STEP);
  for (let step = 1; step < count; step++) if (groundAt(map, lerp(x0, x1, step / count), lerp(y0, y1, step / count)) > lerp(z0, z1, step / count)) return true;
  return false;
}

/** True if no shot-blocking obstacle higher than `clear` crosses the segment, nor a steep rise of the ground. */
export function lineOfSight(map: GameMap, x0: number, y0: number, x1: number, y1: number, clear = -1) {
  return clearSegment(map, x0, y0, x1, y1, clear);
}

export function clearApproach(map: GameMap, from: Point, x: number, y: number) {
  return clearSegment(map, from.x, from.y, x, y, 'ground');
}

function clearSegment(map: GameMap, x0: number, y0: number, x1: number, y1: number, clear: number | 'ground') {
  if (map.steep && overGround(map, x0, y0, x1, y1, clear === 'ground' ? 0 : clear)) return false;
  const obstacleIndex = map.index, geometry = obstacleIndex.geo;
  const tick = ++obstacleIndex.tick;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const count = Math.max(1, Math.ceil(len / (obstacleIndex.cell / 2)));
  for (let step = 0; step <= count; step++) {
    const bucketIndex = bucket(obstacleIndex, lerp(x0, x1, step / count), lerp(y0, y1, step / count));
    if (bucketIndex < 0) continue;
    for (let offset = obstacleIndex.start[bucketIndex], index = offset + obstacleIndex.count[bucketIndex]; offset < index; offset++) {
      const item = obstacleIndex.items[offset];
      if (obstacleIndex.stamp[item] === tick) continue;
      obstacleIndex.stamp[item] = tick;
      const base = item * GEOMETRY_STRIDE;
      if (clear !== 'ground' && (!geometry[base + 7] || geometry[base + 8] <= clear)) continue;
      if (segSpan(geometry, base, x0, y0, x1, y1)) return false;
    }
  }
  return true;
}

/** True if a wall that `seals` (OBSTACLE_TUNING) still stands across the segment. */
export function walledOff(map: GameMap, x0: number, y0: number, x1: number, y1: number) {
  const len = Math.hypot(x1 - x0, y1 - y0), count = Math.max(1, Math.ceil(len / 10));
  let across = false;
  obstaclesNear(map, (x0 + x1) / 2, (y0 + y1) / 2, len / 2, (obstacle) => {
    for (let step = 0; obstacle.seals && !across && step <= count; step++) across = objDist(obstacle, lerp(x0, x1, step / count), lerp(y0, y1, step / count)) <= 0;
  });
  return across;
}
