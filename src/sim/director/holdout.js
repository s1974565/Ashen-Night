// The weight of thousands squeezes nobody through a round wall that still stands: whoever came to it from outside (`afield`) stays there until they are over it or through a hole.
import { ENEMIES } from '../../config/index.js';
import { angleDiff } from '../../core/math.js';

const NEAR = 130; // units to either side of the middle of a wall
const HOLE = { before: 40, behind: 220, straight: 45 }; // how one of the large ones takes a hole: it walks up to so far before where it would lean on the wall, straight in once it is no farther beside the middle of the hole than that, to so far behind the wall

/** Is a machine `d` from the middle of a wall of radius r so near it that one has to look whether it presses against it? One too wide to get as near as the others is as soon as it leans on it, `face` out. */
export const isNear = (d, r, face) => d >= r - NEAR && d <= Math.max(r + NEAR, face);

/**
 * Machine e, `d` from the middle (x, y) of a wall of radius r: (dx, dy) leads to it from there. face: how far out it stands when it leans on the wall; open: there is a hole where it is.
 * Puts it back outside and returns true if the wall holds it; one of the large ones is not to go on leaning on it (enemies/stands.js).
 */
export function held(world, e, { x, y, r }, dx, dy, d, face, open) {
  if (e.z > 0 || e.afield === undefined || d >= face || open) e.afield = d > r;
  else if (e.afield) {
    e.x = x + (dx / d) * face;
    e.y = y + (dy / d) * face;
    e.leant = world.time;
    return true;
  }
  return false;
}

/**
 * What strides over everything looks for no way by itself (senses.js seek), so one that comes from outside is led through a wall that holds it: where it has to go next, {x, y}.
 * face: as above; holes: the directions of the holes from the middle. Null once it is through, or where there is no hole.
 */
export function wayThrough(e, { x, y, r }, face, holes) {
  const dx = e.x - x, dy = e.y - y, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
  if (!holes.length || d < r - HOLE.behind / 2) return null;
  const hole = holes.reduce((best, h) => (Math.abs(angleDiff(a, h)) < Math.abs(angleDiff(a, best)) ? h : best));
  const inside = Math.abs(angleDiff(a, hole)) * d < HOLE.straight || d < r, to = inside ? r - HOLE.behind : face + HOLE.before;
  return { x: x + Math.cos(hole) * to, y: y + Math.sin(hole) * to };
}

/** ring {x, y, r, thick (from its middle to its outer face)}, isOpen(angle): is there a hole that way from the middle? press {reach, visit(angle, mass)}: called for each who stands outside no farther than `reach` from where one leans on it. */
export function holdOut(world, ring, isOpen, press) {
  const { x, y, r, thick } = ring;
  for (const e of world.enemies) {
    const { flying, radius, mass } = ENEMIES[e.type];
    if (flying) continue;
    const dx = e.x - x, dy = e.y - y, d = Math.sqrt(dx * dx + dy * dy), face = r + thick + radius, near = isNear(d, r, face), presses = d > r && d < face + press.reach && e.z <= 0;
    if (!near && !presses) continue;
    const a = Math.atan2(dy, dx);
    if (near) held(world, e, ring, dx, dy, d, face, isOpen(a));
    if (presses) press.visit(a, mass);
  }
}
