// Performance log (no DOM): frame times, CPU time per section, hitches and the phases of the last loading.
// Everything per frame goes into ring buffers, so recording allocates nothing while the game runs.
import { PERF } from '../config/ui.js';

const mean = (sum, n) => (n ? sum / n : 0);

/** Creates the recorder. `clock` returns ms (loading phases are timed with it; frames come with their own time stamp). */
export function createPerf(clock = () => performance.now()) {
  const N = PERF.frames, S = PERF.sections;
  const times = new Float32Array(N), sorted = new Float32Array(N); // ms per frame; scratch for percentiles
  const cpu = S.map(() => new Float32Array(N)), current = new Float32Array(S.length); // ms per section and frame; the open frame
  let head = 0, filled = 0; // next slot to write, slots in use
  let last = null, word = '', played = 0; // time stamp of the previous frame, note of the open one, s measured since loading
  let phases = [], open = null; // finished and running phases of a loading: {id, label, ms, longest}
  let usual = 0; // frame time (ms) of late, which a hitch is measured against; 0 before the first frame
  let hitches = { count: 0, longest: 0, recent: [] };

  function closeFrame(ms) {
    times[head] = ms;
    for (let k = 0; k < S.length; k++) cpu[k][head] = current[k];
    head = (head + 1) % N;
    filled = Math.min(N, filled + 1);
    played += ms / 1000;
    if (usual && ms > PERF.hitch.min && ms > usual * PERF.hitch.ratio) logHitch(ms);
    usual = usual ? usual + (ms - usual) * PERF.hitch.follow : ms;
  }

  function logHitch(ms) {
    hitches.count++;
    hitches.longest = Math.max(hitches.longest, ms);
    hitches.recent.push({ at: played, ms, note: word });
    if (hitches.recent.length > PERF.hitch.keep) hitches.recent.shift();
  }

  function closePhase() {
    if (!open) return;
    phases.push({ id: open.id, label: open.label, ms: clock() - open.from, longest: open.longest });
    open = null;
  }

  return {
    /** Add CPU ms to a section of the open frame (PERF.sections). */
    section(name, ms) {
      const k = S.indexOf(name);
      if (k >= 0) current[k] += ms;
    },
    /** Say what happens in the open frame, so a hitch can name it. */
    note(text) { word = text; },
    /** Close the open frame at time stamp `now` (ms). The first call after resume() only starts the clock. */
    frame(now) {
      if (last !== null) closeFrame(now - last);
      last = now;
      word = '';
      current.fill(0);
    },
    /** Call when frames start again after a pause, a loading or a hidden tab: the gap does not count. */
    resume() { last = null; },

    /** Start a loading phase (closes the one before). The first one of a new loading clears the previous records. */
    phase(id, label) {
      if (!open) {
        phases = [];
        hitches = { count: 0, longest: 0, recent: [] };
        head = filled = played = usual = 0;
        last = null;
      }
      closePhase();
      open = { id, label, from: clock(), longest: 0 };
    },
    /** Report a slice that blocked the page for `ms` in the running phase. */
    phaseSlice(ms) { if (open) open.longest = Math.max(open.longest, ms); },
    phasesDone: closePhase,
    /** Finished phases of the last loading: [{id, label, ms, longest}]. */
    phases: () => phases.slice(),

    /** Statistics over the last PERF.window seconds; hitches since the last loading, `at` in played seconds. */
    snapshot() {
      let n = 0, sum = 0;
      const total = new Float64Array(S.length), peak = new Float64Array(S.length);
      for (; n < filled && sum < PERF.window * 1000; n++) {
        const i = (head - 1 - n + N) % N;
        sorted[n] = times[i];
        sum += times[i];
        for (let k = 0; k < S.length; k++) {
          total[k] += cpu[k][i];
          peak[k] = Math.max(peak[k], cpu[k][i]);
        }
      }
      const seen = sorted.subarray(0, n).sort(), at = (share) => (n ? seen[Math.min(n - 1, Math.floor(share * n))] : 0);
      const avg = mean(sum, n);
      return {
        fps: avg ? 1000 / avg : 0, avg, p95: at(0.95), p99: at(0.99), max: at(1),
        sections: Object.fromEntries(S.map((name, k) => [name, { avg: mean(total[k], n), max: peak[k] }])),
        hitches: { ...hitches, recent: hitches.recent.slice() },
      };
    },
  };
}
