// Whoever a supply station serves (sim/overcharge.js) stands in a faint green light: a soft one around the body and a ring of it on the ground, gone as they leave. The player does not see their own.
import { ALLIES, FX, STRIKE_RULES, VISUALS } from '../../config/index.js';
import { MARK } from './marks.js';
import { rgb } from './util.js';

const S = FX.station.charged, FADE = STRIKE_RULES.station.afterglow.other;

/** Returns {handlers, draw(world)}. */
export function createCharged({ marks, streaks, ground, camPos }) {
  const green = rgb(VISUALS.station.tint);

  function shine(one, radius, height, up) {
    if ((one.x - camPos.x) ** 2 + (one.y - camPos.z) ** 2 > S.range ** 2) return;
    const k = Math.min(1, one.overcharge / FADE), y = ground(one.x, one.y) + up, r = radius * S.wide;
    marks.add(MARK.GLOW, one.x, y + FX.telegraph.lift, one.y, 0, r * 1.5, r * 1.5, 0, green, S.ground * k, 0, 0);
    marks.add(MARK.RING, one.x, y + FX.telegraph.lift, one.y, 0, r, r, 1, green, S.ring * k, S.edge);
    streaks.glow(one.x, y + height * 0.5, one.y, Math.max(r, height * 0.6), green, S.body * k);
  }

  return {
    handlers: {},
    draw(w) {
      for (const a of w.allies) if (a.overcharge > 0 && !a.dead) shine(a, a.radius, ALLIES[a.type].height, 0);
      for (const s of w.sentries) if (s.overcharge > 0 && !s.dead) shine(s, s.radius, S.turret, s.up);
    },
  };
}
