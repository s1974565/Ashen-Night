import type { Enemy, World } from './types.ts';
import type { PositionState } from './director.ts';
// Old positions that are awake (world.positions, director/positions.ts) draw a share of the swarm away from the player: whoever is lured (e.lure) goes there as long as anybody there can fight.
import { POSITIONS } from '../config/index.ts';
import { dist2 } from '../core/math.ts';
import { hasRounds } from './sentries.ts';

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

export const canDefend = ({ t: member }: PositionState['members'][number]) =>
  !member.dead && member.hp > 0 && ('empty' in member ? hasRounds(member) : !member.ai.back);

export function luredBy(enemy: Enemy, distance: number) {
  const post = enemy.lure;
  if (!post?.holds) { enemy.lure = null; return null; }
  if (distance < LURE.near) return null;
  let best = null, nearest = Infinity;
  for (const mark of post.members) {
    if (!canDefend(mark)) continue;
    const gap = dist2(mark.t.x, mark.t.y, enemy.x, enemy.y);
    if (gap < nearest) { nearest = gap; best = mark; }
  }
  return best;
}

/** Approach the centre only for defenders inside the post. Ridge guns use the normal route to allies. */
export function wayTo({ lure: post, target, tk, x, y }: Enemy) {
  if (!post || !target || tk === 'player') return null;
  const inside = post.r ** 2;
  if (dist2(post.x, post.y, x, y) <= inside || dist2(post.x, post.y, target.x, target.y) > inside) return null;
  return post.way?.dir(x, y) ?? null;
}
