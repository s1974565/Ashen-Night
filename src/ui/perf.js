// Performance display: a small overlay with the numbers of core/perf.js and the renderer, and the same as a text report.
import { PERF } from '../config/ui.js';
import { h, createDiff } from './dom.js';

const ms = (v) => `${v.toFixed(1)}ms`;
const count = (v) => Math.round(v).toLocaleString('ko-KR');
const pixels = (s) => `${s.width}×${s.height} · 배율 ${s.scale.toFixed(2)}`;
const cpuLine = (sections, part) => PERF.sections.map((k) => `${PERF.sectionLabels[k]} ${sections[k][part].toFixed(1)}`).join(' · ');
const hitchLine = ({ count: n, longest }) => (n ? `${n}번 · 가장 길게 ${Math.round(longest)}ms` : '없음');

/** Rows of the overlay: [label, (snapshot, stats) -> text]. */
const ROWS = [
  ['FPS', (p) => Math.round(p.fps).toString()],
  ['프레임', (p) => `평균 ${p.avg.toFixed(1)} · 99% ${p.p99.toFixed(1)} · 최대 ${ms(p.max)}`],
  ['CPU', (p) => `계산 ${p.sections.sim.avg.toFixed(1)} · 그리기 준비 ${ms(p.sections.render.avg)}`],
  ['GPU 시간', (_, s) => (s.gpuMs == null ? '알 수 없음' : ms(s.gpuMs))],
  ['그리기', (_, s) => `${count(s.calls)}번 · 삼각형 ${count(s.triangles)} · 셰이더 ${s.programs}개`],
  ['해상도', (_, s) => pixels(s)],
  ['끊김', (p) => hitchLine(p.hitches)],
  ['GPU', (_, s) => s.gpu],
];

/**
 * Overlay in the top-left corner of root (keep it outside #hud, which is cleared after a mission).
 * getStats() -> renderer.stats(). Returns {show(on)}.
 */
export function createPerfOverlay(root, perf, getStats) {
  const set = createDiff();
  const cells = ROWS.map(() => h('dd'));
  const el = h('dl', { class: 'perf hidden' }, ROWS.map(([label], i) => [h('dt', {}, label), cells[i]]).flat());
  let timer = 0;
  root.append(el);
  function refresh() {
    const p = perf.snapshot(), s = getStats();
    ROWS.forEach(([label, text], i) => set(label, text(p, s), (v) => { cells[i].textContent = v; }));
  }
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
  return [
    '잿빛 밤 성능 기록',
    ...Object.entries(extra).map(([label, value]) => `${label}: ${value}`),
    `브라우저: ${navigator.userAgent}`,
    `GPU: ${s.gpu}`,
    `해상도: ${pixels(s)} · 화면 ${innerWidth}×${innerHeight} · 화면 배율 ${devicePixelRatio}`,
    '',
    `[최근 ${PERF.window}초]`,
    `FPS ${p.fps.toFixed(1)}`,
    `프레임 평균 ${ms(p.avg)} · 95% ${ms(p.p95)} · 99% ${ms(p.p99)} · 최대 ${ms(p.max)}`,
    `CPU 평균(ms) ${cpuLine(p.sections, 'avg')}`,
    `CPU 최대(ms) ${cpuLine(p.sections, 'max')}`,
    `GPU 시간 ${s.gpuMs == null ? '알 수 없음' : ms(s.gpuMs)}`,
    `그리기 호출 ${count(s.calls)} · 삼각형 ${count(s.triangles)} · 셰이더 ${s.programs}개`,
    ...(s.failed.length ? [`실패한 셰이더: ${s.failed.join(', ')}`] : []),
    '',
    `[끊김] ${hitchLine(p.hitches)}`,
    ...p.hitches.recent.map((x) => `${x.at.toFixed(1)}초 ${Math.round(x.ms)}ms${x.note ? ` ${x.note}` : ''}`),
    '',
    `[불러오기] ${phases.length ? `${(total / 1000).toFixed(1)}초` : '기록 없음'}`,
    ...phases.map((f) => `${f.label}: ${Math.round(f.ms)}ms (가장 긴 멈춤 ${Math.round(f.longest)}ms)`),
  ].join('\n');
}
