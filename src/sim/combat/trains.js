// What a blast of the player's own side does to the trains that stand or run through it (world.trains, sim/director/train.js): they are carriages with steel welded on, no more.
import { EXPLOSION as X } from '../../config/index.js';
import { nearestOn } from '../../core/gate.js';
import { dist2 } from '../../core/math.js';
import { damageStructure } from './damage.js';

/** Is there anything of it to hit? */
export const onTheLine = (t) => t.hp > 0 && t.state !== 'away';

export function damageTrains(world, x, y, radius, damage) {
  for (const t of world.trains) {
    if (!onTheLine(t)) continue;
    const at = nearestOn(t, x, y);
    if (dist2(at.x, at.y, x, y) < (radius + t.radius) ** 2) damageStructure(world, t, damage * X.structureFrac);
  }
}
