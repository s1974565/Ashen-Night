// The supply station (world.pickups 'resupply'): a green ring on the ground at its reach that runs down with its life, light
// rising out of the opened pod, and a warning in its last seconds.
import type { World } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import type { Ev } from '../types.ts';
import { FX, VISUALS } from '../../config/index.ts';
import { TAU, clamp } from '../../core/math.ts';
import { rgb, rand, pick, emits, NO_FLOOR } from './util.ts';
import { MARK } from './marks.ts';

const stationLook = FX.station;
const LIFT = FX.telegraph.lift;

/** Supply stations on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createStation(fx: Toolkit) {
  const { outline, streaks, marks, spark, lights, ground } = fx;
  const green = rgb(VISUALS.station.tint);

  function drawStation(pickup: World['pickups'][number], dt: number) {
    const groundY = ground(pickup.x, pickup.y), radius = pickup.def.radius!;
    const total = pickup.maxLife || pickup.life, last = clamp(1 - pickup.life / stationLook.warn, 0, 1);
    const on = last > 0 && Math.sin(fx.now * stationLook.blink * TAU) < 0 ? stationLook.dim : 1;
    outline.ring(pickup.x, pickup.y, radius, green, stationLook.ring * on, clamp(pickup.life / total, 0, 1), -Math.PI / 2, stationLook.posts);
    if (last > 0) outline.ring(pickup.x, pickup.y, radius * (1 - last * 0.8), green, stationLook.ring * 0.7 * on, 1, fx.now * stationLook.turn);
    marks.add(MARK.GLOW, pickup.x, fx.discGround(pickup.x, pickup.y, radius * 0.5) + LIFT, pickup.y, 0, radius * 0.6, radius * 0.6, 0, green, stationLook.ground * on, 0, stationLook.blink);
    streaks.add(pickup.x, groundY + stationLook.height * 3, pickup.y, pickup.x, groundY, pickup.y, stationLook.height * 0.16, green, stationLook.column * on, 0);
    streaks.glow(pickup.x, groundY + stationLook.height, pickup.y, stationLook.height * 0.28, green, on);
    lights.pulse(pickup.x, groundY + stationLook.height, pickup.y, VISUALS.station.tint, stationLook.light * on, stationLook.reach, 0.2, pickup);
    for (let index = 0, count = emits(stationLook.motes * fx.em * dt); index < count; index++) {
      const angle = Math.random() * TAU, distance = rand(4, 20), sparkLook = stationLook.spark;
      spark(
        pickup.x + Math.cos(angle) * distance, groundY + 6, pickup.y + Math.sin(angle) * distance, 0,
        pick(sparkLook.up), 0, green, sparkLook.gain, pick(sparkLook.life), sparkLook.width,
        sparkLook.width * 0.4, 0, 0.3, 0.05, NO_FLOOR
      );
    }
  }

  return {
    handlers: { supplyEnd: (ev: Ev<'supplyEnd'>) => fx.transient('shock', ev.x, ev.y, ground(ev.x, ev.y), ev.r, 0.6, green, 0.5) },
    draw(world: World, dt: number) {
      for (const pickup of world.pickups) if (pickup.kind === 'resupply') drawStation(pickup, dt);
    },
  };
}
