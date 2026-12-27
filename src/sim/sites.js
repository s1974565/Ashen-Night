// The things the swarm is after (world.structures): what kind each is, where it can be touched, and which of them it may go for.
// Most are round. A gate (`half` set) is a wall that runs `half` to the west and to the east of its middle, `radius` thick.
import { clamp, dist2 } from '../core/math.js';

/** x of the point of a site (or any other target) that lies nearest to x; its y is the site's own. */
export const nearestX = (t, x) => (t.half ? clamp(x, t.x - t.half, t.x + t.half) : t.x);

/**
 * Put a site on the map. hp is before the wall upgrade. A sealed one cannot be hurt and nobody goes for it; a walled one is reached by
 * the flow field, not in a straight line (sim/enemies/senses.js).
 */
export function addSite(world, { kind, name, x, y, radius, hp, half = 0, sealed = false, walled = false }) {
  const full = hp * world.wallMult, s = { kind, name, x, y, radius, half, hp: full, maxHp: full, flash: 0, sealed, walled, calm: 0, warned: 0 };
  world.structures.push(s);
  return s;
}

const standing = (s) => s.hp > 0 && !s.sealed;

/** The nearest site the swarm can go for from (x, y), or null. */
export function nearestSite(world, x, y) {
  let best = null, bd = Infinity;
  for (const s of world.structures) {
    const d2 = standing(s) ? dist2(nearestX(s, x), s.y, x, y) : Infinity;
    if (d2 < bd) { bd = d2; best = s; }
  }
  return best;
}

/**
 * While a wall of the swarm's stands (world.frontier), nobody on the player's side gets past it, through the air neither: push body `b`
 * (radius r) back in front of it. In a wall that is broken, the gates that still hold their screens let nobody through, from either side.
 */
export function heldAtFrontier(world, b, r) {
  if (world.frontier !== null) b.y = Math.max(b.y, world.frontier + r);
  for (const g of world.barriers) if (stillShut(world, g)) pushOut(g, b, r);
}

/** Does this gate of the swarm's still hold its screen, in a wall that was broken through at another gate? */
export const stillShut = (world, gate) => !gate.dead && gate.line < world.breach.index;
export const shutGates = (world) => world.barriers.filter((g) => stillShut(world, g));

/** Push body `b` (radius r) out of gate `s`, back to the side it is on; true if it was in there. */
function pushOut(s, b, r) {
  const dy = b.y - s.y, reach = s.radius + r;
  if (Math.abs(dy) >= reach || Math.abs(b.x - s.x) >= s.half + r) return false;
  b.y = s.y + (dy < 0 ? -reach : reach);
  return true;
}

/** A gate lets the player's side through but no machine on the ground: push body `b` (radius r) back out; returns the gate it ran into, or null. */
export function heldAtGate(world, b, r) {
  for (const s of world.structures) {
    if (s.half && s.hp > 0 && pushOut(s, b, r)) return s;
  }
  return null;
}
