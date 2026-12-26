// A blast at point-blank range takes the hearing for a moment.
import { clamp, lerp } from '../../core/math.js';

/**
 * lowpass: the filter everything outside the helmet runs through; reduced(): whether the player wants less of it.
 * @param {{ac: BaseAudioContext, S: object, lowpass: BiquadFilterNode, voice: Function, tone: Function, reduced: () => boolean}} ctx S: SOUND
 */
export function createMuffle({ ac, S, lowpass, voice, tone, reduced }) {
  const M = S.muffle, cut = lowpass.frequency;

  /** Very close blast: brief muffled hearing and a faint ring (amount 0..1). */
  return function muffle(amount, dur = M.dur) {
    const t = ac.currentTime, a = clamp(amount, 0, 1) * (reduced() ? M.reduced : 1);
    if (a < 0.05) return;
    const f = lerp(20000, M.minCut, a);
    if (f < cut.value) {
      cut.cancelScheduledValues(t);
      cut.setTargetAtTime(f, t, 0.008);
      cut.setTargetAtTime(20000, t + 0.08 + dur * 0.15 * a, dur * 0.35);
    }
    if (reduced() || a < M.ringFrom) return;
    const v = voice({ bus: 'ui', prio: 3, len: dur * 1.6 });
    if (v) tone(v, t + 0.04, dur * 1.4, { freq: M.ring * (0.96 + Math.random() * 0.08), peak: M.ringGain * a, attack: 0.05 });
  };
}
