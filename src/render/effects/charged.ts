// Whoever a supply station serves (sim/overcharge.ts) stands in a faint green light: a soft one around the body and a ring of it on the ground, gone as they leave. The player does not see their own.
import type { World } from '../../sim/types.ts';
import type { Point } from '../../core/math.ts';
import type { Toolkit } from './toolkit.ts';
import { ALLIES, FX, STRIKE_RULES, VISUALS } from '../../config/index.ts';
import { MARK } from './marks.ts';
import { rgb } from './util.ts';

const chargedLook = FX.station.charged, FADE = STRIKE_RULES.station.afterglow.other;

/** Returns {handlers, draw(world)}. */
export function createCharged({ marks, streaks, ground, camPos }: Toolkit) {
  const green = rgb(VISUALS.station.tint);

  function shine(one: Point & { overcharge: number }, radius: number, height: number, up: number) {
    if ((one.x - camPos.x) ** 2 + (one.y - camPos.z) ** 2 > chargedLook.range ** 2) return;
    const gain = Math.min(1, one.overcharge / FADE), groundY = ground(one.x, one.y) + up, extent = radius * chargedLook.wide;
    marks.add(MARK.GLOW, one.x, groundY + FX.telegraph.lift, one.y, 0, extent * 1.5, extent * 1.5, 0, green, chargedLook.ground * gain, 0, 0);
    marks.add(MARK.RING, one.x, groundY + FX.telegraph.lift, one.y, 0, extent, extent, 1, green, chargedLook.ring * gain, chargedLook.edge);
    streaks.glow(one.x, groundY + height * 0.5, one.y, Math.max(extent, height * 0.6), green, chargedLook.body * gain);
  }

  return {
    handlers: {},
    draw(world: World) {
      for (const ally of world.allies) if (ally.overcharge > 0 && !ally.dead) shine(ally, ally.radius, ALLIES[ally.type].height, 0);
      for (const sentry of world.sentries) if (sentry.overcharge > 0 && !sentry.dead) shine(sentry, sentry.radius, chargedLook.turret, sentry.up);
    },
  };
}
