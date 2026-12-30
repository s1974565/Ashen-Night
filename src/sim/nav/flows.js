// The fields over one ground (ground.js, or wide.js for the giants): those that keep up with what moves, those toward a place that stays, and the way down either.
import { NAV } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { createSpread } from './spread.js';
import { createWays } from './ways.js';

const NEAR = [0, -1, 1, -2, 2]; // cells

/** ground {cell, cols, rows, n, blocked, cost, offset, exits}; w, h: size of the arena. */
export function createFlows(ground, { w, h }) {
  const { cell, cols, rows } = ground, { createField, start, expand, settle } = createSpread(ground), draw = createWays(ground, settle);
  const out = [0, 0];

  /** A field that keeps up with what moves: the one in use and the next one, which starts from goals() every `interval` s. */
  function createStream(goals, interval) {
    let F = createField(), next = createField(), growing = false, before = 0, timer = 0; // before: what the field before this one was asked
    start(F, goals());

    /** Grow the next field by a step's share; it takes over once it covers what this one and the one before were asked. */
    function grow() {
      const reach = Math.max(F.asked, before), short = () => next.frontier.size > 0 && next.frontier.min <= reach;
      for (let i = 0; i < NAV.cellsPerStep && short(); i++) expand(next);
      if (short()) return;
      before = F.asked;
      [F, next] = [next, F];
      growing = false;
    }

    return {
      get field() { return F; },
      /** The ground has changed: start over at the next step. */
      again() { growing = false; timer = interval; },
      update(dt) {
        timer += dt;
        if (!growing && timer >= interval) {
          timer = 0;
          growing = true;
          start(next, goals());
        }
        if (growing) grow();
      },
    };
  }

  function direct(x, y, tx, ty) {
    const dx = tx - x, dy = ty - y, l = Math.hypot(dx, dy);
    out[0] = l > 1e-3 ? dx / l : 0;
    out[1] = l > 1e-3 ? dy / l : 0;
    return out;
  }

  /** Unit vector down field F, around obstacles, to its only goal p or, without one, to the nearest of its goals ([0, 0] at a goal). Returns a shared array: copy it to keep it. */
  function down(F, p, x, y) {
    if (x < 0 || y < 0 || x >= w || y >= h) return direct(x, y, clamp(x, cell, w - cell), clamp(y, cell, h - cell));
    const gx = x / cell - 0.5, gy = y / cell - 0.5;
    const c0 = Math.floor(gx), r0 = Math.floor(gy), tx = gx - c0, ty = gy - r0;
    const own = Math.floor(y / cell) * cols + Math.floor(x / cell);
    if (p && own === F.goal) return direct(x, y, p.x, p.y);
    let ax = 0, ay = 0;
    for (let j = 0; j < 4; j++) {
      const c = clamp(c0 + (j & 1), 0, cols - 1), r = clamp(r0 + (j >> 1), 0, rows - 1), k = r * cols + c;
      const wgt = ((j & 1) ? tx : 1 - tx) * ((j >> 1) ? ty : 1 - ty);
      draw(F, k);
      ax += F.vx[k] * wgt;
      ay += F.vy[k] * wgt;
    }
    let l = Math.hypot(ax, ay);
    if (l < NAV.minBlend) { draw(F, own); ax = F.vx[own]; ay = F.vy[own]; l = Math.hypot(ax, ay); } // corners disagree: trust our own cell
    if (l < 1e-6) return p ? direct(x, y, p.x, p.y) : direct(x, y, x, y);
    out[0] = ax / l;
    out[1] = ay / l;
    return out;
  }

  /** The cells that a list of gates {x, y, half, radius} covers; null: none. */
  function cellsOf(gates) {
    if (!gates.length) return null;
    const cells = new Set();
    for (const { x, y, half, radius } of gates) {
      for (let r = Math.floor((y - radius) / cell); r <= Math.floor((y + radius) / cell); r++) {
        for (let c = Math.floor((x - half) / cell); c <= Math.floor((x + half) / cell); c++) cells.add(r * cols + c);
      }
    }
    return cells;
  }

  /**
   * The way to a place that does not move: dir(x, y) as above, ready(x, y) grows the field by a step's share and tells whether it reaches there.
   * leads(x, y): is there a way at all from there, once it is ready? It keeps out of the gates `shut`.
   */
  function toward({ x: tx, y: ty }, shut = []) {
    const field = createField(cellsOf(shut)), goal = { x: tx, y: ty };
    start(field, [goal]);
    return {
      ready(x, y) {
        const k = clamp(Math.floor(y / cell), 0, rows - 1) * cols + clamp(Math.floor(x / cell), 0, cols - 1), { frontier } = field;
        const short = () => frontier.size > 0 && field.dist[k] > frontier.min;
        for (let i = 0; i < NAV.cellsPerStep && short(); i++) expand(field);
        return !short();
      },
      dir: (x, y) => down(field, goal, x, y),
      leads: (x, y) => NEAR.some((i) => NEAR.some((j) => distTo(field, x + i * cell, y + j * cell) < Infinity)), // whoever stands close to a wall is in a cell that is none
    };
  }

  /** Path distance to where field F leads, Infinity where it does not reach. */
  function distTo(F, x, y) {
    const k = clamp(Math.floor(y / cell), 0, rows - 1) * cols + clamp(Math.floor(x / cell), 0, cols - 1);
    settle(F, k);
    return F.dist[k];
  }

  return { createStream, down, toward, distTo };
}
