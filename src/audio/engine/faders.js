// Hands on the mixer: volumes, the cockpit's shell, the pause, and ducking, so that a big moment comes through.
import { clamp, lerp } from '../../core/math.js';

/**
 * @param {{ac: BaseAudioContext, S: object, mixer: ReturnType<import('./mixer.js').createMixer>}} ctx S: SOUND
 */
export function createFaders({ ac, S, mixer }) {
  const { buses } = mixer;
  const vol = { ...S.volume };
  const dips = { guns: { until: 0, depth: 1 }, cannon: { until: 0, depth: 1 }, siege: { until: 0, depth: 1 }, alarm: { until: 0, depth: 1 } };
  let duckUntil = 0, duckDepth = 1, held = false, cockpit = false, reduce = false;

  const HOME = { guns: 'sfx', cannon: 'weapons', siege: 'strikes', alarm: 'sfx' }; // whose fader such a bus is under

  /** How much of its push a sound of group `by` keeps against what plays at volume `against`: turned down below that, it makes less room for itself. */
  const push = (by, against) => (against > 0 && by in vol ? Math.min(1, vol[by] / against) : 1);

  const ambience = () => vol.ambience * (cockpit ? S.mix.cabGain : 1);

  return {
    /** Gunfire (bus 'guns' or 'cannon') or a great bombardment ('siege') or the sirens ('alarm') steps back to `least` (remaining gain) for `hold` s, so a blast, a warning or a call of group `by` comes through. */
    dip(name, least, hold, by = 'sfx') {
      const t = ac.currentTime, d = dips[name], p = buses[name].gain, depth = lerp(1, least, push(by, vol[HOME[name]]));
      if (t < d.until && (depth > d.depth || t + hold <= d.until)) return;
      d.depth = depth;
      d.until = t + hold;
      p.cancelScheduledValues(t);
      p.setTargetAtTime(depth, t, S.duck.attack);
      p.setTargetAtTime(1, t + hold, S.duck.gunRelease);
    },

    /** The whole fight, everybody's gunfire and the swarm, steps back to `least` for `hold` s before a moment of group `by` that is greater than all of it. */
    hush(least, hold, by) {
      const t = ac.currentTime;
      for (const key of ['sfx', 'weapons']) {
        for (const { gain } of Object.values(mixer.groups[key])) {
          gain.cancelScheduledValues(t);
          gain.setTargetAtTime(vol[key] * lerp(1, least, push(by, vol[key])), t, S.duck.hush.out);
          gain.setTargetAtTime(vol[key], t + hold, S.duck.hush.back);
        }
      }
    },

    /** All that sounds out there, echoes and all, makes way for the one thing on the bus 'great': in `wait` s down to `least` within `out` s, for `hold` s, and back by a time constant of `back` s. */
    part(least, { wait = 0, out, hold, back }) {
      const t = ac.currentTime + wait, { gain } = mixer.rest;
      gain.cancelScheduledValues(ac.currentTime);
      gain.setTargetAtTime(least, t, out / 3);
      gain.setTargetAtTime(1, t + out + hold, back);
    },

    /** All of the battle, and the ticks of the helmet, follow `course`: [[time of the context, share left, time constant (s) toward it], ...], in order; what of it is over counts by its last value. */
    yieldBy(course) {
      const now = ac.currentTime, past = course.filter(([t]) => t <= now).at(-1), ahead = course.filter(([t]) => t > now);
      for (const [{ gain }, home] of [[mixer.field, 1], [buses.ui, vol.sfx * S.mix.ui]]) {
        gain.cancelScheduledValues(now);
        for (const [t, share, tc] of past ? [[now, ...past.slice(1)], ...ahead] : ahead) gain.setTargetAtTime(share * home, t, tc);
      }
    },

    /** Sidechain: pull music and ambience down under a loud moment of group `by` (least = remaining gain). */
    duck(least, hold = S.duck.hold, rel = S.duck.release, by = 'sfx') {
      const t = ac.currentTime, depth = lerp(1, least, push(by, Math.max(vol.sfx, vol.weapons, vol.strikes)));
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
      for (const g of [mixer.outside, mixer.outsideSend, mixer.alone]) {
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

    /** Any of {master, music, weapons, strikes, sfx, ambience} (0..1), and reduceShake. */
    setVolume(v) {
      for (const k in vol) if (typeof v[k] === 'number' && Number.isFinite(v[k])) vol[k] = clamp(v[k], 0, 1);
      if (typeof v.reduceShake === 'boolean') reduce = v.reduceShake;
      const t = ac.currentTime;
      const set = (node, gain) => node.gain.setTargetAtTime(gain, t, 0.02);
      set(mixer.out, vol.master);
      for (const [key, group] of Object.entries(mixer.groups)) for (const node of Object.values(group)) set(node, vol[key]);
      set(buses.ui, vol.sfx * S.mix.ui);
      set(buses.music, vol.music);
      set(buses.amb, ambience());
    },

    /** What is tried out next sounds at the volume of group `key`. */
    setTrial(key) { buses.trial.gain.setValueAtTime(vol[key], ac.currentTime); },

    get volume() { return { ...vol }; },
    get reduce() { return reduce; },
  };
}
