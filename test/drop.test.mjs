import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM } from '../src/config/index.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { startOpening } from '../src/sim/player.ts';

const DT = 1 / 60;

test('the opening keeps the battle paused until the player can walk off the platform', () => {
  const world = createWorld(2, { seed: 5 }), p = world.player;
  startOpening(world, 0.4);
  const { x, y } = p;
  for (let i = 0; world.opening && i < 60 / DT; i++) {
    stepWorld(world, { ...emptyInput(), jump: true, dash: true, fire: true, mx: 1 }, DT);
    world.events.drain();
  }
  assert.equal(world.time, 0, 'the battle has not begun');
  assert.equal(p.mode, 'mech');
  assert.ok(!world.opening);
  assert.deepEqual([p.x, p.y], [x, y]);
  assert.ok(Math.abs(p.z - PLATFORM.deck) < 1e-6);
  assert.equal(world.platforms.length, 1);
  assert.ok(!world.allies.some((a) => Math.hypot(a.x - x, a.y - y) < PLATFORM.flat), 'nobody under it');
  let air = false;
  for (let i = 0; i < 180; i++) { stepWorld(world, { ...emptyInput(), mx: Math.cos(0.4), my: Math.sin(0.4) }, DT); air ||= p.air; }
  assert.ok(Math.hypot(p.x - x, p.y - y) > PLATFORM.ramp && !air, 'walked down the ramp');
});
