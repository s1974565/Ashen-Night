// Path distances: Dijkstra over the cells, each step weighted by what the ground of its two cells costs. A field grows from the cells of
// its goals outward (the player, everything else on the player's side, or one place: nav.toward), as far as somebody asks.
import { NAV } from '../../config/index.js';
import { nearestOn } from '../../core/gate.js';
import { MinHeap } from '../../core/heap.js';
import { clamp } from '../../core/math.js';
import { STEP } from './ground.js';

/** How the fields over a ground grow; every function takes the field it is about. */
export function createSpread({ cell, cols, rows, n, blocked, cost, offset, exits }) {

  /** Path distances, the cells reached but not settled, `asked` (the farthest distance needed), goal (the cell of its only goal, or -1), shut (cells that
   * are closed to this field alone, a Set or null), and vx, vy where drawn === stamp. */
  const createField = (shut = null) => ({
    dist: new Float64Array(n), frontier: new MinHeap(), goal: -1, asked: 0,
    shut, stamp: 0, drawn: new Uint32Array(n), vx: new Float32Array(n), vy: new Float32Array(n),
  });

  /**
   * A goal {x, y, radius?, half?} of a field: its own cell, or the free cells close around it where that one is blocked or it is a wall (core/gate.js).
   */
  function seed({ dist, frontier }, goal) {
    const { x, y, radius = 0, half = 0 } = goal, own = cellAt(x, y), alone = !blocked[own] && !half;
    const ring = alone ? 0 : NAV.seedRing + Math.ceil((half + radius) / cell), most = radius + NAV.seedRing * 1.5 * cell;
    const pc = own % cols, pr = (own - pc) / cols;
    for (let r = Math.max(0, pr - ring); r <= Math.min(rows - 1, pr + ring); r++) {
      for (let c = Math.max(0, pc - ring); c <= Math.min(cols - 1, pc + ring); c++) {
        const k = r * cols + c, cx = (c + 0.5) * cell, cy = (r + 0.5) * cell, at = nearestOn(goal, cx, cy), d = Math.hypot(cx - at.x, cy - at.y);
        if (blocked[k] || d > most || d >= dist[k]) continue;
        dist[k] = d;
        frontier.push(d, k);
      }
    }
  }

  const cellAt = (x, y) => clamp(Math.floor(y / cell), 0, rows - 1) * cols + clamp(Math.floor(x / cell), 0, cols - 1);

  /** Start a field over from a list of goals. */
  function start(field, goals) {
    field.dist.fill(Infinity);
    field.frontier.clear();
    field.stamp++;
    field.asked = 0;
    field.goal = goals.length === 1 ? cellAt(goals[0].x, goals[0].y) : -1;
    for (const goal of goals) seed(field, goal);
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
