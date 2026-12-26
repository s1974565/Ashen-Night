// Measuring rendered sound: levels, loudness, band balance, spectrogram sheets, WAV files.

export const SR = 48000;
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

/** A-weighting as an energy factor (perceived loudness by frequency). */
const aWeight = (f) => {
  const f2 = f * f, ra = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2));
  return (ra * 1.2589) ** 2;
};
const BANDS = [['sub', 20, 80], ['low', 80, 300], ['mid', 300, 2000], ['high', 2000, 8000], ['air', 8000, 20000]];

/** Peak, RMS, crest (dB), duration to -60 dB, band energy shares, NaN count, max 50 ms RMS, spectrogram columns. */
export function analyse(chs, sr, specCols = 0) {
  const n = chs[0].length, mono = new Float32Array(n);
  let peak = 0, sum = 0, nan = 0, over = 0;
  for (const d of chs) for (let i = 0; i < n; i++) {
    const v = d[i];
    if (!Number.isFinite(v)) { nan++; continue; }
    const a = Math.abs(v);
    if (a > peak) peak = a;
    if (a >= 0.999) over++;
    sum += v * v;
    mono[i] += v / chs.length;
  }
  const rms = Math.sqrt(sum / (n * chs.length));
  let last = 0;
  const thr = peak * 0.001;
  for (let i = n - 1; i >= 0; i--) if (Math.abs(mono[i]) > thr) { last = i; break; }
  let maxWin = 0;
  const W = Math.floor(sr * 0.05);
  for (let i = 0; i + W <= n; i += W) { let s = 0; for (let k = 0; k < W; k++) s += mono[i + k] ** 2; maxWin = Math.max(maxWin, Math.sqrt(s / W)); }
  const N = 2048, band = BANDS.map(() => 0), aband = BANDS.map(() => 0), win = new Float32Array(N).map((_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  const cols = [];
  const hop = specCols ? Math.max(N / 4, Math.floor((n - N) / specCols)) : N;
  for (let i = 0; i + N <= n; i += hop) {
    const re = new Float32Array(N), im = new Float32Array(N);
    for (let k = 0; k < N; k++) re[k] = mono[i + k] * win[k];
    fft(re, im);
    const col = specCols ? new Float32Array(128) : null;
    for (let k = 1; k < N / 2; k++) {
      const f = k * sr / N, e = re[k] * re[k] + im[k] * im[k];
      for (let b = 0; b < BANDS.length; b++) if (f >= BANDS[b][1] && f < BANDS[b][2]) { band[b] += e; aband[b] += e * aWeight(f); }
      if (col) { const y = Math.floor(127 * Math.log(f / 20) / Math.log(20000 / 20)); if (y >= 0 && y < 128) col[y] += e; }
    }
    if (col) cols.push(col);
  }
  const tot = band.reduce((a, b) => a + b, 0) || 1, atot = aband.reduce((a, b) => a + b, 0) || 1;
  return {
    peak: +peak.toFixed(3), rms: +rms.toFixed(4), crest: +(20 * Math.log10(peak / (rms || 1e-9))).toFixed(1),
    dur: +(last / sr).toFixed(2), win50: +maxWin.toFixed(3), nan, over,
    bands: Object.fromEntries(BANDS.map(([k], b) => [k, Math.round(100 * band[b] / tot)])),
    abands: Object.fromEntries(BANDS.map(([k], b) => [k, Math.round(100 * aband[b] / atot)])), cols,
  };
}

/** Draw spectrogram columns of several renders into one labelled PNG (data URL). */
export function sheet(items) {
  const w = 300, h = 128, pad = 16, per = 3;
  const rows = Math.ceil(items.length / per);
  const c = document.createElement('canvas');
  c.width = per * (w + pad); c.height = rows * (h + pad + 12);
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  items.forEach(({ name, cols }, idx) => {
    const ox = (idx % per) * (w + pad), oy = Math.floor(idx / per) * (h + pad + 12) + 12;
    g.fillStyle = '#ccc'; g.font = '11px monospace'; g.fillText(name, ox, oy - 2);
    let mx = 1e-12;
    for (const col of cols) for (const v of col) mx = Math.max(mx, v);
    cols.forEach((col, x) => {
      const px = Math.floor(x * w / cols.length), pw = Math.ceil(w / cols.length);
      for (let y = 0; y < 128; y++) {
        const db = 10 * Math.log10(col[y] / mx + 1e-12), u = Math.max(0, Math.min(1, (db + 80) / 80));
        g.fillStyle = `rgb(${Math.floor(255 * Math.min(1, u * 1.6))},${Math.floor(255 * Math.max(0, u * 1.6 - 0.6))},${Math.floor(255 * u * 0.4 + 60 * (1 - u) * u)})`;
        g.fillRect(ox + px, oy + 127 - y, pw, 1);
      }
    });
  });
  return c.toDataURL('image/png');
}

/** 16-bit stereo WAV as base64. */
export function wav(chs, sr) {
  const n = chs[0].length, ch = chs.length, buf = new ArrayBuffer(44 + n * ch * 2), v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true);
  v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * ch * 2, true);
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < ch; c++, o += 2) v.setInt16(o, Math.max(-1, Math.min(1, chs[c][i])) * 32767, true);
  let s = '';
  const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}

