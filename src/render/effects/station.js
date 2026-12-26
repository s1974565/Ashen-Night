// The supply station (world.pickups 'resupply'): a green ring on the ground at its reach that runs down with its life, light
// rising out of the opened pod, and a warning in its last seconds.
import { FX, STRIKES, VISUALS } from '../../config/index.js';
import { TAU, clamp } from '../../core/math.js';
import { rgb, rand, pick, emits, NO_FLOOR } from './util.js';
import { MARK } from './marks.js';

const S = FX.station;
const LIFT = FX.telegraph.lift;

/** Supply stations on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createStation(fx) {
  const { outline, streaks, marks, spark, lights, ground } = fx;
  const green = rgb(VISUALS.station.tint);

  function drawStation(k, dt) {
    const g = ground(k.x, k.y), r = k.def?.radius || STRIKES.resupply.radius;
    const total = k.maxLife || k.life, last = clamp(1 - k.life / S.warn, 0, 1);
    const on = last > 0 && Math.sin(fx.now * S.blink * TAU) < 0 ? S.dim : 1;
    outline.ring(k.x, k.y, r, green, S.ring * on, clamp(k.life / total, 0, 1), -Math.PI / 2, S.posts);
    if (last > 0) outline.ring(k.x, k.y, r * (1 - last * 0.8), green, S.ring * 0.7 * on, 1, fx.now * S.turn);
    marks.add(MARK.GLOW, k.x, fx.discGround(k.x, k.y, r * 0.5) + LIFT, k.y, 0, r * 0.6, r * 0.6, 0, green, S.ground * on, 0, S.blink);
    streaks.add(k.x, g + S.height * 3, k.y, k.x, g, k.y, S.height * 0.16, green, S.column * on, 0);
    streaks.glow(k.x, g + S.height, k.y, S.height * 0.28, green, on);
    lights.pulse(k.x, g + S.height, k.y, VISUALS.station.tint, S.light * on, S.reach, 0.2, k);
    for (let i = 0, n = emits(S.motes * fx.em * dt); i < n; i++) {
      const a = Math.random() * TAU, d = rand(4, 20), M = S.spark;
      spark(k.x + Math.cos(a) * d, g + 6, k.y + Math.sin(a) * d, 0, pick(M.up), 0, green, M.gain, pick(M.life), M.width, M.width * 0.4, 0, 0.3, 0.05, NO_FLOOR);
    }
  }

  return {
    handlers: { supplyEnd: (ev) => fx.transient('shock', ev.x, ev.y, ground(ev.x, ev.y), STRIKES.resupply.radius, 0.6, green, 0.5) },
    draw(w, dt) {
      for (const k of w.pickups) if (k.kind === 'resupply') drawStation(k, dt);
    },
  };
}
