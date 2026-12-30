// The flashes far behind the clouds of a storm: when each comes and from where. The same for whoever asks, so that the thunder (audio/thunder.js) follows the light (render/weather.js).
import { FAR_FLASH as F } from '../config/index.js';
import { lerp, TAU } from './math.js';
import { hash2 } from './noise.js';

/** The flash that comes after `from` and no later than `to` (s of the world), or null: {n, t, bearing (rad), rise (share of up in its direction), strength 0..1, far 0..1 (how much of FAR_FLASH.dist)}. */
export function farFlash({ weather, seed = 1 }, from, to) {
  if (weather?.kind !== 'storm') return null;
  for (let n = Math.max(0, Math.floor((from - F.jitter) / F.every)); n * F.every <= to; n++) {
    const r = (k) => hash2(n, k, seed), t = n * F.every + r(0) * F.jitter;
    if (t > from && t <= to) return { n, t, bearing: r(1) * TAU, rise: lerp(...F.rise, r(2)), strength: lerp(...F.strength, r(3)), far: r(4) };
  }
  return null;
}
