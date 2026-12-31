import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnAlly } from '../src/sim/allies.ts';
import { missionResult } from '../src/sim/director.ts';
import { createWorld } from '../src/sim/world.ts';

test('survivors carry over when the swarm setting changes between nights', () => {
  const w = createWorld(6, { seed: 3, swarm: 0.5 });
  w.allies.length = 0;
  for (let i = 0; i < 30; i++) spawnAlly(w, 'trooper', 500, 500, { mode: 'push' });
  spawnAlly(w, 'tank', 500, 500, { mode: 'push' });
  const { machinesLeft: returned } = missionResult(w);
  assert.deepEqual([returned.trooper, returned.tank, returned.walker], [60, 2, 0]);
  const crew = createWorld(7, { seed: 3, swarm: 1.5, mods: { returned } }).returning;
  assert.equal(crew.crew.filter(type => type === 'trooper').length, 90);
});
