import type { World } from '../types.ts';
import type { Train } from '../director.ts';
// What a blast of the player's own side does to the trains that stand or run through it (world.trains, sim/director/train.ts): they are carriages with steel welded on, no more.
import { EXPLOSION as X } from '../../config/index.ts';
import { nearestOn } from '../../core/world/gate.ts';
import { dist2 } from '../../core/math.ts';
import { damageStructure } from './damage.ts';

/** Is there anything of it to hit? */
export const onTheLine = (train: Train) => train.hp > 0 && train.state !== 'away';

export function damageTrains(world: World, worldX: number, worldY: number, radius: number, damage: number) {
  for (const train of world.trains) {
    if (!onTheLine(train)) continue;
    const at = nearestOn(train, worldX, worldY);
    if (dist2(at.x, at.y, worldX, worldY) < (radius + train.radius) ** 2) damageStructure(world, train, damage * X.structureFrac);
  }
}
