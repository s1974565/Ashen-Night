// The far flashes of a storm (src/core/world/farflash.ts): seldom, the same for whoever asks, and nowhere else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { farFlash } from '../src/core/world/farflash.ts';

const storm = (seed) => ({ weather: { kind: 'storm' }, seed });

/** All flashes until `end` s for one who looks every `step` s. */
function watch(map, step, end) {
  const seen = [];
  for (let k = 0; (k + 1) * step <= end; k++) {
    const flash = farFlash(map, k * step, (k + 1) * step);
    if (flash) seen.push(flash);
  }
  return seen;
}

test('a storm flashes no more than once in half a minute, however often one looks', () => {
  for (const seed of [1, 2, 3]) {
    const seen = watch(storm(seed), 1 / 60, 600), times = seen.map((f) => f.t);
    assert.ok(times.length >= 12, `${times.length} in ten minutes`);
    assert.ok(times.every((t, i) => !i || t - times[i - 1] >= 30), times.join(' '));
    assert.deepEqual(watch(storm(seed), 0.25, 600), seen);
  }
});

test('no other weather flashes', () => {
  for (const kind of ['rain', 'clear', 'ash']) assert.equal(farFlash({ weather: { kind }, seed: 1 }, 0, 600), null);
});
