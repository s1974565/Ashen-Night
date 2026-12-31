import type { Owner, Sentry, Tide, Bullet, Wing, Inside, World, Falloff } from '../types.ts';
// What reaches the tide (sim/tide.ts) while it is still far off: blasts, and those who look for its thickest place.
import { ENEMIES, ENEMY_AI, PLAYER, TIDE } from '../../config/index.ts';
import { reachOf, verticalGap } from '../../core/battle/falloff.ts';
import { dist2 } from '../../core/math.ts';
import { offPlateau } from '../../core/world/plateau.ts';
import { heightAt } from '../terrain.ts';
import { penetration } from './armor.ts';
import { credit } from './damage.ts';

const { types: TYPES } = TIDE, SPEED = ENEMY_AI.march.speed;

const INNER = TIDE.run.to[0] - 150; // nobody gets farther in than this before the field has room
const OTHER = 8; // s between the clocks at which two set off in one slot, at least; one that runs or waits shifts its own by less while a round flies
const AT = { x: 0, y: 0 };
/** Where the body in `slot` is now (the same object every time). */
export function placeOf(tide: Tide, slot: number) {
  const way = (tide.clock - tide.born[slot]) * SPEED;
  AT.x = tide.x0[slot] + tide.ux[slot] * way;
  AT.y = tide.y0[slot] + tide.uy[slot] * way;
  return AT;
}

/** Free this slot and trim any empty slots at the end. */
export function take(tide: Tide, slot: number) {
  tide.alive[slot] = 0;
  while (tide.limit && !tide.alive[tide.limit - 1]) tide.limit--;
  tide.free.push(slot);
  tide.left--;
  tide.lost++;
}

/** Give credit for the body in this slot. */
function fell(world: World, tide: Tide, slot: number, owner: Owner, from?: Sentry | Wing) {
  take(tide, slot);
  credit(world, TYPES[tide.kind[slot]], tide.worth[slot], owner, from);
}

/** A blast among them: whoever it is enough for is gone, the others walk on. */
export function blastTide(world: World, worldX: number, worldY: number, radius: number, damage: number, ap: number, fall: Falloff, owner: Owner, from?: Sentry | Wing, airburstZ?: number) {
  const { tide } = world;
  if (!tide?.left || !world.map.plateau || offPlateau(world.map.plateau, worldX, worldY) + radius < INNER) return;
  const { alive, kind, x0, y0, ux, uy, born, clock } = tide;
  const reach = TYPES.map((type) => { // how far from the middle it still kills one of a type
    const { hp, armor } = ENEMIES[type], share = reachOf(fall, (hp * world.diff.enemyHp) / Math.max(1e-6, damage * penetration(ap, armor)));
    return share < 0 ? -1 : (share * radius) ** 2;
  });
  for (let slot = 0; slot < tide.limit; slot++) { // the way of placeOf written out: there are many blasts, and everybody is looked at
    if (alive[slot] === 0) continue;
    const way = (clock - born[slot]) * SPEED, dx = x0[slot] + ux[slot] * way - worldX, dy = y0[slot] + uy[slot] * way - worldY;
    const distance2 = dx * dx + dy * dy;
    if (distance2 >= reach[kind[slot]]) continue;
    if (airburstZ !== undefined) {
      const base = heightAt(world.map, worldX + dx, worldY + dy);
      if (distance2 + verticalGap(airburstZ, base, ENEMIES[TYPES[kind[slot]]].height) ** 2 >= reach[kind[slot]]) continue;
    }
    fell(world, tide, slot, owner, from);
  }
}

/** Whoever is at a place that fits(x, y) is gone. */
export function sweepTide(world: World, fits: Inside) {
  const { tide } = world;
  if (!tide?.left) return;
  for (let slot = 0; slot < tide.limit; slot++) if (tide.alive[slot] && fits(placeOf(tide, slot).x, AT.y)) fell(world, tide, slot, 'strike');
}

/**
 * Who of them a round that leaves now will meet on its way: [{i, born, at (s until then)}], the first one last; null for none. Both go straight on, so this is known
 * as it leaves, unless the tide slows down meanwhile.
 */
export function onTheWay({ tide, map }: World, { x: worldX, y: worldY, z: shotHeight, vx, vy, vz, radius, life }: Bullet) {
  if (!tide?.left || shotHeight === undefined) return null;
  const { alive, kind, x0, y0, ux, uy, born, clock } = tide, pace = SPEED * tide.pace, found = [];
  for (let slot = 0; slot < tide.limit; slot++) {
    if (alive[slot] === 0) continue;
    const way = (clock - born[slot]) * SPEED, dx = x0[slot] + ux[slot] * way - worldX, dy = y0[slot] + uy[slot] * way - worldY;
    const rx = vx - ux[slot] * pace, ry = vy - uy[slot] * pace, at = (dx * rx + dy * ry) / (rx * rx + ry * ry); // nearest to each other then
    if (at <= 0 || at > life) continue;
    const { radius: wide, height, flying } = ENEMIES[TYPES[kind[slot]]];
    if ((dx - rx * at) ** 2 + (dy - ry * at) ** 2 > (wide + radius) ** 2) continue;
    const up = shotHeight + vz * at - heightAt(map, worldX + vx * at, worldY + vy * at), lean = flying ? PLAYER.aim.flyerLean : PLAYER.aim.lean;
    if (up > -lean && up < height + lean) found.push({ i: slot, born: born[slot], at });
  }
  return found.length ? found.sort((first, second) => second.at - first.at) : null;
}