export const channels = (buf) => Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));

const GUN_BANDS = [['<200', 20, 200], ['200-800', 200, 800], ['800-3k', 800, 3000], ['>3k', 3000, 20000]];

/** One sound: its peak, how long it stays within 40 dB of its loudest 5 ms, RMS and crest over that time, loudness (A-weighted), band shares. */
export function measureShot(chs, sr) {
  const n = chs[0].length, W = Math.floor(sr * 0.005), env = [];
  let peak = 0;
  for (const d of chs) for (const v of d) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i + W <= n; i += W) { let s = 0; for (const d of chs) for (let k = 0; k < W; k++) s += d[i + k] ** 2; env.push(Math.sqrt(s / (W * chs.length))); }
  const top = Math.max(...env), from = env.findIndex((v) => v > top * 0.01), to = env.findLastIndex((v) => v > top * 0.01) + 1;
  const rms = Math.sqrt(env.slice(from, to).reduce((s, v) => s + v * v, 0) / (to - from));
  const size = 2 ** Math.ceil(Math.log2(n)), band = GUN_BANDS.map(() => 0);
  let loud = 0;
  for (const d of chs) {
    const re = new Float64Array(size), im = new Float64Array(size);
    re.set(d);
    fft(re, im);
    for (let k = 1; k < size / 2; k++) {
      const f = k * sr / size, e = (re[k] * re[k] + im[k] * im[k]) / size;
      if (f > 20) loud += e * aWeight(f);
      const b = GUN_BANDS.findIndex(([, lo, hi]) => f >= lo && f < hi);
      if (b >= 0) band[b] += e;
    }
  }
  const all = band.reduce((a, b) => a + b, 0) || 1, db = (v) => +(20 * Math.log10(v || 1e-9)).toFixed(1);
  return { peak: +peak.toFixed(3), rms: db(rms), crest: +(db(peak) - db(rms)).toFixed(1), len40: +((to - from) * 0.005).toFixed(3),
    loud: +(10 * Math.log10(loud / (n * chs.length) * 2 || 1e-9)).toFixed(1), bands: band.map((b) => Math.round(100 * b / all)) };
}

/** How far (dB) single rounds stand out of a burst: the loudest tenth of its 4 ms windows over the quietest tenth. */
export function pulse(chs, sr, t0, t1) {
  const W = Math.floor(sr * 0.004), env = [];
  for (let i = Math.floor(t0 * sr); i + W <= t1 * sr; i += W) { let s = 0; for (const d of chs) for (let k = 0; k < W; k++) s += d[i + k] ** 2; env.push(s); }
  env.sort((a, b) => a - b);
  return +(10 * Math.log10(env[Math.floor(env.length * 0.9)] / (env[Math.floor(env.length * 0.1)] || 1e-12))).toFixed(1);
}

/** The strongest line of a power spectrum between two bins: [bin, dB over the median of the bins around it]. */
function line(power, from, to, around) {
  let best = [0, -99];
  for (let k = from; k < to; k++) {
    const near = power.slice(Math.max(1, k - around), k + around + 1).sort();
    const over = 10 * Math.log10(power[k] / (near[near.length >> 1] || 1e-20));
    if (over > best[1]) best = [k, over];
  }
  return best;
}

/** How machine-like a held trigger sounds: the strongest beat of its loudness (12..200 Hz) and the strongest pitch (40 Hz..5 kHz), each [Hz, dB above its surroundings]. */
export function buzz(chs, sr, t0, t1) {
  const N = 2 ** Math.floor(Math.log2((t1 - t0) * sr)), i0 = Math.floor(t0 * sr), STEP = 64, M = N / STEP;
  const hann = (i, n) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
  const spectrum = (n, at) => {
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = at(i) * hann(i, n);
    fft(re, im);
    return new Float64Array(n / 2).map((_, k) => re[k] ** 2 + im[k] ** 2);
  };
  const mono = (i) => (chs[0][i0 + i] + (chs[1] ?? chs[0])[i0 + i]) / 2;
  const env = new Float64Array(M);
  for (let i = 0; i < N; i++) env[Math.floor(i / STEP)] += Math.abs(mono(i)) / STEP;
  const mean = env.reduce((s, v) => s + v, 0) / M, f1 = sr / STEP / M, f2 = sr / N;
  const beat = line(spectrum(M, (i) => env[i] - mean), Math.ceil(12 / f1), Math.floor(200 / f1), 24);
  const pitch = line(spectrum(N, mono), Math.ceil(40 / f2), Math.floor(5000 / f2), 40);
  return { beat: [Math.round(beat[0] * f1), +beat[1].toFixed(1)], pitch: [Math.round(pitch[0] * f2), +pitch[1].toFixed(1)] };
}
