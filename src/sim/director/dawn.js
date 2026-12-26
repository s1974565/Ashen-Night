// The end of a night. The last horde comes so long before dawn. At dawn nothing new comes any more: the dug-in machines go dark, what is
// left hunts the player, a giant fights on, and the night is won when the last of them has fallen.
import { DAWN, ENEMIES, HORDE } from '../../config/index.js';
import { fellEnemy } from '../combat.js';
import { wakeBase } from './bases.js';
import { callHorde, dawnAt } from './horde.js';

export function updateLastHorde(world) {
  if (!world.horde && world.time >= dawnAt(world) - HORDE.lead) callHorde(world, world.mission.horde);
}

/** Machines that have to fall before the night is won: whatever can walk. */
export const isLeft = (e) => !e.dead && !ENEMIES[e.type].static;
/** The big one among them, or undefined. */
export const lastBoss = (world) => world.enemies.find((e) => isLeft(e) && ENEMIES[e.type].boss);
const countLeft = (world) => world.enemies.reduce((n, e) => n + (isLeft(e) ? 1 : 0), 0);

export function breakDawn(world) {
  world.assault = null;
  world.musters.length = world.burrows.length = 0;
  if (world.defence) Object.assign(world.defence, { phase: 'hold', t: 0, total: 0 }); // nobody has to fall back any more
  for (const base of world.bases) wakeBase(world, base);
  for (const e of world.enemies) if (isLeft(e) && !ENEMIES[e.type].boss) { e.march = true; e.target = null; e.tk = 'player'; }
  world.dawn = { t: 0, left: countLeft(world), quiet: 0 };
  world.events.emit('dawn', { left: world.dawn.left });
}

function wither(world) {
  for (const e of world.enemies) {
    if (!isLeft(e)) continue;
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
  if (d.left > 0 || world.player.mode === 'dropping') return;
  world.status = 'won';
  world.events.emit('missionWon', {});
}
