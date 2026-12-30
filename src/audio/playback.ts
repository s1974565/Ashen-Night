// What sounds inside a voice: bank samples, oscillator notes, filtered noise, loops, streams of short samples, and the ambience beds that
// run beside the voice pool. The mixer, the places and the pool itself are the engine's (engine.ts).
import type { Sound, Range, Pair, Score, Bank, Engine, Nodes, Mixer, VoicePool, AudioSetup, VoiceSpec, Voice, SampleOptions, Tone, Noise } from './types.ts';
import { clamp, smoothstep } from '../core/math.ts';

/** A random number between the two of a pair. */
export const between = ([lower, upper]: Pair) => lower + Math.random() * (upper - lower);

/** How much of (x, y), seen from the listener, points to the right of where `yaw` looks. */
export const rightward = (yaw: number, x: number, y: number) => -Math.sin(yaw) * x + Math.cos(yaw) * y;

/** Makes at(x, y, range (key of SOUND.ranges), prio, len, extra): a voice at a place, with the `defaults` a module gives all of its own. */
/** How high over the ground the listener is: in the opening drop, or carried up on the way home. */
export const heightOf = (engine: Engine) => Math.max(engine.L.fall, engine.L.z);
/** 0 high up .. 1 near the ground: how much is heard of what sounds all the time down there (SOUND.ambience.above). */
export const nearGround = (engine: Engine, sound: Sound) => 1 - smoothstep(...sound.ambience.above.gone, heightOf(engine));

export const placedVoices = (engine: Engine, sound: Sound, defaults: VoiceSpec) => (x: number, y: number, range: Range, priority: number, length: number, extra?: VoiceSpec) =>
  engine.voice({ x, y, range: sound.ranges[range], prio: priority, len: length, ...defaults, ...extra });

/**
 * Play a score [[sample, after s, gain, rate (1), dur (whole)], ...] on voice v, null where the pool was full. how: `after` s to wait, `gain` on
 * top, `rate` on top (a lower one stretches the score too), `vary` of each pitch.
 */
export function playScore(
  engine: Engine, soundVoice: Voice | null, score: Score,
  { after = 0, gain = 1, rate = 1, vary }: { after?: number; gain?: number; rate?: number; vary?: number } = {}
) {
  if (!soundVoice) return;
  for (const [name, at, levelGain, pitchRate = 1, duration] of score) {
    const part = duration ? { dur: duration, fadeOut: duration * 0.3 } : undefined;
    engine.sample(soundVoice, name, soundVoice.t + after + at / rate, { gain: levelGain * gain, rate: pitchRate * rate, vary, ...part });
  }
}

/**
 * voice(spec): the engine's pool; buses: its mixer inputs; gainNode(v), filterNode(type, f, q): its node makers.
 */
