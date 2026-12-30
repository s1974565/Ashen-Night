// Sound bank: renders every recipe into AudioBuffers once (in background workers, or on first use), then hands out
// round-robin variants so repeated sounds never play the same buffer twice in a row.
import type { Channels, RandomSource } from './dsp.ts';
import { SOUND } from '../config/presentation/audio.ts';
import { noiseGen, normalize, normalizeRms, fadeEdges, loopify } from './dsp.ts';

export type Recipe = {
  seconds: number | ((variant: number) => number);
  variants?: number; channels?: number; sr?: number; peak?: number | null; rms?: number;
  loop?: number; fadeIn?: number; fadeOut?: number;
  make(channels: Channels, sampleRate: number, random: RandomSource, variant: number): void;
};
export type Recipes = Record<string, Recipe>;
export type RenderRequest = { name: string; i: number; sr: number };
export type Rendered = { rate: number; chs: Channels };
type Job = [name: string, variant: number];
type Renderer = Worker & { job?: Job | null };
type Workers = { open: () => Renderer | null; count: number };

/** Low-pitched material renders at half rate (half the generation work); spread into a recipe or pass to mono(). */
export const LOW = { sr: 24000 };

type MonoRenderer = (data: Float32Array, sampleRate: number, random: RandomSource, variant: number) => void;

/** Adapt a mono renderer to a bank recipe. */
export const mono = (seconds: Recipe['seconds'], variants: number, render: MonoRenderer, extra: Partial<Recipe> = {}): Recipe => ({
  seconds, variants, ...extra,
  make: ([samples], sampleRate, random, variant) => render(samples, sampleRate, random, variant),
});

function hashName(sampleName: string) {
  let hash = 2166136261;
  for (let index = 0; index < sampleName.length; index++) hash = Math.imul(hash ^ sampleName.charCodeAt(index), 16777619);
  return hash >>> 0;
}

/**
 * Recipe: { seconds (number or fn(i)), variants = 1, channels = 1, sr (render rate cap, Hz), peak = 0.9 (null keeps raw level), rms (normalize to an
 * RMS instead), loop (cross-fade seconds: makes a seamless loop), make(chs, sr, rnd, i) }.
 * Renders variant i at the output rate sr: { rate, chs: Float32Array[] }. No Web Audio in here, so a Worker can run it (worker.ts).
 */
export function renderSample(recipes: Recipes, name: string, variant: number, sampleRate: number): Rendered {
  const recipe = recipes[name];
  if (!recipe) throw new Error(`audio: unknown sample ${name}`);
  const secs = typeof recipe.seconds === 'function' ? recipe.seconds(variant) : recipe.seconds;
  const rate = recipe.sr ? Math.min(recipe.sr, sampleRate) : sampleRate; // low-pitched sounds render at a lower rate (half the work)
  const sampleCount = Math.max(1, Math.ceil(secs * rate));
  let channels = Array.from({ length: recipe.channels || 1 }, () => new Float32Array(sampleCount));
  recipe.make(channels, rate, noiseGen(hashName(name) + variant * 7919), variant);
  if (recipe.loop) channels = loopify(channels, rate, recipe.loop);
  else channels.forEach((samples) => fadeEdges(samples, rate, recipe.fadeIn ?? 0.0005, recipe.fadeOut ?? 0.01));
  if (recipe.rms) normalizeRms(channels, recipe.rms);
  else if (recipe.peak !== null) normalize(channels, recipe.peak ?? 0.9);
  return { rate, chs: channels };
}

/**
 * workers: how to open a render worker (() => Worker, or null when the browser refuses) and how many; without one the queue
 * renders in the page's idle time.
 */
