// Performance display: a small overlay with the numbers of core/perf.ts and the renderer, and the same as a text report.
import { PERF } from '../config/presentation/ui.ts';
import { T } from '../text/index.ts';
import { h } from './dom.ts';
import type { createPerf } from '../core/perf.ts';

type Perf = ReturnType<typeof createPerf>;
type Snapshot = ReturnType<Perf['snapshot']>;
type Words = typeof T.screens.perf;
interface Stats {
  width: number; height: number; scale: number; gpuMs?: number | null; calls: number;
  triangles: number; programs: number; gpu: string; failed: readonly string[];
}

const ms = (value: number) => `${value.toFixed(1)}ms`;
const count = (value: number) => Math.round(value).toLocaleString();
const pixels = (stats: Stats, words: Words) => `${stats.width}×${stats.height} · ${words.scale} ${stats.scale.toFixed(2)}`;
const gpuTime = (stats: Stats, words: Words) => (stats.gpuMs == null ? words.unknown : ms(stats.gpuMs));
const drawLine = (stats: Stats, words: Words) => `${words.calls(count(stats.calls))} · ${words.triangles} ${count(stats.triangles)} · ${words.shaders(stats.programs)}`;
const cpuLine = (
  sections: Snapshot['sections'], part: 'avg' | 'max', words: Words
) => PERF.sections.map((section) => `${words.sections[section as keyof typeof words.sections]} ${sections[section][part].toFixed(1)}`).join(' · ');
const hitchLine = ({ count, longest }: Snapshot['hitches'], words: Words) => (count ? words.hitchCount(count, Math.round(longest)) : words.noHitches);

/** Rows of the overlay: [label, text] from a snapshot and the renderer's stats. */
const rowsOf = (snapshot: Snapshot, stats: Stats, words = T.screens.perf) => [
  ['FPS', Math.round(snapshot.fps).toString()],
  [words.frame, `${words.average} ${snapshot.avg.toFixed(1)} · 99% ${snapshot.p99.toFixed(1)} · ${words.most} ${ms(snapshot.max)}`],
  ['CPU', `${words.sections.sim} ${snapshot.sections.sim.avg.toFixed(1)} · ${words.sections.render} ${ms(snapshot.sections.render.avg)}`],
  [words.gpuTime, gpuTime(stats, words)],
  [words.draw, drawLine(stats, words)],
  [words.resolution, pixels(stats, words)],
  [words.hitches, hitchLine(snapshot.hitches, words)],
  ['GPU', stats.gpu],
];

/**
 * Overlay in the top-left corner of root (keep it outside #hud, which is cleared after a mission).
 * getStats() -> renderer.stats(). Returns {show(on)}.
 */
export function createPerfOverlay(root: HTMLElement, perf: Perf, getStats: () => Stats) {
  const el = h('dl', { class: 'perf hidden' });
  let timer = 0;
  root.append(el);
  const refresh = () => el.replaceChildren(...rowsOf(perf.snapshot(), getStats()).flatMap(([label, text]) => [h('dt', {}, label), h('dd', {}, text)]));
  return {
    show(on: boolean) {
      clearInterval(timer);
      el.classList.toggle('hidden', !on);
      document.body.classList.toggle('perf-on', on);
      if (!on) return;
      refresh();
      timer = setInterval(refresh, PERF.refresh);
    },
  };
}

/** Everything as plain text for a developer. extra: {label: value} lines of the caller's (quality, place, version...). */
export function perfReport(perf: Perf, stats: Stats, extra: Record<string, string> = {}) {
  const snapshot = perf.snapshot(), phases = perf.phases(), total = phases.reduce((sum, phase) => sum + phase.ms, 0);
  const words = T.screens.perf, { seconds } = T.screens;
  return [
    words.title,
    ...Object.entries(extra).map(([label, value]) => `${label}: ${value}`),
    `${words.browser}: ${navigator.userAgent}`,
    `GPU: ${stats.gpu}`,
    `${words.resolution}: ${pixels(stats, words)} · ${words.screen} ${innerWidth}×${innerHeight} · ${words.screenScale} ${devicePixelRatio}`,
    '',
    `[${words.last(PERF.window)}]`,
    `FPS ${snapshot.fps.toFixed(1)}`,
    `${words.frame}: ${words.average} ${ms(snapshot.avg)} · 95% ${ms(snapshot.p95)} · 99% ${ms(snapshot.p99)} · ${words.most} ${ms(snapshot.max)}`,
    `CPU ${words.average} (ms): ${cpuLine(snapshot.sections, 'avg', words)}`,
    `CPU ${words.most} (ms): ${cpuLine(snapshot.sections, 'max', words)}`,
    `${words.gpuTime}: ${gpuTime(stats, words)}`,
    `${words.draw}: ${drawLine(stats, words)}`,
    ...(stats.failed.length ? [`${words.failedShaders}: ${stats.failed.join(', ')}`] : []),
    '',
    `[${words.hitches}] ${hitchLine(snapshot.hitches, words)}`,
    ...snapshot.hitches.recent.map((hitch) => `${seconds(hitch.at.toFixed(1))} ${Math.round(hitch.ms)}ms ${words.notes[hitch.note as keyof typeof words.notes] ?? ''}`.trimEnd()),
    '',
    `[${words.loading}] ${phases.length ? seconds((total / 1000).toFixed(1)) : words.noLoading}`,
    ...phases.map((phase) => `${T.screens.loading.phases[phase.id as keyof typeof T.screens.loading.phases]}: ${Math.round(phase.ms)}ms (${words.stall(Math.round(phase.longest))})`),
  ].join('\n');
}
