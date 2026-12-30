// Beacons in the air, each carrying its whistle along.
import type { Voice, Placed, SoundContext } from '../types.ts';
import type { Beacon, ThrownBeacon } from '../../sim/types.ts';
import { lerp } from '../../core/math.ts';

export function createBeacons({ E: engine, S: sound, at }: SoundContext & { at: Placed }) {
  const flying = new Map<Beacon, Voice | null>(); // beacon -> its voice, null where the pool had none

  /** Beeps that hurry and climb until it lands. */
  function whistle(beacon: ThrownBeacon) {
    const { range, gain, whine, freq: frequency, slide, every, rate } = sound.strikes.flight, delay = beacon.flight - beacon.t;
    const voice = at(beacon.x, beacon.y, range, 4, delay + 0.1, { track: true, occlusion: false });
    if (!voice) return null;
    engine.tone(voice, voice.t, 0.04, { freq: frequency, slide, peak: whine, attack: delay });
    for (let index = 0, count = Math.max(3, Math.round(delay / every)); index < count; index++) {
      const fraction = index / count;
      engine.sample(voice, 'beaconBeep', voice.t + delay * (1 - (1 - fraction) ** 1.4), { gain, rate: lerp(rate[0], rate[1], fraction), vary: 0 });
    }
    return voice;
  }

  return {
    /** Every frame, with world.beacons. */
    follow(beacons: Beacon[]) {
      for (const beacon of beacons) {
        if (beacon.landed) continue;
        if (!flying.has(beacon)) flying.set(beacon, whistle(beacon));
        const voice = flying.get(beacon);
        if (voice) { voice.x = beacon.x; voice.y = beacon.y; voice.h = beacon.z; }
      }
      for (const [beacon, voice] of flying) {
        if (!beacon.landed && beacons.includes(beacon)) continue;
        if (voice) engine.release(voice);
        flying.delete(beacon);
      }
    },
    clear() { flying.clear(); },
  };
}