export function createBank(audioContext: Pick<BaseAudioContext, 'sampleRate' | 'createBuffer'>, recipes: Recipes, workers: Workers | null = null) {
  const sampleRate = audioContext.sampleRate;
  const cache = new Map<string, AudioBuffer[]>(); // name -> AudioBuffer[] (all variants)
  const parts = new Map<string, AudioBuffer[]>(); // name -> variants rendered so far (background warm-up)
  const last = new Map<string, number>();
  const queue: Job[] = [];
  // A warmed name remains pending until its final variant arrives, even on synchronous first use.
  const pending = new Set<string>();
  let timer = 0, started = false;
  const crew: Renderer[] = []; // crew: idle and busy render workers, opened with the first warm()
  let wake = () => {}; // lets finish() look again: a sound came in or a worker left

  const done = (name: string, variant: number) => cache.has(name) || !!parts.get(name)?.[variant];

  /** Keep a rendered variant; the sample is ready once all of them are in. */
  function store(name: string, variant: number, { rate, chs: channels }: Rendered) {
    if (done(name, variant)) return;
    const buffer = audioContext.createBuffer(channels.length, channels[0].length, rate);
    channels.forEach((samples, ch) => buffer.copyToChannel(samples, ch));
    let variants = parts.get(name);
    if (!variants) { variants = []; parts.set(name, variants); }
    variants[variant] = buffer;
    if (variants.filter(Boolean).length === (recipes[name].variants || 1)) {
      cache.set(name, variants);
      parts.delete(name);
      pending.delete(name);
    }
    wake();
  }

  const renderVariant = (name: string, variant: number) => store(name, variant, renderSample(recipes, name, variant, sampleRate));

  function render(name: string) {
    const count = recipes[name]?.variants || 1, have = parts.get(name) || [];
    for (let index = 0; index < count; index++) if (!have[index]) renderVariant(name, index);
    const variants = cache.get(name);
    if (!variants) throw new Error('Incomplete sound bank entry ' + name);
    return variants;
  }

  /** All variants of a sample (rendered on first use). */
  function get(name: string) {
    return cache.get(name) || render(name);
  }

  /** A random variant, never the same one twice in a row. */
  function pick(name: string) {
    const value = get(name);
    if (value.length === 1) return value[0];
    let index = Math.floor(Math.random() * (value.length - 1));
    if (index >= (last.get(name) ?? -1)) index++;
    last.set(name, index);
    return value[index];
  }

  /** The next variant that still has to be rendered, or null. */
  function nextJob() {
    let job = queue.shift();
    while (job && done(...job)) job = queue.shift();
    return job ?? null;
  }

  const { budget, reserve, timeout, every } = SOUND.slices, idle = globalThis.requestIdleCallback;
  const later = () => (idle ? idle(step, { timeout }) : setTimeout(step, every));

  /** One slice of background rendering. */
  function step(deadline?: IdleDeadline) {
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
  function feed(worker: Renderer) {
    worker.job = nextJob();
    if (worker.job) worker.postMessage({ name: worker.job[0], i: worker.job[1], sr: sampleRate });
  }

  /** A worker that cannot start or fails gives its job back and leaves; the last one hands over to the idle queue. */
  function dismiss(worker: Renderer) {
    worker.terminate();
    crew.splice(crew.indexOf(worker), 1);
    if (worker.job) queue.unshift(worker.job);
    work();
    wake();
  }

  function openCrew() {
    started = true;
    if (!workers) return;
    for (let index = 0; index < workers.count; index++) {
      const worker = workers.open();
      if (!worker) return;
      worker.job = null;
      worker.onmessage = ({ data }: MessageEvent<Rendered>) => {
        if (!worker.job) return;
        store(...worker.job, data);
        feed(worker);
      };
      worker.onerror = (error) => { error.preventDefault?.(); dismiss(worker); };
      crew.push(worker);
    }
  }

  /** Keep the queue moving: in the workers, or else in the page's idle time. */
  function work() {
    if (!started) openCrew();
    if (crew.length) { for (const worker of crew) if (!worker.job) feed(worker); }
    else if (!timer && queue.length) timer = later();
  }

  /** Render the named samples in the background, variant by variant. first: jump the queue. */
  function warm(names: readonly string[] = Object.keys(recipes), first = false) {
    for (const sampleName of names) {
      if (cache.has(sampleName)) continue;
      if (first) {
        for (let index = 0; index < (recipes[sampleName].variants || 1); index++) queue.unshift([sampleName, index]);
      } else if (!pending.has(sampleName)) {
        for (let index = 0; index < (recipes[sampleName].variants || 1); index++) queue.push([sampleName, index]);
      }
      pending.add(sampleName);
    }
    work();
  }

  /** Resolves when a sound comes in or a worker leaves; workers that stay silent for too long are sent away. */
  function nextFromCrew() {
    return new Promise<void>((resolve) => {
      const silent = setTimeout(() => crew.filter((worker) => worker.job).forEach(dismiss), SOUND.workers.patience);
      wake = () => { clearTimeout(silent); resolve(); };
    });
  }

  /** Steps that end once every sound asked for with warm() is ready. */
  function* finish() {
    const total = pending.size;
    while (pending.size) {
      if (crew.length) yield nextFromCrew();
      else {
        const job = nextJob();
        if (!job) break;
        renderVariant(...job);
      }
      yield 1 - pending.size / total;
    }
    yield 1;
  }

  /** Render the named samples now (offline tests, or before a scene starts). */
  function prepare(names: readonly string[] = Object.keys(recipes)) {
    for (const sampleName of names) get(sampleName);
  }

  /** True once every variant of a sample exists (long loops check this instead of rendering mid-frame). */
  const ready = (sampleName: string) => cache.has(sampleName);

  return { get, pick, warm, finish, prepare, ready, get size() { return cache.size; } };
}
