import type { Enemy, World } from '../types.ts';
import type { Circle } from '../terrain.ts';
// The weight of thousands squeezes nobody through a round wall that still stands: whoever came to it from outside (`afield`) stays there until they are over it or through a hole.
import { ENEMIES } from '../../config/index.ts';
import { angleDiff } from '../../core/math.ts';

const NEAR = 130; // units to either side of the middle of a wall
const HOLE = { before: 40, behind: 220, straight: 45 }; // how one of the large ones takes a hole: it walks up to so far before where it would lean on the wall, straight in once it is no farther beside the middle of the hole than that, to so far behind the wall

/** Is a machine `d` from the middle of a wall of radius r so near it that one has to look whether it presses against it? One too wide to get as near as the others is as soon as it leans on it, `face` out. */
export const isNear = (distance: number, wallRadius: number, face: number) => distance >= wallRadius - NEAR && distance <= Math.max(wallRadius + NEAR, face);

/**
 * Machine e, `d` from the middle (x, y) of a wall of radius r: (dx, dy) leads to it from there. face: how far out it stands when it leans on the wall; open: there is a hole where it is.
 * Puts it back outside and returns true if the wall holds it; one of the large ones is not to go on leaning on it (enemies/stands.ts).
 */
export function held(world: World, enemy: Enemy, { x: positionX, y: positionY, r: wallRadius }: Circle, dx: number, dy: number, distance: number, face: number, open: boolean) {
  if (enemy.z > 0 || enemy.afield === undefined || distance >= face || open) enemy.afield = distance > wallRadius;
  else if (enemy.afield) {
    enemy.x = positionX + (dx / distance) * face;
    enemy.y = positionY + (dy / distance) * face;
    enemy.leant = world.time;
    return true;
  }
  return false;
}

/**
 * What strides over everything looks for no way by itself (senses.ts seek), so one that comes from outside is led through a wall that holds it: where it has to go next, {x, y}.
 * face: as above; holes: the directions of the holes from the middle. Null once it is through, or where there is no hole.
 */
export function wayThrough(enemy: Enemy, { x: positionX, y: positionY, r: wallRadius }: Circle, face: number, holes: number[]) {
  const dx = enemy.x - positionX, dy = enemy.y - positionY, distance = Math.hypot(dx, dy), angle = Math.atan2(dy, dx);
  if (!holes.length || distance < wallRadius - HOLE.behind / 2) return null;
  const hole = holes.reduce((best, height) => (Math.abs(angleDiff(angle, height)) < Math.abs(angleDiff(angle, best)) ? height : best));
  const inside = Math.abs(angleDiff(angle, hole)) * distance < HOLE.straight || distance < wallRadius, to = inside ? wallRadius - HOLE.behind : face + HOLE.before;
  return { x: positionX + Math.cos(hole) * to, y: positionY + Math.sin(hole) * to };
}

/** ring {x, y, r, thick (from its middle to its outer face)}, isOpen(angle): is there a hole that way from the middle? press {reach, visit(angle, mass)}: called for each who stands outside no farther than `reach` from where one leans on it. */
export function holdOut(world: World, ring: Circle & { thick: number }, isOpen: (angle: number) => boolean, press: { reach: number, visit: (angle: number, mass: number) => void }) {
  const { x: positionX, y: positionY, r: wallRadius, thick } = ring;
  for (const enemy of world.enemies) {
    const { flying, radius, mass } = ENEMIES[enemy.type];
    if (flying) continue;
    const dx = enemy.x - positionX, dy = enemy.y - positionY, distance = Math.sqrt(dx * dx + dy * dy), face = wallRadius + thick + radius, near = isNear(distance, wallRadius, face), presses = distance > wallRadius && distance < face + press.reach && enemy.z <= 0;
    if (!near && !presses) continue;
    const angle = Math.atan2(dy, dx);
    if (near) held(world, enemy, ring, dx, dy, distance, face, isOpen(angle));
    if (presses) press.visit(angle, mass);
  }
}
