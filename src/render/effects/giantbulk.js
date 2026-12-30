// What shows how large a giant (giants.js) is: a bank of haze about its waist, ash and snow that slide off its back at every step, the ship's searchlight that wanders up it.
import { FX } from '../../config/index.js';
import { lerp, TAU } from '../../core/math.js';
import { count, emits, memo, pick, rand, rgb } from './util.js';

const G = FX.giants;

/** place(g, ahead, up, right): of giants.js. */
export function createBulk(fx, place) {
  const { smokePuff, tracers, lights, em, ground } = fx;
  const color = memo((css) => rgb(css));

  /** Its waist stands in a bank of haze of its own. */
  function mist(g, dt) {
    const M = G.mist, [wx, wz] = fx.wind();
    for (let i = emits(M.rate * em * dt); i > 0; i--) {
      const a = Math.random() * TAU, d = pick(M.off), [x, y, z] = place(g, Math.cos(a) * d, pick(M.up), Math.sin(a) * d), size = pick(M.size);
      smokePuff(x, y, z, wx + rand(-1, 1) * M.drift, 0, wz + rand(-1, 1) * M.drift, color(M.color), size * 0.7, size, pick(M.life), 0, 0.2, 0, 0, 0, null, M.opacity);
    }
  }
  /** Ash and snow slide off its back in sheets as a foot comes down. */
  function slide(g) {
    const S = G.slide;
    for (let k = 0; k < S.places; k++) {
      const a = Math.random() * TAU, up = pick(S.up), out = lerp(...S.out, (up - S.up[0]) / (S.up[1] - S.up[0]));
      for (let i = count(S.puffs * em, 2); i > 0; i--) {
        const b = a + rand(-1, 1) * S.wide, [x, y, z] = place(g, Math.cos(b) * out * 1.25, up, Math.sin(b) * out), size = pick(S.size);
        smokePuff(x, y, z, 0, -rand(0.3, 1) * S.speed, 0, color(S.color), size * 0.3, size, pick(S.life), -S.fall, 0.3, rand(0, 0.7), ground(x, z), 0, null, S.opacity);
      }
    }
  }
  /** The ship's searchlight wanders up it and never has all of it. */
  function searchlight(g, ship) {
    const L = G.search, t = fx.now * L.pace + g.id, from = ship?.ports?.lamp?.[0];
    if (!from || g.far > L.from) return;
    const [x, y, z] = place(g, Math.sin(t * 1.7) * 1.6, lerp(...L.up, 0.5 - 0.5 * Math.cos(t)), Math.sin(t * 1.1 + 1) * 1.7), { x: ax, y: ay, z: az } = from, c = color(L.color);
    for (let i = 0; i < L.parts; i++) {
      const u = i / L.parts, v = (i + 1) / L.parts;
      tracers.add(lerp(ax, x, u), lerp(ay, y, u), lerp(az, z, u), lerp(ax, x, v), lerp(ay, y, v), lerp(az, z, v), lerp(...L.width, (u + v) / 2), c, L.gain * (1 - 0.55 * v), 1);
    }
    tracers.glow(x, y, z, L.pool, c, L.poolGain);
    if (lights.size > G.halo.lightFrom) lights.pulse(x + (ax - x) * 0.04, y + (ay - y) * 0.04, z + (az - z) * 0.04, L.color, L.light, L.reach, 0.2, g.model);
  }

  return { mist, slide, searchlight };
}
