// Whom the player shoots at turns on them, and so do those around it: while a machine has a grudge (`grudge`: until when) it goes for the player wherever they are and whoever else is near
// (enemies/senses.js pickTarget). The giants and what is rooted have a mind of their own.
import { ENEMIES, ENEMY_AI as AI } from '../config/index.js';

const G = AI.grudge;

export function provoke(world, e) {
  if (e.dead || world.time < e.grudge) return;
  const until = world.time + G.time;
  world.forEnemiesNear(e.x, e.y, G.near, (o) => {
    if (o.dead || o.post || o.grip || o.grudge >= until || ENEMIES[o.type].sight) return;
    o.grudge = until;
    if (o.target) o.retarget = 0;
  });
  e.grudge = Math.max(e.grudge, until);
}
