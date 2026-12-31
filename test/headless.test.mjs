import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { bundleSoundWorker } from '../bundle.mjs';
import { SAMPLES } from '../src/audio/samples.ts';
import { renderSample } from '../src/audio/synth.ts';

test('the packed sound worker runs without a page and matches the fallback renderer', async () => {
  let output;
  const worker = { onmessage: null, postMessage(sound) { output = sound; } };
  const source = await bundleSoundWorker({ TRIAL_PAGE: 'null' });
  vm.runInNewContext(source, worker);
  const sampleRate = 24000;
  const expected = renderSample(SAMPLES, 'pinkNoise', 0, sampleRate);
  worker.onmessage({ data: { name: 'pinkNoise', i: 0, sr: sampleRate } });
  assert.equal(output.rate, expected.rate);
  assert.equal(output.chs.length, expected.chs.length);
  assert.deepEqual(new Float32Array(output.chs[0]), expected.chs[0]);
});
