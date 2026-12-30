// The flashes far behind the clouds of a storm: when each comes and from where. The same for whoever asks, so that the thunder (audio/thunder.ts) follows the light (render/weather.ts).
import { FAR_FLASH as F } from '../../config/index.ts';
import { lerp, TAU } from '../math.ts';
import { hash2 } from '../noise.ts';

/** The flash that comes after `from` and no later than `to` (s of the world), or null: {n, t, bearing (rad), rise (share of up in its direction), strength 0..1, far 0..1 (how much of FAR_FLASH.dist)}. */
export function farFlash({ weather, seed = 1 }: { weather?: { kind: string }; seed?: number }, from: number, to: number) {
  if (weather?.kind !== 'storm') return null;
  for (let flashIndex = Math.max(0, Math.floor((from - F.jitter) / F.every)); flashIndex * F.every <= to; flashIndex++) {
    const random = (channel: number) => hash2(flashIndex, channel, seed), time = flashIndex * F.every + random(0) * F.jitter;
    if (time > from && time <= to) return {
      n: flashIndex, t: time, bearing: random(1) * TAU, rise: lerp(F.rise[0], F.rise[1], random(2)),
      strength: lerp(F.strength[0], F.strength[1], random(3)), far: random(4)
    };
  }
  return null;
}
