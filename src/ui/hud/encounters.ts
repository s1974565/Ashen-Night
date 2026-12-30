// Takes note of whom the player meets (ui/met.ts): whatever falls, and the large ones from near by.
import { ENCOUNTER } from '../../config/presentation/ui.ts';
import { dist } from '../../core/math.ts';
import { meet } from '../met.ts';
import type { World } from '../../sim/types.ts';

export function createEncounters(world: World) {
  let due = 0;
  return {
    fell: (type: string) => meet(type),
    update() {
      if (world.time < due) return;
      due = world.time + ENCOUNTER.every;
      const { x: pointX, y: pointY } = world.player;
      for (const enemy of world.bigEnemies) if (!enemy.dead && dist(pointX, pointY, enemy.x, enemy.y) < ENCOUNTER.near) meet(enemy.type);
    },
  };
}
