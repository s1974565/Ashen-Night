// Offline DSP: plain sample math used once at load to render the sound bank (no Web Audio here).
// Every generated sound is built from these: seeded noise, RBJ biquads, damped modal resonators, envelopes,
// scattered grains, soft saturation and loop crossfades. Kept allocation-free inside the per-sample loops.
import { clamp, TAU } from '../core/math.js';

/** Fast seeded uniform noise generator in [-1, 1) (xorshift32); also exposes next01(). */
export function noiseGen(seed = 1) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const next01 = () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
  const white = () => next01() * 2 - 1;
  white.next01 = next01;
  white.range = (a, b) => a + (b - a) * next01();
  white.pick = (arr) => arr[Math.floor(next01() * arr.length)];
  return white;
}

/** Pink noise (Paul Kellet's economy filter) driven by a white generator. */
export function pinkGen(white) {
  let b0 = 0, b1 = 0, b2 = 0;
  return () => {
    const w = white();
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.963 * b1 + w * 0.2965164;
    b2 = 0.57 * b2 + w * 1.0526913;
    return (b0 + b1 + b2 + w * 0.1848) * 0.25;
  };
}

/** Brown (red) noise: leaky integrated white noise, roughly unit peak. */
export function brownGen(white) {
  let y = 0;
  return () => {
    y = (y + white() * 0.04) * 0.996;
    return y * 3.2;
  };
}

/** RBJ biquad (transposed direct form II). set() may be called every few samples for sweeps. */
export class Biquad {
  constructor(sr) {
    this.sr = sr;
    this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0;
    this.z1 = 0; this.z2 = 0;
  }

