// Flow-field navigation toward the player, and toward the nearest of everything else on the player's side: Dijkstra over a grid of free cells (obstacles inflated), 8 neighbours
// without corner cutting, each step weighted by the ground's SURFACE_TUNING nav cost (water dear, roads and bridges cheap).
// Every cell has a descent vector; dir() blends the 4 nearest. Of either there are two fields: the one in use, and the next one, which
// starts anew every NAV.interval (oursInterval) seconds, grows by NAV.cellsPerStep a step as far as the one in use was asked
// about, and then takes its place. So the cost of a step does not depend on the size of the arena. Asked about cells
// beyond that, a field grows there at once.
// toward() gives the way to a place that stays where it is, a field of its own that is never started over.
// When obstacles are destroyed (map.rev changes) the blocked grid is patched around their footprints only, at most every
// NAV.rebuildInterval seconds.
import { NAV } from '../config/index.js';
import { runNow } from '../core/tasks.js';
import { createFlows } from './nav/flows.js';
import { buildGround } from './nav/ground.js';
import { buildWide } from './nav/wide.js';
import { oursOnFoot } from './quarry.js';

export { gentleWay, topNear } from './nav/gentle.js';

/** buildNav in one go (tests, dev harnesses). */
export const createNav = (world) => runNow(buildNav(world));

/** Step generator: the flow field for world.map toward world.player. */
export function* buildNav(world) {
  const ground = yield* buildGround(world), { createStream, down, toward, distTo } = createFlows(ground, world.arena), wide = yield* buildWide(world);
  let rebuildT = 0;

  const toPlayer = createStream(() => [{ x: world.player.x, y: world.player.y }], NAV.interval), toOurs = createStream(() => oursOnFoot(world), NAV.oursInterval);

  /** Path distance to the player (straight-line fallback where the field has no value). */
  function distAt(x, y) {
    const d = distTo(toPlayer.field, x, y);
    return d < Infinity ? d : Math.hypot(world.player.x - x, world.player.y - y);
  }

  return {
    /** Start the next fields when their time has come, and soon after obstacles are destroyed (throttled); grow them a little each step. */
    update(_world, dt) {
      rebuildT += dt;
      if (ground.isStale() && rebuildT >= NAV.rebuildInterval) {
        rebuildT = 0;
        ground.refresh();
        toPlayer.again();
        toOurs.again();
      }
      toPlayer.update(dt);
      toOurs.update(dt);
      wide.update(dt);
    },
    /** Unit vector toward the player. */
    dir: (x, y) => down(toPlayer.field, world.player, x, y),
    /** Unit vector toward the nearest of the rest of the player's side (quarry.js), [0, 0] there and where nothing is left. */
    toOurs: (x, y) => down(toOurs.field, null, x, y),
    toward,
    dist: distAt,
    /** The same, Infinity where there is no way. */
    way: (x, y) => distTo(toPlayer.field, x, y),
    /** The ground of those who stride over everything but rock (nav/wide.js). */
    wide,
  };
}
