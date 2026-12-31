import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { updateEvacuation } from '../src/sim/director/evacuation.ts';
import { keepOut } from '../src/sim/player/keepout.ts';
import { EVACUATION as E } from '../src/config/index.ts';

test('buses push the player clear and leave the arena', () => {
  const w = createWorld(1, { seed: 3 }), { buses } = w.evacuation;
  w.allies = [];
  const [bus] = buses;
  Object.assign(w.player, { x: bus.x + 4, y: bus.y + 30, z: 0 });
  for (w.time = 0; w.time < Math.max(...buses.map((b) => b.leaves)) + 60; w.time += 0.25) {
    updateEvacuation(w);
    keepOut(w, w.player, 0.25);
    if (w.time === 1) assert.ok(Math.abs(w.player.x - bus.x) >= E.half + w.player.radius - 1e-6, 'the player is pushed out from under it');
  }
  assert.ok(buses.every((b) => b.state === 'gone' && b.y > w.arena.h), 'all of them are away');
});
