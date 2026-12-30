import type { Arena, Point } from '../../core/math.ts';
import type { ClosedGate, Flow, Goal, Ground } from './types.ts';
// The fields over one ground (ground.ts, or wide.ts for the giants): those that keep up with what moves, those toward a place that stays, and the way down either.
import { NAV } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { createSpread } from './spread.ts';
import { createWays } from './ways.ts';

const NEAR = [0, -1, 1, -2, 2]; // cells

/** ground {cell, cols, rows, n, blocked, cost, offset, exits}; w, h: size of the arena. */
export function createFlows(ground: Ground, { w: width, h: height }: Arena) {
  const { cell, cols, rows } = ground, { createField, start, expand, settle } = createSpread(ground), draw = createWays(ground, settle);
  const out: [number, number] = [0, 0];

  /** A field that keeps up with what moves: the one in use and the next one, which starts from goals() every `interval` s. */
  function createStream(goals: () => Goal[], interval: number) {
    let flow = createField(), next = createField(), growing = false, before = 0, timer = 0; // before: what the field before this one was asked
    start(flow, goals());

    /** Grow the next field by a step's share; it takes over once it covers what this one and the one before were asked. */
    function grow() {
      const reach = Math.max(flow.asked, before), short = () => next.frontier.size > 0 && next.frontier.min <= reach;
      for (let index = 0; index < NAV.cellsPerStep && short(); index++) expand(next);
      if (short()) return;
      before = flow.asked;
      [flow, next] = [next, flow];
      growing = false;
    }

    return {
      get field() { return flow; },
      /** The ground has changed: start over at the next step. */
      again() { growing = false; timer = interval; },
      update(deltaTime: number) {
        timer += deltaTime;
        if (!growing && timer >= interval) {
          timer = 0;
          growing = true;
          start(next, goals());
        }
        if (growing) grow();
      },
    };
  }

  function direct(positionX: number, positionY: number, tx: number, ty: number) {
    const dx = tx - positionX, dy = ty - positionY, distance = Math.hypot(dx, dy);
    out[0] = distance > 1e-3 ? dx / distance : 0;
    out[1] = distance > 1e-3 ? dy / distance : 0;
    return out;
  }

  /** Unit vector down field F, around obstacles, to its only goal p or, without one, to the nearest of its goals ([0, 0] at a goal). Returns a shared array: copy it to keep it. */
  function down(flow: Flow, point: Point | null, positionX: number, positionY: number) {
    if (positionX < 0 || positionY < 0 || positionX >= width || positionY >= height) return direct(positionX, positionY, clamp(positionX, cell, width - cell), clamp(positionY, cell, height - cell));
    const gx = positionX / cell - 0.5, gy = positionY / cell - 0.5;
    const c0 = Math.floor(gx), r0 = Math.floor(gy), tx = gx - c0, ty = gy - r0;
    const own = Math.floor(positionY / cell) * cols + Math.floor(positionX / cell);
    if (point && own === flow.goal) return direct(positionX, positionY, point.x, point.y);
    let ax = 0, ay = 0;
    for (let offset = 0; offset < 4; offset++) {
      const column = clamp(c0 + (offset & 1), 0, cols - 1), row = clamp(r0 + (offset >> 1), 0, rows - 1), cellIndex = row * cols + column;
      const wgt = ((offset & 1) ? tx : 1 - tx) * ((offset >> 1) ? ty : 1 - ty);
      draw(flow, cellIndex);
      ax += flow.vx[cellIndex] * wgt;
      ay += flow.vy[cellIndex] * wgt;
    }
    let distance = Math.hypot(ax, ay);
    if (distance < NAV.minBlend) { draw(flow, own); ax = flow.vx[own]; ay = flow.vy[own]; distance = Math.hypot(ax, ay); } // corners disagree: trust our own cell
    if (distance < 1e-6) return point ? direct(positionX, positionY, point.x, point.y) : direct(positionX, positionY, positionX, positionY);
    out[0] = ax / distance;
    out[1] = ay / distance;
    return out;
  }

  /** The cells that a list of gates {x, y, half, radius} covers; null: none. */
  function cellsOf(gates: readonly ClosedGate[]) {
    if (!gates.length) return null;
    const cells = new Set<number>();
    for (const { x: positionX, y: positionY, half, radius } of gates) {
      for (let row = Math.floor((positionY - radius) / cell); row <= Math.floor((positionY + radius) / cell); row++) {
        for (let column = Math.floor((positionX - half) / cell); column <= Math.floor((positionX + half) / cell); column++) cells.add(row * cols + column);
      }
    }
    return cells;
  }

  /**
   * The way to a place that does not move: dir(x, y) as above, ready(x, y) grows the field by a step's share and tells whether it reaches there.
   * leads(x, y): is there a way at all from there, once it is ready? It keeps out of the gates `shut`.
   */
  function toward({ x: tx, y: ty }: Point, shut: readonly ClosedGate[] = []) {
    const field = createField(cellsOf(shut)), goal = { x: tx, y: ty };
    start(field, [goal]);
    return {
      ready(positionX: number, positionY: number) {
        const cellIndex = clamp(Math.floor(positionY / cell), 0, rows - 1) * cols + clamp(Math.floor(positionX / cell), 0, cols - 1), { frontier } = field;
        const short = () => frontier.size > 0 && field.dist[cellIndex] > frontier.min;
        for (let index = 0; index < NAV.cellsPerStep && short(); index++) expand(field);
        return !short();
      },
      dir: (positionX: number, positionY: number) => down(field, goal, positionX, positionY),
      leads: (positionX: number, positionY: number) => NEAR.some((index) => NEAR.some((offset) => distTo(field, positionX + index * cell, positionY + offset * cell) < Infinity)), // whoever stands close to a wall is in a cell that is none
    };
  }

  /** Path distance to where field F leads, Infinity where it does not reach. */
  function distTo(flow: Flow, positionX: number, positionY: number) {
    const cellIndex = clamp(Math.floor(positionY / cell), 0, rows - 1) * cols + clamp(Math.floor(positionX / cell), 0, cols - 1);
    settle(flow, cellIndex);
    return flow.dist[cellIndex];
  }

  return { createStream, down, toward, distTo };
}
