// What reaches the tide (sim/tide.js) while it is still far off: blasts, and those who look for its thickest place.
import { ENEMIES, ENEMY_AI, PLAYER, TIDE } from '../../config/index.js';
import { reachOf } from '../../core/falloff.js';
import { dist2 } from '../../core/math.js';
import { offPlateau } from '../../core/plateau.js';
import { heightAt } from '../terrain.js';
import { penetration } from './armor.js';
import { credit } from './damage.js';

const { types: TYPES } = TIDE, SPEED = ENEMY_AI.march.speed;

const INNER = TIDE.run.to[0] - 150; // nobody gets farther in than this before the field has room
const OTHER = 8; // s between the clocks at which two set off in one slot, at least; one that runs or waits shifts its own by less while a round flies
const AT = { x: 0, y: 0 };
/** Where body i is now (the same object every time). */
export function placeOf(tide, i) {
  const way = (tide.clock - tide.born[i]) * SPEED;
  AT.x = tide.x0[i] + tide.ux[i] * way;
  AT.y = tide.y0[i] + tide.uy[i] * way;
  return AT;
}

/** Body i is not out there any more. */
export function take(tide, i) {
  tide.alive[i] = 0;
  tide.free.push(i);
  tide.left--;
  tide.lost++;
}

/** Body i falls to somebody. */
function fell(world, i, owner, from) {
  take(world.tide, i);
  credit(world, TYPES[world.tide.kind[i]], world.tide.worth[i], owner, from);
}

/** A blast among them: whoever it is enough for is gone, the others walk on. */
export function blastTide(world, x, y, radius, damage, ap, fall, owner, from) {
  const { tide } = world;
  if (!tide?.left || offPlateau(world.map.plateau, x, y) + radius < INNER) return;
  const { alive, kind, x0, y0, ux, uy, born, clock } = tide;
  const reach = TYPES.map((type) => { // how far from the middle it still kills one of a type
    const { hp, armor } = ENEMIES[type], share = reachOf(fall, (hp * world.diff.enemyHp) / Math.max(1e-6, damage * penetration(ap, armor)));
    return share < 0 ? -1 : (share * radius) ** 2;
  });
  for (let i = 0; i < TIDE.room; i++) { // the way of placeOf written out: there are many blasts, and everybody is looked at
    if (alive[i] === 0) continue;
    const way = (clock - born[i]) * SPEED, dx = x0[i] + ux[i] * way - x, dy = y0[i] + uy[i] * way - y;
    if (dx * dx + dy * dy >= reach[kind[i]]) continue;
    fell(world, i, owner, from);
  }
}

/** Whoever is at a place that fits(x, y) is gone. */
export function sweepTide(world, fits) {
  const { tide } = world;
  if (!tide?.left) return;
  for (let i = 0; i < TIDE.room; i++) if (tide.alive[i] && fits(placeOf(tide, i).x, AT.y)) fell(world, i, 'strike');
}

/**
 * Who of them a round that leaves now will meet on its way: [{i, born, at (s until then)}], the first one last; null for none. Both go straight on, so this is known
 * as it leaves, unless the tide slows down meanwhile.
 */
export function onTheWay({ tide, map }, { x, y, z, vx, vy, vz, radius, life }) {
  if (!tide?.left) return null;
  const { alive, kind, x0, y0, ux, uy, born, clock } = tide, pace = SPEED * tide.pace, found = [];
  for (let i = 0; i < TIDE.room; i++) {
    if (alive[i] === 0) continue;
    const way = (clock - born[i]) * SPEED, dx = x0[i] + ux[i] * way - x, dy = y0[i] + uy[i] * way - y;
    const rx = vx - ux[i] * pace, ry = vy - uy[i] * pace, at = (dx * rx + dy * ry) / (rx * rx + ry * ry); // nearest to each other then
    if (at <= 0 || at > life) continue;
    const { radius: wide, height, flying } = ENEMIES[TYPES[kind[i]]];
    if ((dx - rx * at) ** 2 + (dy - ry * at) ** 2 > (wide + radius) ** 2) continue;
    const up = z + vz * at - heightAt(map, x + vx * at, y + vy * at), lean = flying ? PLAYER.aim.flyerLean : PLAYER.aim.lean;
    if (up > -lean && up < height + lean) found.push({ i, born: born[i], at });
  }
  return found.length ? found.sort((a, b) => b.at - a.at) : null;
}

/** The round b has come to the next of those: it is gone by the share of its hull that the round is worth, for nobody out there keeps count of theirs. Returns whether the round ends there. */
export function shootTide(world, b) {
  const { tide, rng } = world;
  while (b.far.length && b.flown >= b.far.at(-1).at) {
    const { i, born } = b.far.pop();
    if (!tide.alive[i] || Math.abs(tide.born[i] - born) > OTHER) continue;
    const type = TYPES[tide.kind[i]], { hp, armor } = ENEMIES[type], share = penetration(b.ap, armor), gone = rng.chance((b.damage * share) / (hp * world.diff.enemyHp));
    world.events.emit('hit', { x: b.x, y: b.y, z: b.z, owner: b.owner, enemy: type, crit: false, part: false, bounce: !share });
    if (gone) fell(world, i, b.owner);
    if (b.pierce-- <= 0 || !(gone || (b.through && share))) return true;
  }
  return false;
}

/** How many of them are within `r` of (x, y). */
export function tideAt({ tide }, x, y, r) {
  let n = 0;
  if (tide?.left) for (let i = 0; i < TIDE.room; i++) if (tide.alive[i] && dist2(placeOf(tide, i).x, AT.y, x, y) < r * r) n++;
  return n;
}

/** The place {x, y, n} with the most of them within `r`, out of a few they stand at now for which fits(x, y); null when there is none. */
export function thickest(world, r, fits) {
  const { tide, rng } = world;
  if (!tide?.left) return null;
  let best = null;
  for (let k = 0; k < TIDE.looks; k++) {
    let i = rng.int(0, TIDE.room - 1);
    for (let tries = 0; tries < 200 && !tide.alive[i]; tries++) i = (i + 97) % TIDE.room;
    if (!tide.alive[i]) continue;
    const { x, y } = placeOf(tide, i);
    if (!fits(x, y)) continue;
    const n = tideAt(world, x, y, r);
    if (!best || n > best.n) best = { x, y, n };
  }
  return best;
}

/** One of them out there who is at least so `heavy` (ENEMIES mass) and whose place now fits(x, y): {type, x, y, ux, uy (heading), speed}, or null. from: where it begins to look (whoever only watches gives one, and draws nothing). */
export function heavyOne(world, heavy, fits, from) {
  const { tide, rng } = world, large = TYPES.map((type) => ENEMIES[type].mass >= heavy);
  if (!tide?.left) return null;
  const first = from ?? rng.int(0, TIDE.room - 1);
  for (let n = 0; n < TIDE.room; n++) {
    const i = (first + n) % TIDE.room;
    if (!tide.alive[i] || !large[tide.kind[i]]) continue;
    const { x, y } = placeOf(tide, i);
    if (fits(x, y)) return { type: TYPES[tide.kind[i]], x, y, ux: tide.ux[i], uy: tide.uy[i], speed: SPEED * tide.pace };
  }
  return null;
}
