// Takes note of whom the player meets (ui/met.js): whatever falls, and the large ones from near by.
import { ENCOUNTER } from '../../config/ui.js';
import { dist } from '../../core/math.js';
import { meet } from '../met.js';

export function createEncounters(world) {
  let due = 0;
  return {
    fell: (type) => meet(type),
    update() {
      if (world.time < due) return;
      due = world.time + ENCOUNTER.every;
      const { x, y } = world.player;
      for (const e of world.bigEnemies) if (!e.dead && dist(x, y, e.x, e.y) < ENCOUNTER.near) meet(e.type);
    },
  };
}
