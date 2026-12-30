// Offline DSP: plain sample math used once at load to render the sound bank (no Web Audio here).
// Every generated sound is built from these: seeded noise, RBJ biquads, damped modal resonators, envelopes,
// scattered grains, soft saturation and loop crossfades. Kept allocation-free inside the per-sample loops.
import { clamp, TAU } from '../core/math.ts';

/** Fast seeded uniform noise generator in [-1, 1) (xorshift32); also exposes next01(). */
export type RandomSource = ReturnType<typeof noiseGen>;
export type Channels = Float32Array<ArrayBuffer>[];
export type Modes = readonly (readonly number[])[];
type FilterKind = 'lp' | 'hp' | 'bp' | 'peak' | 'notch';
interface Burst {
  type?: FilterKind; f?: number; f2?: number; q?: number; attack?: number; decay?: number;
  gain?: number; gen: () => number; drive?: number;
}

export function noiseGen(seed = 1) {
  let state = (seed * 2654435761) >>> 0 || 1;
  const next01 = () => {
    state ^= state << 13; state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
  const white = () => next01() * 2 - 1;
  white.next01 = next01;
  white.range = (lower: number, upper: number) => lower + (upper - lower) * next01();
  white.pick = <T>(values: readonly T[]) => values[Math.floor(next01() * values.length)];
  return white;
}

/** Pink noise (Paul Kellet's economy filter) driven by a white generator. */
export function pinkGen(white: () => number) {
  let b0 = 0, b1 = 0, b2 = 0;
  return () => {
    const whiteSample = white();
    b0 = 0.99765 * b0 + whiteSample * 0.099046;
    b1 = 0.963 * b1 + whiteSample * 0.2965164;
    b2 = 0.57 * b2 + whiteSample * 1.0526913;
    return (b0 + b1 + b2 + whiteSample * 0.1848) * 0.25;
  };
}

/** Brown (red) noise: leaky integrated white noise, roughly unit peak. */
export function brownGen(white: () => number) {
  let y = 0;
  return () => {
    y = (y + white() * 0.04) * 0.996;
    return y * 3.2;
  };
}

/** RBJ biquad (transposed direct form II). set() may be called every few samples for sweeps. */
export class Biquad {
  readonly sr: number;
  private b0: number; private b1: number; private b2: number;
  private a1: number; private a2: number; private z1: number; private z2: number;
  constructor(sampleRate: number) {
    this.sr = sampleRate;
    this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0;
    this.z1 = 0; this.z2 = 0;
  }

  /** type: 'lp' | 'hp' | 'bp' | 'peak' | 'notch'; f in Hz; gainDb only for peak. */
  set(type: FilterKind, frequency: number, resonance = 0.707, gainDb = 0) {
    const angularRate = TAU * clamp(frequency, 10, this.sr * 0.45) / this.sr;
    const cw = Math.cos(angularRate), sw = Math.sin(angularRate), alpha = sw / (2 * Math.max(resonance, 0.05));
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b1 = 1 - cw; b0 = b2 = b1 / 2; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
    else if (type === 'hp') { b1 = -(1 + cw); b0 = b2 = (1 + cw) / 2; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
    else if (type === 'bp') { b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
    else if (type === 'notch') { b0 = 1; b1 = -2 * cw; b2 = 1; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
    else {
      const amplitude = 10 ** (gainDb / 40);
      b0 = 1 + alpha * amplitude; b1 = -2 * cw; b2 = 1 - alpha * amplitude; a0 = 1 + alpha / amplitude; a1 = -2 * cw; a2 = 1 - alpha / amplitude;
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }

  run(x: number) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

/** One-pole lowpass with a cutoff in Hz; run(x) returns the smoothed value. */
export function onePole(sampleRate: number, frequency: number) {
  let y = 0, factor = 1 - Math.exp(-TAU * frequency / sampleRate);
  const run = (x: number) => (y += (x - y) * factor);
  run.setF = (hz: number) => { factor = 1 - Math.exp(-TAU * hz / sampleRate); };
  return run;
}

/** Attack-then-exponential-decay envelope value at time t (s). */
export const ad = (time: number, attack: number, decay: number) => (time < 0 ? 0 : time < attack ? time / attack : Math.exp(-(time - attack) / decay));

/** Soft saturation: tanh with a drive, level-compensated. */
export const sat = (x: number, drive: number) => Math.tanh(x * drive) / Math.tanh(drive);

/**
 * Add a bank of exponentially damped sinusoids (modal synthesis: metal, glass, wood, stone resonances).
 * modes: [[freqHz, decayS, amp], ...]. Uses a two-pole recursive oscillator per mode (no sin() per sample).
 */
export function addModes(out: Float32Array, sampleRate: number, at: number, modes: Modes, gain = 1) {
  const i0 = Math.max(0, Math.floor(at * sampleRate));
  for (const [frequency, tau, amplitude] of modes) {
    if (frequency >= sampleRate * 0.45) continue;
    const decayFactor = Math.exp(-1 / (tau * sampleRate)), angularRate = TAU * frequency / sampleRate, coefficient = 2 * decayFactor * Math.cos(angularRate), r2 = decayFactor * decayFactor;
    const sampleCount = Math.min(out.length, i0 + Math.ceil(tau * 7 * sampleRate));
    let y1 = Math.sin(angularRate) * amplitude * gain, y2 = 0;
    for (let index = i0; index < sampleCount; index++) {
      out[index] += y1;
      const y = coefficient * y1 - r2 * y2;
      y2 = y1; y1 = y;
    }
  }
}

/**
 * Add a filtered noise burst. o: {type 'lp'|'hp'|'bp', f, f2 (end of an exponential sweep), q, attack, decay,
 * gain, gen (noise source fn), drive}. The envelope is attack then exponential decay; the burst ends at 7 decays.
 */
export function addBurst(out: Float32Array, sampleRate: number, at: number, options: Burst) {
  const { type = 'bp', f: frequency = 1000, f2 = frequency, q: resonance = 0.8, attack = 0.002, decay = 0.05, gain = 1, gen, drive = 0 } = options;
  const filter = new Biquad(sampleRate).set(type, frequency, resonance);
  const i0 = Math.max(0, Math.floor(at * sampleRate));
  const na = Math.max(1, Math.floor(attack * sampleRate)), length = na + Math.ceil(decay * 7 * sampleRate);
  const sampleCount = Math.min(out.length, i0 + length);
  const sweep = f2 !== frequency, factor = Math.exp(-1 / (decay * sampleRate));
  let envelope = 0;
  for (let index = i0, offset = 0; index < sampleCount; index++, offset++) {
    if (sweep && (offset & 31) === 0) filter.set(type, frequency * (f2 / frequency) ** (offset / length), resonance);
    envelope = offset < na ? offset / na : envelope * factor;
    let x = filter.run(gen()) * envelope * gain;
    if (drive) x = sat(x, drive);
    out[index] += x;
  }
}

/** A sine with an exponential pitch glide and attack/decay envelope (kicks, thumps, sub layers). */
export function addThump(
  out: Float32Array, sampleRate: number, at: number,
  { f: frequency = 60, f2 = frequency, glide = 0.08, attack = 0.002, decay = 0.2, gain = 1, drive = 0 }: { f?: number; f2?: number; glide?: number; attack?: number; decay?: number; gain?: number; drive?: number }
) {
  const i0 = Math.max(0, Math.floor(at * sampleRate));
  const na = Math.max(1, Math.floor(attack * sampleRate)), sampleCount = Math.min(out.length, i0 + na + Math.ceil(decay * 7 * sampleRate));
  const kd = Math.exp(-1 / (decay * sampleRate)), kg = Math.exp(-1 / (glide * sampleRate));
  let phase = 0, envelope = 0, glideAmount = 1;
  for (let index = i0, offset = 0; index < sampleCount; index++, offset++) {
    phase += TAU * (f2 + (frequency - f2) * glideAmount) / sampleRate;
    glideAmount *= kg;
    envelope = offset < na ? offset / na : envelope * kd;
    let x = Math.sin(phase) * envelope * gain;
    if (drive) x = sat(x, drive);
    out[index] += x;
  }
}

/** A water drop or bubble: a sine chirping up from f to f · (1 + rise) over dur s, dying away long before that. */
export function addDrop(
  out: Float32Array, sampleRate: number, at: number,
  { f: frequency, rise = 1, dur: duration = 0.03, attack = 0.001, decay = 0.008, gain = 1 }: { f: number; rise?: number; dur?: number; attack?: number; decay?: number; gain?: number }
) {
  const i0 = Math.floor(at * sampleRate), sampleCount = Math.floor(duration * sampleRate);
  let phase = 0;
  for (let index = 0; index < sampleCount && i0 + index < out.length; index++) {
    phase += TAU * frequency * (1 + rise * index / sampleCount) / sampleRate;
    out[i0 + index] += Math.sin(phase) * ad(index / sampleRate, attack, decay) * gain;
  }
}

/** Call fn(at, k, u) for `count` events spread over [t0, t1]; `bias` > 1 crowds them toward t0. */
export function scatter(random: RandomSource, count: number, t0: number, t1: number, bias: number, emit: (at: number, index: number, fraction: number) => void) {
  for (let index = 0; index < count; index++) {
    const fraction = random.next01() ** bias;
    emit(t0 + (t1 - t0) * fraction, index, fraction);
  }
}

/** Scattered noise bursts (grit, splinters, crackle): `count` over [t0, t1] as scatter() spreads them, each with the o of addBurst() from grain(u, k). */
export function addGrains(
  out: Float32Array, sampleRate: number, random: RandomSource, count: number, t0: number, t1: number,
  bias: number, grain: (fraction: number, index: number) => Omit<Burst, "gen">
) {
  scatter(random, count, t0, t1, bias, (time, index, fraction) => addBurst(out, sampleRate, time, { ...grain(fraction, index), gen: random }));
}

/** Scale channels so the loudest sample reaches `peak`. */
export function normalize(channels: Channels, peak = 0.9) {
  let maximum = 0;
  for (const samples of channels) for (let index = 0; index < samples.length; index++) { const magnitude = Math.abs(samples[index]); if (magnitude > maximum) maximum = magnitude; }
  if (maximum < 1e-9) return channels;
  const factor = peak / maximum;
  for (const samples of channels) for (let index = 0; index < samples.length; index++) samples[index] *= factor;
  return channels;
}

/** Press a sound together in place: its loudest peaks saturate by `drive`, so the body behind them comes up, as on a hot recording. */
export function press(samples: Float32Array, drive: number) {
  let peak = 1e-9;
  for (let index = 0; index < samples.length; index++) peak = Math.max(peak, Math.abs(samples[index]));
  for (let index = 0; index < samples.length; index++) samples[index] = sat(samples[index] / peak, drive);
}

/** Scale channels to a target RMS (over all samples of all channels). */
export function normalizeRms(channels: Channels, rms: number) {
  let sum = 0, count = 0;
  for (const samples of channels) { for (let index = 0; index < samples.length; index++) sum += samples[index] * samples[index]; count += samples.length; }
  const cur = Math.sqrt(sum / Math.max(1, count));
  if (cur < 1e-9) return channels;
  const factor = rms / cur;
  for (const samples of channels) for (let index = 0; index < samples.length; index++) samples[index] *= factor;
  return channels;
}

/** Short fade-in and fade-out (s) so no sample starts or ends with a click. */
export function fadeEdges(samples: Float32Array, sampleRate: number, fin = 0.001, fout = 0.01) {
  const fadeInFrames = Math.floor(fin * sampleRate), fadeOutFrames = Math.floor(fout * sampleRate);
  for (let index = 0; index < fadeInFrames && index < samples.length; index++) samples[index] *= index / fadeInFrames;
  for (let index = 0; index < fadeOutFrames && index < samples.length; index++) samples[samples.length - 1 - index] *= index / fadeOutFrames;
  return samples;
}

/**
 * Make a buffer loop seamlessly: the last `fade` seconds are cross-faded (equal power) into the start,
 * then the buffer is shortened by that amount.
 */
export function loopify(channels: Channels, sampleRate: number, fade: number) {
  const sampleCount = Math.floor(fade * sampleRate);
  return channels.map((samples) => {
    const loopLength = samples.length - sampleCount;
    const outBuf = samples.slice(0, loopLength);
    for (let index = 0; index < sampleCount; index++) {
      const fraction = index / sampleCount;
      outBuf[index] = samples[index] * Math.sin(fraction * Math.PI / 2) + samples[loopLength + index] * Math.cos(fraction * Math.PI / 2);
    }
    return outBuf;
  });
}

/** Slow random modulation in [0, 1]: smoothed random steps at `rate` Hz (gusts, swells, rumbles). */
export function wander(random: RandomSource, sampleRate: number, rate: number) {
  const lp = onePole(sampleRate, rate);
  let target = random.next01(), index = 0;
  const hold = Math.max(1, Math.floor(sampleRate / rate));
  return () => {
    if (++index >= hold) { index = 0; target = random.next01(); }
    return lp(target);
  };
}
