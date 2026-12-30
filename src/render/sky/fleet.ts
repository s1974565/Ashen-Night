import type * as Three from 'three';
import type { RenderContext, ResolvedLook, WeatherFlash } from '../types.ts';
import type { World } from '../../sim/types.ts';
// The ships that come to help on the last night: they jump in beside the ark and go ahead to their places after the beacon (core/flight/fleet.ts). Made only for a battle they can come in; until then an empty group.
import * as THREE from 'three';
import { FLEET } from '../../config/index.ts';
import { fleetComes, fleetWays, shipOnWay } from '../../core/flight/fleet.ts';
import { createShip } from './ship.ts';

export function createFleetShips(ctx: RenderContext) {
  const { env } = ctx, group = new THREE.Group();
  const ships = FLEET.ships.map((design, index) => createShip(ctx, design, env.fleet.ships[index]));
  let ways: ReturnType<typeof fleetWays> | null = null;
  group.name = 'fleet';
  group.visible = false;
  for (const ship of ships) group.add(ship.group);
  env.fleet.ships.forEach((live) => { live.now = { x: 0, y: 0, z: 0, yaw: 0, clear: 0, swing: { v: 0 } }; });

  return {
    group,
    /** Step generator: the ships, if they can come in this battle. */
    * build(world: World, look: ResolvedLook) {
      ways = null;
      if (!fleetComes(world)) return;
      ways = fleetWays(world.arena);
      for (const ship of ships) {
        yield* ship.build();
        ship.setLook(look);
      }
    },
    update({ fleet, time: now }: World, camera: Three.PerspectiveCamera, time: number, flash: WeatherFlash) {
      group.visible = !!(ways && fleet && now >= fleet.t0);
      env.fleet.at = group.visible ? now - fleet!.t0 : -1;
      if (!fleet || !group.visible) return;
      const { drawn } = env.fleet, since = fleet.call?.t ?? 0;
      drawn.value.copy(env.ship.drawn.value);
      ships.forEach((ship, index) => {
        const live = env.fleet.ships[index];
        shipOnWay(ways![index], index, env.fleet.at, since, live.now!, live.berth);
        live.clear = live.now!.clear!;
        ship.update(camera, time, flash);
        drawn.value.set(Math.min(drawn.value.x, live.drawn.value.x), Math.min(drawn.value.y, live.drawn.value.y));
      });
    },
  };
}
