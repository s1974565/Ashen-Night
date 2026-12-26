// Performance display: a small overlay with the numbers of core/perf.js and the renderer, and the same as a text report.
import { PERF } from '../config/ui.js';
import { T } from '../text/index.js';
import { h } from './dom.js';

const ms = (v) => `${v.toFixed(1)}ms`;
const count = (v) => Math.round(v).toLocaleString();
const pixels = (s, words) => `${s.width}×${s.height} · ${words.scale} ${s.scale.toFixed(2)}`;
const gpuTime = (s, words) => (s.gpuMs == null ? words.unknown : ms(s.gpuMs));
const drawLine = (s, words) => `${words.calls(count(s.calls))} · ${words.triangles} ${count(s.triangles)} · ${words.shaders(s.programs)}`;
const cpuLine = (sections, part, words) => PERF.sections.map((k) => `${words.sections[k]} ${sections[k][part].toFixed(1)}`).join(' · ');
const hitchLine = ({ count: n, longest }, words) => (n ? words.hitchCount(n, Math.round(longest)) : words.noHitches);

/** Rows of the overlay: [label, text] from a snapshot and the renderer's stats. */
const rowsOf = (p, s, words = T.screens.perf) => [
  ['FPS', Math.round(p.fps).toString()],
  [words.frame, `${words.average} ${p.avg.toFixed(1)} · 99% ${p.p99.toFixed(1)} · ${words.most} ${ms(p.max)}`],
  ['CPU', `${words.sections.sim} ${p.sections.sim.avg.toFixed(1)} · ${words.sections.render} ${ms(p.sections.render.avg)}`],
  [words.gpuTime, gpuTime(s, words)],
  [words.draw, drawLine(s, words)],
  [words.resolution, pixels(s, words)],
  [words.hitches, hitchLine(p.hitches, words)],
  ['GPU', s.gpu],
];

/**
 * Overlay in the top-left corner of root (keep it outside #hud, which is cleared after a mission).
 * getStats() -> renderer.stats(). Returns {show(on)}.
 */
export function createPerfOverlay(root, perf, getStats) {
  const el = h('dl', { class: 'perf hidden' });
  let timer = 0;
  root.append(el);
  const refresh = () => el.replaceChildren(...rowsOf(perf.snapshot(), getStats()).flatMap(([label, text]) => [h('dt', {}, label), h('dd', {}, text)]));
  return {
    show(on) {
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
export function perfReport(perf, s, extra = {}) {
  const p = perf.snapshot(), phases = perf.phases(), total = phases.reduce((sum, f) => sum + f.ms, 0);
  const words = T.screens.perf, { seconds } = T.screens;
  return [
    words.title,
    ...Object.entries(extra).map(([label, value]) => `${label}: ${value}`),
    `${words.browser}: ${navigator.userAgent}`,
    `GPU: ${s.gpu}`,
    `${words.resolution}: ${pixels(s, words)} · ${words.screen} ${innerWidth}×${innerHeight} · ${words.screenScale} ${devicePixelRatio}`,
    '',
    `[${words.last(PERF.window)}]`,
    `FPS ${p.fps.toFixed(1)}`,
    `${words.frame}: ${words.average} ${ms(p.avg)} · 95% ${ms(p.p95)} · 99% ${ms(p.p99)} · ${words.most} ${ms(p.max)}`,
    `CPU ${words.average} (ms): ${cpuLine(p.sections, 'avg', words)}`,
    `CPU ${words.most} (ms): ${cpuLine(p.sections, 'max', words)}`,
    `${words.gpuTime}: ${gpuTime(s, words)}`,
    `${words.draw}: ${drawLine(s, words)}`,
    ...(s.failed.length ? [`${words.failedShaders}: ${s.failed.join(', ')}`] : []),
    '',
    `[${words.hitches}] ${hitchLine(p.hitches, words)}`,
    ...p.hitches.recent.map((x) => `${seconds(x.at.toFixed(1))} ${Math.round(x.ms)}ms ${words.notes[x.note] ?? ''}`.trimEnd()),
    '',
    `[${words.loading}] ${phases.length ? seconds((total / 1000).toFixed(1)) : words.noLoading}`,
    ...phases.map((f) => `${T.screens.loading.phases[f.id]}: ${Math.round(f.ms)}ms (${words.stall(Math.round(f.longest))})`),
  ].join('\n');
}
