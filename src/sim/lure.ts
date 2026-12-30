import type { Enemy, World } from './types.ts';
// Old positions that are awake (world.positions, director/positions.ts) draw a share of the swarm away from the player: whoever is lured (e.lure) goes there as long as anybody there can fight.
import { POSITIONS } from '../config/index.ts';
import { dist2 } from '../core/math.ts';

const LURE = POSITIONS.lure;

/** The position that draws a machine that turns up at (x, y), or null: one out of so many (L.share), if one that can still fight is near. */
export function lureOf(world: World, worldX: number, worldY: number) {
  let best = null, bd = LURE.reach ** 2;
  for (const pos of world.positions ?? []) {
    const d2 = pos.holds ? dist2(pos.x, pos.y, worldX, worldY) : Infinity;
    if (d2 < bd) { bd = d2; best = pos; }
  }
  return best && world.rng.chance(LURE.share) ? best : null;
}

/** Whom machine e goes for at the position that draws it, `d` from the player: {t, kind}; null: nobody, it goes for whom it would. */
export function luredBy(enemy: Enemy, distance: number) {
  if (!enemy.lure!.holds) { enemy.lure = null; return null; }
  if (enemy.sees && distance < LURE.near) return null;
  let best = null, bd = Infinity;
  for (const mark of enemy.lure!.members) {
    const d2 = mark.t.dead || mark.t.hp <= 0 ? Infinity : dist2(mark.t.x, mark.t.y, enemy.x, enemy.y);
    if (d2 < bd) { bd = d2; best = mark; }
  }
  return best;
}

/** The way there from where e is, null once it is on the ground of the position. */
export const wayTo = (enemy: Enemy) => (enemy.lure && enemy.target && enemy.tk !== 'player' && dist2(enemy.lure.x, enemy.lure.y, enemy.x, enemy.y) > enemy.lure.r ** 2 ? enemy.lure.way!.dir(enemy.x, enemy.y) : null);
