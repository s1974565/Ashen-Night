import type { Pair, Triple, Enemy, EnemyShot, Dome, World, AttackSource } from './types.ts';
// The dome over a supply station from orbit (world.domes). Until its hull is spent it stops everything of the swarm that comes from outside: shots, shells, beams and stamps, and whoever walks, leaps, flies or
// rams into it; they crowd at its foot and wear it down with what they have. Whatever was in it when it closed may stay or walk out, but not come back in. The player's side and its fire pass, both ways.
// A dome: as in sim/domehull.ts, which wears it and lets it recover, and tellAt. A machine in one has it in `within`; one that is held at its foot has it in `blocked`.
// Events: domeUp {x, y, r, h}, domeHit {x, y, z (absolute), amount, left (share of its hull)}, domeDown {x, y, r, h}: broken, not when its station is spent.
import { ENEMIES, ENEMY_AI as AI, STRIKE_RULES } from '../config/index.ts';
import { beside, covers, pointOn, pushOut, wayInto } from '../core/battle/dome.ts';
import { dist2 } from '../core/math.ts';
import { domeLeft, makeDome, wearHull } from './domehull.ts';
import { latchWall } from './grip.ts';
import { heightAt } from './terrain.ts';

const DOME = STRIKE_RULES.dome;

/** The dome over (x, y), at any height below its top. Undefined: none. */
export const domeOver = (world: World, worldX: number, worldY: number) => world.domes.find((dome) => covers(dome, worldX, worldY));

/** Over a station of `def` at (x, y); returns it. Who is in it now, or about to come down in it, is in. */
export function raiseDome(world: World, { radius, dome: { h: height, hp } }: { radius: number; dome: { h: number; hp: number } }, worldX: number, worldY: number) {
  const dome = { ...makeDome(world, { x: worldX, y: worldY, r: radius, h: radius * height, hp }), tellAt: 0 };
  world.domes.push(dome);
  for (const enemy of world.enemies) if (enemy.state === 'leap' ? covers(dome, enemy.tx, enemy.ty) : covers(dome, enemy.x, enemy.y)) enemy.within = dome;
  world.events.emit('domeUp', { x: worldX, y: worldY, r: radius, h: dome.h });
  return dome;
}

/** It goes out with its station, unless it has been broken before. */
export function lowerDome(world: World, dome: Dome) {
  world.domes = world.domes.filter((otherDome) => otherDome !== dome);
}

/** `amount` off its hull, met at (x, y, z), z absolute; by: the kind of machine that deals it, where that is known. The last of it breaks it. */
export function wearDome(world: World, dome: Dome, amount: number, worldX: number, worldY: number, height: number, by?: string) {
  const share = ENEMIES[by!]?.boss ? DOME.giants : 1, taken = amount * share * world.diff.enemyDmg, spent = wearHull(world, dome, taken);
  if (world.time >= dome.tellAt) {
    dome.tellAt = world.time + DOME.tell;
    world.events.emit('domeHit', { x: worldX, y: worldY, z: height, amount: taken, left: domeLeft(dome) });
  }
  if (!spent) return;
  lowerDome(world, dome);
  world.events.emit('domeDown', { x: dome.x, y: dome.y, r: dome.r, h: dome.h });
}

/** The same, met by something around (x, y): on it, or at the nearest point of its foot. */
export const wearNear = (world: World, dome: Dome, amount: number, worldX: number, worldY: number, by?: string) => wearDome(world, dome, amount, ...pointOn(dome, worldX, worldY), by);

/** Where a blow comes from: from who deals it, from where it was fired, or from where it lands. */
const originOf = (src: AttackSource): Pair => (src.owner ? [src.owner.x, src.owner.y] : [src.ox ?? src.x, src.oy ?? src.y]);
/** Does it come from outside of the dome? */
export const fromOutside = (dome: Dome, src: AttackSource) => !covers(dome, ...originOf(src));

/** The kind of machine behind a blow. */
export const dealtBy = (src: AttackSource) => src.by ?? src.owner?.type;

/** The dome over (x, y) that a blow `src` would have to get through first. Undefined: none. */
export const domeAgainst = (
  world: World, worldX: number, worldY: number, src: AttackSource
) => (world.domes.length ? world.domes.find((dome) => covers(dome, worldX, worldY) && fromOutside(dome, src)) : undefined);