export function createPlayback({ ac: audioContext, bank, S: sound, gainNode, filterNode, voice, buses }: AudioSetup & Pick<Nodes, 'gainNode' | 'filterNode'> & {
  bank: Bank; voice: VoicePool['voice']; buses: Mixer['buses'];
}) {
  const extend = (soundVoice: Pick<Voice, 'end'>, time: number) => { if (time > soundVoice.end && soundVoice.end !== Infinity) soundVoice.end = time; };

  /**
   * Play a bank sample (name, picks a random variant) or an AudioBuffer into voice v at time `at`.
   * o: {rate, vary (rate jitter), gain, gainVary, offset, dur, fadeIn, fadeOut, lp, hp, bp, q, pan, loop, detune}
   */
  function sample(soundVoice: Pick<Voice, 'out' | 'srcs' | 'end'> & { stream?: boolean }, name: string | AudioBuffer, at: number, options: SampleOptions = {}) {
    const buffer = typeof name === 'string' ? bank.pick(name) : name;
    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    const rate = (options.rate ?? 1) * (1 + (Math.random() * 2 - 1) * (options.vary ?? sound.vary.rate));
    source.playbackRate.value = rate;
    if (options.loop) source.loop = true;
    let head: AudioNode = source;
    const filterType = options.lp ? 'lowpass' : options.hp ? 'highpass' : options.bp ? 'bandpass' : null;
    let filter = null;
    if (filterType) {
      filter = filterNode(filterType, (options.lp || options.hp || options.bp!) * (1 + (Math.random() * 2 - 1) * sound.vary.filter), options.q ?? 0.707);
      head.connect(filter); head = filter;
    }
    const levelNode = gainNode((options.gain ?? 1) * (1 + (Math.random() * 2 - 1) * (options.gainVary ?? sound.vary.gain)));
    head.connect(levelNode);
    let tail: AudioNode = levelNode;
    if (options.pan !== undefined) { const panNode = audioContext.createStereoPanner(); panNode.pan.value = clamp(options.pan, -1, 1); levelNode.connect(panNode); tail = panNode; }
    tail.connect(soundVoice.out);
    const offset = options.offset === 'random' ? Math.random() * buffer.duration * 0.8 : (options.offset ?? 0);
    const playLen = options.dur ?? (options.loop ? 3600 : (buffer.duration - offset) / rate);
    if (options.fadeIn || options.fadeOut) {
      const gainParam = levelNode.gain, top = gainParam.value;
      gainParam.setValueAtTime(options.fadeIn ? 0 : top, at);
      if (options.fadeIn) gainParam.linearRampToValueAtTime(top, at + options.fadeIn);
      if (options.fadeOut) {
        gainParam.setValueAtTime(top, at + Math.max(options.fadeIn || 0, playLen - options.fadeOut));
        gainParam.linearRampToValueAtTime(0, at + playLen);
      }
    }
    source.start(at, offset);
    if (options.dur !== undefined || options.loop) source.stop(at + playLen + 0.02);
    soundVoice.srcs.push(source);
    if (soundVoice.stream) source.onended = () => { tail.disconnect(); soundVoice.srcs.splice(soundVoice.srcs.indexOf(source), 1); };
    extend(soundVoice, at + playLen + 0.05);
    return { src: source, g: levelNode, f: filter };
  }

  /** Oscillator note: o {freq, type, peak, attack, slide (freq multiplier at the end), detune}. */
  function tone(soundVoice: Voice, at: number, duration: number, options: Tone = {}) {
    const oscillator = audioContext.createOscillator();
    oscillator.type = options.type || 'sine';
    const f0 = options.freq || 440;
    oscillator.frequency.setValueAtTime(f0, at);
    if (options.slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(15, f0 * options.slide), at + (options.attack || 0.003) + duration);
    if (options.detune) oscillator.detune.value = options.detune;
    const levelNode = audioContext.createGain();
    envelope(levelNode.gain, at, options.attack || 0.003, options.peak ?? 0.3, duration);
    oscillator.connect(levelNode).connect(soundVoice.out);
    oscillator.start(at);
    oscillator.stop(at + (options.attack || 0.003) + duration + 0.05);
    soundVoice.srcs.push(oscillator);
    extend(soundVoice, at + duration + 0.1);
    return { osc: oscillator, g: levelNode };
  }

  /** Filtered noise (white/pink/brown loop from the bank): o {color, freq, type, q, peak, attack, sweep}. */
  function noise(soundVoice: Voice, at: number, duration: number, options: Noise = {}) {
    const source = audioContext.createBufferSource();
    source.buffer = bank.get(options.color === 'pink' ? 'pinkNoise' : options.color === 'brown' ? 'brownNoise' : 'whiteNoise')[0];
    source.loop = true;
    const filter = filterNode(options.type || 'lowpass', options.freq || 1000, options.q ?? 0.8);
    if (options.sweep) filter.frequency.exponentialRampToValueAtTime(clamp((options.freq || 1000) * options.sweep, 25, 18000), at + (options.attack || 0.004) + duration);
    const levelNode = audioContext.createGain();
    envelope(levelNode.gain, at, options.attack || 0.004, options.peak ?? 0.3, duration);
    source.connect(filter).connect(levelNode).connect(soundVoice.out);
    source.start(at, Math.random() * 1.5);
    source.stop(at + (options.attack || 0.004) + duration + 0.05);
    soundVoice.srcs.push(source);
    extend(soundVoice, at + duration + 0.1);
    return { src: source, f: filter, g: levelNode };
  }

  function envelope(parameter: AudioParam, at: number, attack: number, peak: number, duration: number) {
    parameter.setValueAtTime(0.0001, at);
    parameter.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
    parameter.exponentialRampToValueAtTime(0.0001, at + attack + duration);
  }

  /** A looping sample in its own tracked voice; returns {v, src, g, f}, or null (pool full or still rendering). */
  function loop(name: string, settings: VoiceSpec, options: SampleOptions = {}) {
    if (!bank.ready(name)) { bank.warm([name], true); return null; } // long buffers render in the background, not mid-frame
    const soundVoice = voice({ ...settings, len: Infinity, track: settings.x !== undefined });
    if (!soundVoice) return null;
    soundVoice.end = Infinity;
    const handle = sample(soundVoice, name, soundVoice.t, { ...options, loop: true, offset: 'random', fadeIn: options.fadeIn ?? 0.2 });
    soundVoice.end = Infinity;
    return { v: soundVoice, ...handle };
  }

  /** A lasting voice that takes many short samples one after another (a gun's rounds): {v}, for alive() and stopLoop(); null when the pool is full. */
  function stream(settings: VoiceSpec) {
    const soundVoice = voice({ ...settings, track: settings.x !== undefined });
    if (!soundVoice) return null;
    soundVoice.end = Infinity;
    soundVoice.stream = true;
    return { v: soundVoice };
  }

  /** Several loops sharing one stream voice, silent until their gains are set: {v, layers: [{src, g}...]}, or null as in loop(). */
  function layers(names: readonly string[], settings: VoiceSpec) {
    const missing = names.filter((sampleName) => !bank.ready(sampleName));
    if (missing.length) { bank.warm(missing, true); return null; }
    const handle = stream(settings);
    return handle && { ...handle, layers: names.map((sampleName) => sample(handle.v, sampleName, handle.v.t, { loop: true, offset: 'random', gain: 0 })) };
  }

  /** True while a loop handle still sounds (it may have been stolen or stopped). */
  const alive = <T extends { v: Voice }>(handle: T | null | undefined): handle is T => !!handle && !handle.v.dead;

  /** Fade a loop (or any voice) out over `fade` seconds and free it. */
  function stopLoop(handle: { v: Voice } | null | undefined, fade = 0.4) {
    if (!handle || handle.v.dead) return;
    const time = audioContext.currentTime, soundVoice = handle.v;
    soundVoice.dead = true;
    soundVoice.spat.gain.cancelScheduledValues(time);
    soundVoice.spat.gain.setTargetAtTime(0, time, fade / 4);
    for (const source of soundVoice.srcs) source.stop(time + fade + 0.05);
    soundVoice.end = time + fade + 0.1;
  }

  /** A persistent non-positional loop straight into a bus (ambience beds); outside the voice pool. Null until rendered. */
  function bed(name: string, { bus = 'amb', gain = 0, lp = 20000, rate = 1 } = {}) {
    if (!bank.ready(name)) { bank.warm([name], true); return null; }
    const buffer = bank.get(name)[0];
    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = rate;
    const filter = filterNode('lowpass', lp, 0.5), levelNode = gainNode(gain);
    source.connect(filter).connect(levelNode).connect(bus === 'music' ? buses.music : buses.amb);
    source.start(audioContext.currentTime + sound.voices.leadIn, Math.random() * buffer.duration);
    return {
      src: source, g: levelNode, f: filter,
      stop(fade = 1) {
        const time = audioContext.currentTime;
        levelNode.gain.cancelScheduledValues(time);
        levelNode.gain.setTargetAtTime(0, time, fade / 4);
        source.stop(time + fade + 0.1);
        setTimeout(() => { source.disconnect(); filter.disconnect(); levelNode.disconnect(); }, (fade + 0.3) * 1000);
      },
    };
  }

  return { sample, tone, noise, loop, stream, layers, stopLoop, alive, bed, envelope };
}
