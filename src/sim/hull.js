// The backs of the large machines (ENEMIES[type].hull): what comes down on one bursts up there, where it meets the body. Small ones do not
// stop it: a shell goes on past them to the ground.
import { ENEMIES, ENEMY_AI } from '../config/index.js';
import { dist2, lerp } from '../core/math.js';
import { shieldTop } from './shields.js';

const AT = { x: 0, y: 0, top: 0 }; // the place being looked at (no closure per call)

function cover(e) {
  const { hull, radius, height } = ENEMIES[e.type];
  if (!hull || e.dead) return;
  const d2 = dist2(e.x, e.y, AT.x, AT.y);
  if (d2 < radius * radius) AT.top = Math.max(AT.top, (e.z || 0) + height * lerp(hull[0], hull[1], Math.sqrt(d2) / radius));
}

/** How high above the ground the back of the tallest large machine over (x, y) is; 0 where none stands. */
export function hullTop(world, x, y) {
  AT.x = x;
  AT.y = y;
  AT.top = 0;
  world.forEnemiesNear(x, y, ENEMY_AI.bigRadius, cover);
  return AT.top;
}

/** How high above the ground something that falls on (x, y) ends: on the shield of a base or on a large machine, else on the ground (0). */
export const fallsOn = (world, x, y) => Math.max(shieldTop(world, x, y), hullTop(world, x, y));
