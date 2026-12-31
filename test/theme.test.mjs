import { test } from 'node:test';
import assert from 'node:assert/strict';
import { channels, hex, rgb24 } from '../src/theme/color.ts';

test('OKLCH converts to sRGB primaries', () => {
  assert.equal(rgb24(0, 0, 0), 0);
  assert.equal(rgb24(1, 0, 0), 0xffffff);
  assert.equal(hex(0.627955, 0.257683, 29.234), '#ff0000');
  assert.deepEqual(channels(0.86644, 0.294827, 142.495), [0, 255, 0]);
});
