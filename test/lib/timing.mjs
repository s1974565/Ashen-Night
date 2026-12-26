// Timing for test/bench/*.mjs. The machine is shared, so the best of a few runs counts.

const show = (ms) => (ms < 0.01 ? `${(ms * 1000).toFixed(2)} us` : `${ms.toFixed(3)} ms`);

/** Mean time of one of n calls of fn(i), printed after its label. */
export function perCall(label, n, fn) {
  const t = performance.now();
  for (let i = 0; i < n; i++) fn(i);
  console.log(`${label.padEnd(44)} ${show((performance.now() - t) / n)}`);
}

/** Runs the step generators make() gives, `runs` times: { result of the last run, ms, slices, longest slice in ms }. */
export function bestBuild(make, runs = 5) {
  const slices = [];
  let result, best = Infinity;
  for (let run = 0; run < runs; run++) {
    result?.dispose?.();
    const steps = make(), started = performance.now();
    for (let i = 0, done = false; !done; i++) {
      const t = performance.now(), step = steps.next();
      slices[i] = Math.min(slices[i] ?? Infinity, performance.now() - t);
      ({ done } = step);
      result = step.value;
    }
    best = Math.min(best, performance.now() - started);
  }
  return { result, ms: best, slices: slices.length, longest: Math.max(...slices) };
}

export const buildReport = ({ ms, slices, longest }) => `${ms.toFixed(0)} ms in ${slices} slices, longest ${longest.toFixed(2)} ms`;
