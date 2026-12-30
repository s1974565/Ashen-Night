import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bundle } from '../bundle.mjs';
import { channels, hex, oklch, rgb24, rgba } from '../src/theme/color.ts';
import * as materials from '../src/theme/materials.ts';
import * as effects from '../src/theme/effects.ts';
import * as canvas from '../src/theme/canvas.ts';

test('OKLCH gives CSS and sRGB consumers the same primaries and alpha', () => {
  assert.equal(rgb24(0, 0, 0), 0);
  assert.equal(rgb24(1, 0, 0), 0xffffff);
  assert.equal(hex(0.627955, 0.257683, 29.234), '#ff0000');
  assert.deepEqual(channels(0.86644, 0.294827, 142.495), [0, 255, 0]);
  assert.equal(rgba(0.452014, 0.313214, 264.052, 0.5), 'rgba(0,0,255,0.5)');
  assert.equal(oklch(0.7, 0.1, 30, 0.25), 'oklch(0.7 0.1 30 / 0.25)');
});

test('the browser gets the same palette as Node with no color conversion code', async () => {
  for (const [name, source] of Object.entries({ materials, effects, canvas })) {
    const code = await bundle(`src/theme/${name}.ts`, { format: 'esm', minify: true });
    assert.doesNotMatch(code, /Math\.(?:sin|cos|pow)|\boklch\(/);
    const compiled = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
    assert.deepEqual({ ...compiled }, { ...source }, name);
  }
});
