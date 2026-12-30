// The crowd pushes itself apart. The machines' numbers are copied into flat arrays, the light ones sorted by cell, so that a field
// of thousands costs one tight pass: every pair of neighbours is looked at once, and each side gives way by the other's share of the mass.
// The giants stride over the others: these part from each of their feet and walk on between them, and only who is too tall for that keeps out of the whole body.
import { ENEMIES, ENEMY_AI as AI } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { eachFoot, roomUnder } from '../combat.js';
import { airborne } from './body.js';

const CELL = AI.crowdCell, LIGHT = CELL / 2; // largest radius of a light machine: two of them touch only from neighbouring cells
const TOUCHING = 1e-4; // squared distance below which a pair has no direction to part in
const PUSH = AI.separation * 0.5; // each side of a pair

const all = bodies(0); // the light machines, cell after cell, then the large ones, the giants last, and one place more for a foot
const light = [], cellOf = [], large = [], giants = []; // the machines as they come, and the cell of each light one
let cols = 0, rows = 0, first = new Int32Array(0); // the cells, with an empty rim: cell c holds first[c] .. first[c + 1] of `all`

/** Room for n bodies: whose it is, place, radius, mass, whether it flies and whether it gives way. */
function bodies(n) {
  return {
    who: [], x: new Float64Array(n), y: new Float64Array(n), r: new Float64Array(n), m: new Float64Array(n), fly: new Uint8Array(n),
    soft: new Uint8Array(n),
  };
}

const cellAlong = (v, count) => clamp(Math.floor((v + AI.bounds) / CELL) + 1, 1, count - 2);

function layCells({ w, h }) {
  cols = Math.ceil((w + 2 * AI.bounds) / CELL) + 2;
  rows = Math.ceil((h + 2 * AI.bounds) / CELL) + 2;
  if (first.length !== cols * rows + 1) first = new Int32Array(cols * rows + 1);
  first.fill(0);
}

function put(i, e) {
  const def = ENEMIES[e.type];
  all.who[i] = e;
  all.x[i] = e.x;
  all.y[i] = e.y;
  all.r[i] = def.radius;
  all.m[i] = def.mass;
  all.fly[i] = def.flying ? 1 : 0;
  all.soft[i] = def.static ? 0 : 1;
}

/**
 * Copy every machine that stands or flies among the others (a flat one is walked over): the light ones by a counting sort over the cells,
 * the large ones after them.
 */
function gather({ arena, enemies }) {
  layCells(arena);
  if (all.x.length <= enemies.length) Object.assign(all, bodies(Math.max(AI.maxAlive, enemies.length * 2) + 1));
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i], def = ENEMIES[e.type];
    if (e.dead || def.flat || airborne(e, def)) continue;
    if (def.strides) { giants.push(e); continue; }
    if (def.radius > LIGHT) { large.push(e); continue; }
    const cell = cellAlong(e.y, rows) * cols + cellAlong(e.x, cols);
    light.push(e);
    cellOf.push(cell);
    first[cell]++;
  }
  for (let c = 0, sum = 0; c < first.length; c++) first[c] = sum += first[c]; // the end of each cell; filling backwards turns it into the start
  for (let i = light.length - 1; i >= 0; i--) put(--first[cellOf[i]], light[i]);
  for (let i = 0; i < large.length; i++) put(light.length + i, large[i]);
  for (let i = 0; i < giants.length; i++) put(light.length + large.length + i, giants[i]);
}

/** Part body i from the bodies from .. to (exclusive). */
function part(i, from, to) {
  const { x, y, r, m, fly, soft } = all;
  const ri = r[i], mi = m[i], fi = fly[i], si = soft[i];
  let xi = x[i], yi = y[i];
  for (let j = from; j < to; j++) {
    const dx = xi - x[j], dy = yi - y[j], rr = ri + r[j], d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr || d2 < TOUCHING || fly[j] !== fi) continue;
    const push = ((rr / Math.sqrt(d2) - 1) * PUSH) / (mi + m[j]);
    if (si) {
      xi += dx * push * m[j];
      yi += dy * push * m[j];
    }
    if (soft[j]) {
      x[j] -= dx * push * mi;
      y[j] -= dy * push * mi;
    }
  }
  x[i] = xi;
  y[i] = yi;
}

/** A large body against the light ones in every cell it can reach. */
function partLarge(i) {
  const reach = all.r[i] + LIGHT, x = all.x[i], y = all.y[i];
  const c0 = cellAlong(x - reach, cols), c1 = cellAlong(x + reach, cols), r1 = cellAlong(y + reach, rows);
  for (let row = cellAlong(y - reach, rows); row <= r1; row++) part(i, first[row * cols + c0], first[row * cols + c1 + 1]);
}

/** A giant, body i, against those on the ground: `from` .. `to` are the large ones among them. */
function partGiant(i, from, to) {
  const e = all.who[i], room = roomUnder(e), foot = to + giants.length;
  for (let j = from; j < to; j++) if (ENEMIES[all.who[j].type].height > room) part(i, j, j + 1);
  all.m[foot] = all.m[i];
  all.fly[foot] = all.soft[foot] = 0;
  eachFoot(e, (x, y, r) => {
    all.x[foot] = x;
    all.y[foot] = y;
    all.r[foot] = r;
    partLarge(foot);
    part(foot, from, to);
  });
}

/** Push overlapping machines apart: one step's share of the overlap. */
export function separate(world) {
  gather(world);
  const n = light.length, own = n + large.length, end = own + giants.length;
  for (let c = 0, i = 0; i < n; i++) {
    while (first[c + 1] <= i) c++;
    part(i, i + 1, first[c + 2]); // the rest of its own cell and the next one
    part(i, first[c + cols - 1], first[c + cols + 2]); // the three below
  }
  for (let i = n; i < own; i++) {
    partLarge(i);
    part(i, i + 1, own);
  }
  for (let i = own; i < end; i++) {
    partGiant(i, n, own);
    part(i, i + 1, end);
  }
  for (let i = 0; i < end; i++) {
    const e = all.who[i];
    e.x = all.x[i];
    e.y = all.y[i];
  }
  all.who.length = light.length = cellOf.length = large.length = giants.length = 0;
}
