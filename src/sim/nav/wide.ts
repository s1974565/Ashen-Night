import type { Point } from '../../core/math.ts';
import type { Enemy, World } from '../types.ts';
import type { Direction, Route } from './types.ts';
// The ground as the giants of the swarm see it (ENEMIES strides): what stands on it they walk over or grind down, but they never go up a rock face or a valley wall. A cell nearer than NAV.wide.room to one
// is closed to the middle of their body; from there to `clear` it is dear, so that they walk down the middle of a valley and not along its side.
import { ENEMIES, NAV, OBSTACLE_RULES, SLICE } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { oursOnFoot } from '../quarry.ts';
import { rasterize } from '../terrain.ts';
import { createFlows } from './flows.ts';
import { DX, DY, STEP, createLinks } from './ground.ts';

const WIDE = NAV.wide, STEEP = new Set(OBSTACLE_RULES.steep);

/** How far every cell is from the nearest rock face, at most W.clear. */
function* roomOf({ grid, cols, rows }: { grid: Uint8Array, cols: number, rows: number }, cell: number) {
  const room = new Float32Array(cols * rows).fill(WIDE.clear), edge: number[] = [];
  for (let slot = 0; slot < grid.length; slot++) if (grid[slot]) { room[slot] = 0; edge.push(slot); }
  for (let index = 0; index < edge.length; index++) { // the nearest first, or nearly: a cell that is reached again by a shorter way is looked at again
    if (index % SLICE.navCells === 0) yield;
    const slot = edge[index], column = slot % cols, row = (slot - column) / cols;
    for (let direction = 0; direction < 8; direction++) {
      const nc = column + DX[direction], nr = row + DY[direction], middle = nr * cols + nc, far = room[slot] + STEP[direction] * cell;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || far >= room[middle]) continue;
      room[middle] = far;
      edge.push(middle);
    }
  }
  return room;
}

/** Step generator: the ways of the giants over world.map. */
export function* buildWide(world: World) {
  const { cell } = NAV, { map, arena: { w: width, h: height } } = world, raster = rasterize(map, cell, 0, undefined, (obstacle) => STEEP.has(obstacle.kind)), { cols, rows } = raster, count = cols * rows;
  yield;
  const room = yield* roomOf(raster, cell), cost = room.map((direction) => (direction < WIDE.room ? WIDE.shut : 1 + WIDE.dear * (1 - (direction - WIDE.room) / (WIDE.clear - WIDE.room))));
  const blocked = new Uint8Array(count); // none: whoever stands on rock is led off it, and where no other way is left the field goes over it, but nobody does (keep)
  const { createStream, down, toward } = createFlows({ cell, cols, rows, n: count, blocked, cost, ...createLinks({ cols, rows, blocked }) }, world.arena);
  const player = createStream(() => [{ x: world.player.x, y: world.player.y }], NAV.interval), ours = createStream(() => oursOnFoot(world), NAV.oursInterval), places = new Map<string, Route>();

  /** May the middle of a giant be there? */
  const open = (positionX: number, positionY: number) => positionX < 0 || positionY < 0 || positionX >= width || positionY >= height || room[clamp(Math.floor(positionY / cell), 0, rows - 1) * cols + clamp(Math.floor(positionX / cell), 0, cols - 1)] >= WIDE.room;

  /** The way to a place that stays where it is, kept for the next who asks. */
  function wayTo({ x: positionX, y: positionY }: Point) {
    const key = `${Math.round(positionX)},${Math.round(positionY)}`;
    if (!places.has(key)) places.set(key, toward({ x: positionX, y: positionY }));
    return places.get(key)!;
  }

  /** Where one goes from (x, y) down a field, to `goal` if it has only one: the unit vector to a point some way along it, so that nobody walks from cell to cell. */
  function ahead(step: Direction, goal: Point | null, positionX: number, positionY: number): [number, number] {
    let ax = positionX, ay = positionY;
    for (let index = 0; index < WIDE.ahead && !(goal && (goal.x - ax) ** 2 + (goal.y - ay) ** 2 < cell * cell); index++) {
      const [dx, dy] = step(ax, ay);
      ax += dx * cell;
      ay += dy * cell;
    }
    const dx = ax - positionX, dy = ay - positionY, distance = Math.hypot(dx, dy);
    return distance > 1 ? [dx / distance, dy / distance] : [0, 0];
  }
  const onPlayer = (positionX: number, positionY: number) => down(player.field, world.player, positionX, positionY), onOurs = (positionX: number, positionY: number) => down(ours.field, null, positionX, positionY);

  return {
    open,
    update(deltaTime: number) {
      if (!world.bigEnemies?.some((enemy) => ENEMIES[enemy.type].strides && !enemy.dead)) return;
      player.update(deltaTime);
      ours.update(deltaTime);
    },
    toPlayer: (positionX: number, positionY: number) => ahead(onPlayer, world.player, positionX, positionY),
    /** Toward the nearest of the rest of the player's side. */
    toOurs: (positionX: number, positionY: number) => ahead(onOurs, null, positionX, positionY),
    /** Toward a place {x, y} that stays. */
    to: (place: Point, positionX: number, positionY: number) => ahead(wayTo(place).dir, place, positionX, positionY),
    /** Puts back a body that has got onto rock from open ground (e.onGround: where it last stood on it), along the face where that can be. */
    keep(enemy: Enemy) {
      if (open(enemy.x, enemy.y)) {
        (enemy.onGround ??= [0, 0])[0] = enemy.x;
        enemy.onGround[1] = enemy.y;
      } else if (enemy.onGround) {
        const [positionX, positionY] = enemy.onGround;
        if (open(enemy.x, positionY)) enemy.y = positionY;
        else if (open(positionX, enemy.y)) enemy.x = positionX;
        else [enemy.x, enemy.y] = enemy.onGround;
      }
    },
  };
}
