// Hands on the mixer: volumes, the cockpit's shell, the pause, and ducking, so that a big moment comes through.
import type { Volumes, VolumeChange, Mixer, AudioSetup } from '../types.ts';
import { clamp, lerp } from '../../core/math.ts';

export function createFaders({ ac: audioContext, S: sound, mixer }: AudioSetup & { mixer: Mixer }) {
  const { buses } = mixer;
  const volumes: Volumes = { ...sound.volume };
  const dips = { guns: { until: 0, depth: 1 }, cannon: { until: 0, depth: 1 }, siege: { until: 0, depth: 1 }, alarm: { until: 0, depth: 1 } };
  let duckUntil = 0, duckDepth = 1, held = false, cockpit = false, reduce = false;

  const HOME = { guns: 'sfx', cannon: 'weapons', siege: 'strikes', alarm: 'sfx' } as const; // whose fader such a bus is under

  /** How much of its push a sound of group `by` keeps against what plays at volume `against`: turned down below that, it makes less room for itself. */
  const push = (by: string, against: number) => (against > 0 && by in volumes ? Math.min(1, volumes[by as keyof Volumes] / against) : 1);

  const ambience = () => volumes.ambience * (cockpit ? sound.mix.cabGain : 1);

  return {
    /** Gunfire (bus 'guns' or 'cannon') or a great bombardment ('siege') or the sirens ('alarm') steps back to `least` (remaining gain) for `hold` s, so a blast, a warning or a call of group `by` comes through. */
    dip(name: keyof typeof dips, least: number, hold: number, by = 'sfx') {
      const time = audioContext.currentTime, dip = dips[name], parameter = buses[name].gain, depth = lerp(1, least, push(by, volumes[HOME[name]]));
      if (time < dip.until && (depth > dip.depth || time + hold <= dip.until)) return;
      dip.depth = depth;
      dip.until = time + hold;
      parameter.cancelScheduledValues(time);
      parameter.setTargetAtTime(depth, time, sound.duck.attack);
      parameter.setTargetAtTime(1, time + hold, sound.duck.gunRelease);
    },

    /** The whole fight, everybody's gunfire and the swarm, steps back to `least` for `hold` s before a moment of group `by` that is greater than all of it. */
    hush(least: number, hold: number, by: string) {
      const time = audioContext.currentTime;
      for (const key of ['sfx', 'weapons'] as const) {
        for (const { gain } of Object.values(mixer.groups[key])) {
          gain.cancelScheduledValues(time);
          gain.setTargetAtTime(volumes[key] * lerp(1, least, push(by, volumes[key])), time, sound.duck.hush.out);
          gain.setTargetAtTime(volumes[key], time + hold, sound.duck.hush.back);
        }
      }
    },

    /** All that sounds out there, echoes and all, makes way for the one thing on the bus 'great': in `wait` s down to `least` within `out` s, for `hold` s, and back by a time constant of `back` s. */
    part(least: number, { wait = 0, out, hold, back }: { wait?: number; out: number; hold: number; back: number }) {
      const time = audioContext.currentTime + wait, { gain } = mixer.rest;
      gain.cancelScheduledValues(audioContext.currentTime);
      gain.setTargetAtTime(least, time, out / 3);
      gain.setTargetAtTime(1, time + out + hold, back);
    },

    /** All of the battle, and the ticks of the helmet, follow `course`: [[time of the context, share left, time constant (s) toward it], ...], in order; what of it is over counts by its last value. */
    yieldBy(course: readonly (readonly number[])[]) {
      const now = audioContext.currentTime, past = course.filter(([time]) => time <= now).at(-1), ahead = course.filter(([time]) => time > now);
      for (const [{ gain }, home] of [[mixer.field, 1], [buses.ui, volumes.sfx * sound.mix.ui]] as const) {
        gain.cancelScheduledValues(now);
        for (const [time, share, tc] of past ? [[now, ...past.slice(1)], ...ahead] : ahead) gain.setTargetAtTime(share * home, time, tc);
      }
    },

    /** Sidechain: pull music and ambience down under a loud moment of group `by` (least = remaining gain). */
    duck(least: number, hold: number = sound.duck.hold, rel: number = sound.duck.release, by = 'sfx') {
      const time = audioContext.currentTime, depth = lerp(1, least, push(by, Math.max(volumes.sfx, volumes.weapons, volumes.strikes)));
      if (time < duckUntil && depth >= duckDepth) return;
      duckDepth = depth;
      duckUntil = time + hold;
      for (const [gainNode, factor] of [[mixer.musicDuck, 1], [mixer.ambDuck, sound.duck.ambience]] as const) {
        const dip = lerp(1, depth, factor);
        gainNode.gain.cancelScheduledValues(time);
        gainNode.gain.setTargetAtTime(dip, time, sound.duck.attack);
        gainNode.gain.setTargetAtTime(1, time + hold, rel);
      }
    },

    /**
     * Hold the world: what sounds out there goes on unheard, so that no loop has to start again, until hold(false).
     * The score and the helmet, which the menus use, stay open.
     */
    hold(on: boolean) {
      if (on === held) return;
      held = on;
      for (const gainNode of [mixer.outside, mixer.outsideSend, mixer.alone]) {
        gainNode.gain.setTargetAtTime(on ? 0 : 1, audioContext.currentTime, on ? sound.mix.hold.out : sound.mix.hold.back);
      }
    },

    /** Inside the mech the cockpit shell darkens and lowers the outside ambience. */
    setCockpit(on: boolean) {
      if (on === cockpit) return;
      cockpit = on;
      const time = audioContext.currentTime;
      mixer.ambCab.frequency.setTargetAtTime(on ? sound.mix.cabCut : 20000, time, 0.25);
      buses.amb.gain.setTargetAtTime(ambience(), time, 0.25);
    },

    /** Any of {master, music, weapons, strikes, sfx, ambience} (0..1), and reduceShake. */
    setVolume(change: VolumeChange) {
      for (const busKey of Object.keys(volumes) as (keyof Volumes)[]) if (typeof change[busKey] === 'number' && Number.isFinite(change[busKey])) volumes[busKey] = clamp(change[busKey], 0, 1);
      if (typeof change.reduceShake === 'boolean') reduce = change.reduceShake;
      const time = audioContext.currentTime;
      const set = (node: GainNode, gain: number) => node.gain.setTargetAtTime(gain, time, 0.02);
      set(mixer.out, volumes.master);
      for (const [key, group] of Object.entries(mixer.groups)) for (const node of Object.values(group)) set(node, volumes[key as keyof Volumes]);
      set(buses.ui, volumes.sfx * sound.mix.ui);
      set(buses.music, volumes.music);
      set(buses.amb, ambience());
    },

    /** What is tried out next sounds at the volume of group `key`. */
    setTrial(key: keyof Volumes) { buses.trial.gain.setValueAtTime(volumes[key], audioContext.currentTime); },

    get volume() { return { ...volumes }; },
    get reduce() { return reduce; },
  };
}
