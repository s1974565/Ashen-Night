import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME, HORDE, SIGNAL } from '../src/config/index.ts';
import { killEnemy } from '../src/sim/combat.ts';
import { nestsLeft } from '../src/sim/director.ts';
import { startAssault } from '../src/sim/director/assault.ts';
import { queueBurrow } from '../src/sim/director/ambush.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const DT = GAME.fixedDt;
const night = () => createWorld(3, { seed: 5, loadout: ['barrage'] });

function run(world, s, each = () => {}) {
  const seen = [];
  for (let t = 0; t < s && world.status === 'running'; t += DT) {
    world.player.hp = world.player.maxHp;
    each(world);
    stepWorld(world, emptyInput(), DT);
    seen.push(...world.events.drain());
  }
  return seen;
}
const of = (events, type) => events.filter((e) => e.type === type);
const stay = (x, y) => ({ player: p }) => Object.assign(p, { x, y, vx: 0, vy: 0 });
const { after: AFTER, run: RUN, climb: CLIMB } = SIGNAL.comes, ABOARD = AFTER + RUN + CLIMB;
function clearField(world, spare) {
  for (const enemy of [...world.enemies]) if (!enemy.dead && enemy !== spare) killEnemy(world, enemy, 'player');
}

test('the last nest stops new waves, but announced arrivals and surviving guns still mask the signal', () => {
  const world = night(), { signal: s } = world;
  world.landed = true;
  run(world, DT);
  startAssault(world, 30, 'mites');
  queueBurrow(world, { leaper: 1 }, 3);
  const wave = world.assault, [ambush] = world.burrows;
  clearField(world);
  const mortar = spawnEnemy(world, 'mortar', world.player.x, world.player.y);
  world.events.drain();
  const arrivals = run(world, wave.form.warn + wave.form.pour + 1, stay(s.x, s.y));
  assert.equal(of(arrivals, 'spawn').length, wave.n + ambush.count);
  assert.ok(s.state === 'clearing' && !s.progress && !mortar.dead && !nestsLeft(world));
  assert.equal(world.hives.length, 0);
  clearField(world, mortar);
  run(world, DT);
  assert.equal(s.left, 1);
  killEnemy(world, mortar, 'player');
  run(world, 0.2);
  assert.equal(s.state, 'open');
  assert.ok(world.status === 'running' && world.metAt === null && !world.dawn);
});

test('leaving the search circle preserves progress and victory waits for Echo to board', () => {
  const world = night(), { signal: s } = world;
  clearField(world);
  run(world, 1);
  run(world, SIGNAL.hold / 2, stay(s.x, s.y));
  const half = s.progress;
  assert.ok(s.holding && half > 0 && half < 1);
  run(world, 5, stay(s.x + 600, s.y + 300));
  assert.ok(!s.holding && s.progress === half);
  run(world, SIGNAL.hold / 2 + 0.2, stay(s.x, s.y));
  assert.ok(s.state === 'found' && !world.dawn);

  const before = run(world, s.foundAt + ABOARD - world.time - 0.1, stay(s.x + 900, s.y + 400));
  assert.ok(!of(before, 'signalAboard').length && s.state === 'found' && world.metAt === null && !world.dawn);
  const then = run(world, HORDE.rest + 1);
  assert.equal(of(then, 'signalAboard').length, 1);
  assert.ok(s.state === 'aboard');
  assert.ok(world.dawn && world.metAt >= s.foundAt + ABOARD);
});
