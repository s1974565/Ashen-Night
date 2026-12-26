// Beacons in the air, each carrying its whistle along.
import { lerp } from '../../core/math.js';

/**
 * @param {{E: object, S: object, at: Function}} ctx engine, SOUND and the voices of the strikes
 */
export function createBeacons({ E, S, at }) {
  const flying = new Map(); // beacon -> its voice, null where the pool had none

  /** Beeps that hurry and climb until it lands. */
  function whistle(b) {
    const { range, gain, whine, freq, slide, every, rate } = S.strikes.flight, T = b.flight - b.t;
    const v = at(b.x, b.y, range, 4, T + 0.1, { track: true, occlusion: false });
    if (!v) return null;
    E.tone(v, v.t, 0.04, { freq, slide, peak: whine, attack: T });
    for (let i = 0, n = Math.max(3, Math.round(T / every)); i < n; i++) {
      const u = i / n;
      E.sample(v, 'beaconBeep', v.t + T * (1 - (1 - u) ** 1.4), { gain, rate: lerp(rate[0], rate[1], u), vary: 0 });
    }
    return v;
  }

  return {
    /** Every frame, with world.beacons. */
    follow(beacons) {
      for (const b of beacons) {
        if (b.landed) continue;
        if (!flying.has(b)) flying.set(b, whistle(b));
        const v = flying.get(b);
        if (v) { v.x = b.x; v.y = b.y; v.h = b.z; }
      }
      for (const [b, v] of flying) {
        if (!b.landed && beacons.includes(b)) continue;
        if (v) E.release(v);
        flying.delete(b);
      }
    },
    clear() { flying.clear(); },
  };
}
