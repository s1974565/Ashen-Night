import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AudioStandIn } from './lib/headless/audio.mjs';
import { createAudio } from '../src/audio/index.ts';

test('invalid sound coordinates do not interrupt playback', async (t) => {
  const context = new AudioStandIn();
  t.mock.method(console, 'error', () => {});
  await context.resume();
  context.tick(1);
  const audio = createAudio({ context });
  audio.resume();
  assert.doesNotThrow(() => {
    audio.play({ type: 'hit', x: NaN, y: NaN, owner: 'player', enemy: 'colossus' }, { x: 0, y: 0, yaw: 0 });
    context.tick(1);
  });
  audio.dispose();
});
