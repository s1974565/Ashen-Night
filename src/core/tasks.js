// Cooperative slicing: heavy builders are written as step generators so the page stays alive while they run.
//
// A step generator (named build…) does its work in small pieces and yields between them; its return value is the result.
// What it yields: nothing (a good place to pause), a number 0..1 (how far it is), or a promise (wait for it, e.g. a GPU
// fence). Nest builders with `yield*`, and with `part(steps, from, to)` when the inner one reports progress of its own.
import { LOADING } from '../config/loading.js';

/** Run a step generator to its end at once, for tests and small jobs. Promises are not allowed here. */
export function runNow(steps) {
  for (;;) {
    const { value, done } = steps.next();
    if (done) return value;
    if (typeof value?.then === 'function') throw new Error('runNow: this builder waits for a promise, use runSliced');
  }
}

/** Resolves in a new turn of the event loop (input, painting and timers get their chance first; not throttled like timers). */
function nextTurn() {
  return new Promise((resolve) => {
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
export async function runSliced(steps, how = {}) {
  let started = performance.now();
  for (;;) {
    const { value, done } = steps.next();
    if (typeof value === 'number' && !done) how.onProgress?.(value);
    const wait = !done && typeof value?.then === 'function', spent = performance.now() - started;
    if (!done && !wait && spent < (how.budget ?? LOADING.budget)) continue;
    how.onSlice?.(spent);
    if (done) return value;
    await (wait ? value : nextTurn());
    if (how.cancelled?.()) { steps.return(); return undefined; }
    started = performance.now();
  }
}

/**
 * Run a step generator behind whatever the player is doing. `done` is the promise of its result, join(how) hurries it (new
 * budget, progress reports) and returns `done`, stop() ends it early and resolves once it has let go.
 */
export function inBackground(steps, budget) {
  let stopped = false;
  const how = { budget, cancelled: () => stopped };
  const done = runSliced(steps, how), settled = done.then(() => {}, () => {}); // a failure is told to whoever joins
  return {
    done,
    join(faster) { Object.assign(how, faster); return done; },
    stop() { stopped = true; return settled; },
  };
}

/** Re-map an inner builder's progress into [from, to] of the outer one. */
export function* part(steps, from, to) {
  for (;;) {
    const { value, done } = steps.next();
    if (done) return value;
    yield typeof value === 'number' ? from + (to - from) * value : value;
  }
}
