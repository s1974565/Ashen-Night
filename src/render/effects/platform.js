// The engines of the landing platforms (render/platforms.js): four flames as one brakes, the light they throw down, the dust they drive out along the ground, and the
// smoke and heat that hang over them for a while once it stands.
import { FX, VISUALS } from '../../config/index.js';
import { TAU, lerp } from '../../core/math.js';
import { eachPlatform } from '../platforms.js';
import { count, emits, pick, rand, rgb } from './util.js';

const F = FX.platform, { scale: S, nozzle: [OUT, UP] } = VISUALS.platform;

export function createPlatformEffects(fx) {
  const { streaks, smokePuff, sparkBurst, lights, marks, dustRing, transient, ground, env } = fx;
  const C = { flame: rgb(F.color), core: rgb(F.core), smoke: rgb(F.smoke.color), spark: rgb(F.sparks.color, 1.6) };
  let dt = 0;

  function burn(p, key) {
    const k = p.thrust;
    for (let i = 0; i < 4; i++) {
      const a = p.yaw + (i + 0.5) * (Math.PI / 2);
      const x = p.x + Math.cos(a) * OUT * S, y = p.y + UP * S, z = p.z + Math.sin(a) * OUT * S, room = Math.max(6, y - ground(x, z));
      const long = Math.min(room, F.flame.long * k * rand(0.85, 1.12)), at = (s) => [x, y - s, z];
      streaks.add(...at(long), x, y, z, F.flame.width, C.flame, F.flame.gain * k, 0);
      streaks.add(...at(long * 0.55), x, y, z, F.flame.width * 0.5, C.core, F.flame.gain * k, 0);
      streaks.glow(x, y, z, F.flame.glow * rand(0.85, 1.1), C.flame, F.flame.gain * 0.5 * k);
      if (room < F.flame.long * 1.2) streaks.glow(...at(room - 2), F.flame.glow * 1.5, C.flame, F.flame.gain * 0.5 * k); // splashes on the ground
    }
    const g = ground(p.x, p.z), near = 1 - (p.y - g) / F.wash.from;
    lights.pulse(p.x, p.y - 30, p.z, F.color, F.light * k, F.reach, 0.12, key);
    if (near > 0) blow(p, g, near * k);
    fx.stir.raise(p.x, p.z, p.y - g, k, p.brings ? FX.stir.others : 1);
  }

  /** What is loose on the ground goes outward in a low wall. */
  function blow(p, g, k) {
    const W = F.wash, dust = fx.stir.dust(p.x, p.z), loose = fx.stir.loose(p.x, p.z), M = FX.stir.more, big = lerp(1, M.size, loose), alpha = Math.min(0.85, W.alpha * lerp(1, M.alpha, loose));
    for (let i = emits(W.rate * lerp(1, M.rate, loose) * k * fx.em * dt); i > 0; i--) {
      const a = Math.random() * TAU, d = pick(W.ring), v = pick(W.speed) * k, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, y = ground(x, z);
      smokePuff(x, y + 4, z, Math.cos(a) * v, rand(6, 34) * k, Math.sin(a) * v, dust.c, W.size[0] * big, W.size[1] * big * rand(0.6, 1.2), pick(W.life), 6, 1.9, 0, y, 0, null, alpha);
    }
  }

  /** It stands: smoke off the bells while they are hot. */
  function cool(p) {
    const M = F.smoke;
    for (let i = emits(M.rate * p.hot ** 2 * fx.em * dt); i > 0; i--) {
      const a = p.yaw + (Math.floor(Math.random() * 4) + 0.5) * (Math.PI / 2), x = p.x + Math.cos(a) * OUT * S, z = p.z + Math.sin(a) * OUT * S;
      smokePuff(x + rand(-8, 8), p.y + rand(4, 26), z + rand(-8, 8), rand(-6, 6), rand(...M.rise), rand(-6, 6), C.smoke, M.size[0], M.size[1], pick(M.life), 10, 0.7, 0, p.y, 0, null, M.alpha);
    }
  }

  function draw(p, key) {
    if (p.thrust > 0.01) burn(p, key);
    else if (!p.height && p.hot > 0.12) cool(p);
  }

  /** One comes down at (x, z). */
  function stand(x, z, share) {
    const loose = fx.stir.loose(x, z), y = ground(x, z), { ring: [r, time], dust: [wide, puffs], sparks: [n, speed] } = F.landing;
    transient('shock', x, z, y, r, time, C.flame);
    dustRing(x, z, y, wide * lerp(1, 1.5, loose), count(puffs * lerp(1, FX.stir.more.rate, loose) * fx.em, 4), fx.stir.dust(x, z));
    fx.stir.burst(x, z, share);
    sparkBurst(x, y + 6, z, count(n * fx.em, 4), speed, C.spark, 0.7, 1.2, 800, 0.05, y + 0.5, 0.4);
    lights.pulse(x, y + 30, z, F.color, F.light, F.reach, 0.35);
  }

  return {
    handlers: {
      dropLand: (ev) => stand(ev.x, ev.y, 1),
      pod: (ev) => { if (ev.big) stand(ev.x, ev.y, FX.stir.others); },
    },
    draw(world, step) {
      dt = step;
      if (dt > 0) eachPlatform(world, env.seat, ground, draw);
    },
  };
}