  /** type: 'lp' | 'hp' | 'bp' | 'peak' | 'notch'; f in Hz; gainDb only for peak. */
  set(type, f, q = 0.707, gainDb = 0) {
    const w = TAU * clamp(f, 10, this.sr * 0.45) / this.sr;
    const cw = Math.cos(w), sw = Math.sin(w), alpha = sw / (2 * Math.max(q, 0.05));
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b1 = 1 - cw; b0 = b2 = b1 / 2; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
    else if (type === 'hp') { b1 = -(1 + cw); b0 = b2 = (1 + cw) / 2; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
    else if (type === 'bp') { b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
    else if (type === 'notch') { b0 = 1; b1 = -2 * cw; b2 = 1; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha; }
    else {
      const A = 10 ** (gainDb / 40);
      b0 = 1 + alpha * A; b1 = -2 * cw; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cw; a2 = 1 - alpha / A;
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }

  run(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

/** One-pole lowpass with a cutoff in Hz; run(x) returns the smoothed value. */
export function onePole(sr, f) {
  let y = 0, k = 1 - Math.exp(-TAU * f / sr);
  const run = (x) => (y += (x - y) * k);
  run.setF = (hz) => { k = 1 - Math.exp(-TAU * hz / sr); };
  return run;
}

/** Attack-then-exponential-decay envelope value at time t (s). */
export const ad = (t, attack, decay) => (t < 0 ? 0 : t < attack ? t / attack : Math.exp(-(t - attack) / decay));

/** Soft saturation: tanh with a drive, level-compensated. */
export const sat = (x, drive) => Math.tanh(x * drive) / Math.tanh(drive);

/**
 * Add a bank of exponentially damped sinusoids (modal synthesis: metal, glass, wood, stone resonances).
 * modes: [[freqHz, decayS, amp], ...]. Uses a two-pole recursive oscillator per mode (no sin() per sample).
 */
export function addModes(out, sr, at, modes, gain = 1) {
  const i0 = Math.max(0, Math.floor(at * sr));
  for (const [f, tau, amp] of modes) {
    if (f >= sr * 0.45) continue;
    const r = Math.exp(-1 / (tau * sr)), w = TAU * f / sr, c = 2 * r * Math.cos(w), r2 = r * r;
    const n = Math.min(out.length, i0 + Math.ceil(tau * 7 * sr));
    let y1 = Math.sin(w) * amp * gain, y2 = 0;
    for (let i = i0; i < n; i++) {
      out[i] += y1;
      const y = c * y1 - r2 * y2;
      y2 = y1; y1 = y;
    }
  }
}

/**
 * Add a filtered noise burst. o: {type 'lp'|'hp'|'bp', f, f2 (end of an exponential sweep), q, attack, decay,
 * gain, gen (noise source fn), drive}. The envelope is attack then exponential decay; the burst ends at 7 decays.
 */
export function addBurst(out, sr, at, o) {
  const { type = 'bp', f = 1000, f2 = f, q = 0.8, attack = 0.002, decay = 0.05, gain = 1, gen, drive = 0 } = o;
  const bq = new Biquad(sr).set(type, f, q);
  const i0 = Math.max(0, Math.floor(at * sr));
  const na = Math.max(1, Math.floor(attack * sr)), len = na + Math.ceil(decay * 7 * sr);
  const n = Math.min(out.length, i0 + len);
  const sweep = f2 !== f, k = Math.exp(-1 / (decay * sr));
  let env = 0;
  for (let i = i0, j = 0; i < n; i++, j++) {
    if (sweep && (j & 31) === 0) bq.set(type, f * (f2 / f) ** (j / len), q);
    env = j < na ? j / na : env * k;
    let x = bq.run(gen()) * env * gain;
    if (drive) x = sat(x, drive);
    out[i] += x;
  }
}

/** A sine with an exponential pitch glide and attack/decay envelope (kicks, thumps, sub layers). */
export function addThump(out, sr, at, { f = 60, f2 = f, glide = 0.08, attack = 0.002, decay = 0.2, gain = 1, drive = 0 }) {
  const i0 = Math.max(0, Math.floor(at * sr));
  const na = Math.max(1, Math.floor(attack * sr)), n = Math.min(out.length, i0 + na + Math.ceil(decay * 7 * sr));
  const kd = Math.exp(-1 / (decay * sr)), kg = Math.exp(-1 / (glide * sr));
  let ph = 0, env = 0, g = 1;
  for (let i = i0, j = 0; i < n; i++, j++) {
    ph += TAU * (f2 + (f - f2) * g) / sr;
    g *= kg;
    env = j < na ? j / na : env * kd;
    let x = Math.sin(ph) * env * gain;
    if (drive) x = sat(x, drive);
    out[i] += x;
  }
}

/** A water drop or bubble: a sine chirping up from f to f · (1 + rise) over dur s, dying away long before that. */
export function addDrop(out, sr, at, { f, rise = 1, dur = 0.03, attack = 0.001, decay = 0.008, gain = 1 }) {
  const i0 = Math.floor(at * sr), n = Math.floor(dur * sr);
  let ph = 0;
  for (let i = 0; i < n && i0 + i < out.length; i++) {
    ph += TAU * f * (1 + rise * i / n) / sr;
    out[i0 + i] += Math.sin(ph) * ad(i / sr, attack, decay) * gain;
  }
}

/** Call fn(at, k, u) for `count` events spread over [t0, t1]; `bias` > 1 crowds them toward t0. */
export function scatter(rnd, count, t0, t1, bias, fn) {
  for (let k = 0; k < count; k++) {
    const u = rnd.next01() ** bias;
    fn(t0 + (t1 - t0) * u, k, u);
  }
}

/** Scattered noise bursts (grit, splinters, crackle): `count` over [t0, t1] as scatter() spreads them, each with the o of addBurst() from grain(u, k). */
export function addGrains(out, sr, rnd, count, t0, t1, bias, grain) {
  scatter(rnd, count, t0, t1, bias, (t, k, u) => addBurst(out, sr, t, { ...grain(u, k), gen: rnd }));
}

/** Scale channels so the loudest sample reaches `peak`. */
export function normalize(chs, peak = 0.9) {
  let m = 0;
  for (const d of chs) for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > m) m = a; }
  if (m < 1e-9) return chs;
  const k = peak / m;
  for (const d of chs) for (let i = 0; i < d.length; i++) d[i] *= k;
  return chs;
}

/** Press a sound together in place: its loudest peaks saturate by `drive`, so the body behind them comes up, as on a hot recording. */
export function press(d, drive) {
  let m = 1e-9;
  for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
  for (let i = 0; i < d.length; i++) d[i] = sat(d[i] / m, drive);
}

/** Scale channels to a target RMS (over all samples of all channels). */
export function normalizeRms(chs, rms) {
  let s = 0, n = 0;
  for (const d of chs) { for (let i = 0; i < d.length; i++) s += d[i] * d[i]; n += d.length; }
  const cur = Math.sqrt(s / Math.max(1, n));
  if (cur < 1e-9) return chs;
  const k = rms / cur;
  for (const d of chs) for (let i = 0; i < d.length; i++) d[i] *= k;
  return chs;
}

/** Short fade-in and fade-out (s) so no sample starts or ends with a click. */
export function fadeEdges(d, sr, fin = 0.001, fout = 0.01) {
  const a = Math.floor(fin * sr), b = Math.floor(fout * sr);
  for (let i = 0; i < a && i < d.length; i++) d[i] *= i / a;
  for (let i = 0; i < b && i < d.length; i++) d[d.length - 1 - i] *= i / b;
  return d;
}

/**
 * Make a buffer loop seamlessly: the last `fade` seconds are cross-faded (equal power) into the start,
 * then the buffer is shortened by that amount.
 */
export function loopify(chs, sr, fade) {
  const n = Math.floor(fade * sr);
  return chs.map((d) => {
    const L = d.length - n;
    const outBuf = d.slice(0, L);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      outBuf[i] = d[i] * Math.sin(u * Math.PI / 2) + d[L + i] * Math.cos(u * Math.PI / 2);
    }
    return outBuf;
  });
}

/** Slow random modulation in [0, 1]: smoothed random steps at `rate` Hz (gusts, swells, rumbles). */
export function wander(rnd, sr, rate) {
  const lp = onePole(sr, rate);
  let target = rnd.next01(), k = 0;
  const hold = Math.max(1, Math.floor(sr / rate));
  return () => {
    if (++k >= hold) { k = 0; target = rnd.next01(); }
    return lp(target);
  };
}
