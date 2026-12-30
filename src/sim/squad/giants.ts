// The giants that walk the field (ENEMIES strides), gathered once per step: the allies keep clear of their feet.
import { ALLIES, ALLY_AI, ENEMIES } from '../../config/index.ts';
import type { Ally, Enemy, Pair, World } from '../types.ts';

const GIANTS = ALLY_AI.giants;
let giants: Enemy[] = [], roomy = false; // roomy: each kind keeps the distance of its own
const OUT: Pair = [0, 0];

export function collectGiants(world: World) {
  giants = world.bigEnemies.filter((enemy) => !enemy.dead && ENEMIES[enemy.type].strides);
  roomy = !!world.breach;
}

/** How far the machine stays from the body of one. */
const gapOf = (ally: Ally) => (roomy ? ALLIES[ally.type].keeps : GIANTS.gap);

/** Does the body of one stand within `gap` of (x, y)? */
export const giantNear = (pointX: number, pointY: number, gap: number) => giants.some((enemy) => Math.hypot(enemy.x - pointX, enemy.y - pointY) < ENEMIES[enemy.type].radius + gap);

/** (x, y), where the machine wants to go, moved straight out of the reach of a giant. */
export function clearOfGiants(ally: Ally, pointX: number, pointY: number) {
  for (const enemy of giants) {
    const keep = ENEMIES[enemy.type].radius + ally.radius + gapOf(ally), dx = pointX - enemy.x, dy = pointY - enemy.y, distance = Math.hypot(dx, dy) || 1;
    if (distance < keep) { pointX = enemy.x + (dx / distance) * keep; pointY = enemy.y + (dy / distance) * keep; }
  }
  OUT[0] = pointX; OUT[1] = pointY;
  return OUT;
}

/** The push (px, py) on an ally with that of every giant it is too near to added. */
export function giantPush(ally: Ally, px: number, py: number) {
  for (const enemy of giants) {
    const { radius } = ENEMIES[enemy.type], dx = ally.x - enemy.x, dy = ally.y - enemy.y, distance = Math.hypot(dx, dy) || 1, near = 1 - (distance - radius - ally.radius) / gapOf(ally);
    if (near <= 0) continue;
    px += (dx / distance) * near * GIANTS.push;
    py += (dy / distance) * near * GIANTS.push;
  }
  OUT[0] = px; OUT[1] = py;
  return OUT;
}
