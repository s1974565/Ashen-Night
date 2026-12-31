// Cooperative slicing: heavy builders are written as step generators so the page stays alive while they run.
//
// A step generator (named build…) does its work in small pieces and yields between them; its return value is the result.
// What it yields: nothing (a good place to pause), a number 0..1 (how far it is), or a promise (wait for it, e.g. a GPU
// fence). Nest builders with `yield*`, and with `part(steps, from, to)` when the inner one reports progress of its own.
import { LOADING } from '../config/presentation/loading.ts';

export type Steps<T = void> = Generator<number | void | PromiseLike<unknown>, T, void>;
export interface SliceOptions {
  budget?: number;
  onProgress?: (fraction: number) => void;
  onSlice?: (milliseconds: number) => void;
  cancelled?: () => boolean;
}

function isWait(step: unknown): step is PromiseLike<unknown> {
  return typeof step === 'object' && step !== null && 'then' in step && typeof step.then === 'function';
}

/** Run a step generator to its end at once, for tests and small jobs. Promises are not allowed here. */
export function runNow<T>(steps: Steps<T>): T {
  for (;;) {
    const { value, done } = steps.next();
    if (done) return value;
    if (isWait(value)) throw new Error('runNow: this builder waits for a promise, use runSliced');
  }
}

/** Resolves in a new turn of the event loop (input, painting and timers get their chance first; not throttled like timers). */
function nextTurn() {
  return new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => { port1.close(); resolve(); };
    port2.postMessage(0);
  });
}

/**
 * Run a step generator in slices of about `budget` ms, giving the browser a turn between them. `how` is read again for every
 * slice, so it may change on the way: { budget, onProgress(0..1), onSlice(ms the page was blocked), cancelled() -> true to stop
 * (closes the generator and resolves undefined) }.
 */
export async function runSliced<T>(steps: Steps<T>, how: SliceOptions = {}): Promise<T | undefined> {
  let started = performance.now();
  for (;;) {
    const { value, done } = steps.next();
    if (typeof value === 'number' && !done) how.onProgress?.(value);
    const wait = !done && isWait(value), spent = performance.now() - started;
    if (!done && !wait && spent < (how.budget ?? LOADING.budget)) continue;
    how.onSlice?.(spent);
    if (done) return value;
    await (wait ? value : nextTurn());
    if (how.cancelled?.()) { steps.return(undefined as T); return undefined; }
    started = performance.now();
  }
}

/**
 * Run a step generator behind whatever the player is doing. `done` is the promise of its result, join(how) hurries it (new
 * budget, progress reports) and returns `done`, stop() ends it early and resolves once it has let go.
 */
export function inBackground<T>(steps: Steps<T>, budget: number) {
  let stopped = false;
  const how = { budget, cancelled: () => stopped };
  const done = runSliced(steps, how), settled = done.then(() => {}, () => {}); // a failure is told to whoever joins
  return {
    done,
    join(faster: SliceOptions) { Object.assign(how, faster); return done; },
    stop() { stopped = true; return settled; },
  };
}

/** Re-map an inner builder's progress into [from, to] of the outer one. */
export function* part<T>(steps: Steps<T>, from: number, to: number): Steps<T> {
  try {
    for (;;) {
      const { value, done } = steps.next();
      if (done) return value;
      yield typeof value === 'number' ? from + (to - from) * value : value;
    }
  } finally {
    // Closing a progress wrapper must also release an unfinished texture or shader builder.
    steps.return(undefined as T);
  }
}
