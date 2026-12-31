import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { damageEnemy } from '../src/sim/combat.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { bosses } from '../src/sim/director.ts';
import { watch } from './lib/battle.mjs';

test('defeating the active boss switches to the next one without ending the night', () => {
  const w = createWorld(7, { seed: 3, difficulty: 'story', giant: false });
  w.mission.events = [{ t: 1, spawn: 'colossus', count: 3 }];
  w.mission.phases = [{ t: 0, rate: 0, formation: 'mites' }];
  w.finale.over = true;
  w.tide = null;
  w.sentries.length = w.allies.length = 0;
  watch(w, 2);
  for (let left = 3; left > 0; left--) {
    assert.equal(bosses(w).length, left);
    assert.ok(!w.boss.dead && w.metAt === null);
    damageEnemy(w, w.boss, 1e9, 0, 0);
    watch(w, 0.1);
  }
  assert.equal(w.metAt, null);
});

test('a non-finite hit cannot leave an unkillable boss', () => {
  const w = createWorld(1, { seed: 3 }), e = spawnEnemy(w, 'colossus', 1000, 1000);
  damageEnemy(w, e, NaN);
  assert.ok(e.dead);
});