/** A blast of the swarm at (x, y), r wide, takes its `amount` off the dome it touches from outside. */
export function blastDome(world: World, worldX: number, worldY: number, radius: number, amount: number, src: AttackSource) {
  for (const dome of world.domes) {
    if (dist2(worldX, worldY, dome.x, dome.y) >= (dome.r + radius) ** 2 || !fromOutside(dome, src)) continue;
    return wearNear(world, dome, amount, worldX, worldY, dealtBy(src));
  }
}

/** A shot s (z over the ground) has moved one step: does it end on a dome? */
export function shotOnDome(world: World, enemyShot: EnemyShot, dt: number) {
  for (const dome of world.domes) {
    const height = heightAt(world.map, enemyShot.x, enemyShot.y) + enemyShot.z;
    if (!covers(dome, enemyShot.x, enemyShot.y, height) || covers(dome, enemyShot.x - enemyShot.vx * dt, enemyShot.y - enemyShot.vy * dt, height - enemyShot.vz * dt)) continue;
    wearDome(world, dome, enemyShot.damage, enemyShot.x, enemyShot.y, height);
    return true;
  }
  return false;
}

/** Where a straight beam from a to b, both [x, y, z], absolute, meets the first dome: {dome, u (share of its way), x, y, z}, or null. */
export function beamOnDome(world: World, start: Triple, end: Triple) {
  let met = null, first = 1;
  for (const dome of world.domes) {
    const progress = wayInto(dome, start, end);
    if (progress >= first) continue;
    first = progress;
    met = { dome, u: progress, x: start[0] + (end[0] - start[0]) * progress, y: start[1] + (end[1] - start[1]) * progress, z: start[2] + (end[2] - start[2]) * progress };
  }
  return met;
}

/** Share of a leap from e to (x, y) that is left to it: it comes down in front of a dome, not in it. */
export function leapLeft(world: World, enemy: Enemy, worldX: number, worldY: number) {
  let left = 1;
  for (const dome of world.domes) {
    if (enemy.within === dome) continue;
    const rim = { ...dome, r: dome.r + ENEMIES[enemy.type].radius }, height = dome.ground;
    if (!covers(rim, enemy.x, enemy.y)) left = Math.min(left, wayInto(rim, [enemy.x, enemy.y, height], [worldX, worldY, height]));
    else if ((worldX - enemy.x) * (dome.x - enemy.x) + (worldY - enemy.y) * (dome.y - enemy.y) > 0) left = 0; // it stands at its foot
  }
  return left;
}

/** Nobody of the swarm walks or flies into one: whoever is not in it already is pushed back to its foot, out of all that overlap there. Returns the dome that e ran into, or null. */
export function heldAtDome(world: World, enemy: Enemy, radius: number) {
  let held = null;
  for (const dome of world.domes) {
    const d2 = dist2(enemy.x, enemy.y, dome.x, dome.y), rim = dome.r + radius, inside = d2 < dome.r * dome.r;
    if (inside && enemy.within === dome) continue;
    if (!inside && enemy.within === dome) enemy.within = null; // out, and out it stays
    if (d2 >= rim * rim) continue;
    pushOut(dome, enemy, Math.min(rim - Math.sqrt(d2), DOME.push));
    held = dome;
  }
  return held;
}

/** e leans on a dome that lies between it and what it is after: it bites it, or rams it once with its whole dash. */
export function biteDome(world: World, enemy: Enemy, dome: Dome) {
  const def = ENEMIES[enemy.type], target = enemy.target ?? world.player, dash = enemy.state === 'dash';
  if (enemy.stun > 0 || enemy.emerge > 0 || (dome.x - enemy.x) * (target.x - enemy.x) + (dome.y - enemy.y) * (target.y - enemy.y) <= 0) return;
  if (dash) wearNear(world, dome, def.dashDamage!, enemy.x, enemy.y, enemy.type);
  else if (def.damage > 0 && enemy.atkCd <= 0) {
    enemy.atkCd = AI.contactRate;
    wearNear(world, dome, def.damage, enemy.x, enemy.y, enemy.type);
    latchWall(world, enemy, dome);
  }
}

/** Is it held at the foot of one? */
export const atDome = (world: World, enemy: Enemy) => world.domes.includes(enemy.blocked as Dome);

/** Nobody comes into being in a dome but out of one who is in it: [x, y], or the nearest spot outside. */
export function outsideDomes(world: World, worldX: number, worldY: number, radius: number) {
  const dome = world.domes.find((otherDome) => covers(otherDome, worldX, worldY));
  return dome ? beside(dome, worldX, worldY, dome.r + radius) : [worldX, worldY];
}
