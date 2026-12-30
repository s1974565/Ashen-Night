// The things the swarm is after (world.structures, and the carriers of world.trucks): what kind each is, where it can be touched, and which of them it may go for.
// Most are round. A gate (`half` set) is a wall, `radius` thick (core/gate.js).
import { DEFENCE, ENEMIES } from '../config/index.js';
import { alongGate, behindGate } from '../core/gate.js';
import { deckOf } from './terrain.js';

const { lip: LIP, rail: RAIL } = DEFENCE.barrage;

/**
 * Put a site on the map. hp is before the wall upgrade. A sealed one cannot be hurt and nobody goes for it. line: which of the player's lines a gate belongs to.
 */
export function addSite(world, { kind, name, x, y, radius, hp, half = 0, rot = 0, sealed = false, line = 0 }) {
  const s = { kind, name, x, y, radius, half, rot, line, hp, maxHp: hp, flash: 0, sealed, calm: 0, warned: 0 };
  world.structures.push(s);
  return s;
}

/** Can the swarm go for it? */
export const standing = (s) => s.hp > 0 && !s.sealed;

/** Is a carrier of the convoy (world.trucks) under way, and whole? */
export const underWay = (truck) => truck.state === 'driving' && truck.hp > 0;

/** While no gate of a wall of the swarm's has lost its shield (world.frontier), nobody on the player's side gets past it, through the air neither: push body `b` (radius r) back in front of it. */
export function heldAtFrontier(world, b, r) {
  if (world.frontier !== null) b.y = Math.max(b.y, world.frontier + r);
}

/** Does the swarm still hold this gate, in a wall that was broken through at another one? */
export const stillHeld = (world, gate) => !gate.dead && gate.line < world.breach.index;
/** Is there a way through this wall of the swarm's: a gate without its shield? */
export const hasWay = ({ gates }) => gates.some((g) => !g.shield);
/** The gates that a shield closes in walls that have a way through elsewhere. */
export const shutGates = (world) => world.breach.lines.filter(hasWay).flatMap(({ gates }) => gates.filter((g) => g.shield));

/** Push body `b` (radius r) out of gate `s`, back to the side it is on; true if it was in there. */
function pushOut(s, b, r) {
  const v = behindGate(s, b.x, b.y), reach = s.radius + r;
  if (Math.abs(v) >= reach || Math.abs(alongGate(s, b.x, b.y)) >= s.half + r) return false;
  const back = (v < 0 ? -reach : reach) - v;
  b.x -= Math.sin(s.rot) * back;
  b.y += Math.cos(s.rot) * back;
  return true;
}

/** Is that place, or the player, outside the doors that are shut now? Nobody comes for anyone there. */
export function shutOut({ defence: d, player }, p = player) {
  if (d?.phase !== 'hold') return false;
  const { sites } = d.stands[d.index], s = sites.reduce((a, b) => (Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a));
  return !!s.door && behindGate(s, p.x, p.y) < 0;
}

/** A flood door that is down stops everybody on the player's side (world.structures that are a `door`) whose feet, `feet` high as the ground is, are not over the rail of its bridge: they stay on it or before its foot. */
export function heldAtDoor(world, b, r, feet = -Infinity) {
  for (const s of world.structures) {
    if (!s.door || s.open || s.hp <= 0 || feet >= deckOf(world.map, s).top + RAIL) continue;
    const v = behindGate(s, b.x, b.y);
    if (v >= LIP || v <= -(s.radius + r) || Math.abs(alongGate(s, b.x, b.y)) >= s.half + r) continue;
    const back = (v < -4 ? -(s.radius + r) : LIP) - v;
    b.x -= Math.sin(s.rot) * back;
    b.y += Math.cos(s.rot) * back;
  }
}

/** Does machine e slip under door `s`, which hangs half way (sim/director/defence.js run), while there is room for one more (`leak`)? Once it is under there nothing holds it. */
function slips(s, e) {
  if (e.under === s) return true;
  if (!(s.leak >= 1) || ENEMIES[e.type].height > DEFENCE.fallBack.under || Math.abs(behindGate(s, e.x, e.y)) >= s.radius + ENEMIES[e.type].radius || Math.abs(alongGate(s, e.x, e.y)) >= s.half) return false;
  s.leak--;
  e.under = s;
  return true;
}

/** A gate lets the player's side through but no machine on the ground: push machine `e` (radius r) back out; returns the gate it ran into, or null. */
export function heldAtGate(world, e, r) {
  for (const s of world.structures) {
    if (s.half && s.hp > 0 && !slips(s, e) && pushOut(s, e, r)) return s;
  }
  return null;
}
