// The dome over a supply station from orbit (world.domes). Until its hull is spent it stops everything of the swarm that comes from outside: shots, shells, beams and stamps, and whoever walks, leaps, flies or
// rams into it; they crowd at its foot and wear it down with what they have. Whatever was in it when it closed may stay or walk out, but not come back in. The player's side and its fire pass, both ways.
// A dome: as in sim/domehull.js, which wears it and lets it recover, and tellAt. A machine in one has it in `within`; one that is held at its foot has it in `blocked`.
// Events: domeUp {x, y, r, h}, domeHit {x, y, z (absolute), amount, left (share of its hull)}, domeDown {x, y, r, h}: broken, not when its station is spent.
import { ENEMIES, ENEMY_AI as AI, STRIKE_RULES } from '../config/index.js';
import { beside, covers, pointOn, pushOut, wayInto } from '../core/dome.js';
import { dist2 } from '../core/math.js';
import { domeLeft, makeDome, wearHull } from './domehull.js';
import { latchWall } from './grip.js';
import { heightAt } from './terrain.js';

const D = STRIKE_RULES.dome;

/** The dome over (x, y), at any height below its top. Undefined: none. */
export const domeOver = (world, x, y) => world.domes.find((dome) => covers(dome, x, y));

/** Over a station of `def` at (x, y); returns it. Who is in it now, or about to come down in it, is in. */
export function raiseDome(world, { radius: r, dome: { h, hp } }, x, y) {
  const dome = { ...makeDome(world, { x, y, r, h: r * h, hp }), tellAt: 0 };
  world.domes.push(dome);
  for (const e of world.enemies) if (e.state === 'leap' ? covers(dome, e.tx, e.ty) : covers(dome, e.x, e.y)) e.within = dome;
  world.events.emit('domeUp', { x, y, r, h: dome.h });
  return dome;
}

/** It goes out with its station, unless it has been broken before. */
export function lowerDome(world, dome) {
  world.domes = world.domes.filter((d) => d !== dome);
}

/** `amount` off its hull, met at (x, y, z), z absolute; by: the kind of machine that deals it, where that is known. The last of it breaks it. */
export function wearDome(world, dome, amount, x, y, z, by) {
  const share = ENEMIES[by]?.boss ? D.giants : 1, taken = amount * share * world.diff.enemyDmg, spent = wearHull(world, dome, taken);
  if (world.time >= dome.tellAt) {
    dome.tellAt = world.time + D.tell;
    world.events.emit('domeHit', { x, y, z, amount: taken, left: domeLeft(dome) });
  }
  if (!spent) return;
  lowerDome(world, dome);
  world.events.emit('domeDown', { x: dome.x, y: dome.y, r: dome.r, h: dome.h });
}

/** The same, met by something around (x, y): on it, or at the nearest point of its foot. */
export const wearNear = (world, dome, amount, x, y, by) => wearDome(world, dome, amount, ...pointOn(dome, x, y), by);

/** Where a blow comes from: from who deals it, from where it was fired, or from where it lands. */
const originOf = (src) => (src.owner ? [src.owner.x, src.owner.y] : [src.ox ?? src.x, src.oy ?? src.y]);
/** Does it come from outside of the dome? */
export const fromOutside = (dome, src) => !covers(dome, ...originOf(src));

/** The kind of machine behind a blow. */
export const dealtBy = (src) => src.by ?? src.owner?.type;

/** The dome over (x, y) that a blow `src` would have to get through first. Undefined: none. */
export const domeAgainst = (world, x, y, src) => (world.domes.length ? world.domes.find((dome) => covers(dome, x, y) && fromOutside(dome, src)) : undefined);

/** A blast of the swarm at (x, y), r wide, takes its `amount` off the dome it touches from outside. */
export function blastDome(world, x, y, r, amount, src) {
  for (const dome of world.domes) {
    if (dist2(x, y, dome.x, dome.y) >= (dome.r + r) ** 2 || !fromOutside(dome, src)) continue;
    return wearNear(world, dome, amount, x, y, dealtBy(src));
  }
}

/** A shot s (z over the ground) has moved one step: does it end on a dome? */
export function shotOnDome(world, s, dt) {
  for (const dome of world.domes) {
    const z = heightAt(world.map, s.x, s.y) + s.z;
    if (!covers(dome, s.x, s.y, z) || covers(dome, s.x - s.vx * dt, s.y - s.vy * dt, z - s.vz * dt)) continue;
    wearDome(world, dome, s.damage, s.x, s.y, z);
    return true;
  }
  return false;
}

/** Where a straight beam from a to b, both [x, y, z], absolute, meets the first dome: {dome, u (share of its way), x, y, z}, or null. */
export function beamOnDome(world, a, b) {
  let met = null, first = 1;
  for (const dome of world.domes) {
    const u = wayInto(dome, a, b);
    if (u >= first) continue;
    first = u;
    met = { dome, u, x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, z: a[2] + (b[2] - a[2]) * u };
  }
  return met;
}

/** Share of a leap from e to (x, y) that is left to it: it comes down in front of a dome, not in it. */
export function leapLeft(world, e, x, y) {
  let left = 1;
  for (const dome of world.domes) {
    if (e.within === dome) continue;
    const rim = { ...dome, r: dome.r + ENEMIES[e.type].radius }, z = dome.ground;
    if (!covers(rim, e.x, e.y)) left = Math.min(left, wayInto(rim, [e.x, e.y, z], [x, y, z]));
    else if ((x - e.x) * (dome.x - e.x) + (y - e.y) * (dome.y - e.y) > 0) left = 0; // it stands at its foot
  }
  return left;
}

/** Nobody of the swarm walks or flies into one: whoever is not in it already is pushed back to its foot, out of all that overlap there. Returns the dome that e ran into, or null. */
export function heldAtDome(world, e, radius) {
  let held = null;
  for (const dome of world.domes) {
    const d2 = dist2(e.x, e.y, dome.x, dome.y), rim = dome.r + radius, inside = d2 < dome.r * dome.r;
    if (inside && e.within === dome) continue;
    if (!inside && e.within === dome) e.within = null; // out, and out it stays
    if (d2 >= rim * rim) continue;
    pushOut(dome, e, Math.min(rim - Math.sqrt(d2), D.push));
    held = dome;
  }
  return held;
}

/** e leans on a dome that lies between it and what it is after: it bites it, or rams it once with its whole dash. */
export function biteDome(world, e, dome) {
  const def = ENEMIES[e.type], t = e.target ?? world.player, dash = e.state === 'dash';
  if (e.stun > 0 || e.emerge > 0 || (dome.x - e.x) * (t.x - e.x) + (dome.y - e.y) * (t.y - e.y) <= 0) return;
  if (dash) wearNear(world, dome, def.dashDamage, e.x, e.y, e.type);
  else if (def.damage > 0 && e.atkCd <= 0) {
    e.atkCd = AI.contactRate;
    wearNear(world, dome, def.damage, e.x, e.y, e.type);
    latchWall(world, e, dome);
  }
}

/** Is it held at the foot of one? */
export const atDome = (world, e) => world.domes.includes(e.blocked);

/** Nobody comes into being in a dome but out of one who is in it: [x, y], or the nearest spot outside. */
export function outsideDomes(world, x, y, radius) {
  const dome = world.domes.find((d) => covers(d, x, y));
  return dome ? beside(dome, x, y, dome.r + radius) : [x, y];
}
