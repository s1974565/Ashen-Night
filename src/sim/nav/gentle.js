// The gentlest way over the heights of the land from one place to another, for what walks where nobody else does: along the top of a rock and down it over its shelves, not off its edge.
import { MinHeap } from '../../core/heap.js';
import { clamp } from '../../core/math.js';
import { heightAt } from '../terrain.js';
import { DX, DY, STEP } from './ground.js';

const CELL = 50, EASY = 0.35; // units; the slope that costs as much again as the way itself, one much steeper is a wall

const cellsOf = ({ arena: { w, h } }) => {
  const cols = Math.ceil(w / CELL), rows = Math.ceil(h / CELL);
  return { cols, rows, at: (x, y) => clamp(Math.floor(y / CELL), 0, rows - 1) * cols + clamp(Math.floor(x / CELL), 0, cols - 1), place: (k) => [((k % cols) + 0.5) * CELL, (Math.floor(k / cols) + 0.5) * CELL] };
};

/** The highest place within r of (x, y). */
export function topNear(world, [x, y], r) {
  let best = [x, y], high = -Infinity;
  for (let v = -r; v <= r; v += CELL) for (let u = -r; u <= r; u += CELL) {
    const z = u * u + v * v <= r * r ? heightAt(world.map, x + u, y + v) : -Infinity;
    if (z > high) [best, high] = [[x + u, y + v], z];
  }
  return best;
}

/** [[x, y], ...] from beside `from` to `to`. */
export function gentleWay(world, from, to) {
  const { cols, rows, at, place } = cellsOf(world), start = at(...from), goal = at(...to), high = new Float32Array(cols * rows).fill(NaN);
  const cost = new Float64Array(cols * rows).fill(Infinity), back = new Int32Array(cols * rows).fill(-1), open = new MinHeap();
  const heightOf = (k) => (Number.isNaN(high[k]) ? (high[k] = heightAt(world.map, ...place(k))) : high[k]);
  cost[start] = 0;
  open.push(0, start);
  while (open.size > 0) {
    const reached = open.min, k = open.pop(), c = k % cols, r = (k - c) / cols;
    if (k === goal) break;
    if (reached > cost[k]) continue;
    for (let d = 0; d < 8; d++) {
      const nc = c + DX[d], nr = r + DY[d], m = nr * cols + nc;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const far = STEP[d] * CELL, all = cost[k] + far * (1 + (Math.abs(heightOf(m) - heightOf(k)) / far / EASY) ** 4);
      if (all >= cost[m]) continue;
      cost[m] = all;
      back[m] = k;
      open.push(all, m);
    }
  }
  const way = [to];
  for (let k = back[goal]; k >= 0 && k !== start; k = back[k]) way.unshift(place(k));
  return way;
}
