// A blast at point-blank range takes the hearing for a moment, and the greatest of all for some seconds.
import { clamp, lerp } from '../../core/math.js';

/**
 * lowpass: the filter everything outside the helmet runs through; reduced(): whether the player wants less of it.
 * @param {{ac: BaseAudioContext, S: object, lowpass: BiquadFilterNode, voice: Function, tone: Function, reduced: () => boolean}} ctx S: SOUND
 */
export function createMuffle({ ac, S, lowpass, voice, tone, reduced }) {
  const M = S.muffle, cut = lowpass.frequency;
  let deafUntil = 0;

  /** Very close blast: brief muffled hearing and a faint ring (amount 0..1). */
  function muffle(amount, dur = M.dur) {
    const t = ac.currentTime, a = clamp(amount, 0, 1) * (reduced() ? M.reduced : 1);
    if (a < 0.05 || t < deafUntil) return;
    const f = lerp(20000, M.minCut, a);
    if (f < cut.value) {
      cut.cancelScheduledValues(t);
      cut.setTargetAtTime(f, t, 0.008);
      cut.setTargetAtTime(20000, t + 0.08 + dur * 0.15 * a, dur * 0.35);
    }
    if (reduced() || a < M.ringFrom) return;
    const v = voice({ bus: 'ui', prio: 3, len: dur * 1.6 });
    if (v) tone(v, t + 0.04, dur * 1.4, { freq: M.ring * (0.96 + Math.random() * 0.08), peak: M.ringGain * a, attack: 0.05 });
  }

  /** The ears are gone, `after` s from now: all is dull and comes back slowly, and a thin high tone dies away over it. */
  function deafen(after = 0) {
    const { cut: low, hold, back, ring } = M.deaf, t = ac.currentTime + after, least = reduced() ? low / M.reduced : low;
    deafUntil = t + hold + back;
    cut.cancelScheduledValues(ac.currentTime);
    cut.setTargetAtTime(least, t, 0.02);
    cut.setValueAtTime(least, t + hold);
    cut.exponentialRampToValueAtTime(20000, deafUntil);
    const v = reduced() ? null : voice({ bus: 'ui', prio: 9, len: after + ring.attack + ring.falls });
    if (v) for (const [freq, peak] of ring.tones) tone(v, t, ring.falls, { freq, peak, attack: ring.attack });
  }
  return { muffle, deafen };
}
