// The opening drop from the seat: air rushing past, the flames of the brake and the dust they raise, and the landing.
import { OPENING, SHIP } from '../../config/index.js';
import { OPENING_TIME } from '../../core/opening.js';
import { shipAt } from '../../core/ship.js';
import { count, rand, rgb } from './util.js';

const { wind: W, thrust: T, landing: L, jump: J } = OPENING;
const BRAKE = OPENING_TIME - OPENING.brake, STERN = SHIP.ends.engines * SHIP.scale;

/** v wrapped into ±size / 2. */
const wrap = (v, size) => v - size * Math.round(v / size);

/** fx: the effect toolkit; ground: createGround's. */
export function createOpening(fx, ground) {
  const { streaks, tracers, dustRing, sparkBurst, transient, lights, camPos, em } = fx;
  const C = { wind: rgb(W.color), flame: rgb(T.color), core: [1, 1, 1], spark: rgb(L.color, 1.6), jump: rgb(J.color) };
  const seeds = Float32Array.from({ length: W.lines * 3 }, Math.random);
  const near = {}, far = {}; // scratch
  let gust = 0, lastY = 0; // s until the next dust, the eye's height a frame ago

  /** Streaks that stand in the air, in a box that goes along with the eye: it falls past them. */
  function drawWind(speed) {
    const [wide, high] = W.box, k = Math.min(1, speed / W.full), long = speed * W.blur;
    if (k < W.from) return;
    for (let i = 0; i < seeds.length; i += 3) {
      const dx = wrap(seeds[i] * wide - camPos.x, wide), dz = wrap(seeds[i + 2] * wide - camPos.z, wide);
      if (dx * dx + dz * dz < W.near * W.near) continue;
      const x = camPos.x + dx, z = camPos.z + dz, y = camPos.y + wrap(seeds[i + 1] * high - camPos.y, high);
      streaks.add(x, y + long, z, x, y, z, W.width, C.wind, W.gain * k * k);
    }
  }

  /** Two flames beside the hull that go along with it, the light they throw and, near the ground, the dust they blow out. */
  function drawBrake({ x, y: z }, yaw, thrust, dt) {
    const fx0 = Math.cos(yaw), fz0 = Math.sin(yaw), y = camPos.y - T.down, long = T.length * thrust * rand(0.85, 1.1);
    for (let side = -1; side <= 1; side += 2) {
      const px = camPos.x + fx0 * T.ahead - fz0 * T.side * side, pz = camPos.z + fz0 * T.ahead + fx0 * T.side * side;
      streaks.add(px, y - long, pz, px, y, pz, T.width, C.flame, T.gain * thrust);
      streaks.add(px, y - long * 0.5, pz, px, y, pz, T.width * 0.4, C.core, T.gain * thrust);
    }
    lights.pulse(camPos.x, y - T.down, camPos.z, T.color, T.light * thrust, T.lightReach, 0.15, 'opening');
    const floor = fx.ground(x, z), near = 1 - (camPos.y - floor) / T.reach;
    if ((gust -= dt) > 0 || near <= 0) return;
    gust = T.every;
    dustRing(x, z, floor, T.dust[0], count(T.dust[1] * near * em, 2), fx.blastDust(fx.surface(x, z)));
  }

  /** The ship off along its keel, or in: the glow of its engines and the streak it leaves in the air. */
  function drawJump(ship) {
    const { berth } = fx.env.ship, { over, ahead, trail, engines, seen } = berth, [width, gain] = J.trail;
    if (engines * seen > 0.01) {
      shipAt(ship, { ...berth, ahead: ahead + STERN * berth.stretch }, near);
      tracers.glow(near.x, near.y + 30 * SHIP.scale, near.z, J.flare * (0.5 + 0.5 * engines), C.jump, engines * engines * seen);
    }
    if (trail <= 0) return;
    shipAt(ship, { ...berth, ahead: over ? Math.max(0, ahead - J.reach) : -J.reach }, near);
    shipAt(ship, { ...berth, ahead: over ? ahead : Math.min(0, ahead) }, far);
    tracers.add(near.x, near.y, near.z, far.x, far.y, far.z, width, C.jump, gain * trail, over ? 0.1 : 0);
    tracers.add(near.x, near.y, near.z, far.x, far.y, far.z, width * 0.3, C.core, gain * 0.6 * trail, over ? 0.1 : 0);
  }

  return {
    handlers: {
      dropLand(ev) {
        const { x, y: z } = ev, y = fx.ground(x, z), [sparks, speed] = L.sparks;
        transient('shock', x, z, y, L.ring[0], L.ring[1], C.flame);
        dustRing(x, z, y, L.dust[0], count(L.dust[1] * em, 4), fx.blastDust(fx.surface(x, z)));
        sparkBurst(x, y + 6, z, count(sparks * em, 4), speed, C.spark, 0.7, 1.2, 800, 0.05, y + 0.5, 0.4);
        lights.pulse(x, y + T.down, z, T.color, L.light, T.lightReach, 0.35);
        ground.footstep(ev, L.step);
      },
    },
    draw({ opening: o, player, ship }, dt) {
      drawJump(ship);
      const fallen = lastY - camPos.y;
      lastY = camPos.y;
      if (!o || dt <= 0) return;
      drawWind(fallen / dt);
      if (o.t > BRAKE) drawBrake(player, o.yaw, Math.min(1, (o.t - BRAKE) / T.rise), dt);
    },
  };
}
