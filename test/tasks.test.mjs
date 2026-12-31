import test from 'node:test';
import assert from 'node:assert/strict';
import { inBackground, runSliced } from '../src/core/tasks.ts';

test('runSliced stops when cancelled and closes the generator', async () => {
  let steps = 0, closed = false;
  const out = await runSliced((function* () { try { for (;;) { steps++; yield; } } finally { closed = true; } })(), { budget: 0, cancelled: () => steps >= 3 });
  assert.equal(out, undefined);
  assert.equal(steps, 3);
  assert.ok(closed);
});

test('a failure in the background is quiet until somebody joins, and does not break stop', async () => {
  const job = inBackground((function* () { yield; throw new Error('broken'); })(), 1);
  await new Promise((r) => setTimeout(r, 10));
  await assert.rejects(job.join(), /broken/);
  await job.stop();
});
