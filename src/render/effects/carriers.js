// The carriers' engines (sim/carriers.js): flames and glow under each, blinking lamps, the light they throw down, and what they do to the ground: dust driven out in a
// ring, and grass and loose things torn along with it. One with a hold lights what is behind its ramp while that is open.
import { FX, VISUALS } from '../../config/index.js';
import { carrierAt } from '../../core/carrier.js';
import { TAU, lerp } from '../../core/math.js';
import { emits, pick, rand, rgb } from './util.js';

const F = FX.carrier, V = VISUALS.carrier, SIDES = [-1, 1];
const at = {};

export function createCarrierEffects(fx) {
  const { streaks, smokePuff, droplet, lights, ground } = fx;
  const C = { engine: rgb(F.color), core: rgb(F.core), nav: rgb(F.nav), blade: rgb(F.wash.blade) };

  /** A point of it (metres: ahead, up, out) as it stands now. */
  function on(ahead, up, out) {
    const cos = Math.cos(at.yaw), sin = Math.sin(at.yaw), a = ahead * V.scale, o = out * V.scale;
    return [at.x + cos * a - sin * o, at.y + up * V.scale + Math.sin(at.pitch) * a - Math.sin(at.roll) * o, at.z + sin * a + cos * o];
  }

  function draw(c, ship, dt) {
    carrierAt(c, ship, at);
    const [ahead, up, out] = V.nozzle;
    for (const i of SIDES) for (const j of SIDES) {
      const [x, y, z] = on(ahead * i, up, out * j), L = Math.min(y - ground(x, z), F.plume * at.push * rand(0.85, 1.12));
      streaks.add(x, y - L, z, x, y, z, F.width, C.engine, F.gain * at.push, 0);
      streaks.add(x, y - L * 0.5, z, x, y, z, F.width * 0.5, C.core, F.gain * 0.7 * at.push, 0);
      streaks.glow(x, y, z, F.glow * rand(0.88, 1.08), C.engine, F.gain * 0.5 * at.push);
    }
    if (c.ramp > 0) lights.pulse(...on(...F.hold.at), F.hold.color, F.hold.light * c.ramp, F.hold.reach, 0.15, c);
    else lights.pulse(at.x, at.y + F.lightUp, at.z, F.color, F.light * at.push, F.reach, 0.15, c); // one for all four: there are only a few
    if (Math.sin(fx.now * TAU * F.blink) > 0.5) {
      for (const j of SIDES) streaks.glow(...on(ahead, 12.4, (out + 3.8) * j), F.lamp, C.nav, 2);
      streaks.glow(...on(-22.4, 21.8, 0), F.lamp, C.nav, 2);
    }
    const g = ground(at.x, at.z), near = 1 - (at.y - g) / F.wash.from;
    if (near <= 0) return;
    const share = (c.job === 'bring' ? 1 : F.wash.waits) * lerp(1, F.wash.rests, c.rest);
    blow(near * at.push, dt, share);
    fx.stir.raise(at.x, at.z, at.y - g, at.push, FX.stir.others * share);
  }

  /** Air driven out along the ground from under it. */
  function blow(k, dt, share) {
    const W = F.wash;
    for (let i = emits(W.rate * k * share * fx.em * dt); i > 0; i--) {
      const a = Math.random() * TAU, d = pick(W.ring), v = pick(W.speed) * k, x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d, y = ground(x, z);
      const dust = fx.stir.dust(x, z);
      smokePuff(x, y + 5, z, Math.cos(a) * v, rand(4, 26), Math.sin(a) * v, dust.c, W.size[0], W.size[1] * rand(0.6, 1.2), pick(W.life), 4, 1.5, 0, y, 0, null, W.alpha);
    }
    for (let i = emits(W.blades * k * share * fx.em * dt); i > 0; i--) { // blades of grass, leaves, splinters
      const a = Math.random() * TAU, d = pick(W.ring), v = pick(W.speed) * k * 1.2, x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d, y = ground(x, z);
      droplet(x, y + 4, z, Math.cos(a) * v, rand(30, 150), Math.sin(a) * v, C.blade, 0.8, 0.8, rand(0.6, 1.3), 0, 0.7, 0, y, 0, 220, 0.9, 1.6);
    }
  }

  return { handlers: {}, draw(w, dt) { for (const c of w.carriers) draw(c, w.ship, dt); } };
}
