import type { Enemy, Dome, World } from './types.ts';
import type { Obstacle } from './terrain.ts';
// Whoever has begun to attack something stays with it (ENEMY_AI.grip). e.grip: what it is at, and whom it goes for: one of the player's side, a wall that bars its way (e.wall), the player, or null while it
// is on its way and takes whoever enemies/senses.ts picks. The giants and what is rooted have a mind of their own, and people who run are no hold.
import { ENEMIES, ENEMY_AI as AI } from '../config/index.ts';
import { behindGate } from '../core/world/gate.ts';
import { clamp, dist2 } from '../core/math.ts';
import { walledOff } from './terrain.ts';

const GRIP = AI.grip;

/** The spot of a wall or a dome `o` that e bites at, as something to go for: {o, x, y (inside it, straight ahead of e), seals}. */
function wallAt(enemy: Enemy, obstacle: Obstacle | Dome) {
  const wall = enemy.wall ??= { kind: 'wall', wall: true, o: null, x: 0, y: 0, radius: 0, seals: false };
  wall.o = obstacle;
  wall.seals = !!obstacle.seals;
  if (obstacle.hw) {
    const cosine = Math.cos(obstacle.rot), sine = Math.sin(obstacle.rot), dx = enemy.x - obstacle.x, dy = enemy.y - obstacle.y, lx = dx * cosine + dy * sine, ly = dy * cosine - dx * sine;
    const along = obstacle.hw >= obstacle.hh ? clamp(lx, -obstacle.hw, obstacle.hw) : 0, across = obstacle.hw >= obstacle.hh ? 0 : clamp(ly, -obstacle.hh, obstacle.hh);
    wall.x = obstacle.x + along * cosine - across * sine;
    wall.y = obstacle.y + along * sine + across * cosine;
  } else {
    wall.x = obstacle.x;
    wall.y = obstacle.y;
  }
  return wall;
}

/** It bites or shoots at whom it goes for. */
export function latch(world: World, enemy: Enemy) {
  if (enemy.tk === 'person' || enemy.tk === 'resident') return;
  enemy.grip = enemy.target ?? world.player;
  enemy.gripAt = world.time;
}

function holdOn(world: World, enemy: Enemy, obstacle: Obstacle | Dome) {
  enemy.grip = enemy.target = wallAt(enemy, obstacle);
  enemy.tk = 'wall';
  enemy.gripAt = world.time;
}

/** Has it struck at what it is at a moment ago? Then nobody it brushes against draws it off. */
export const isBusy = (world: World, enemy: Enemy) => enemy.grip !== null && enemy.grip === enemy.target && !enemy.grip.wall && world.time - enemy.gripAt < 2 * AI.contactRate;

/** It bites at a wall, and those who push behind it on their way to the player bite there too as soon as they get at it. A wall with a hole in it holds nobody: they go for that. */
export function latchWall(world: World, enemy: Enemy, obstacle: Obstacle | Dome) {
  if (ENEMIES[enemy.type].sight || (obstacle.seals && world.holes)) return;
  const fresh = enemy.grip?.o !== obstacle;
  holdOn(world, enemy, obstacle);
  if (!fresh) return;
  world.forEnemiesNear(enemy.x, enemy.y, GRIP.behind, (otherEnemy) => {
    const def = ENEMIES[otherEnemy.type];
    if (otherEnemy.grip || otherEnemy.dead || otherEnemy.post || def.sight || def.flying || !(def.damage > 0) || otherEnemy.tk !== 'player' || dist2(otherEnemy.x, otherEnemy.y, enemy.x, enemy.y) > GRIP.behind ** 2) return;
    holdOn(world, otherEnemy, obstacle);
    Object.assign(otherEnemy.wall!, { x: enemy.wall!.x, y: enemy.wall!.y });
  });
}

/** The player can draw a giant away from its target only on the same side of the gate and clear of walls. */
function pulled(world: World, enemy: Enemy, d2: number) {
  if (d2 >= AI.bossTarget.pull ** 2) return false;
  const gate = enemy.grip!;
  if (gate.half && (behindGate(gate, enemy.x, enemy.y) > 0) !== (behindGate(gate, world.player.x, world.player.y) > 0)) return false;
  return !walledOff(world.map, enemy.x, enemy.y, world.player.x, world.player.y);
}

/** Does it go on with what it is at? d2: how far off the player is, squared (Infinity: not there). */
export function keeps(world: World, enemy: Enemy, d2: number) {
  const def = ENEMIES[enemy.type], recent = world.time - enemy.gripAt < GRIP.idle;
  if (enemy.grip === world.player) {
    if (d2 < GRIP.letGo ** 2 && (recent || def.boss || def.static)) {
      enemy.target = null;
      enemy.tk = 'player';
      return true;
    }
  } else if (enemy.grip === enemy.target && recent && !(enemy.grip!.seals && world.holes)) {
    if (!def.boss || !pulled(world, enemy, d2)) return true;
    enemy.grip = world.player;
    enemy.target = null;
    enemy.tk = 'player';
    return true;
  }
  if (enemy.grip === enemy.target) enemy.target = null; // it looks around anew
  enemy.grip = null;
  return false;
}
