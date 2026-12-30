// A blast at point-blank range takes the hearing for a moment, and the greatest of all for some seconds.
import type { VoicePool, Playback, AudioSetup } from '../types.ts';
import { clamp, lerp } from '../../core/math.ts';

/**
 * lowpass: the filter everything outside the helmet runs through; reduced(): whether the player wants less of it.
 */
export function createMuffle({ ac: audioContext, S: sound, lowpass, voice, tone, reduced }: AudioSetup & {
  lowpass: BiquadFilterNode; voice: VoicePool["voice"]; tone: Playback["tone"]; reduced: () => boolean
}) {
  const muffleSettings = sound.muffle, cut = lowpass.frequency;
  let deafUntil = 0;

  /** Very close blast: brief muffled hearing and a faint ring (amount 0..1). */
  function muffle(amount: number, duration: number = muffleSettings.dur) {
    const time = audioContext.currentTime, strength = clamp(amount, 0, 1) * (reduced() ? muffleSettings.reduced : 1);
    if (strength < 0.05 || time < deafUntil) return;
    const frequency = lerp(20000, muffleSettings.minCut, strength);
    if (frequency < cut.value) {
      cut.cancelScheduledValues(time);
      cut.setTargetAtTime(frequency, time, 0.008);
      cut.setTargetAtTime(20000, time + 0.08 + duration * 0.15 * strength, duration * 0.35);
    }
    if (reduced() || strength < muffleSettings.ringFrom) return;
    const soundVoice = voice({ bus: 'ui', prio: 3, len: duration * 1.6 });
    if (soundVoice) tone(soundVoice, time + 0.04, duration * 1.4, { freq: muffleSettings.ring * (0.96 + Math.random() * 0.08), peak: muffleSettings.ringGain * strength, attack: 0.05 });
  }

  /** The ears are gone, `after` s from now: all is dull and comes back slowly, and a thin high tone dies away over it. */
  function deafen(after = 0) {
    const { cut: low, hold, back, ring } = muffleSettings.deaf, time = audioContext.currentTime + after, least = reduced() ? low / muffleSettings.reduced : low;
    deafUntil = time + hold + back;
    cut.cancelScheduledValues(audioContext.currentTime);
    cut.setTargetAtTime(least, time, 0.02);
    cut.setValueAtTime(least, time + hold);
    cut.exponentialRampToValueAtTime(20000, deafUntil);
    const soundVoice = reduced() ? null : voice({ bus: 'ui', prio: 9, len: after + ring.attack + ring.falls });
    if (soundVoice) for (const [frequency, peak] of ring.tones) tone(soundVoice, time, ring.falls, { freq: frequency, peak, attack: ring.attack });
  }
  return { muffle, deafen };
}
