// The end of a night. The last horde comes so long before dawn, which breaks sooner where the night ends with its objective and all of them have fallen. At dawn nothing new comes any more: the dug-in machines go dark, what is
// left hunts the player (what is too far off to come withers at once; of a tide the far ones turn back, and `mission.presses` is the share that still comes; on a night that `sweeps` all of them come on, until the fleet has them), a giant fights on.
// The night is won at once or when the last of them has fallen, as `mission.lift` says ('now' | 'clear'; without one it ends there and then), and the way home comes (lift.js).
import { DAWN, ENEMIES } from '../../config/index.js';
import { dist2 } from '../../core/math.js';
import { fellEnemy } from '../combat.js';
import { callOff } from '../crowd.js';
import { eachComing, stillComing, turnBack } from '../tide.js';
import { wakeBase } from './bases.js';
import { releaseCutters } from './cutters.js';
import { callHorde, dawnAt, isSpent, leadOf } from './horde.js';
import { winNight } from './lift.js';

export function updateLastHorde(world) {
  if (world.mission.horde && !world.horde && world.time >= dawnAt(world) - leadOf(world)) {
    const h = world.mission.horde;
    callHorde(world, { ...h, count: h.at?.[world.mission.defendTarget] ?? h.count });
  }
}

/** Machines that have to fall before the night is won: whatever can walk. */
const isLeft = (e) => !e.dead && !ENEMIES[e.type].static;
/** The big one among them, or undefined. */
export const lastBoss = (world) => world.enemies.find((e) => isLeft(e) && ENEMIES[e.type].boss);
/** Call visit(x, y, enemy) for each of them, and for those of the tide that still come, who are no enemies yet; for the HUD. */
export function eachLeft(world, visit) {
  for (const e of world.enemies) if (isLeft(e)) visit(e.x, e.y, e);
  eachComing(world, visit);
}
/** The last horde has come and nobody of it, or of anybody else, is left: on a night that ends with its objective there is nothing more to wait for. */
export const isLastFallen = (world) => world.metAt !== null && !world.mission.duration && !!world.mission.horde && !!world.horde && isSpent(world) && !world.queue.n && !countLeft(world);
const countLeft = (world) => world.enemies.reduce((n, e) => n + (isLeft(e) ? 1 : 0), world.mission.sweeps ? world.tide.left : stillComing(world));

/** On a night that `sweeps`: nobody sets out any more, who has done so comes on. */
function endSends(world) {
  callOff(world);
  world.tide.sends.length = 0;
}

/** Whoever still comes hunts the player, and the rest of them goes home. */
function sendHome(world) {
  const { player: { x, y }, mission: { presses = 0 } } = world;
  callOff(world);
  for (const e of world.enemies) if (isLeft(e) && !ENEMIES[e.type].boss) { e.march = true; e.target = e.grip = null; e.tk = 'player'; }
  turnBack(world, presses);
  if (!presses) wither(world, (e) => !ENEMIES[e.type].boss && dist2(e.x, e.y, x, y) > DAWN.reach ** 2);
}

export function breakDawn(world) {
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
function wither(world, fits = () => true) {
  for (const e of world.enemies) {
    if (!isLeft(e) || !fits(e)) continue;
    e.spent = true; // no blast of its own
    fellEnemy(world, e, 'dawn');
  }
}

export function updateDawn(world, dt) {
  const d = world.dawn, left = countLeft(world);
  d.t += dt;
  d.quiet = left < d.left ? 0 : d.quiet + dt;
  d.left = left;
  if (left && d.quiet >= DAWN.stuck && !lastBoss(world)) {
    wither(world);
    d.left = 0;
  }
  if (d.left > 0 || world.after || world.player.mode === 'dropping') return;
  if (world.mission.lift) return winNight(world);
  world.status = 'won';
  world.events.emit('missionWon', {});
}
