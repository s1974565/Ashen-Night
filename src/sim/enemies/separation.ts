import type { Enemy, World } from '../types.ts';
import type { Arena } from '../../core/math.ts';
// The crowd pushes itself apart. The machines' numbers are copied into flat arrays, the light ones sorted by cell, so that a field
// of thousands costs one tight pass: every pair of neighbours is looked at once, and each side gives way by the other's share of the mass.
// The giants stride over the others: these part from each of their feet and walk on between them, and only who is too tall for that keeps out of the whole body.
import { ENEMIES, ENEMY_AI as AI } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { eachFoot, roomUnder } from '../combat.ts';
import { airborne } from './body.ts';

const CELL = AI.crowdCell, LIGHT = CELL / 2; // largest radius of a light machine: two of them touch only from neighbouring cells
const TOUCHING = 1e-4; // squared distance below which a pair has no direction to part in
const PUSH = AI.separation * 0.5; // each side of a pair

const all = bodies(0); // the light machines, cell after cell, then the large ones, the giants last, and one place more for a foot
const light: Enemy[] = [], cellOf: number[] = [], large: Enemy[] = [], giants: Enemy[] = []; // the machines as they come, and the cell of each light one
let cols = 0, rows = 0, first = new Int32Array(0); // the cells, with an empty rim: cell c holds first[c] .. first[c + 1] of `all`

/** Room for n bodies: whose it is, place, radius, mass, whether it flies and whether it gives way. */
function bodies(count: number) {
  return {
    who: [] as Enemy[], x: new Float64Array(count), y: new Float64Array(count), r: new Float64Array(count), m: new Float64Array(count), fly: new Uint8Array(count),
    soft: new Uint8Array(count),
  };
}

const cellAlong = (position: number, count: number) => clamp(Math.floor((position + AI.bounds) / CELL) + 1, 1, count - 2);

function layCells({ w: width, h: height }: Arena) {
  cols = Math.ceil((width + 2 * AI.bounds) / CELL) + 2;
  rows = Math.ceil((height + 2 * AI.bounds) / CELL) + 2;
  if (first.length !== cols * rows + 1) first = new Int32Array(cols * rows + 1);
  first.fill(0);
}

function put(index: number, enemy: Enemy) {
  const def = ENEMIES[enemy.type];
  all.who[index] = enemy;
  all.x[index] = enemy.x;
  all.y[index] = enemy.y;
  all.r[index] = def.radius;
  all.m[index] = def.mass;
  all.fly[index] = def.flying ? 1 : 0;
  all.soft[index] = def.static ? 0 : 1;
}

/**
 * Copy every machine that stands or flies among the others (a flat one is walked over): the light ones by a counting sort over the cells,
 * the large ones after them.
 */
function gather({ arena, enemies }: World) {
  layCells(arena);
  if (all.x.length <= enemies.length) Object.assign(all, bodies(Math.max(AI.maxAlive, enemies.length * 2) + 1));
  for (let index = 0; index < enemies.length; index++) {
    const enemy = enemies[index], def = ENEMIES[enemy.type];
    if (enemy.dead || def.flat || airborne(enemy, def)) continue;
    if (def.strides) { giants.push(enemy); continue; }
    if (def.radius > LIGHT) { large.push(enemy); continue; }
    const cell = cellAlong(enemy.y, rows) * cols + cellAlong(enemy.x, cols);
    light.push(enemy);
    cellOf.push(cell);
    first[cell]++;
  }
  for (let cell = 0, sum = 0; cell < first.length; cell++) first[cell] = sum += first[cell]; // the end of each cell; filling backwards turns it into the start
  for (let index = light.length - 1; index >= 0; index--) put(--first[cellOf[index]], light[index]);
  for (let index = 0; index < large.length; index++) put(light.length + index, large[index]);
  for (let index = 0; index < giants.length; index++) put(light.length + large.length + index, giants[index]);
}

/** Part body i from the bodies from .. to (exclusive). */
function part(index: number, from: number, to: number) {
  const { x: positionsX, y: positionsY, r: radii, m: masses, fly, soft } = all;
  const ri = radii[index], mi = masses[index], fi = fly[index], si = soft[index];
  let xi = positionsX[index], yi = positionsY[index];
  for (let offset = from; offset < to; offset++) {
    const dx = xi - positionsX[offset], dy = yi - positionsY[offset], rr = ri + radii[offset], d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr || d2 < TOUCHING || fly[offset] !== fi) continue;
    const push = ((rr / Math.sqrt(d2) - 1) * PUSH) / (mi + masses[offset]);
    if (si) {
      xi += dx * push * masses[offset];
      yi += dy * push * masses[offset];
    }
    if (soft[offset]) {
      positionsX[offset] -= dx * push * mi;
      positionsY[offset] -= dy * push * mi;
    }
  }
  positionsX[index] = xi;
  positionsY[index] = yi;
}

/** A large body against the light ones in every cell it can reach. */
function partLarge(index: number) {
  const reach = all.r[index] + LIGHT, worldX = all.x[index], worldY = all.y[index];
  const c0 = cellAlong(worldX - reach, cols), c1 = cellAlong(worldX + reach, cols), r1 = cellAlong(worldY + reach, rows);
  for (let row = cellAlong(worldY - reach, rows); row <= r1; row++) part(index, first[row * cols + c0], first[row * cols + c1 + 1]);
}

/** A giant, body i, against those on the ground: `from` .. `to` are the large ones among them. */
function partGiant(index: number, from: number, to: number) {
  const enemy = all.who[index], room = roomUnder(enemy), foot = to + giants.length;
  for (let offset = from; offset < to; offset++) if (ENEMIES[all.who[offset].type].height > room) part(index, offset, offset + 1);
  all.m[foot] = all.m[index];
  all.fly[foot] = all.soft[foot] = 0;
  eachFoot(enemy, (worldX, worldY, radius) => {
    all.x[foot] = worldX;
    all.y[foot] = worldY;
    all.r[foot] = radius;
    partLarge(foot);
    part(foot, from, to);
  });
}

/** Push overlapping machines apart: one step's share of the overlap. */
export function separate(world: World) {
  gather(world);
  const count = light.length, own = count + large.length, end = own + giants.length;
  for (let cell = 0, index = 0; index < count; index++) {
    while (first[cell + 1] <= index) cell++;
    part(index, index + 1, first[cell + 2]); // the rest of its own cell and the next one
    part(index, first[cell + cols - 1], first[cell + cols + 2]); // the three below
  }
  for (let index = count; index < own; index++) {
    partLarge(index);
    part(index, index + 1, own);
  }
  for (let index = own; index < end; index++) {
    partGiant(index, count, own);
    part(index, index + 1, end);
  }
  for (let index = 0; index < end; index++) {
    const enemy = all.who[index];
    enemy.x = all.x[index];
    enemy.y = all.y[index];
  }
  all.who.length = light.length = cellOf.length = large.length = giants.length = 0;
}
