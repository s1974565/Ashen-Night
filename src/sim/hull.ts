import type { Enemy, World } from './types.ts';
// The backs of the large machines (ENEMIES[type].hull): what comes down on one bursts up there, where it meets the body. Small ones do not
// stop it: a shell goes on past them to the ground.
import { ENEMIES, ENEMY_AI } from '../config/index.ts';
import { dist2, lerp } from '../core/math.ts';
import { shieldTop } from './shields.ts';

const AT = { x: 0, y: 0, top: 0 }; // the place being looked at (no closure per call)

function cover(enemy: Enemy) {
  const { hull, radius, height } = ENEMIES[enemy.type];
  if (!hull || enemy.dead) return;
  const d2 = dist2(enemy.x, enemy.y, AT.x, AT.y);
  if (d2 < radius * radius) AT.top = Math.max(AT.top, (enemy.z || 0) + height * lerp(hull[0], hull[1], Math.sqrt(d2) / radius));
}

/** How high above the ground the back of the tallest large machine over (x, y) is; 0 where none stands. */
export function hullTop(world: World, worldX: number, worldY: number) {
  AT.x = worldX;
  AT.y = worldY;
  AT.top = 0;
  world.forEnemiesNear(worldX, worldY, ENEMY_AI.bigRadius, cover);
  return AT.top;
}

/** How high above the ground something that falls on (x, y) ends: on the shield of a base or on a large machine, else on the ground (0). */
export const fallsOn = (world: World, worldX: number, worldY: number) => Math.max(shieldTop(world, worldX, worldY), hullTop(world, worldX, worldY));
