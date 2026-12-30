// The voice pool: a limited number of voices, each a place in the mix. When it is full, a louder or more important sound takes the
// place of the least one.
// Every positional voice: level·distance gain → air/occlusion lowpass → equal-power pan → dry + reverb + reflections.
import { smoothstep } from '../../core/math.js';
import { finite } from '../nodes.js';

/**
 * buses: where a voice can go; sendsOf(bus): its inputs {wet, er} of the reverb and of the reflections, or null; locate: the spatial model (places.js).
 * @param {{ac: BaseAudioContext, S: object, nodes: ReturnType<import('../nodes.js').createNodes>, buses: Record<string, AudioNode>,
 *   sendsOf: (bus: string) => {wet: AudioNode, er: AudioNode}, room: object, locate: Function}} ctx S: SOUND
 */
export function createVoices({ ac, S, nodes, buses, sendsOf, room, locate }) {
  const { gainNode, filterNode } = nodes, SP = S.space;
  const pool = [];

  /** Let a voice go: faded out over `fade` seconds, its sounds to come never start. */
  function release(v, t = ac.currentTime, fade = S.voices.stealFade) {
    if (v.dead) return;
    v.dead = true;
    v.spat.gain.cancelScheduledValues(t);
    v.spat.gain.setValueAtTime(v.spat.gain.value, t);
    v.spat.gain.linearRampToValueAtTime(0, t + fade);
    for (const s of v.srcs) { try { s.stop(t + fade + 0.01); } catch { /* not started yet */ } }
    v.end = t + fade + 0.02;
  }

  /**
   * The world is gone: what still sounds of it goes too, however long it was meant to last (sirens, horns, omens).
   * The helmet's own sounds end by themselves.
   */
  function clear() {
    for (const v of pool) if (v.bus !== 'ui') release(v, ac.currentTime, S.voices.clearFade);
  }

  function purge() {
    const now = ac.currentTime;
    for (let i = pool.length - 1; i >= 0; i--) {
      const v = pool[i];
      if (v.end > now) continue;
      pool.splice(i, 1);
      for (const n of v.nodes) n.disconnect();
      v.onEnd?.();
    }
  }

  /** Room for a voice of that score, by letting the least one go where the pool is full; false when all are worth more. */
  function makeRoom(spec, score, now) {
    let live = 0, worst = null;
    for (const v of pool) {
      if (v.dead) continue;
      live++;
      if ((!worst || v.score < worst.score) && !(spec.yields && v.prio > spec.prio)) worst = v;
    }
    if (live < S.voices.max) return true;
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
  function voice(spec) {
    purge();
    const now = ac.currentTime;
    const flat = spec.x === undefined;
    const s = flat ? null : locate(spec.x, spec.y, spec.range || S.ranges.medium, spec.occlusion !== false, spec.h || 0);
    const audible = flat ? 1 : s.gain;
    if (!(finite(audible, 0) >= S.voices.minGain)) return null;
    const score = (spec.prio ?? 1) + audible * S.voices.loudWeight;
    if (!makeRoom(spec, score, now)) return null;

    const lag = !flat && spec.lag && s.d > SP.lagFrom ? Math.min(spec.lagMax ?? SP.maxLag, s.d / SP.speed) : 0;
    const t = Math.max(now, spec.at ?? now) + lag + S.voices.leadIn;
    const inp = gainNode(1), bus = spec.bus ?? 'sfx', sends = sendsOf(bus);
    const spat = gainNode((spec.level ?? 1) * audible);
    const lp = filterNode('lowpass', flat ? 20000 : s.cut, 0.6);
    const pan = ac.createStereoPanner();
    pan.pan.value = flat ? (spec.pan ?? 0) : s.pan;
    inp.connect(spat).connect(lp).connect(pan);
    pan.connect(buses[bus]);
    const chain = [inp, spat, lp, pan];
    /** What the voice gives to the reverb or the reflections; null when nobody would hear it. */
    const send = (amount, to) => {
      if (!(amount > 0.002)) return null;
      const g = gainNode(amount);
      pan.connect(g).connect(to);
      chain.push(g);
      return g;
    };
    let wet = null, er = null;
    if (sends) {
      wet = send((flat ? room.wet * SP.wet.flat : s.wet) * (spec.wet ?? 1), sends.wet);
      er = send((flat ? room.er : s.er * (1 - smoothstep(0, SP.erRange, s.d))) * (spec.er ?? 0), sends.er);
    }
    const v = {
      t, end: t + (spec.len ?? 1), score, prio: spec.prio ?? 1, stream: false,
      srcs: [], nodes: chain, out: inp, spat, lp, pan, wet, er,
      x: spec.x, y: spec.y, h: spec.h || 0, occlusion: spec.occlusion !== false, range: spec.range || S.ranges.medium,
      level: spec.level ?? 1, bus, track: !flat && (spec.track ?? spec.len > S.voices.trackFrom),
      wetMul: spec.wet ?? 1, dist: flat ? 0 : s.d, occ: flat ? false : s.occ, dead: false, onEnd: null,
    };
    pool.push(v);
    return v;
  }

  /** Re-spatialize tracked (long or moving) voices from their x, y, h and level; call every frame or so. */
  function retrack() {
    const now = ac.currentTime;
    for (const v of pool) {
      if (!v.track || v.dead || v.t > now) continue;
      const s = locate(v.x, v.y, v.range, v.occlusion, v.h);
      v.spat.gain.setTargetAtTime(v.level * s.gain, now, 0.06);
      v.lp.frequency.setTargetAtTime(s.cut, now, 0.06);
      v.pan.pan.setTargetAtTime(s.pan, now, 0.05);
      if (v.wet) v.wet.gain.setTargetAtTime(s.wet * v.wetMul, now, 0.2);
      v.dist = s.d;
    }
  }

  /** How many voices are live (not stolen or stopping). */
  function count() {
    purge();
    return pool.reduce((n, v) => n + (v.dead ? 0 : 1), 0);
  }

  return { voice, release, clear, retrack, count };
}
