// What never stops under the score: a dark pad and a sub on the chord, and the choir that rises while a boss walks.
import { createNodes } from '../nodes.js';
import { mtof } from './instruments.js';

/**
 * Starts sounding at once, fading in; everything of the score plays into its `bus`.
 * @param {{ac: BaseAudioContext, M: object, out: AudioNode}} ctx M: SOUND.music; out: the engine's music bus; over: s to fade in, share: of the pad's level
 */
export function openPad({ ac, M, out, over = M.fadeIn, share = 1 }) {
  const t = ac.currentTime, chord = M.chords[0];
  const { gainNode, filterNode } = createNodes(ac);
  /** One oscillator on `midi`, into each of `to`. */
  function voice(midi, type, cents, to) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.value = mtof(midi);
    o.detune.value = cents;
    for (const node of to) o.connect(node);
    o.start(t);
    return o;
  }

  const bus = ac.createGain();
  bus.gain.setValueAtTime(0.0001, t);
  bus.gain.exponentialRampToValueAtTime(1, t + over);
  const level = gainNode(1); // apart from the fades of the bus
  bus.connect(level).connect(out);

  const filt = filterNode('lowpass', M.padCut[0], 1.4);
  filt.connect(gainNode(M.pad * share)).connect(bus);
  const pad = chord.slice(1).flatMap((n) => [-7, 7].map((cents) => voice(n - 12, 'sawtooth', cents, [filt])));

  const subG = gainNode(M.sub[0]);
  subG.connect(bus);
  const sub = voice(chord[0] - 12, 'sine', 0, [subG]);

  // formant-filtered saws on the chord, silent until the boss walks
  const choirG = gainNode(0);
  const formants = [[520, 6], [1150, 8]].map(([f, q]) => {
    const b = filterNode('bandpass', f, q);
    b.connect(choirG);
    return b;
  });
  choirG.connect(bus);
  const choir = chord.slice(1).map((n, i) => voice(n - 12 * (i % 2), 'sawtooth', (i - 1) * 9, formants));

  return {
    bus,
    /** Glide to another chord at time `at`. */
    setChord(next, at) {
      next.slice(1).forEach((n, i) => { for (const k of [0, 1]) pad[i * 2 + k].frequency.setTargetAtTime(mtof(n - 12), at, 0.3); });
      sub.frequency.setTargetAtTime(mtof(next[0] - 12), at, 0.15);
      next.slice(1).forEach((n, i) => choir[i].frequency.setTargetAtTime(mtof(n - 12 * (i % 2)), at, 0.4));
    },
    /** Brighter and heavier with the intensity I; the choir while there is a boss. */
    follow(I, boss, now) {
      filt.frequency.setTargetAtTime(M.padCut[0] + (M.padCut[1] - M.padCut[0]) * I * I, now, 0.5);
      subG.gain.setTargetAtTime(M.sub[0] + (M.sub[1] - M.sub[0]) * I, now, 0.5);
      choirG.gain.setTargetAtTime(boss ? M.choir : 0, now, 1.5);
    },
    setLevel(v) { level.gain.setTargetAtTime(v, ac.currentTime, M.holdEase); },
    /** Fade out and let go. */
    close(fade) {
      const now = ac.currentTime;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), now);
      bus.gain.exponentialRampToValueAtTime(0.0001, now + fade);
      for (const o of [...pad, sub, ...choir]) o.stop(now + fade + 0.1);
      setTimeout(() => { bus.disconnect(); level.disconnect(); }, (fade + 0.3) * 1000);
    },
  };
}
