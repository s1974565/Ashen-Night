import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hitObstacle } from '../src/sim/combat/explosions.ts';
import { createWorld } from '../src/sim/world.ts';

test('sentry fire cannot detonate a fuel tank but player fire can', () => {
  const world = createWorld(1, { seed: 5 }), o = world.map.obstacles.find((q) => q.kind === 'tank' && q.explosive);
  hitObstacle(world, o, 1e6, 'sentry', o.x, o.y);
  assert.ok(!o.dead);
  hitObstacle(world, o, 1e6, 'player', o.x, o.y);
  assert.ok(o.dead);
});
