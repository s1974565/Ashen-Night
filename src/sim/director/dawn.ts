import type { Enemy, World } from '../types.ts';
// The end of a night. The last horde comes so long before dawn, which breaks sooner where the night ends with its objective and all of them have fallen. At dawn nothing new comes any more: the dug-in machines go dark, what is
// left hunts the player (what is too far off to come withers at once; of a tide the far ones turn back, and `mission.presses` is the share that still comes; on a night that `sweeps` all of them come on, until the fleet has them), a giant fights on.
// The night is won at once or when the last of them has fallen, as `mission.lift` says ('now' | 'clear'; without one it ends there and then), and the way home comes (lift.ts).
import { DAWN, ENEMIES } from '../../config/index.ts';
import { dist2 } from '../../core/math.ts';
import { fellEnemy } from '../combat.ts';
import { callOff } from '../crowd.ts';
import { eachComing, stillComing, turnBack } from '../tide.ts';
import { wakeBase } from './bases.ts';
import { releaseCutters } from './cutters.ts';
import { callHorde, dawnAt, isSpent, leadOf } from './horde.ts';
import { winNight } from './lift.ts';
import { canyonThreat } from './signals.ts';

export function updateLastHorde(world: World) {
  if (world.mission.horde && !world.horde && world.time >= dawnAt(world) - leadOf(world)) {
    callHorde(world, world.mission.horde);
  }
}

/** Machines that have to fall before the night is won: whatever can walk. */
const isLeft = (enemy: Enemy) => !enemy.dead && !ENEMIES[enemy.type].static;
/** The big one among them, or undefined. */
export const lastBoss = (world: World) => world.enemies.find((enemy) => isLeft(enemy) && ENEMIES[enemy.type].boss);
/** Call visit(x, y, enemy) for each of them, and for those of the tide that still come, who are no enemies yet; for the HUD. */
export function eachLeft(world: World, visit: (positionX: number, positionY: number, enemy?: Enemy) => void) {
  const remains = world.signal?.state === 'clearing' ? canyonThreat : isLeft;
  for (const enemy of world.enemies) if (remains(enemy)) visit(enemy.x, enemy.y, enemy);
  eachComing(world, visit);
}
/** The last horde has come and nobody of it, or of anybody else, is left: on a night that ends with its objective there is nothing more to wait for. */
export const isLastFallen = (world: World) => world.metAt !== null && !world.mission.duration && !!world.mission.horde && !!world.horde && isSpent(world) && !world.queue.n && !countLeft(world);
const countLeft = (world: World) => world.enemies.reduce((count, enemy) => count + (isLeft(enemy) ? 1 : 0), world.mission.sweeps ? world.tide!.left : stillComing(world));

/** On a night that `sweeps`: nobody sets out any more, who has done so comes on. */
function endSends(world: World) {
  callOff(world);
  world.tide!.sends.length = 0;
}

/** Whoever still comes hunts the player, and the rest of them goes home. */
function sendHome(world: World) {
  const { player: { x: positionX, y: positionY }, mission: { presses = 0 } } = world;
  callOff(world);
  for (const enemy of world.enemies) if (isLeft(enemy) && !ENEMIES[enemy.type].boss) { enemy.march = true; enemy.target = enemy.grip = null; enemy.tk = 'player'; }
  turnBack(world, presses);
  if (!presses) wither(world, (enemy) => !ENEMIES[enemy.type].boss && dist2(enemy.x, enemy.y, positionX, positionY) > DAWN.reach ** 2);
}

export function breakDawn(world: World) {
  world.assault = null;
  releaseCutters(world);
  if (world.defence) Object.assign(world.defence, { phase: 'hold', t: 0, total: 0 }); // nobody has to fall back any more
  for (const base of world.bases) wakeBase(world, base);
  (world.mission.sweeps ? endSends : sendHome)(world);
  world.dawn = { t: 0, left: countLeft(world), quiet: 0 };
  world.events.emit('dawn', { left: world.dawn.left });
  if (world.mission.lift === 'now') winNight(world);
}

/** Those that fit fall by themselves. */
function wither(world: World, fits: (enemy: Enemy) => boolean = () => true) {
  for (const enemy of world.enemies) {
    if (!isLeft(enemy) || !fits(enemy)) continue;
    enemy.spent = true; // no blast of its own
    fellEnemy(world, enemy, 'dawn');
  }
}

export function updateDawn(world: World, deltaTime: number) {
  const dawn = world.dawn!, left = countLeft(world);
  dawn.t += deltaTime;
  dawn.quiet = left < dawn.left ? 0 : dawn.quiet + deltaTime;
  dawn.left = left;
  if (left && dawn.quiet >= DAWN.stuck && !lastBoss(world)) {
    wither(world);
    dawn.left = 0;
  }
  if (dawn.left > 0 || world.after || world.player.mode === 'dropping') return;
  if (world.mission.lift) return winNight(world);
  world.status = 'won';
  world.events.emit('missionWon', {});
}
