// Where a giant can be hurt: a mark on what glows in it, until the player has hit it a few times (WEAK_UI, ui/taught.ts). On the night on which nobody has met one before it is there only from when somebody on the
// radio has seen it (weakSpotSeen, sim/director/cutters.ts).
import { ENEMIES } from '../../config/index.ts';
import { WEAK_UI } from '../../config/presentation/ui.ts';
import { dist } from '../../core/math.ts';
import { markOn } from '../../sim/combat.ts';
import { T } from '../../text/index.ts';
import { isTaught, setTaught } from '../taught.ts';
import type { AddTarget } from './targets.ts';
import type { World } from '../../sim/types.ts';

const lesson = (type: string) => `weak.${type}`;
const hits = new Map<string, number>(); // how often each type has been hit there, for as long as the page is open

export function createWeakSpots(world: World) {
  let seen = !world.rampart, next = 0;
  return {
    /** Somebody has seen it. */
    reveal() { seen = true; },
    /** A shot of the player's landed on it: a burst counts once. */
    struck({ enemy }: { enemy?: string }) {
      if (!enemy || !ENEMIES[enemy]?.strides || isTaught(lesson(enemy)) || world.time < next) return;
      next = world.time + WEAK_UI.apart;
      hits.set(enemy, (hits.get(enemy) ?? 0) + 1);
      if (hits.get(enemy)! >= WEAK_UI.hits) setTaught(lesson(enemy));
    },
    /** A source of targets (hud/targets.ts). */
    mark(world: World, add: AddTarget) {
      if (!seen) return;
      for (const enemy of world.bigEnemies) {
        const { strides, weak } = ENEMIES[enemy.type];
        if (enemy.dead || !strides || !weak || isTaught(lesson(enemy.type)) || dist(world.player.x, world.player.y, enemy.x, enemy.y) > WEAK_UI.near) continue;
        const { x: pointX, y: pointY, up } = markOn(enemy, 'weak', world.player.x, world.player.y);
        add('weak', enemy.x + pointX, enemy.y + pointY, up).label = T.hud.marks.weak;
      }
    },
  };
}
