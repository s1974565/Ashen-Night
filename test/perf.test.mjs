// Performance log (core/perf.js) and its text report (ui/perf.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPerf } from '../src/core/perf.js';
import { perfReport } from '../src/ui/perf.js';
import { PERF } from '../src/config/ui.js';

const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);
/** Run n frames of `ms` from time t; returns the end time. */
function run(perf, t, n, ms, each) {
  for (let i = 0; i < n; i++) { each?.(i); perf.frame(t += ms); }
  return t;
}

test('averages, percentiles and sections', () => {
  const perf = createPerf();
  perf.frame(0);
  let t = run(perf, 0, 98, 10, () => { perf.section('sim', 1); perf.section('sim', 1); perf.section('render', 3); });
  t = run(perf, t, 2, 30, () => perf.section('sim', 8));
  const s = perf.snapshot();
  near(s.avg, 10.4); near(s.fps, 1000 / 10.4); near(s.p95, 10); near(s.p99, 30); near(s.max, 30);
  near(s.sections.sim.avg, (98 * 2 + 16) / 100); near(s.sections.sim.max, 8);
  near(s.sections.audio.max, 0);
});

test('an empty log gives zeros', () => {
  const s = createPerf().snapshot();
  assert.deepEqual([s.fps, s.avg, s.p99, s.max, s.hitches.count], [0, 0, 0, 0, 0]);
});

test('the gap before resume() does not count', () => {
  const perf = createPerf();
  perf.frame(0);
  run(perf, 0, 20, 16);
  perf.resume();
  run(perf, 60000, 20, 16);
  const s = perf.snapshot();
  near(s.max, 16);
  assert.equal(s.hitches.count, 0);
});

test('only the last seconds are averaged, however fast the frames', () => {
  const perf = createPerf();
  perf.frame(0);
  const t = run(perf, 0, 300, 50);
  run(perf, t, PERF.frames, 4);
  near(perf.snapshot().avg, 4);
});

test('hitches carry their note and time; a steady low frame rate is none', () => {
  const perf = createPerf();
  perf.frame(0);
  let t = run(perf, 0, 100, 10);
  perf.note('폭발');
  t = run(perf, t, 1, 120);
  t = run(perf, t, 100, 10);
  const { count, longest, recent } = perf.snapshot().hitches;
  assert.equal(count, 1);
  near(longest, 120);
  assert.equal(recent[0].note, '폭발');
  near(recent[0].at, 1.12);
  const slow = createPerf();
  slow.frame(0);
  run(slow, 0, 200, 50);
  assert.equal(slow.snapshot().hitches.count, 0);
});

test('loading phases keep their time and longest block; a new loading starts afresh', () => {
  let now = 0;
  const perf = createPerf(() => now);
  perf.phase('map', '지도'); perf.phaseSlice(5); perf.phaseSlice(12); perf.phaseSlice(3);
  now = 100;
  perf.phase('sky', '하늘');
  now = 140;
  perf.phasesDone(); perf.phasesDone();
  assert.deepEqual(perf.phases(), [{ id: 'map', label: '지도', ms: 100, longest: 12 }, { id: 'sky', label: '하늘', ms: 40, longest: 0 }]);
  perf.frame(0); run(perf, 0, 10, 10);
  perf.phase('map', '지도');
  assert.deepEqual(perf.phases(), []);
  assert.equal(perf.snapshot().avg, 0);
});

test('the report holds every number a developer asks for', () => {
  Object.assign(globalThis, { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 });
  const perf = createPerf(() => 0);
  perf.phase('map', '전장 지형을 짜는 중'); perf.phaseSlice(9); perf.phasesDone();
  perf.frame(0);
  const t = run(perf, 0, 50, 10);
  perf.note('폭격');
  run(perf, t, 1, 90);
  const text = perfReport(perf, { calls: 1200, triangles: 2e6, programs: 80, scale: 1, width: 1280, height: 720, gpu: '시험 장치', gpuMs: null, failed: [] }, { 품질: '높음' });
  for (const part of ['품질: 높음', '시험 장치', '1280×720', '2,000,000', '90ms 폭격', '전장 지형을 짜는 중: 0ms (가장 긴 멈춤 9ms)', '알 수 없음']) assert.ok(text.includes(part), `${part} missing in\n${text}`);
});
