// Hands on the mixer: volumes, the cockpit's shell, the pause, and ducking, so that a big moment comes through.
import { clamp, lerp } from '../../core/math.js';

/**
 * @param {{ac: BaseAudioContext, S: object, mixer: ReturnType<import('./mixer.js').createMixer>}} ctx S: SOUND
 */
export function createFaders({ ac, S, mixer }) {
  const { buses } = mixer;
  const vol = { ...S.volume };
  const dips = { guns: { until: 0, depth: 1 }, cannon: { until: 0, depth: 1 } };
  let duckUntil = 0, duckDepth = 1, held = false, cockpit = false, reduce = false;

  const ambience = () => vol.ambience * (cockpit ? S.mix.cabGain : 1);

  return {
    /** Gunfire (bus 'guns' or 'cannon') steps back to `depth` (remaining gain) for `hold` s, so a blast or a warning comes through. */
    dip(name, depth, hold) {
      const t = ac.currentTime, d = dips[name], p = buses[name].gain;
      if (t < d.until && (depth > d.depth || t + hold <= d.until)) return;
      d.depth = depth;
      d.until = t + hold;
      p.cancelScheduledValues(t);
      p.setTargetAtTime(depth, t, S.duck.attack);
      p.setTargetAtTime(1, t + hold, S.duck.gunRelease);
    },

    /** Sidechain: pull music and ambience down under a loud moment (depth = remaining gain). */
    duck(depth, hold = S.duck.hold, rel = S.duck.release) {
      const t = ac.currentTime;
      if (t < duckUntil && depth >= duckDepth) return;
      duckDepth = depth;
      duckUntil = t + hold;
      for (const [g, k] of [[mixer.musicDuck, 1], [mixer.ambDuck, S.duck.ambience]]) {
        const d = lerp(1, depth, k);
        g.gain.cancelScheduledValues(t);
        g.gain.setTargetAtTime(d, t, S.duck.attack);
        g.gain.setTargetAtTime(1, t + hold, rel);
      }
    },

    /**
     * Hold the world: what sounds out there goes on unheard, so that no loop has to start again, until hold(false).
     * The score and the helmet, which the menus use, stay open.
     */
    hold(on) {
      if (on === held) return;
      held = on;
      for (const g of [mixer.outside, mixer.outsideSend]) {
        g.gain.setTargetAtTime(on ? 0 : 1, ac.currentTime, on ? S.mix.hold.out : S.mix.hold.back);
      }
    },

    /** Inside the mech the cockpit shell darkens and lowers the outside ambience. */
    setCockpit(on) {
      if (on === cockpit) return;
      cockpit = on;
      const t = ac.currentTime;
      mixer.ambCab.frequency.setTargetAtTime(on ? S.mix.cabCut : 20000, t, 0.25);
      buses.amb.gain.setTargetAtTime(ambience(), t, 0.25);
    },

    /** Any of {master, music, sfx, ambience} (0..1), and reduceShake. */
    setVolume(v) {
      for (const k in vol) if (typeof v[k] === 'number' && Number.isFinite(v[k])) vol[k] = clamp(v[k], 0, 1);
      if (typeof v.reduceShake === 'boolean') reduce = v.reduceShake;
      const t = ac.currentTime;
      const set = (node, gain) => node.gain.setTargetAtTime(gain, t, 0.02);
      set(mixer.out, vol.master);
      for (const node of [buses.sfx, mixer.sfxSend, mixer.erSend]) set(node, vol.sfx);
      set(buses.ui, vol.sfx * S.mix.ui);
      set(buses.music, vol.music);
      set(buses.amb, ambience());
    },

    get volume() { return { ...vol }; },
    get reduce() { return reduce; },
  };
}
