// What sounds inside a voice: bank samples, oscillator notes, filtered noise, loops, streams of short samples, and the ambience beds that
// run beside the voice pool. The mixer, the places and the pool itself are the engine's (engine.js).
import { clamp, smoothstep } from '../core/math.js';

/** A random number between the two of a pair. */
export const between = ([a, b]) => a + Math.random() * (b - a);

/** How much of (x, y), seen from the listener, points to the right of where `yaw` looks. */
export const rightward = (yaw, x, y) => -Math.sin(yaw) * x + Math.cos(yaw) * y;

/** Makes at(x, y, range (key of SOUND.ranges), prio, len, extra): a voice at a place, with the `defaults` a module gives all of its own. */
/** How high over the ground the listener is: in the opening drop, or carried up on the way home. */
export const heightOf = (E) => Math.max(E.L.fall, E.L.z);
/** 0 high up .. 1 near the ground: how much is heard of what sounds all the time down there (SOUND.ambience.above). */
export const nearGround = (E, S) => 1 - smoothstep(...S.ambience.above.gone, heightOf(E));

export const placedVoices = (E, S, defaults) => (x, y, range, prio, len, extra) =>
  E.voice({ x, y, range: S.ranges[range], prio, len, ...defaults, ...extra });

/**
 * Play a score [[sample, after s, gain, rate (1), dur (whole)], ...] on voice v, null where the pool was full. how: `after` s to wait, `gain` on
 * top, `rate` on top (a lower one stretches the score too), `vary` of each pitch.
 */
export function playScore(E, v, score, { after = 0, gain = 1, rate = 1, vary } = {}) {
  if (!v) return;
  for (const [name, at, g, r = 1, dur] of score) {
    const part = dur && { dur, fadeOut: dur * 0.3 };
    E.sample(v, name, v.t + after + at / rate, { gain: g * gain, rate: r * rate, vary, ...part });
  }
}

/**
 * voice(spec): the engine's pool; buses: its mixer inputs; gainNode(v), filterNode(type, f, q): its node makers.
 * @param {{ac: BaseAudioContext, bank: ReturnType<import('./synth.js').createBank>, S: typeof import('../config/audio.js').SOUND,
 *   gainNode: Function, filterNode: Function, voice: Function, buses: Record<string, AudioNode>}} deps
 */
