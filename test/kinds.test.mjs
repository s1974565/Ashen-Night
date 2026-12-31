import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CROWDS, DIFFICULTY } from '../src/config/index.ts';
import { drawKind, planWave } from '../src/sim/kinds.ts';
import { createWorld } from '../src/sim/world.ts';

const worth = mix => Object.entries(mix).reduce((sum, [type, count]) => sum + CROWDS.points[type] * count, 0);

test('the budget is scaled once and a full draw emits exactly the announced roster', () => {
  const world = createWorld(2, { seed: 5, difficulty: 'normal' });
  for (const diff of Object.values(DIFFICULTY)) for (const swarm of [0.5, 1, 1.5]) {
    Object.assign(world, { diff, swarm });
    const wave = planWave(world, 3000, 'mixed'), actual = {};
    assert.equal(worth(wave.mix), Math.round(3000 * diff.count * swarm));
    for (let index = 0; index < wave.n; index++) {
      const type = drawKind(world, wave.mix);
      actual[type] = (actual[type] ?? 0) + 1;
    }
    assert.deepEqual(actual, wave.mix);
  }
});
