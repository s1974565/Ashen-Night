// Path distances to the player: Dijkstra over the cells, each step weighted by what the ground of its two cells costs. A field grows
// from its goal's cell outward (the player's, or another place's: nav.toward), as far as somebody asks.
import { NAV } from '../../config/index.js';
import { MinHeap } from '../../core/heap.js';
import { clamp } from '../../core/math.js';
import { STEP } from './ground.js';

/** How the fields over a ground grow; every function takes the field it is about. */
export function createSpread(world, { cell, cols, rows, n, blocked, cost, offset, exits }) {

  /** Path distances, the cells reached but not settled, `asked` (the farthest distance needed), shut (cells that
   * are closed to this field alone, a Set or null), and vx, vy where drawn === stamp. */
  const createField = (shut = null) => ({
    dist: new Float64Array(n), frontier: new MinHeap(), goal: -1, asked: 0,
    shut, stamp: 0, drawn: new Uint32Array(n), vx: new Float32Array(n), vy: new Float32Array(n),
  });

  /** Start a field over from the cell of `goal`. */
  function start(field, { x: px, y: py } = world.player) {
    const { dist, frontier } = field;
    dist.fill(Infinity);
    frontier.clear();
    field.stamp++;
    field.asked = 0;
    const pc = clamp(Math.floor(px / cell), 0, cols - 1), pr = clamp(Math.floor(py / cell), 0, rows - 1);
    field.goal = pr * cols + pc;
    const ring = blocked[field.goal] ? NAV.seedRing : 0;
    for (let r = Math.max(0, pr - ring); r <= Math.min(rows - 1, pr + ring); r++) {
      for (let c = Math.max(0, pc - ring); c <= Math.min(cols - 1, pc + ring); c++) {
        const k = r * cols + c;
        if (blocked[k]) continue;
        dist[k] = Math.hypot((c + 0.5) * cell - px, (r + 0.5) * cell - py);
        frontier.push(dist[k], k);
      }
    }
  }

  /** Settle the nearest cell on the frontier of a field. */
  function expand({ dist, frontier, shut }) {
    const key = frontier.min, a = frontier.pop();
    if (key > dist[a]) return; // a shorter way to it was found since
    const open = exits(a);
    for (let d = 0; d < 8; d++) {
      if (!(open >> d & 1)) continue;
      const b = a + offset[d], nd = key + STEP[d] * cell * 0.5 * (cost[a] + cost[b]);
      if (nd < dist[b] && !shut?.has(b)) { dist[b] = nd; frontier.push(nd, b); }
    }
  }

  /** Grow a field until the distance of cell k is final. */
  function settle(field, k) {
    while (field.dist[k] > field.frontier.min) expand(field);
    if (field.dist[k] > field.asked) field.asked = field.dist[k];
  }

  return { createField, start, expand, settle };
}
