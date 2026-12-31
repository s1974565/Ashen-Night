import type { World } from './types.ts';
// Flow-field navigation toward the player, and toward the nearest of everything else on the player's side: Dijkstra over a grid of free cells (obstacles inflated), 8 neighbours
// without corner cutting, each step weighted by the ground's SURFACE_TUNING nav cost (water dear, roads and bridges cheap).
// Every cell has a descent vector; dir() blends the 4 nearest. Of either there are two fields: the one in use, and the next one, which
// starts anew every NAV.interval (oursInterval) seconds, grows by NAV.cellsPerStep a step as far as the one in use was asked
// about, and then takes its place. So the cost of a step does not depend on the size of the arena. Asked about cells
// beyond that, a field grows there at once.
// toward() gives the way to a place that stays where it is, a field of its own that is never started over.
// When obstacles are destroyed (map.rev changes) the blocked grid is patched around their footprints only, at most every
// NAV.rebuildInterval seconds.
import { NAV } from '../config/index.ts';
import { runNow } from '../core/tasks.ts';
import { createFlows } from './nav/flows.ts';
import { buildGround } from './nav/ground.ts';
import { buildWide } from './nav/wide.ts';
import { oursOnFoot } from './quarry.ts';

export { gentleWay, topNear } from './nav/gentle.ts';

/** buildNav in one go (tests, dev harnesses). */
export const createNav = (world: World) => runNow(buildNav(world));

/** Step generator: the flow field for world.map toward world.player. */
export function* buildNav(world: World) {
  const ground = yield* buildGround(world), { createStream, down, toward, distTo } = createFlows(ground, world.arena), wide = yield* buildWide(world);
  let rebuildT = 0;

  const toPlayer = createStream(() => [{ x: world.player.x, y: world.player.y }], NAV.interval), toOurs = createStream(() => oursOnFoot(world), NAV.oursInterval);
  let toColumn: ReturnType<typeof createStream> | undefined;

  /** Path distance to the player (straight-line fallback where the field has no value). */
  function distAt(positionX: number, positionY: number) {
    const distance = distTo(toPlayer.field, positionX, positionY);
    return distance < Infinity ? distance : Math.hypot(world.player.x - positionX, world.player.y - positionY);
  }

  return {
    /** Start the next fields when their time has come, and soon after obstacles are destroyed (throttled); grow them a little each step. */
    update(_world: World, deltaTime: number) {
      rebuildT += deltaTime;
      if (ground.isStale() && rebuildT >= NAV.rebuildInterval) {
        rebuildT = 0;
        ground.refresh();
        toPlayer.again();
        toOurs.again();
        toColumn?.again();
      }
      toPlayer.update(deltaTime);
      toOurs.update(deltaTime);
      if (toColumn && !world.convoy?.over) toColumn.update(deltaTime);
      wide.update(deltaTime);
    },
    /** Unit vector toward the player. */
    dir: (positionX: number, positionY: number) => down(toPlayer.field, world.player, positionX, positionY),
    /** Only build the shared route once an escort needs a detour. */
    toConvoy(x: number, y: number) {
      const convoy = world.convoy!;
      toColumn ??= createStream(() => [convoy.mid!], NAV.interval);
      return down(toColumn.field, convoy.mid, x, y);
    },
    /** Unit vector toward the nearest of the rest of the player's side (quarry.ts), [0, 0] there and where nothing is left. */
    toOurs: (positionX: number, positionY: number) => down(toOurs.field, null, positionX, positionY),
    toward,
    dist: distAt,
    /** The same, Infinity where there is no way. */
    way: (positionX: number, positionY: number) => distTo(toPlayer.field, positionX, positionY),
    /** The ground of those who stride over everything but rock (nav/wide.ts). */
    wide,
  };
}
export type Navigation = ReturnType<typeof createNav>;
export type { Route } from './nav/types.ts';
