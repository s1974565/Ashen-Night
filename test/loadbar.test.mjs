// The bar of a loading screen (ui/loadbar.ts) and how long loading is expected to take (app/pace.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/dom.js';
import { LOADING } from '../src/config/index.ts';
import { LOAD_BAR } from '../src/config/presentation/ui.ts';
import { expectedTime, noteTime } from '../src/app/pace.ts';
import { createLoadBar, shareAt } from '../src/ui/loadbar.ts';

installDom();
const share = (bar) => parseInt(bar.percent.textContent, 10);

test('the bar rises evenly to 80 %, ever more slowly from there on, never stands still and is never full by itself', () => {
  assert.equal(shareAt(0), 0);
  assert.ok(Math.abs(shareAt(0.5) - 0.4) < 1e-9);
  assert.equal(shareAt(1), 0.8);
  const paces = LOAD_BAR.curve.map(([t, s], i, all) => (s - (all[i - 1]?.[1] ?? 0)) / (t - (all[i - 1]?.[0] ?? 0)));
  assert.ok(paces.every((pace, i) => pace > 0 && (!i || pace < paces[i - 1])), paces.join());
  assert.ok(shareAt(1000) < 1);
});

test('it goes by time, runs full at once when everything is there, and stays where a failure left it', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  t.mock.timers.enable({ apis: ['setInterval'] });
  const pass = (ms) => { now += ms; t.mock.timers.tick(ms); };
  const bar = createLoadBar(10000), broken = createLoadBar(10000);
  pass(5000);
  assert.equal(share(bar), 40);
  bar.finish();
  broken.hold();
  assert.equal(bar.percent.textContent, '100%');
  assert.equal(bar.el.querySelector('i').style.transform, 'scaleX(1)');
  pass(5000);
  assert.deepEqual([share(bar), share(broken)], [100, 40]);
});

test('a loading is expected to take as long as the longest of the last ones of its kind, within bounds', (t) => {
  const kept = {}, { first, least, most } = LOADING.pace, was = globalThis.localStorage;
  globalThis.localStorage = { getItem: (key) => kept[key] ?? null, setItem: (key, value) => { kept[key] = value; } };
  t.after(() => { globalThis.localStorage = was; });
  assert.equal(expectedTime('drop'), first);
  for (const ms of [20000, 9000, 7000]) noteTime('drop', ms);
  assert.equal(expectedTime('drop'), 20000);
  assert.equal(expectedTime('redraw'), first);
  noteTime('drop', 8000);
  assert.equal(expectedTime('drop'), 9000, 'the oldest is forgotten');
  noteTime('redraw', 10);
  assert.equal(expectedTime('redraw'), least);
  noteTime('redraw', 1e9);
  assert.equal(expectedTime('redraw'), most);
});
