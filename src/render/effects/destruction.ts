// Destruction: buildings coming down in a rolling dust cloud with falling, bouncing debris (glass glints, metal sparks,
// wood splinters by material), tall things toppling onto the ground, chips off obstacles under fire, explosive tanks
// venting and pulsing before they blow, chain blasts (fireball, mushroom column, ground shock, burning debris) and the
// fires they leave behind: one file each in destruction/.
import type { World } from '../../sim/types.ts';
import type { GameMap, Obstacle } from '../../sim/terrain.ts';
import type { Toolkit } from './toolkit.ts';
import type { Ev } from '../types.ts';
import { createBurners } from './destruction/burners.ts';
import { createChainBlast } from './destruction/chainblast.ts';
import { createChips } from './destruction/chips.ts';
import { createCollapse } from './destruction/collapse.ts';
import { createPlates } from './destruction/plates.ts';
import { createTankWarnings } from './destruction/tankwarnings.ts';
import { createTopples } from './destruction/topple.ts';

/** The obstacles of the current map by id. */
export type ObstacleIndex = ReturnType<typeof createObstacleIndex>;

function createObstacleIndex() {
  let map: GameMap | null = null, byId = new Map<number, Obstacle>();
  return {
    get: (id: number) => byId.get(id),
    sync(nextMap: GameMap) {
      if (nextMap === map) return;
      map = nextMap;
      byId = new Map([...nextMap?.obstacles ?? [], ...nextMap?.stowed ?? []].map((obstacle) => [obstacle.id, obstacle]));
    },
  };
}

/** Destruction effects on the shared toolkit: returns {handlers, draw(world, dt), onLand, onTrail}. */
export function createDestruction(fx: Toolkit) {
  const obstacles = createObstacleIndex();
  const collapse = createCollapse(fx);
  const { topple, drawPending, drawArcs } = createTopples(fx);
  const { tankWarn, endNear, drawWarns } = createTankWarnings(fx, obstacles);
  const { burner, drawBurners, onLand, onTrail } = createBurners(fx);
  const chainBlast = createChainBlast(fx, { burner, endNear }), standing: Ev<'collapse'>[] = []; // the collapses of what stands until it goes off

  return {
    handlers: {
      collapse(ev: Ev<'collapse'>) {
        if (!Number.isFinite(ev.x + ev.y)) return;
        if (ev.stands) standing.push(ev);
        else if (ev.topple) topple(ev, ev.topple);
        else collapse(ev);
      },
      obstacleHit: createChips(fx, obstacles),
      plateFalls: createPlates(fx),
      tankWarn,
      chainBlast(ev: Ev<'chainBlast'>) {
        const index = standing.findIndex((event) => event.x === ev.x && event.y === ev.y);
        if (index >= 0) collapse(standing.splice(index, 1)[0]);
        chainBlast(ev);
      },
    },
    onLand, onTrail,
    /** Per-frame: due topple impacts, tank warnings, lingering fires and pylon arcs. */
    draw(world: World, dt: number) {
      obstacles.sync(world.map);
      drawPending(dt);
      drawWarns(dt);
      drawBurners(dt);
      drawArcs(dt);
    },
  };
}
