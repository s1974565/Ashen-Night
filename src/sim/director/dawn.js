// The end of a night. The last horde comes so long before dawn. At dawn nothing new comes any more: what is left hunts
// the player, the dug-in machines go dark, a giant walks off, and when the field is clear (or the light has withered the last of them) the night is won.
import { DAWN, ENEMIES, HORDE } from '../../config/index.js';
import { fellEnemy } from '../combat.js';
import { wakeBase } from './bases.js';
import { callHorde } from './horde.js';

/**
 * When dawn breaks: at a set time, or so long after the night's objective is met (world.metAt) that its last horde has come; later by
 * what held that up (world.held).
 */
export const dawnAt = (world) => world.held + (world.mission.duration || (world.metAt ?? Infinity) + HORDE.rest + HORDE.lead);

export function updateLastHorde(world) {
  if (!world.horde && world.time >= dawnAt(world) - HORDE.lead) callHorde(world, world.mission.horde);
}

/** Machines the player still has to deal with: whatever can walk, except the giant, who has had enough. */
export const isLeft = (e) => !e.dead && !ENEMIES[e.type].static && !ENEMIES[e.type].boss;
const countLeft = (world) => world.enemies.reduce((n, e) => n + (isLeft(e) ? 1 : 0), 0);

export function breakDawn(world) {
  world.assault = null;
  world.musters.length = world.burrows.length = 0;
  if (world.defence) Object.assign(world.defence, { phase: 'hold', t: 0, total: 0 }); // nobody has to fall back any more
  for (const base of world.bases) wakeBase(world, base);
  for (const e of world.enemies) if (isLeft(e)) { e.march = true; e.target = null; e.tk = 'player'; }
  world.dawn = { t: 0, left: countLeft(world), limit: DAWN.limit };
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
  const d = world.dawn;
  d.t += dt;
  d.left = countLeft(world);
  if (d.t >= d.limit || (d.left <= DAWN.few.count && d.t >= DAWN.few.after)) {
    wither(world);
    d.left = 0;
  }
  if (d.left > 0 || world.player.mode === 'dropping') return;
  world.status = 'won';
  world.events.emit('missionWon', {});
}
