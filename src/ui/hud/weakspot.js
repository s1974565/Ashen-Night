// Where a giant can be hurt: a mark on what glows in it, until the player has hit it a few times (WEAK_UI, ui/taught.js). On the night on which nobody has met one before it is there only from when somebody on the
// radio has seen it (weakSpotSeen, sim/director/cutters.js).
import { ENEMIES } from '../../config/index.js';
import { WEAK_UI } from '../../config/ui.js';
import { dist } from '../../core/math.js';
import { markOn } from '../../sim/combat.js';
import { T } from '../../text/index.js';
import { isTaught, setTaught } from '../taught.js';

const lesson = (type) => `weak.${type}`;
const hits = new Map(); // how often each type has been hit there, for as long as the page is open

export function createWeakSpots(world) {
  let seen = !world.rampart, next = 0;
  return {
    /** Somebody has seen it. */
    reveal() { seen = true; },
    /** A shot of the player's landed on it: a burst counts once. */
    struck({ enemy }) {
      if (!ENEMIES[enemy]?.strides || isTaught(lesson(enemy)) || world.time < next) return;
      next = world.time + WEAK_UI.apart;
      hits.set(enemy, (hits.get(enemy) ?? 0) + 1);
      if (hits.get(enemy) >= WEAK_UI.hits) setTaught(lesson(enemy));
    },
    /** A source of targets (hud/targets.js). */
    mark(w, add) {
      if (!seen) return;
      for (const e of w.bigEnemies) {
        const { strides, weak } = ENEMIES[e.type];
        if (e.dead || !strides || !weak || isTaught(lesson(e.type)) || dist(w.player.x, w.player.y, e.x, e.y) > WEAK_UI.near) continue;
        const { x, y, up } = markOn(e, 'weak', w.player.x, w.player.y);
        add('weak', e.x + x, e.y + y, up).label = T.hud.marks.weak;
      }
    },
  };
}
