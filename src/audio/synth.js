// Sound bank: renders every recipe into AudioBuffers once (in background workers, or on first use), then hands out
// round-robin variants so repeated sounds never play the same buffer twice in a row.
import { SOUND } from '../config/audio.js';
import { noiseGen, normalize, normalizeRms, fadeEdges, loopify } from './dsp.js';

/** Low-pitched material renders at half rate (half the generation work); spread into a recipe or pass to mono(). */
export const LOW = { sr: 24000 };

/** A mono recipe from fn(data, sr, rnd, variant); extra adds recipe fields (sr, peak, loop...). */
export const mono = (seconds, variants, fn, extra = {}) => ({ seconds, variants, ...extra, make: ([d], sr, rnd, i) => fn(d, sr, rnd, i) });

const hashName = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/**
 * Recipe: { seconds (number or fn(i)), variants = 1, channels = 1, sr (render rate cap, Hz), peak = 0.9 (null keeps raw level), rms (normalize to an
 * RMS instead), loop (cross-fade seconds: makes a seamless loop), make(chs, sr, rnd, i) }.
 * Renders variant i at the output rate sr: { rate, chs: Float32Array[] }. No Web Audio in here, so a Worker can run it (worker.js).
 */
export function renderSample(recipes, name, i, sr) {
  const r = recipes[name];
  if (!r) throw new Error(`audio: unknown sample ${name}`);
  const secs = typeof r.seconds === 'function' ? r.seconds(i) : r.seconds;
  const rate = r.sr ? Math.min(r.sr, sr) : sr; // low-pitched sounds render at a lower rate (half the work)
  const n = Math.max(1, Math.ceil(secs * rate));
  let chs = Array.from({ length: r.channels || 1 }, () => new Float32Array(n));
  r.make(chs, rate, noiseGen(hashName(name) + i * 7919), i);
  if (r.loop) chs = loopify(chs, rate, r.loop);
  else chs.forEach((d) => fadeEdges(d, rate, r.fadeIn ?? 0.0005, r.fadeOut ?? 0.01));
  if (r.rms) normalizeRms(chs, r.rms);
  else if (r.peak !== null) normalize(chs, r.peak ?? 0.9);
  return { rate, chs };
}

/**
 * workers: how to open a render worker (() => Worker, or null when the browser refuses) and how many; without one the queue
 * renders in the page's idle time.
 * @param {BaseAudioContext} ac
 * @param {Record<string, object>} recipes
 * @param {{open: () => Worker|null, count: number}} [workers]
 */
