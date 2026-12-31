import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLY_AI } from '../src/config/index.ts';
import { strikeCooldown, updateCallInput } from '../src/sim/calls.ts';
import { squadsFull } from '../src/sim/squad/room.ts';
import { createWorld, emptyInput } from '../src/sim/world.ts';

test('squads still in flight count toward the limit and a refused call costs nothing', () => {
  const w = createWorld(1, { seed: 3, loadout: ['squad'] }), p = w.player;
  const input = { ...emptyInput(), ax: p.x + 120, ay: p.y, throwPressed: true };
  for (let i = 0; i <= ALLY_AI.called; i++) {
    assert.equal(squadsFull(w), i === ALLY_AI.called);
    w.call.ready = 'squad';
    w.call.cooldowns.squad = 0;
    updateCallInput(w, input, 1 / 60);
  }
  assert.equal(w.beacons.filter(b => b.id === 'squad').length, ALLY_AI.called);
  assert.equal(strikeCooldown(w, 'squad'), 0);
});