export function createPlayback({ ac, bank, S, gainNode, filterNode, voice, buses }) {
  const extend = (v, t) => { if (t > v.end && v.end !== Infinity) v.end = t; };

  /**
   * Play a bank sample (name, picks a random variant) or an AudioBuffer into voice v at time `at`.
   * o: {rate, vary (rate jitter), gain, gainVary, offset, dur, fadeIn, fadeOut, lp, hp, bp, q, pan, loop, detune}
   */
  function sample(v, name, at, o = {}) {
    const buf = typeof name === 'string' ? bank.pick(name) : name;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const rate = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * (o.vary ?? S.vary.rate));
    src.playbackRate.value = rate;
    if (o.loop) src.loop = true;
    let head = src;
    const ftype = o.lp ? 'lowpass' : o.hp ? 'highpass' : o.bp ? 'bandpass' : null;
    let f = null;
    if (ftype) {
      f = filterNode(ftype, (o.lp || o.hp || o.bp) * (1 + (Math.random() * 2 - 1) * S.vary.filter), o.q ?? 0.707);
      head = head.connect(f);
    }
    const g = gainNode((o.gain ?? 1) * (1 + (Math.random() * 2 - 1) * (o.gainVary ?? S.vary.gain)));
    head.connect(g);
    let tail = g;
    if (o.pan !== undefined) { const p = ac.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); g.connect(p); tail = p; }
    tail.connect(v.out);
    const offset = o.offset === 'random' ? Math.random() * buf.duration * 0.8 : (o.offset ?? 0);
    const playLen = o.dur ?? (o.loop ? 3600 : (buf.duration - offset) / rate);
    if (o.fadeIn || o.fadeOut) {
      const gp = g.gain, top = gp.value;
      gp.setValueAtTime(o.fadeIn ? 0 : top, at);
      if (o.fadeIn) gp.linearRampToValueAtTime(top, at + o.fadeIn);
      if (o.fadeOut) {
        gp.setValueAtTime(top, at + Math.max(o.fadeIn || 0, playLen - o.fadeOut));
        gp.linearRampToValueAtTime(0, at + playLen);
      }
    }
    src.start(at, offset);
    if (o.dur !== undefined || o.loop) src.stop(at + playLen + 0.02);
    v.srcs.push(src);
    if (v.stream) src.onended = () => { tail.disconnect(); v.srcs.splice(v.srcs.indexOf(src), 1); };
    extend(v, at + playLen + 0.05);
    return { src, g, f };
  }

  /** Oscillator note: o {freq, type, peak, attack, slide (freq multiplier at the end), detune}. */
  function tone(v, at, dur, o = {}) {
    const osc = ac.createOscillator();
    osc.type = o.type || 'sine';
    const f0 = o.freq || 440;
    osc.frequency.setValueAtTime(f0, at);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(15, f0 * o.slide), at + (o.attack || 0.003) + dur);
    if (o.detune) osc.detune.value = o.detune;
    const g = ac.createGain();
    envelope(g.gain, at, o.attack || 0.003, o.peak ?? 0.3, dur);
    osc.connect(g).connect(v.out);
    osc.start(at);
    osc.stop(at + (o.attack || 0.003) + dur + 0.05);
    v.srcs.push(osc);
    extend(v, at + dur + 0.1);
    return { osc, g };
  }

  /** Filtered noise (white/pink/brown loop from the bank): o {color, freq, type, q, peak, attack, sweep}. */
  function noise(v, at, dur, o = {}) {
    const src = ac.createBufferSource();
    src.buffer = bank.get(o.color === 'pink' ? 'pinkNoise' : o.color === 'brown' ? 'brownNoise' : 'whiteNoise')[0];
    src.loop = true;
    const f = filterNode(o.type || 'lowpass', o.freq || 1000, o.q ?? 0.8);
    if (o.sweep) f.frequency.exponentialRampToValueAtTime(clamp((o.freq || 1000) * o.sweep, 25, 18000), at + (o.attack || 0.004) + dur);
    const g = ac.createGain();
    envelope(g.gain, at, o.attack || 0.004, o.peak ?? 0.3, dur);
    src.connect(f).connect(g).connect(v.out);
    src.start(at, Math.random() * 1.5);
    src.stop(at + (o.attack || 0.004) + dur + 0.05);
    v.srcs.push(src);
    extend(v, at + dur + 0.1);
    return { src, f, g };
  }

  function envelope(p, at, attack, peak, dur) {
    p.setValueAtTime(0.0001, at);
    p.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
    p.exponentialRampToValueAtTime(0.0001, at + attack + dur);
  }

  /** A looping sample in its own tracked voice; returns {v, src, g, f}, or null (pool full or still rendering). */
  function loop(name, spec, o = {}) {
    if (!bank.ready(name)) { bank.warm([name], true); return null; } // long buffers render in the background, not mid-frame
    const v = voice({ ...spec, len: Infinity, track: spec.x !== undefined });
    if (!v) return null;
    v.end = Infinity;
    const h = sample(v, name, v.t, { ...o, loop: true, offset: 'random', fadeIn: o.fadeIn ?? 0.2 });
    v.end = Infinity;
    return { v, ...h };
  }

  /** A lasting voice that takes many short samples one after another (a gun's rounds): {v}, for alive() and stopLoop(); null when the pool is full. */
  function stream(spec) {
    const v = voice({ ...spec, track: spec.x !== undefined });
    if (!v) return null;
    v.end = Infinity;
    v.stream = true;
    return { v };
  }

  /** Several loops sharing one stream voice, silent until their gains are set: {v, layers: [{src, g}...]}, or null as in loop(). */
  function layers(names, spec) {
    const missing = names.filter((n) => !bank.ready(n));
    if (missing.length) { bank.warm(missing, true); return null; }
    const h = stream(spec);
    if (h) h.layers = names.map((n) => sample(h.v, n, h.v.t, { loop: true, offset: 'random', gain: 0 }));
    return h;
  }

  /** True while a loop handle still sounds (it may have been stolen or stopped). */
  const alive = (h) => !!h && !h.v.dead;

  /** Fade a loop (or any voice) out over `fade` seconds and free it. */
  function stopLoop(h, fade = 0.4) {
    if (!h || h.v.dead) return;
    const t = ac.currentTime, v = h.v;
    v.dead = true;
    v.spat.gain.cancelScheduledValues(t);
    v.spat.gain.setTargetAtTime(0, t, fade / 4);
    for (const s of v.srcs) s.stop(t + fade + 0.05);
    v.end = t + fade + 0.1;
  }

  /** A persistent non-positional loop straight into a bus (ambience beds); outside the voice pool. Null until rendered. */
  function bed(name, { bus = 'amb', gain = 0, lp = 20000, rate = 1 } = {}) {
    if (!bank.ready(name)) { bank.warm([name], true); return null; }
    const buf = bank.get(name)[0];
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = rate;
    const f = filterNode('lowpass', lp, 0.5), g = gainNode(gain);
    src.connect(f).connect(g).connect(bus === 'music' ? buses.music : buses.amb);
    src.start(ac.currentTime + S.voices.leadIn, Math.random() * buf.duration);
    return {
      src, g, f,
      stop(fade = 1) {
        const t = ac.currentTime;
        g.gain.cancelScheduledValues(t);
        g.gain.setTargetAtTime(0, t, fade / 4);
        src.stop(t + fade + 0.1);
        setTimeout(() => { src.disconnect(); f.disconnect(); g.disconnect(); }, (fade + 0.3) * 1000);
      },
    };
  }

  return { sample, tone, noise, loop, stream, layers, stopLoop, alive, bed, envelope };
}
