interface Phase { id: string; ms: number; longest: number }
export type Perf = ReturnType<typeof createPerf>;

// Performance log (no DOM): frame times, CPU time per section, hitches and the phases of the last loading.
// Everything per frame goes into ring buffers, so recording allocates nothing while the game runs.
import { PERF } from '../config/presentation/ui.ts';

const mean = (sum: number, count: number) => (count ? sum / count : 0);

/** Creates the recorder. `clock` returns ms (loading phases are timed with it; frames come with their own time stamp). */
export function createPerf(clock = () => performance.now()) {
  const capacity = PERF.frames, sections = PERF.sections;
  const times = new Float32Array(capacity), sorted = new Float32Array(capacity); // ms per frame; scratch for percentiles
  const cpu = sections.map(() => new Float32Array(capacity)), current = new Float32Array(sections.length); // ms per section and frame; the open frame
  let head = 0, filled = 0; // next slot to write, slots in use
  let last: number | null = null, word = '', played = 0; // time stamp of the previous frame, note of the open one (the type of the event before a hitch), s measured since loading
  let phases: Phase[] = [], open: { id: string; from: number; longest: number } | null = null; // finished and running phases of a loading: {id, ms, longest}
  let usual = 0; // frame time (ms) of late, which a hitch is measured against; 0 before the first frame
  let hitches: { count: number; longest: number; recent: { at: number; ms: number; note: string }[] } = { count: 0, longest: 0, recent: [] };

  function closeFrame(ms: number) {
    times[head] = ms;
    for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex++) cpu[sectionIndex][head] = current[sectionIndex];
    head = (head + 1) % capacity;
    filled = Math.min(capacity, filled + 1);
    played += ms / 1000;
    if (usual && ms > PERF.hitch.min && ms > usual * PERF.hitch.ratio) logHitch(ms);
    usual = usual ? usual + (ms - usual) * PERF.hitch.follow : ms;
  }

  function logHitch(ms: number) {
    hitches.count++;
    hitches.longest = Math.max(hitches.longest, ms);
    hitches.recent.push({ at: played, ms, note: word });
    if (hitches.recent.length > PERF.hitch.keep) hitches.recent.shift();
  }

  function closePhase() {
    if (!open) return;
    phases.push({ id: open.id, ms: clock() - open.from, longest: open.longest });
    open = null;
  }

  return {
    /** Add CPU ms to a section of the open frame (PERF.sections). */
    section(name: string, ms: number) {
      const sectionIndex = sections.indexOf(name);
      if (sectionIndex >= 0) current[sectionIndex] += ms;
    },
    /** Say what happens in the open frame, so a hitch can name it. */
    note(text: string) { word = text; },
    /** Close the open frame at time stamp `now` (ms). The first call after resume() only starts the clock. */
    frame(now: number) {
      if (last !== null) closeFrame(now - last);
      last = now;
      word = '';
      current.fill(0);
    },
    /** Call when frames start again after a pause, a loading or a hidden tab: the gap does not count. */
    resume() { last = null; },

    /** Start a loading phase (closes the one before). The first one of a new loading clears the previous records. */
    phase(id: string) {
      if (!open) {
        phases = [];
        hitches = { count: 0, longest: 0, recent: [] };
        head = filled = played = usual = 0;
        last = null;
      }
      closePhase();
      open = { id, from: clock(), longest: 0 };
    },
    /** Report a slice that blocked the page for `ms` in the running phase. */
    phaseSlice(ms: number) { if (open) open.longest = Math.max(open.longest, ms); },
    phasesDone: closePhase,
    /** Finished phases of the last loading: [{id, ms, longest}]. */
    phases: () => phases.slice(),

    /** Statistics over the last PERF.window seconds; hitches since the last loading, `at` in played seconds. */
    snapshot() {
      let count = 0, sum = 0;
      const total = new Float64Array(sections.length), peak = new Float64Array(sections.length);
      for (; count < filled && sum < PERF.window * 1000; count++) {
        const frameIndex = (head - 1 - count + capacity) % capacity;
        sorted[count] = times[frameIndex];
        sum += times[frameIndex];
        for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex++) {
          total[sectionIndex] += cpu[sectionIndex][frameIndex];
          peak[sectionIndex] = Math.max(peak[sectionIndex], cpu[sectionIndex][frameIndex]);
        }
      }
      const seen = sorted.subarray(0, count).sort(), at = (share: number) => (count ? seen[Math.min(count - 1, Math.floor(share * count))] : 0);
      const avg = mean(sum, count);
      return {
        fps: avg ? 1000 / avg : 0, avg, p95: at(0.95), p99: at(0.99), max: at(1),
        sections: Object.fromEntries(sections.map((name, sectionIndex) => [name, { avg: mean(total[sectionIndex], count), max: peak[sectionIndex] }])),
        hitches: { ...hitches, recent: hitches.recent.slice() },
      };
    },
  };
}
