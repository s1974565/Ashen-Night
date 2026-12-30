import type { Position } from './types.ts';
import type { GameMap } from './terrain.ts';
import type { Point } from '../core/math.ts';
// What of the land stands in the way of what the ship sends: the slopes of a valley, a dam (SHIP.reach.land). Shells and beams end there (sim/reach.ts); what is set down comes in steeper, or higher, and over it.
import { SHIP } from '../config/index.ts';
import { alongGate, behindGate } from '../core/world/gate.ts';
import { onWay } from '../core/flight/ship.ts';
import { heightAt } from './terrain.ts';

const { walls: WALLS, deep: DEEP, step: STEP, steep: STEEP, bends: BENDS, rises: RISES, near: NEAR } = SHIP.reach.land, LOOK = 0.03; // s between two looks at the way of a craft

type Wall = Point & { rot: number; hw: number; hh: number; top: number };
const known = new WeakMap<GameMap, { walls: Wall[]; top: number }>(); // by map: {top: the highest there is, walls [{x, y, rot, hw, hh, top}]}
function standing(map: GameMap) {
  let standingWalls = known.get(map);
  if (standingWalls) return standingWalls;
  const walls = map.obstacles.filter((obstacle) => WALLS.includes(obstacle.kind)).map(({ x: worldX, y: worldY, rot, hw, hh, height }) => ({
    x: worldX, y: worldY, rot, hw: hw!, hh: hh!, top: heightAt(map, worldX, worldY) + height
  }));
  standingWalls = { walls, top: Math.max(...walls.map((wall) => wall.top), map.height.data.reduce((most, height) => Math.max(most, height), -Infinity)) };
  known.set(map, standingWalls);
  return standingWalls;
}

const AT = { over: 0, free: 0 }; // scratch
/** How far over what is solid a point {x, y (up), z} is (`over`, < 0: inside it), and how far one can go on from there, over the ground, without meeting any (`free`): no slope is steeper than `steep`. */
function clearance(map: GameMap, walls: Wall[], { x: worldX, y: worldY, z: height }: Position) {
  AT.over = worldY - heightAt(map, worldX, height);
  AT.free = AT.over / STEEP;
  for (const wall of walls) if (wall.top > worldY) {
    const distance = Math.max(Math.abs(alongGate(wall, worldX, height)) - wall.hw, Math.abs(behindGate(wall, worldX, height)) - wall.hh);
    if (distance < 0) AT.over = Math.min(AT.over, worldY - wall.top);
    AT.free = Math.min(AT.free, distance);
  }
  return AT;
}

/** The share of a way that ends at the height `y` at which it goes into the land, or null: farther than `deep` under it, for less is the ground of the place itself. at(u) gives its point {x, y (up), z}, `long`: how far it goes over the ground. */
export function intoLand(map: GameMap, worldY: number, long: number, at: (share: number) => Position) {
  const { top, walls } = standing(map);
  if (top - worldY <= DEEP) return null;
  let before = 0, high = 1;
  for (let index = 0; index < 7; index++) { const mid = (before + high) / 2; if (at(mid).y > top) before = mid; else high = mid; } // up there is nothing
  for (let progress = before; progress < 1; progress = Math.min(1, progress + Math.max(STEP, AT.free) / long)) {
    if (clearance(map, walls, at(progress)).over < -DEEP) {
      let lo = before, hi = progress;
      for (let index = 0; index < 5; index++) { const mid = (lo + hi) / 2; if (clearance(map, walls, at(mid)).over < -DEEP) hi = mid; else lo = mid; }
      return hi;
    }
    before = progress;
  }
  return null;
}

const PATH_POINT = {} as Position, bent = new WeakMap<GameMap, Map<string, number>>(); // scratch; by map: what was found for a way before
/** How much the way of a pod or a canister from `from` to (x, y) bends (SHIP.falls): as always, or as much more as brings it down over what stands before that place. */
export function bendOver(map: GameMap, kind: string, from: Position, worldX: number, worldY: number) {
  const usual = SHIP.falls[kind as keyof typeof SHIP.falls].bend, ground = heightAt(map, worldX, worldY), long = Math.hypot(from.x - worldX, from.z - worldY);
  if (standing(map).top - ground <= DEEP) return usual;
  let found = bent.get(map);
  if (!found) bent.set(map, (found = new Map()));
  const key = [kind, worldX.toFixed(), worldY.toFixed(), (from.x / 100).toFixed(), (from.z / 100).toFixed()].join();
  if (!found.has(key)) found.set(
    key,
    [usual, ...BENDS].find((bend) => intoLand(map, ground, long, (progress) => onWay(kind as keyof typeof SHIP.falls, from, worldX, ground, worldY, progress, PATH_POINT, bend)) === null) ?? BENDS.at(-1)!
  );
  return found.get(key);
}

/** How much higher (`rise`, core/flight/ship.ts) a craft has to fly than by itself on its way to or from the place {x, y}, to pass over the land around it with `room` under it. at(rise, t): where it is t s after it began, {x, y (up), z}; time: how long that takes. */
export function riseOver(map: GameMap, { x: worldX, y: worldY }: Point, room: number, time: number, at: (rise: number, time: number) => Position) {
  const { top, walls } = standing(map);
  if (top - heightAt(map, worldX, worldY) <= DEEP) return 0;
  const clear = (rise: number) => {
    for (let elapsed = 0; elapsed < time; elapsed += LOOK) {
      const pathPoint = at(rise, elapsed);
      if (Math.hypot(pathPoint.x - worldX, pathPoint.z - worldY) > NEAR && clearance(map, walls, pathPoint).over < room) return false;
    }
    return true;
  };
  return RISES.find(clear) ?? RISES.at(-1)!;
}
