// Who sets off and finds no room on the field waits for it and is not lost (sim/crowd.ts). node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_AI, GAME } from '../src/config/index.ts';
import { muster, spawnCrowd, updateMusters } from '../src/sim/crowd.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { breakDawn } from '../src/sim/director/dawn.ts';
import { createWorld } from '../src/sim/world.ts';

const AT = [600, 600], ROOM = ENEMY_AI.maxAlive;

/** A night with its field full of mites. */
function full() {
  const w = createWorld(2, { seed: 5, loadout: [] });
  w.enemies.length = 0;
  while (w.enemies.length < ROOM) spawnEnemy(w, 'mite', 300, 300, { emerge: 60 });
  return w;
}
const count = (w, type) => w.enemies.filter((e) => e.type === type && !e.dead).length;
function step(w, n) {
  for (let i = 0; i < n; i++) updateMusters(w, GAME.fixedDt);
}
const fell = (w, n) => { w.enemies.splice(0, n); };

test('a blocked nest shares openings with the queue and carries over only unissued bodies', () => {
  const world = full();
  fell(world, 1);
  const nest = spawnEnemy(world, 'nest', 900, 900);
  const launch = mix => muster(world, {
    n: Object.values(mix).reduce((sum, value) => sum + value, 0),
    mix, over: GAME.fixedDt, waits: true, place: () => AT, opts: { from: nest },
  });
  spawnCrowd(world, 30, { flyer: 1 }, () => AT);
  const first = launch({ leaper: 12, beetle: 5 });
  for (let frame = 0; frame < 12; frame++) {
    fell(world, 1);
    step(world, 1);
  }
  assert.ok(first.sent > 0 && first.sent < 12);
  assert.equal(first.sent + count(world, 'flyer'), 12);
  launch({ beetle: 3, charger: 2 });
  fell(world, 60);
  step(world, 6);
  assert.deepEqual(['leaper', 'beetle', 'charger', 'flyer'].map(type => count(world, type)), [12, 8, 2, 30]);
  assert.equal(world.musters.length, 0);
});

test('what a nest that has died was to send does not come any more, and nobody comes out after dawn', () => {
  const w = full(), nest = spawnEnemy(w, 'nest', 900, 900);
  spawnCrowd(w, 30, { leaper: 1 }, () => AT, { from: nest });
  spawnCrowd(w, 30, { spitter: 1 }, () => AT);
  nest.dead = true;
  fell(w, 100);
  step(w, 3);
  assert.deepEqual([count(w, 'leaper'), count(w, 'spitter'), w.queue.n], [0, 30, 0]);
  const again = full();
  spawnCrowd(again, 30, { spitter: 1 }, () => AT);
  breakDawn(again);
  assert.equal(again.queue.n, 0);
});
