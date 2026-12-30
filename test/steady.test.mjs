// A frame or an event that fails does not end the game (app/steady.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { steady } from '../src/app/steady.ts';

test('what fails is told once and the next call goes on', () => {
  const told = [], ran = [], fail = new Error('no number');
  const go = steady((n) => { if (n % 2) throw fail; ran.push(n); }, (e) => told.push(e));
  for (let n = 0; n < 6; n++) go(n);
  assert.deepEqual(ran, [0, 2, 4]);
  assert.deepEqual(told, [fail]);
});
