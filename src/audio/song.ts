// Echo's song on the last night (sim/director/lullaby.ts): a recording, its hiss taken out, out of a speaker far across the field. While it sounds everything else steps back.
import type { Voice, SoundContext } from './types.ts';
import type { EventPayloads } from '../sim/types.ts';

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (character) => character.charCodeAt(0)).buffer;

export function createSong({ E: engine, S: sound, file }: SoundContext & { file: string | undefined }) {
  const songSettings = sound.song, { ac: audioContext } = engine;
  let recording: AudioBuffer | null = null, unpacking: Promise<AudioBuffer | null> | null = null, turn = 0; // AudioBuffer, once it is needed; the promise of it; goes up when the world is left
  let act: {
    from: number; at: number; end: number; song: number; pan: number
  } | null = null, voice: Voice | null = null, held = 0; // {from (it sets out), at (the first note), end (they come to): times of the context, song (s), pan}; what it sounds in; s of a pause it has yet to make up for

  /** The promise of the recording, or of null where there is none. */
  function unpack() {
    unpacking ??= file ? audioContext.decodeAudioData(bytesOf(file)).then((buffer) => (recording = buffer)) : Promise.resolve(null);
    return unpacking;
  }

  /** What sounds in the voice from now on comes out of a speaker: its band, and the echo off the far side of the field. */
  function throughSpeaker(soundVoice: Voice) {
    const node = <T extends AudioNode>(created: T, set: (node: T) => void) => { set(created); soundVoice.nodes.push(created); return created; };
    const filter = (type: BiquadFilterType, frequency: number, resonance: number) => node(
      audioContext.createBiquadFilter(),
      (biquad) => { biquad.type = type; biquad.frequency.value = frequency; biquad.Q.value = resonance; }
    );
    const { band: [low, high], echo } = songSettings, out = soundVoice.out, thin = filter('highpass', low, 0.7), dull = filter('lowpass', high, 0.7);
    const late = node(
      audioContext.createDelay(), (delay) => { delay.delayTime.value = echo.after; }
    ), far = filter('lowpass', echo.cut, 0.7), again = node(audioContext.createGain(), (echoGain) => { echoGain.gain.value = echo.again; });
    thin.connect(dull).connect(out);
    dull.connect(late).connect(far).connect(again).connect(out);
    again.connect(late);
    soundVoice.out = thin;
  }

  /** It sounds as the act says; what has gone by of it until now is left out. */
  function sing() {
    if (!act || !recording) return;
    const { gain, rise, fade, tail } = songSettings, { at, song, pan } = act, now = audioContext.currentTime, gone = Math.max(0, now - at);
    voice = gone < song - fade ? engine.voice({ bus: 'song', prio: 10, len: Math.max(0, at - now) + song + tail, pan }) : null;
    if (!voice) return;
    throughSpeaker(voice);
    engine.sample(voice, recording, Math.max(voice.t, at), { gain, vary: 0, gainVary: 0, offset: gone, dur: song - gone, fadeIn: rise, fadeOut: fade });
  }

  /** Everything else drops as the sound sets out, comes back little by little while it is sung, and in full once it is over. */
  function clearTheWay() {
    const { left: [least, most], steps, back } = songSettings, { from, at, song, end } = act!, step = song / steps, course = [[from, least, (at - from) / 4]];
    for (let factor = 1; factor <= steps; factor++) course.push([at + (factor - 1) * step, least * (most / least) ** (factor / steps), step]);
    engine.yieldBy([...course, [end, 1, back]]);
    engine.duck(0, end - audioContext.currentTime, back);
  }

  return {
    /** Every frame of a held game: s that the clock of the context has gone on without the battle. */
    postpone(seconds: number) { held += seconds; },
    /** Every frame: after a pause it goes on where it was. */
    update() {
      if (act && held) {
        for (const key of ['from', 'at', 'end'] as const) act[key] += held;
        if (voice) engine.release(voice);
        sing();
        clearTheWay();
      }
      held = 0;
      if (act && audioContext.currentTime > act.end) act = null;
    },
    /** The world is left. */
    clear() {
      turn++;
      if (act) engine.yieldBy([[0, 1, songSettings.back / 4]]);
      act = voice = null;
      held = 0;
    },
    on: {
      /** The night has grown serious: long before it is sung. */
      stage: unpack,
      plea: unpack,
      /** ev: where it comes from, s until the sound sets out, s from there until the first note, s that it is sung, s from when it sets out until they come to. The fight fades away first, then the song rises. */
      lullaby({ x, y, t: time, hush, song, seconds }: EventPayloads['lullaby']) {
        const from = audioContext.currentTime + time, now = turn;
        act = { from, at: from + hush, song, end: from + seconds, pan: engine.side(x, y) * songSettings.lean };
        clearTheWay();
        if (recording) sing();
        else unpack().then((buffer) => { if (buffer && now === turn) sing(); });
      },
    },
  };
}