export function createBank(ac, recipes, workers = null) {
  const sr = ac.sampleRate;
  const cache = new Map(); // name -> AudioBuffer[] (all variants)
  const parts = new Map(); // name -> variants rendered so far (background warm-up)
  const last = new Map();
  const queue = [], queued = new Set();
  let timer = 0, crew = null; // crew: idle and busy render workers, opened with the first warm()
  let wake = () => {}; // lets finish() look again: a sound came in or a worker left

  const done = (name, i) => cache.has(name) || !!parts.get(name)?.[i];

  /** Keep a rendered variant; the sample is ready once all of them are in. */
  function store(name, i, { rate, chs }) {
    if (done(name, i)) return;
    const buf = ac.createBuffer(chs.length, chs[0].length, rate);
    chs.forEach((d, ch) => buf.copyToChannel(d, ch));
    let v = parts.get(name);
    if (!v) { v = []; parts.set(name, v); }
    v[i] = buf;
    if (v.filter(Boolean).length === (recipes[name].variants || 1)) { cache.set(name, v); parts.delete(name); }
    wake();
  }

  const renderVariant = (name, i) => store(name, i, renderSample(recipes, name, i, sr));

  function render(name) {
    const count = recipes[name]?.variants || 1, have = parts.get(name) || [];
    for (let i = 0; i < count; i++) if (!have[i]) renderVariant(name, i);
    return cache.get(name);
  }

  /** All variants of a sample (rendered on first use). */
  function get(name) {
    return cache.get(name) || render(name);
  }

  /** A random variant, never the same one twice in a row. */
  function pick(name) {
    const v = get(name);
    if (v.length === 1) return v[0];
    let i = Math.floor(Math.random() * (v.length - 1));
    if (i >= (last.get(name) ?? -1)) i++;
    last.set(name, i);
    return v[i];
  }

  /** The next variant that still has to be rendered, or null. */
  function nextJob() {
    while (queue.length) {
      const job = queue.shift();
      if (!done(...job)) return job;
    }
    return null;
  }

  const { budget, reserve, timeout, every } = SOUND.slices, idle = globalThis.requestIdleCallback;
  const later = () => (idle ? idle(step, { timeout }) : setTimeout(step, every));

  /** One slice of background rendering. */
  function step(deadline) {
    timer = 0;
    const t0 = performance.now();
    const more = () => (deadline?.timeRemaining ? deadline.timeRemaining() > reserve : performance.now() - t0 < budget);
    do {
      const job = nextJob();
      if (job) renderVariant(...job);
    } while (queue.length && more());
    if (queue.length) timer = later();
  }

  /** Hand a worker its next variant. */
  function feed(worker) {
    worker.job = nextJob();
    if (worker.job) worker.postMessage({ name: worker.job[0], i: worker.job[1], sr });
  }

  /** A worker that cannot start or fails gives its job back and leaves; the last one hands over to the idle queue. */
  function dismiss(worker) {
    worker.terminate();
    crew.splice(crew.indexOf(worker), 1);
    if (worker.job) queue.unshift(worker.job);
    work();
    wake();
  }

  function openCrew() {
    crew = [];
    for (let k = 0; k < (workers?.count ?? 0); k++) {
      const worker = workers.open();
      if (!worker) return;
      worker.job = null;
      worker.onmessage = ({ data }) => { store(...worker.job, data); feed(worker); };
      worker.onerror = (e) => { e.preventDefault?.(); dismiss(worker); };
      crew.push(worker);
    }
  }

  /** Keep the queue moving: in the workers, or else in the page's idle time. */
  function work() {
    if (!crew) openCrew();
    if (crew.length) { for (const w of crew) if (!w.job) feed(w); }
    else if (!timer && queue.length) timer = later();
  }

  /** Render the named samples in the background, variant by variant. first: jump the queue. */
  function warm(names = Object.keys(recipes), first = false) {
    for (const n of names) {
      if (cache.has(n)) continue;
      if (first) {
        for (let i = 0; i < (recipes[n].variants || 1); i++) queue.unshift([n, i]);
      } else if (!queued.has(n)) {
        for (let i = 0; i < (recipes[n].variants || 1); i++) queue.push([n, i]);
      }
      queued.add(n);
    }
    work();
  }

  /** Resolves when a sound comes in or a worker leaves; workers that stay silent for too long are sent away. */
  function nextFromCrew() {
    return new Promise((resolve) => {
      const silent = setTimeout(() => crew.filter((w) => w.job).forEach(dismiss), SOUND.workers.patience);
      wake = () => { clearTimeout(silent); resolve(); };
    });
  }

  /** Steps that end once every sound asked for with warm() is ready. */
  function* finish() {
    const missing = () => [...queued].filter((n) => !cache.has(n)).length, total = missing();
    while (missing()) {
      if (crew.length) yield nextFromCrew();
      else {
        const job = nextJob();
        if (!job) break;
        renderVariant(...job);
      }
      yield 1 - missing() / total;
    }
    yield 1;
  }

  /** Render the named samples now (offline tests, or before a scene starts). */
  function prepare(names = Object.keys(recipes)) {
    for (const n of names) get(n);
  }

  /** True once every variant of a sample exists (long loops check this instead of rendering mid-frame). */
  const ready = (n) => cache.has(n);

  return { get, pick, warm, finish, prepare, ready, get size() { return cache.size; } };
}
