// What never stops under the score: a dark pad and a sub on the chord, and the choir that rises while a boss walks.
import type { Sound } from '../types.ts';
import { createNodes } from '../nodes.ts';
import { mtof } from './instruments.ts';

/**
 * Starts sounding at once, fading in; everything of the score plays into its `bus`.
 */
export function openPad({ ac: audioContext, M: musicSettings, out, over = musicSettings.fadeIn, share = 1 }: { ac: BaseAudioContext; M: Sound['music']; out: AudioNode; over?: number; share?: number }) {
  const time = audioContext.currentTime, chord = musicSettings.chords[0];
  const { gainNode, filterNode } = createNodes(audioContext);
  /** One oscillator on `midi`, into each of `to`. */
  function voice(midi: number, type: OscillatorType, cents: number, to: AudioNode[]) {
    const tone = audioContext.createOscillator();
    tone.type = type;
    tone.frequency.value = mtof(midi);
    tone.detune.value = cents;
    for (const node of to) tone.connect(node);
    tone.start(time);
    return tone;
  }

  const bus = audioContext.createGain();
  bus.gain.setValueAtTime(0.0001, time);
  bus.gain.exponentialRampToValueAtTime(1, time + over);
  const level = gainNode(1); // apart from the fades of the bus
  bus.connect(level).connect(out);

  const filt = filterNode('lowpass', musicSettings.padCut[0], 1.4);
  filt.connect(gainNode(musicSettings.pad * share)).connect(bus);
  const pad = chord.slice(1).flatMap((noteNumber) => [-7, 7].map((cents) => voice(noteNumber - 12, 'sawtooth', cents, [filt])));

  const subG = gainNode(musicSettings.sub[0]);
  subG.connect(bus);
  const sub = voice(chord[0] - 12, 'sine', 0, [subG]);

  // formant-filtered saws on the chord, silent until the boss walks
  const choirG = gainNode(0);
  const formants = [[520, 6], [1150, 8]].map(([frequency, resonance]) => {
    const filter = filterNode('bandpass', frequency, resonance);
    filter.connect(choirG);
    return filter;
  });
  choirG.connect(bus);
  const choir = chord.slice(1).map((noteNumber, index) => voice(noteNumber - 12 * (index % 2), 'sawtooth', (index - 1) * 9, formants));

  return {
    bus,
    /** Glide to another chord at time `at`. */
    setChord(next: readonly number[], at: number) {
      next.slice(1).forEach((noteNumber, position) => { for (const factor of [0, 1]) pad[position * 2 + factor].frequency.setTargetAtTime(mtof(noteNumber - 12), at, 0.3); });
      sub.frequency.setTargetAtTime(mtof(next[0] - 12), at, 0.15);
      next.slice(1).forEach((noteNumber, position) => choir[position].frequency.setTargetAtTime(mtof(noteNumber - 12 * (position % 2)), at, 0.4));
    },
    /** Brighter and heavier with the intensity I; the choir while there is a boss. */
    follow(intensity: number, boss: boolean, now: number) {
      filt.frequency.setTargetAtTime(musicSettings.padCut[0] + (musicSettings.padCut[1] - musicSettings.padCut[0]) * intensity * intensity, now, 0.5);
      subG.gain.setTargetAtTime(musicSettings.sub[0] + (musicSettings.sub[1] - musicSettings.sub[0]) * intensity, now, 0.5);
      choirG.gain.setTargetAtTime(boss ? musicSettings.choir : 0, now, 1.5);
    },
    setLevel(value: number) { level.gain.setTargetAtTime(value, audioContext.currentTime, musicSettings.holdEase); },
    /** Fade out and let go. */
    close(fade: number) {
      const now = audioContext.currentTime;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), now);
      bus.gain.exponentialRampToValueAtTime(0.0001, now + fade);
      for (const tone of [...pad, sub, ...choir]) tone.stop(now + fade + 0.1);
      setTimeout(() => { bus.disconnect(); level.disconnect(); }, (fade + 0.3) * 1000);
    },
  };
}
