import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME, HIVES } from '../src/config/index.ts';
import { engage } from '../src/sim/combat/damage.ts';
import { fieldRoom } from '../src/sim/enemies.ts';
import { callOff, updateMusters } from '../src/sim/crowd.ts';
import { updateHives } from '../src/sim/director/hives.ts';
import { createWorld } from '../src/sim/world.ts';

const DT = GAME.fixedDt;

function before(type) {
  const world = createWorld(3, { seed: 5, difficulty: 'normal', loadout: [] });
  const hive = world.hives.find(h => h.nest.type === type);
  world.hives = [hive];
  hive.next = HIVES.period;
  world.enemies = hive.parts.slice();
  world.assault = null;
  hive.post = null;
  return { world, hive };
}

function tick(world, seconds, hit) {
  world.time += seconds;
  if (hit) engage(world, hit, 'player');
  updateHives(world, seconds);
  return world.events.drain().map(event => event.type);
}

test('hits keep their own cooldown even while a periodic launch is waiting', () => {
  const { world, hive } = before('greatnest');
  world.events.drain();
  assert.deepEqual(tick(world, 12, hive.nest), ['nestStirs']);
  assert.deepEqual(tick(world, 23, hive.nest), ['nestPours']);
  assert.deepEqual(tick(world, HIVES.period - 35), ['summon']);
  assert.deepEqual(tick(world, 13, hive.nest), ['nestStirs']);
  assert.deepEqual(tick(world, HIVES.warn), ['nestPours']);
  assert.deepEqual(tick(world, HIVES.period - 13 - HIVES.warn), []);
  assert.equal(world.musters.length, 3);
});

test('the periodic clock starts only when the last unit gets a slot, even after a horde', () => {
  const { world } = before('nest');
  world.events.drain();
  // Mirror the director: dispatch before ticking the hive on the same frame.
  const step = seconds => {
    updateMusters(world, seconds);
    return tick(world, seconds).filter(type => type !== 'spawn');
  };
  world.enemies.length = fieldRoom(world);
  assert.deepEqual(step(HIVES.period), ['summon']);
  const [launch] = world.musters;
  assert.deepEqual(step(2 * HIVES.period), []);
  assert.equal(launch.sent, 0);
  assert.equal(world.musters.length, 1);
  world.enemies.length -= launch.n - 1;
  assert.deepEqual(step(DT), []);
  assert.equal(launch.sent, launch.n - 1);
  assert.deepEqual(step(HIVES.period), []);
  world.enemies.pop();
  world.horde = {};
  assert.deepEqual(step(HIVES.period), []);
  assert.equal(launch.sent, launch.n - 1);
  world.horde = null;
  assert.deepEqual(step(DT), []);
  assert.equal(launch.sent, launch.n);
  assert.equal(world.enemies.length, fieldRoom(world));
  assert.equal(world.queue.n, 0);
  assert.deepEqual(step(HIVES.period - DT), []);
  assert.deepEqual(step(DT), ['summon']);
});

test('a phase change cancels the remaining wave and a surviving hive can launch again', () => {
  const { world, hive } = before('nest');
  tick(world, HIVES.period);
  updateMusters(world, DT);
  const [launch] = world.musters;
  assert.ok(launch.sent > 0 && launch.sent < launch.n);
  callOff(world);
  world.events.drain();
  assert.deepEqual(tick(world, HIVES.period - DT), []);
  assert.deepEqual(tick(world, DT), ['summon']);
  assert.equal(world.musters.length, 1);
  hive.nest.dead = true;
  updateMusters(world, DT);
  assert.deepEqual(tick(world, HIVES.period), []);
  assert.equal(world.musters.length, 0);
  assert.equal(world.hives.length, 0);
});
