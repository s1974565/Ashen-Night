// The carriers' engines (sim/carriers.js): flames and glow under each, blinking lamps, and the dust they roll out over the ground.
import { FX, VISUALS } from '../../config/index.js';
import { carrierAt } from '../../core/carrier.js';
import { shipOver } from '../../core/ship.js';
import { TAU } from '../../core/math.js';
import { emits, pick, rand, rgb } from './util.js';

const F = FX.carrier, V = VISUALS.carrier, SIDES = [-1, 1];
const at = {};

export function createCarrierEffects(fx) {
  const { streaks, smokePuff, lights, ground } = fx;
  const C = { engine: rgb(F.color), core: rgb(F.core), nav: rgb(F.nav) };

  function draw(c, ship, dt) {
    carrierAt(c, ship, at);
    const cos = Math.cos(at.yaw), sin = Math.sin(at.yaw), [ahead, up, out] = V.nozzle.map((m) => m * V.scale);
    for (const i of SIDES) for (const j of SIDES) {
      const x = at.x + cos * ahead * i - sin * out * j, z = at.z + sin * ahead * i + cos * out * j;
      const y = at.y + up + Math.sin(at.pitch) * ahead * i, L = F.plume * at.push * rand(0.8, 1.15);
      streaks.add(x, y - L, z, x, y, z, F.width, C.engine, F.gain * at.push, 0);
      streaks.add(x, y - L * 0.45, z, x, y, z, F.width * 0.5, C.core, F.gain * at.push, 0);
      streaks.glow(x, y, z, F.glow * rand(0.85, 1.1), C.engine, F.gain * 0.6 * at.push);
    }
    if (Math.sin(fx.now * TAU * F.blink) > 0.5) for (const j of SIDES) streaks.glow(at.x - sin * out * 1.3 * j, at.y + up * 1.4, at.z + cos * out * 1.3 * j, F.lamp, C.nav, 2);
    lights.pulse(at.x, at.y + up * 0.6, at.z, F.color, F.light * at.push, F.reach, 0.15, c);
    const g = ground(at.x, at.z), near = 1 - (at.y - g) / F.wash.from;
    if (near > 0) blow(near * at.push, g, dt);
  }

  /** Dust driven out along the ground from under it. */
  function blow(k, g, dt) {
    const W = F.wash, dust = fx.blastDust(fx.surface(at.x, at.z));
    for (let i = 0, n = emits(W.rate * k * fx.em * dt); i < n; i++) {
      const a = Math.random() * TAU, d = pick(W.ring), v = pick(W.speed) * k, x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d, y = ground(x, z);
      smokePuff(x, y + 4, z, Math.cos(a) * v, rand(4, 16), Math.sin(a) * v, dust.c, W.size[0], W.size[1] * rand(0.7, 1.2), pick(W.life), 4, 1.7, 0, y);
    }
  }

  return { handlers: {}, draw(w, dt) { for (const c of w.carriers) draw(c, shipOver(w.arena), dt); } };
}
