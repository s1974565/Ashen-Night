// Destruction: buildings coming down in a rolling dust cloud with falling, bouncing debris (glass glints, metal sparks,
// wood splinters by material), tall things toppling onto the ground, chips off obstacles under fire, explosive tanks
// venting and pulsing before they blow, chain blasts (fireball, mushroom column, ground shock, burning debris) and the
// fires they leave behind: one file each in destruction/.
import { createBurners } from './destruction/burners.js';
import { createChainBlast } from './destruction/chainblast.js';
import { createChips } from './destruction/chips.js';
import { createCollapse } from './destruction/collapse.js';
import { createPlates } from './destruction/plates.js';
import { createTankWarnings } from './destruction/tankwarnings.js';
import { createTopples } from './destruction/topple.js';

/** The obstacles of the current map by id. */
function createObstacleIndex() {
  let map = null, byId = new Map();
  return {
    get: (id) => byId.get(id),
    sync(m) {
      if (m === map) return;
      map = m;
      byId = new Map([...m?.obstacles ?? [], ...m?.stowed ?? []].map((o) => [o.id, o]));
    },
  };
}

/** Destruction effects on the shared toolkit: returns {handlers, draw(world, dt), onLand, onTrail}. */
export function createDestruction(fx) {
  const obstacles = createObstacleIndex();
  const collapse = createCollapse(fx);
  const { topple, drawPending, drawArcs } = createTopples(fx);
  const { tankWarn, endNear, drawWarns } = createTankWarnings(fx, obstacles);
  const { burner, drawBurners, onLand, onTrail } = createBurners(fx);
  const chainBlast = createChainBlast(fx, { burner, endNear }), standing = []; // the collapses of what stands until it goes off

  return {
    handlers: {
      collapse(ev) {
        if (!Number.isFinite(ev.x + ev.y)) return;
        if (ev.stands) standing.push(ev);
        else if (ev.topple) topple(ev);
        else collapse(ev);
      },
      obstacleHit: createChips(fx, obstacles),
      plateFalls: createPlates(fx),
      tankWarn,
      chainBlast(ev) {
        const i = standing.findIndex((c) => c.x === ev.x && c.y === ev.y);
        if (i >= 0) collapse(standing.splice(i, 1)[0]);
        chainBlast(ev);
      },
    },
    onLand, onTrail,
    /** Per-frame: due topple impacts, tank warnings, lingering fires and pylon arcs. */
    draw(w, dt) {
      obstacles.sync(w.map);
      drawPending(dt);
      drawWarns(dt);
      drawBurners(dt);
      drawArcs(dt);
    },
  };
}
