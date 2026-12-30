// The one look of an energy dome that both sides share, the player's over a station (stationdome.js) and the swarm's over its gates (gatedomes.js): cells of light that flare where they are hit;
// as its strength goes, the light grows weak and falls out from the top, near its end it turns to the colour of a warning and flickers, and then it bursts.
import { FX } from '../../config/index.js';
import { clamp, lerp } from '../../core/math.js';
import { valueNoise } from '../../core/noise.js';
import { DOME } from './domes.js';
import { count, rgb } from './util.js';

const S = FX.energyDome;

/** In the colour `tint`, `warn` near its end: {hit(ev, id), burst(ev), draw(dome, id, up (0..1 as it goes up), gain), fade(dt)}. id tells the domes apart. */
export function createEnergyDome(fx, tint, warn) {
  const { domes, sparkBurst, flash, transient, lights } = fx;
  const whole = rgb(tint), last = rgb(warn), color = [0, 0, 0], flares = new Map(); // id -> light of its last hits

  /** Its colour at this share of its strength. */
  function colorAt(left) {
    const k = clamp((S.warnFrom - left) / S.warnFrom, 0, 1);
    for (let i = 0; i < 3; i++) color[i] = lerp(whole[i], last[i], k);
    return color;
  }

  return {
    hit({ x, y, z, amount, left }, id) {
      const force = clamp(Math.sqrt(amount / S.force), 0.3, 2), c = colorAt(left);
      flares.set(id, Math.min(S.flare.most, (flares.get(id) ?? 0) + S.flare.each * force));
      sparkBurst(x, z, y, count(S.sparks * force * fx.em, 1), 220, c, 0.4, 1, 300, 0.05);
      flash(x, z, y, S.flash * force, c, 1.2, 0.12);
    },
    burst({ x, y, r, h }) {
      const g = fx.ground(x, y), c = colorAt(0), B = S.burst;
      transient('shock', x, y, g, r * B.wave, 1, c, 0.7);
      transient('shockDome', x, y, g, r * 1.15, 0.7, c);
      flash(x, g + h, y, r * 0.5, c, 1.4, 0.3);
      for (let i = 0; i < B.places; i++) {
        const a = (i / B.places) * Math.PI * 2, up = (i % 3) / 3, out = r * Math.sqrt(1 - up * up);
        sparkBurst(x + Math.cos(a) * out, g + up * h, y + Math.sin(a) * out, count(B.sparks * fx.em, 3), 260, c, 0.9, 1.4, 420, 0.05, g + 0.5);
      }
      lights.pulse(x, g + h, y, warn, B.light, r * 3, 0.8);
    },
    draw(dome, id, up = 1, gain = 1) {
      const left = dome.hp / dome.maxHp, torn = clamp((S.whole - left) / S.whole, 0, 1) * S.torn;
      const dip = clamp((S.falter.from - left) / S.falter.from, 0, 1) * valueNoise(fx.now * S.falter.rate, dome.x) * S.falter.depth;
      const k = (S.alpha * lerp(S.weak, 1, left) + (flares.get(id) ?? 0)) * (1 - dip) * (0.5 + 0.5 * up) * gain;
      domes.add(dome.x, dome.ground, dome.y, dome.r, dome.h * (0.2 + 0.8 * up), colorAt(left), k * fx.through(dome.x, dome.ground + dome.h, dome.y, S.floor), DOME.SHIELD, dome.x, torn);
    },
    fade(dt) {
      for (const [id, k] of flares) if (k > dt * S.flare.fade) flares.set(id, k - dt * S.flare.fade); else flares.delete(id);
    },
  };
}
