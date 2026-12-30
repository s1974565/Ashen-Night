import type { Enemy, World } from './types.ts';
// Whom the player shoots at turns on them, and so do those around it: while a machine has a grudge (`grudge`: until when) it goes for the player wherever they are and whoever else is near
// (enemies/senses.ts pickTarget). The giants and what is rooted have a mind of their own.
import { ENEMIES, ENEMY_AI as AI } from '../config/index.ts';

const GRUDGE = AI.grudge;

export function provoke(world: World, enemy: Enemy) {
  if (enemy.dead || world.time < enemy.grudge) return;
  const until = world.time + GRUDGE.time;
  world.forEnemiesNear(enemy.x, enemy.y, GRUDGE.near, (other) => {
    if (other.dead || other.post || other.grip || other.grudge >= until || ENEMIES[other.type].sight) return;
    other.grudge = until;
    if (other.target) other.retarget = 0;
  });
  enemy.grudge = Math.max(enemy.grudge, until);
}
