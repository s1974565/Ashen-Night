// The voice pool: a limited number of voices, each a place in the mix. When it is full, a louder or more important sound takes the
// place of the least one.
// Every positional voice: level·distance gain → air/occlusion lowpass → equal-power pan → dry + reverb + reflections.
import type { Nodes, Mixer, Room, AudioSetup, VoiceSpec, Voice } from '../types.ts';
import { smoothstep } from '../../core/math.ts';
import { finite } from '../nodes.ts';

/**
 * buses: where a voice can go; sendsOf(bus): its inputs {wet, er} of the reverb and of the reflections, or null; locate: the spatial model (places.ts).
 */
export function createVoices({ ac: audioContext, S: sound, nodes, buses, sendsOf, room, locate }: AudioSetup & {
  nodes: Nodes; buses: Mixer['buses']; sendsOf: Mixer['sendsOf']; room: Room;
  locate: ReturnType<typeof import('./places.ts').createPlaces>['locate'];
}) {
  const { gainNode, filterNode } = nodes, spatial = sound.space;
  const pool: Voice[] = [];

  /** Let a voice go: faded out over `fade` seconds, its sounds to come never start. */
  function release(soundVoice: Voice, time = audioContext.currentTime, fade: number = sound.voices.stealFade) {
    if (soundVoice.dead) return;
    soundVoice.dead = true;
    soundVoice.spat.gain.cancelScheduledValues(time);
    soundVoice.spat.gain.setValueAtTime(soundVoice.spat.gain.value, time);
    soundVoice.spat.gain.linearRampToValueAtTime(0, time + fade);
    for (const source of soundVoice.srcs) { try { source.stop(time + fade + 0.01); } catch { /* not started yet */ } }
    soundVoice.end = time + fade + 0.02;
  }

  /**
   * The world is gone: what still sounds of it goes too, however long it was meant to last (sirens, horns, omens).
   * The helmet's own sounds end by themselves.
   */
  function clear() {
    for (const soundVoice of pool) if (soundVoice.bus !== 'ui') release(soundVoice, audioContext.currentTime, sound.voices.clearFade);
  }

  function purge() {
    const now = audioContext.currentTime;
    for (let index = pool.length - 1; index >= 0; index--) {
      const soundVoice = pool[index];
      if (soundVoice.end > now) continue;
      pool.splice(index, 1);
      for (const node of soundVoice.nodes) node.disconnect();
      soundVoice.onEnd?.();
    }
  }

  /** Room for a voice of that score, by letting the least one go where the pool is full; false when all are worth more. */
  function makeRoom(settings: VoiceSpec, score: number, now: number) {
    let live = 0, worst = null;
    for (const soundVoice of pool) {
      if (soundVoice.dead) continue;
      live++;
      if ((!worst || soundVoice.score < worst.score) && !(settings.yields && soundVoice.prio > settings.prio!)) worst = soundVoice;
    }
    if (live < sound.voices.max) return true;
    if (!worst || worst.score >= score) return false;
    release(worst, now); // fades out over stealFade while the new voice starts
    return true;
  }

  /**
   * Reserve a voice. spec: {x?, y? (absent: flat, the listener's own sound), range, level, prio, len (s estimate),
   * lag (bool: speed-of-sound delay), lagMax, wet / er (send multipliers), pan (flat only), bus (key of `buses`, default 'sfx'),
   * track (bool: re-spatialized while it plays, as the player turns and moves; default: when it lasts longer than SOUND.voices.trackFrom),
   * occlusion (default true), h (height above the ground, e.g. aircraft), at (absolute start time), yields (bool: never takes the
   * place of a voice of higher prio, however quiet that is)}. Returns null when the pool is full of louder voices.
   */
  function voice(settings: VoiceSpec): Voice | null {
    purge();
    const now = audioContext.currentTime;
    const { x, y } = settings;
    if (x !== undefined && y === undefined) return null;
    const location = x === undefined || y === undefined ? null : locate(x, y, settings.range || sound.ranges.medium, settings.occlusion !== false, settings.h || 0);
    const audible = location ? location.gain : 1;
    if (!(finite(audible, 0) >= sound.voices.minGain)) return null;
    const score = (settings.prio ?? 1) + audible * sound.voices.loudWeight;
    if (!makeRoom(settings, score, now)) return null;

    const lag = location && settings.lag && location.d > spatial.lagFrom ? Math.min(settings.lagMax ?? spatial.maxLag, location.d / spatial.speed) : 0;
    const time = Math.max(now, settings.at ?? now) + lag + sound.voices.leadIn;
    const inp = gainNode(1), bus = settings.bus ?? 'sfx', sends = sendsOf(bus);
    const spat = gainNode((settings.level ?? 1) * audible);
    const lp = filterNode('lowpass', location ? location.cut : 20000, 0.6);
    const pan = audioContext.createStereoPanner();
    pan.pan.value = location ? location.pan : (settings.pan ?? 0);
    inp.connect(spat).connect(lp).connect(pan);
    pan.connect(buses[bus]);
    const chain = [inp, spat, lp, pan];
    /** What the voice gives to the reverb or the reflections; null when nobody would hear it. */
    const send = (amount: number, to: AudioNode) => {
      if (!(amount > 0.002)) return null;
      const levelNode = gainNode(amount);
      pan.connect(levelNode).connect(to);
      chain.push(levelNode);
      return levelNode;
    };
    let wet = null, er = null;
    if (sends) {
      wet = send((location ? location.wet : room.wet * spatial.wet.flat) * (settings.wet ?? 1), sends.wet);
      er = send((location ? location.er * (1 - smoothstep(0, spatial.erRange, location.d)) : room.er) * (settings.er ?? 0), sends.er);
    }
    const soundVoice: Voice = {
      t: time, end: time + (settings.len ?? 1), score, prio: settings.prio ?? 1, stream: false,
      srcs: [], nodes: chain, out: inp, spat, lp, pan, wet, er,
      x: settings.x, y: settings.y, h: settings.h || 0, occlusion: settings.occlusion !== false, range: settings.range || sound.ranges.medium,
      level: settings.level ?? 1, bus, track: !!location && (settings.track ?? (settings.len ?? 0) > sound.voices.trackFrom),
      wetMul: settings.wet ?? 1, dist: location?.d ?? 0, occ: location?.occ ?? false, dead: false, onEnd: null,
    };
    pool.push(soundVoice);
    return soundVoice;
  }

  /** Re-spatialize tracked (long or moving) voices from their x, y, h and level; call every frame or so. */
  function retrack() {
    const now = audioContext.currentTime;
    for (const soundVoice of pool) {
      if (!soundVoice.track || soundVoice.dead || soundVoice.t > now) continue;
      if (soundVoice.x === undefined || soundVoice.y === undefined) continue;
      const location = locate(soundVoice.x, soundVoice.y, soundVoice.range, soundVoice.occlusion, soundVoice.h);
      soundVoice.spat.gain.setTargetAtTime(soundVoice.level * location.gain, now, 0.06);
      soundVoice.lp.frequency.setTargetAtTime(location.cut, now, 0.06);
      soundVoice.pan.pan.setTargetAtTime(location.pan, now, 0.05);
      if (soundVoice.wet) soundVoice.wet.gain.setTargetAtTime(location.wet * soundVoice.wetMul, now, 0.2);
      soundVoice.dist = location.d;
    }
  }

  /** How many voices are live (not stolen or stopping). */
  function count() {
    purge();
    return pool.reduce((index, soundVoice) => index + (soundVoice.dead ? 0 : 1), 0);
  }

  return { voice, release, clear, retrack, count };
}
