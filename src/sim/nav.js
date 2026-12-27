// Flow-field navigation toward the player: Dijkstra over a grid of free cells (obstacles inflated), 8 neighbours
// without corner cutting, each step weighted by the ground's SURFACE_TUNING nav cost (water dear, roads and bridges cheap).
// Every cell has a descent vector; dir() blends the 4 nearest. There are two fields: the one in use, and the next one, which
// starts from the player's cell every NAV.interval seconds, grows by NAV.cellsPerStep a step as far as the one in use was asked
// about, and then takes its place. So the cost of a step does not depend on the size of the arena. Asked about cells
// beyond that, a field grows there at once.
// toward() gives the way to a place that stays where it is, a field of its own that is never started over.
// When obstacles are destroyed (map.rev changes) the blocked grid is patched around their footprints only, at most every
// NAV.rebuildInterval seconds.
import { NAV } from '../config/index.js';
import { clamp } from '../core/math.js';
import { runNow } from '../core/tasks.js';
import { buildGround } from './nav/ground.js';
import { createSpread } from './nav/spread.js';
import { createWays } from './nav/ways.js';

/** buildNav in one go (tests, dev harnesses). */
export const createNav = (world) => runNow(buildNav(world));

/** Step generator: the flow field for world.map toward world.player. */
export function* buildNav(world) {
  const { w, h } = world.arena;
  const ground = yield* buildGround(world), { cell, cols, rows } = ground;
  const { createField, start, expand, settle } = createSpread(world, ground), draw = createWays(ground, settle);
  let F = createField(), next = createField(), growing = false, before = 0; // before: what the field before this one was asked
  let timer = 0, rebuildT = 0;
  const out = [0, 0];

  /** Grow the next field by a step's share; it takes over once it covers what this one and the one before were asked. */
  function grow() {
    const reach = Math.max(F.asked, before), short = () => next.frontier.size > 0 && next.frontier.min <= reach;
    for (let i = 0; i < NAV.cellsPerStep && short(); i++) expand(next);
    if (short()) return;
    before = F.asked;
    [F, next] = [next, F];
    growing = false;
  }

  function direct(x, y, tx, ty) {
    const dx = tx - x, dy = ty - y, l = Math.hypot(dx, dy);
    out[0] = l > 1e-3 ? dx / l : 0;
    out[1] = l > 1e-3 ? dy / l : 0;
    return out;
  }

  /** Unit vector down field F to its goal p, around obstacles ([0, 0] at the goal). Returns a shared array: copy it to keep it. */
  function down(F, p, x, y) {
    if (x < 0 || y < 0 || x >= w || y >= h) return direct(x, y, clamp(x, cell, w - cell), clamp(y, cell, h - cell));
    const gx = x / cell - 0.5, gy = y / cell - 0.5;
    const c0 = Math.floor(gx), r0 = Math.floor(gy), tx = gx - c0, ty = gy - r0;
    const own = Math.floor(y / cell) * cols + Math.floor(x / cell);
    if (own === F.goal) return direct(x, y, p.x, p.y);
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
    if (l < 1e-6) return direct(x, y, p.x, p.y);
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
   * It keeps out of the gates `shut`.
   */
  function toward({ x: tx, y: ty }, shut = []) {
    const field = createField(cellsOf(shut)), goal = { x: tx, y: ty };
    start(field, goal);
    return {
      ready(x, y) {
        const k = clamp(Math.floor(y / cell), 0, rows - 1) * cols + clamp(Math.floor(x / cell), 0, cols - 1), { frontier } = field;
        const short = () => frontier.size > 0 && field.dist[k] > frontier.min;
        for (let i = 0; i < NAV.cellsPerStep && short(); i++) expand(field);
        return !short();
      },
      dir: (x, y) => down(field, goal, x, y),
    };
  }

  /** Path distance to the player (straight-line fallback where the field has no value). */
  function distAt(x, y) {
    const c = clamp(Math.floor(x / cell), 0, cols - 1), r = clamp(Math.floor(y / cell), 0, rows - 1);
    settle(F, r * cols + c);
    const d = F.dist[r * cols + c];
    return d < Infinity ? d : Math.hypot(world.player.x - x, world.player.y - y);
  }

  start(F);
  return {
    /** Start the next field every NAV.interval seconds, and soon after obstacles are destroyed (throttled); grow it a little each step. */
    update(_world, dt) {
      timer += dt;
      rebuildT += dt;
      if (ground.isStale() && rebuildT >= NAV.rebuildInterval) {
        rebuildT = 0;
        ground.refresh();
        growing = false;
        timer = NAV.interval;
      }
      if (!growing && timer >= NAV.interval) {
        timer = 0;
        growing = true;
        start(next);
      }
      if (growing) grow();
    },
    /** Unit vector toward the player. */
    dir: (x, y) => down(F, world.player, x, y),
    toward,
    dist: distAt,
  };
}