/** The round b has come to the next of those: it is gone by the share of its hull that the round is worth, for nobody out there keeps count of theirs. Returns whether the round ends there. */
export function shootTide(world: World, bullet: Bullet) {
  const { tide, rng } = world, { far } = bullet;
  if (!tide || !far) return false;
  while (far.length && bullet.flown >= far[far.length - 1].at) {
    const { i: slot, born } = far[far.length - 1];
    far.pop();
    if (!tide.alive[slot] || Math.abs(tide.born[slot] - born) > OTHER) continue;
    if (typeof RECORD_PAGE !== 'undefined' && RECORD_PAGE && bullet.shot) world.onGunContact?.(bullet.shot, null);
    const type = TYPES[tide.kind[slot]], { hp, armor } = ENEMIES[type], share = penetration(bullet.ap, armor), gone = rng.chance((bullet.damage * share) / (hp * world.diff.enemyHp));
    world.events.emit('hit', { x: bullet.x, y: bullet.y, z: bullet.z, owner: bullet.owner, enemy: type, crit: false, part: false, bounce: !share });
    if (gone) fell(world, tide, slot, bullet.owner);
    if (bullet.pierce-- <= 0 || !(gone || (bullet.through && share))) return true;
  }
  return false;
}

// The guns ask about several places on the same step. Build the lists only then. A cell wraps
// around the table, so distant cells may share a list. Count only bodies inside the exact circle.
const CELL = 512, ROW = 64;
interface TideCells {
  clock: number; ran: number; setOff: number;
  first: Int32Array; next: Int32Array;
}
const lists = new WeakMap<Tide, TideCells>();
const cellAt = (column: number, row: number) => (row & (ROW - 1)) * ROW + (column & (ROW - 1));

function cellsOf(tide: Tide) {
  let cells = lists.get(tide);
  if (!cells) {
    cells = { clock: -1, ran: -1, setOff: -1, first: new Int32Array(ROW * ROW), next: new Int32Array(TIDE.room) };
    lists.set(tide, cells);
  }
  // Running changes birth times, setting off includes slot reuse and turning back at dawn.
  // Taking a body needs no rebuild, since the query checks whether it is still alive.
  if (cells.clock === tide.clock && cells.ran === tide.ran && cells.setOff === tide.setOff) return cells;
  cells.clock = tide.clock;
  cells.ran = tide.ran;
  cells.setOff = tide.setOff;
  cells.first.fill(-1);
  for (let slot = 0; slot < tide.limit; slot++) if (tide.alive[slot]) {
    const { x: worldX, y: worldY } = placeOf(tide, slot), cell = cellAt(Math.floor(worldX / CELL), Math.floor(worldY / CELL));
    cells.next[slot] = cells.first[cell];
    cells.first[cell] = slot;
  }
  return cells;
}

/** How many of them are within `range` of the given point. */
export function tideAt({ tide }: World, worldX: number, worldY: number, range: number) {
  if (!tide?.left) return 0;
  const radius = Math.abs(range), radius2 = range * range;
  let count = 0;
  // A small wave is cheaper to scan. A very wide circle could visit a wrapped list twice.
  if (tide.limit < 512 || radius * 2 >= CELL * (ROW - 1)) {
    for (let slot = 0; slot < tide.limit; slot++) if (tide.alive[slot] && dist2(placeOf(tide, slot).x, AT.y, worldX, worldY) < radius2) count++;
    return count;
  }
  const { first, next } = cellsOf(tide);
  const right = Math.floor((worldX + radius) / CELL), bottom = Math.floor((worldY + radius) / CELL);
  for (let row = Math.floor((worldY - radius) / CELL); row <= bottom; row++) {
    for (let column = Math.floor((worldX - radius) / CELL); column <= right; column++) {
      for (let slot = first[cellAt(column, row)]; slot >= 0; slot = next[slot]) {
        if (tide.alive[slot] && dist2(placeOf(tide, slot).x, AT.y, worldX, worldY) < radius2) count++;
      }
    }
  }
  return count;
}

/** The place {x, y, n} with the most of them within `range`, out of a few they stand at now for which fits(x, y); null when there is none. */
export function thickest(world: World, range: number, fits: Inside) {
  const { tide, rng } = world;
  if (!tide?.left) return null;
  let best = null;
  for (let index = 0; index < TIDE.looks; index++) {
    let slot = rng.int(0, TIDE.room - 1);
    for (let tries = 0; tries < 200 && !tide.alive[slot]; tries++) slot = (slot + 97) % TIDE.room;
    if (!tide.alive[slot]) continue;
    const { x: worldX, y: worldY } = placeOf(tide, slot);
    if (!fits(worldX, worldY)) continue;
    const count = tideAt(world, worldX, worldY, range);
    if (!best || count > best.n) best = { x: worldX, y: worldY, n: count };
  }
  return best;
}

/** One of them out there who is at least so `heavy` (ENEMIES mass) and whose place now fits(x, y): {type, x, y, ux, uy (heading), speed}, or null. from: where it begins to look (whoever only watches gives one, and draws nothing). */
export function heavyOne(world: World, heavy: number, fits: Inside, from?: number) {
  const { tide, rng } = world, large = TYPES.map((type) => ENEMIES[type].mass >= heavy);
  if (!tide?.left) return null;
  const first = from ?? rng.int(0, TIDE.room - 1);
  for (let count = 0; count < TIDE.room; count++) {
    const slot = (first + count) % TIDE.room;
    if (!tide.alive[slot] || !large[tide.kind[slot]]) continue;
    const { x: worldX, y: worldY } = placeOf(tide, slot);
    if (fits(worldX, worldY)) return { type: TYPES[tide.kind[slot]], x: worldX, y: worldY, ux: tide.ux[slot], uy: tide.uy[slot], speed: SPEED * tide.pace };
  }
  return null;
}
