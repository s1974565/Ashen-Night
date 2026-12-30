// The dome over a supply station from orbit (sim/domes.js): it goes up over its circle and out with the station, or bursts before that.
import { FX, VISUALS } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { createEnergyDome } from './energydome.js';
import { rgb } from './util.js';

const S = FX.station.dome, ALL = 'stations';

/** Returns {handlers, draw(world, dt)}. */
export function createStationDome(fx) {
  const look = createEnergyDome(fx, VISUALS.station.tint, S.warnColor);
  return {
    handlers: {
      domeUp: ({ x, y, r }) => fx.transient('shock', x, y, fx.ground(x, y), r, 0.6, rgb(VISUALS.station.tint)),
      domeHit: (ev) => look.hit(ev, ALL),
      domeDown: (ev) => look.burst(ev),
    },
    draw(w, dt) {
      look.fade(dt);
      for (const { dome, life, maxLife } of w.pickups) if (dome && w.domes.includes(dome)) look.draw(dome, ALL, clamp(Math.min((maxLife - life) / S.rise, life / S.rise), 0, 1));
    },
  };
}
