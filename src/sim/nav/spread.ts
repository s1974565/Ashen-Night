import type { Flow, Goal, Ground } from './types.ts';
// Path distances: Dijkstra over the cells, each step weighted by what the ground of its two cells costs. A field grows from the cells of
// its goals outward (the player, everything else on the player's side, or one place: nav.toward), as far as somebody asks.
import { NAV } from '../../config/index.ts';
import { nearestOn } from '../../core/world/gate.ts';
import { MinHeap } from '../../core/heap.ts';
import { clamp } from '../../core/math.ts';
import { STEP } from './ground.ts';

/** How the fields over a ground grow; every function takes the field it is about. */
export function createSpread({ cell, cols, rows, n: count, blocked, cost, offset, exits }: Ground) {

  /** Path distances, the cells reached but not settled, `asked` (the farthest distance needed), goal (the cell of its only goal, or -1), shut (cells that
   * are closed to this field alone, a Set or null), and vx, vy where drawn === stamp. */
  const createField = (shut: Set<number> | null = null) => ({
    dist: new Float64Array(count), frontier: new MinHeap(), goal: -1, asked: 0,
    shut, stamp: 0, drawn: new Uint32Array(count), vx: new Float32Array(count), vy: new Float32Array(count),
  });

  /**
   * A goal {x, y, radius?, half?} of a field: its own cell, or the free cells close around it where that one is blocked or it is a wall (core/world/gate.ts).
   */
  function seed({ dist, frontier }: Flow, goal: Goal) {
    const { x: positionX, y: positionY, radius = 0, half = 0 } = goal, own = cellAt(positionX, positionY), alone = !blocked[own] && !half;
    const ring = alone ? 0 : NAV.seedRing + Math.ceil((half + radius) / cell), most = radius + NAV.seedRing * 1.5 * cell;
    const pc = own % cols, pr = (own - pc) / cols;
    for (let row = Math.max(0, pr - ring); row <= Math.min(rows - 1, pr + ring); row++) {
      for (let column = Math.max(0, pc - ring); column <= Math.min(cols - 1, pc + ring); column++) {
        const slot = row * cols + column;
        const cx = (column + 0.5) * cell, cy = (row + 0.5) * cell;
        const at = nearestOn(goal, cx, cy), distance = Math.hypot(cx - at.x, cy - at.y);
        if (blocked[slot] || distance > most || distance >= dist[slot]) continue;
        dist[slot] = distance;
        frontier.push(distance, slot);
      }
    }
  }

  const cellAt = (positionX: number, positionY: number) => clamp(Math.floor(positionY / cell), 0, rows - 1) * cols + clamp(Math.floor(positionX / cell), 0, cols - 1);

  /** Start a field over from a list of goals. */
  function start(field: Flow, goals: readonly Goal[]) {
    field.dist.fill(Infinity);
    field.frontier.clear();
    field.stamp++;
    field.asked = 0;
    field.goal = goals.length === 1 ? cellAt(goals[0].x, goals[0].y) : -1;
    for (const goal of goals) seed(field, goal);
  }

  /** Settle the nearest cell on the frontier of a field. */
  function expand({ dist, frontier, shut }: Flow) {
    const distance = frontier.min, slot = frontier.pop();
    if (distance > dist[slot]) return; // a shorter way to it was found since
    const open = exits(slot);
    for (let direction = 0; direction < 8; direction++) {
      if (!(open >> direction & 1)) continue;
      const other = slot + offset[direction];
      const next = distance + STEP[direction] * cell * 0.5 * (cost[slot] + cost[other]);
      if (next < dist[other] && !shut?.has(other)) {
        dist[other] = next;
        frontier.push(next, other);
      }
    }
  }

  /** Grow a field until the distance of cell k is final. */
  function settle(field: Flow, slot: number) {
    while (field.dist[slot] > field.frontier.min) expand(field);
    if (field.dist[slot] > field.asked) field.asked = field.dist[slot];
  }

  return { createField, start, expand, settle };
}
