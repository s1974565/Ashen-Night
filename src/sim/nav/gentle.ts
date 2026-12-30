import type { Pair, World } from '../types.ts';
// The gentlest way over the heights of the land from one place to another, for what walks where nobody else does: along the top of a rock and down it over its shelves, not off its edge.
import { MinHeap } from '../../core/heap.ts';
import { clamp } from '../../core/math.ts';
import { heightAt } from '../terrain.ts';
import { DX, DY, STEP } from './ground.ts';

const CELL = 50, EASY = 0.35; // units; the slope that costs as much again as the way itself, one much steeper is a wall

const cellsOf = ({ arena: { w: width, h: height } }: World) => {
  const cols = Math.ceil(width / CELL), rows = Math.ceil(height / CELL);
  return {
    cols, rows,
    at: (positionX: number, positionY: number) => clamp(Math.floor(positionY / CELL), 0, rows - 1) * cols + clamp(Math.floor(positionX / CELL), 0, cols - 1),
    place: (slot: number): Pair => [((slot % cols) + 0.5) * CELL, (Math.floor(slot / cols) + 0.5) * CELL]
  };
};

/** The highest place within r of (x, y). */
export function topNear(world: World, [positionX, positionY]: readonly number[], radius: number) {
  let best: Pair = [positionX, positionY], high = -Infinity;
  for (let offsetY = -radius; offsetY <= radius; offsetY += CELL) for (let offsetX = -radius; offsetX <= radius; offsetX += CELL) {
    const height = offsetX * offsetX + offsetY * offsetY <= radius * radius ? heightAt(world.map, positionX + offsetX, positionY + offsetY) : -Infinity;
    if (height > high) [best, high] = [[positionX + offsetX, positionY + offsetY], height];
  }
  return best;
}

/** [[x, y], ...] from beside `from` to `to`. */
export function gentleWay(world: World, from: Pair, to: Pair) {
  const { cols, rows, at, place } = cellsOf(world), start = at(...from), goal = at(...to), high = new Float32Array(cols * rows).fill(NaN);
  const cost = new Float64Array(cols * rows).fill(Infinity), back = new Int32Array(cols * rows).fill(-1), open = new MinHeap();
  const heightOf = (slot: number) => (Number.isNaN(high[slot]) ? (high[slot] = heightAt(world.map, ...place(slot))) : high[slot]);
  cost[start] = 0;
  open.push(0, start);
  while (open.size > 0) {
    const reached = open.min, slot = open.pop(), column = slot % cols, row = (slot - column) / cols;
    if (slot === goal) break;
    if (reached > cost[slot]) continue;
    for (let direction = 0; direction < 8; direction++) {
      const nc = column + DX[direction], nr = row + DY[direction], middle = nr * cols + nc;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const far = STEP[direction] * CELL, all = cost[slot] + far * (1 + (Math.abs(heightOf(middle) - heightOf(slot)) / far / EASY) ** 4);
      if (all >= cost[middle]) continue;
      cost[middle] = all;
      back[middle] = slot;
      open.push(all, middle);
    }
  }
  const way = [to];
  for (let slot = back[goal]; slot >= 0 && slot !== start; slot = back[slot]) way.unshift(place(slot));
  return way;
}
