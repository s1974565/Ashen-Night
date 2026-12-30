// The ground as the giants of the swarm see it (ENEMIES strides): what stands on it they walk over or grind down, but they never go up a rock face or a valley wall. A cell nearer than NAV.wide.room to one
// is closed to the middle of their body; from there to `clear` it is dear, so that they walk down the middle of a valley and not along its side.
import { ENEMIES, NAV, OBSTACLE_RULES, SLICE } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { oursOnFoot } from '../quarry.js';
import { rasterize } from '../terrain.js';
import { createFlows } from './flows.js';
import { DX, DY, STEP, createLinks } from './ground.js';

const W = NAV.wide, STEEP = new Set(OBSTACLE_RULES.steep);

/** How far every cell is from the nearest rock face, at most W.clear. */
function* roomOf({ grid, cols, rows }, cell) {
  const room = new Float32Array(cols * rows).fill(W.clear), edge = [];
  for (let k = 0; k < grid.length; k++) if (grid[k]) { room[k] = 0; edge.push(k); }
  for (let i = 0; i < edge.length; i++) { // the nearest first, or nearly: a cell that is reached again by a shorter way is looked at again
    if (i % SLICE.navCells === 0) yield;
    const k = edge[i], c = k % cols, r = (k - c) / cols;
    for (let d = 0; d < 8; d++) {
      const nc = c + DX[d], nr = r + DY[d], m = nr * cols + nc, far = room[k] + STEP[d] * cell;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || far >= room[m]) continue;
      room[m] = far;
      edge.push(m);
    }
  }
  return room;
}

/** Step generator: the ways of the giants over world.map. */
export function* buildWide(world) {
  const { cell } = NAV, { map, arena: { w, h } } = world, raster = rasterize(map, cell, 0, undefined, (o) => STEEP.has(o.kind)), { cols, rows } = raster, n = cols * rows;
  yield;
  const room = yield* roomOf(raster, cell), cost = room.map((d) => (d < W.room ? W.shut : 1 + W.dear * (1 - (d - W.room) / (W.clear - W.room))));
  const blocked = new Uint8Array(n); // none: whoever stands on rock is led off it, and where no other way is left the field goes over it, but nobody does (keep)
  const { createStream, down, toward } = createFlows({ cell, cols, rows, n, blocked, cost, ...createLinks({ cols, rows, blocked }) }, world.arena);
  const player = createStream(() => [{ x: world.player.x, y: world.player.y }], NAV.interval), ours = createStream(() => oursOnFoot(world), NAV.oursInterval), places = new Map();

  /** May the middle of a giant be there? */
  const open = (x, y) => x < 0 || y < 0 || x >= w || y >= h || room[clamp(Math.floor(y / cell), 0, rows - 1) * cols + clamp(Math.floor(x / cell), 0, cols - 1)] >= W.room;

  /** The way to a place that stays where it is, kept for the next who asks. */
  function wayTo({ x, y }) {
    const key = `${Math.round(x)},${Math.round(y)}`;
    if (!places.has(key)) places.set(key, toward({ x, y }));
    return places.get(key);
  }

  /** Where one goes from (x, y) down a field, to `goal` if it has only one: the unit vector to a point some way along it, so that nobody walks from cell to cell. */
  function ahead(step, goal, x, y) {
    let ax = x, ay = y;
    for (let i = 0; i < W.ahead && !(goal && (goal.x - ax) ** 2 + (goal.y - ay) ** 2 < cell * cell); i++) {
      const [dx, dy] = step(ax, ay);
      ax += dx * cell;
      ay += dy * cell;
    }
    const dx = ax - x, dy = ay - y, l = Math.hypot(dx, dy);
    return l > 1 ? [dx / l, dy / l] : [0, 0];
  }
  const onPlayer = (x, y) => down(player.field, world.player, x, y), onOurs = (x, y) => down(ours.field, null, x, y);

  return {
    open,
    update(dt) {
      if (!world.bigEnemies?.some((e) => ENEMIES[e.type].strides && !e.dead)) return;
      player.update(dt);
      ours.update(dt);
    },
    toPlayer: (x, y) => ahead(onPlayer, world.player, x, y),
    /** Toward the nearest of the rest of the player's side. */
    toOurs: (x, y) => ahead(onOurs, null, x, y),
    /** Toward a place {x, y} that stays. */
    to: (place, x, y) => ahead(wayTo(place).dir, place, x, y),
    /** Puts back a body that has got onto rock from open ground (e.onGround: where it last stood on it), along the face where that can be. */
    keep(e) {
      if (open(e.x, e.y)) {
        (e.onGround ??= [0, 0])[0] = e.x;
        e.onGround[1] = e.y;
      } else if (e.onGround) {
        const [x, y] = e.onGround;
        if (open(e.x, y)) e.y = y;
        else if (open(x, e.y)) e.x = x;
        else [e.x, e.y] = e.onGround;
      }
    },
  };
}
