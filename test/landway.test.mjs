import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barredTo, endOf } from '../src/sim/reach.ts';
import { overlapsObstacle } from '../src/sim/terrain.ts';
import { createWorld } from '../src/sim/world.ts';

test('terrain stops a beam aimed beyond a slope', () => {
  const w = createWorld(4, { seed: 1 });
  for (let x = 150; x < w.arena.w; x += 260) for (let y = 150; y < w.arena.h; y += 260) {
    if (overlapsObstacle(w.map, x, y, 30) || !barredTo(w, x, y)) continue;
    const end = endOf(w, w.ship, 'beam', x, y);
    assert.equal(end.stopped, 'land');
    assert.ok(Math.hypot(end.x - x, end.y - y) > 40);
    return;
  }
  assert.fail('no target behind a slope');
});
