// Who sets off and finds no room on the field waits for it and is not lost (sim/crowd.ts). node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_AI, GAME } from '../src/config/index.ts';
import { callOff, crowding, muster, spawnCrowd, updateMusters } from '../src/sim/crowd.ts';
import { fieldRoom, spawnEnemy } from '../src/sim/enemies.ts';
import { sendTide, updateTide } from '../src/sim/tide.ts';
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

test('who finds no room comes as soon as others have fallen, the heavy ones first, and where it was meant to', () => {
  const w = full();
  spawnCrowd(w, 200, { mite: 1 }, () => AT);
  spawnCrowd(w, 5, { charger: 1 }, () => AT);
  muster(w, { n: 100, over: 0.5, mix: { mite: 1 }, place: () => AT });
  step(w, 40);
  assert.equal(w.queue.n, 305, 'all of them, those of the muster too');
  assert.ok(w.enemies.length <= ROOM);
  fell(w, 10);
  step(w, 2);
  const heavy = w.enemies.filter((e) => e.type === 'charger');
  assert.ok(heavy.length === 5 && heavy.every((e) => e.x === AT[0] && e.y === AT[1]), 'the chargers before the mites');
  assert.equal(w.queue.n, 295);
  for (let i = 0; i < 20 && w.queue.n; i++) { fell(w, 60); step(w, 3); }
  assert.equal(w.queue.n, 0);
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
  spawnCrowd(w, ROOM, { mite: 1 }, () => AT);
  callOff(w);
  assert.equal(w.queue.n, 0);
});

test('with more or fewer of them set to come, as many more or fewer stand at once, and the same share of them pays the same', () => {
  const paid = [0.5, 1, 1.5].map((swarm) => {
    const w = createWorld(7, { seed: 5, loadout: [], swarm });
    w.enemies.length = 0;
    assert.equal(fieldRoom(w), Math.round(ROOM * swarm));
    const n = 400 * crowding(w);
    muster(w, { n, over: 1, mix: { mite: 1 }, place: () => AT });
    w.swarm = 1; // it counts for those who set off from now on
    step(w, 80);
    assert.equal(w.enemies.length, n);
    const rooted = [spawnEnemy(w, 'nest', 900, 900), spawnEnemy(w, 'colossus', 900, 1500)];
    assert.deepEqual(rooted.map((e) => e.worth), [1, 1], 'what stands still and bosses are as many as ever');
    w.swarm = swarm;
    sendTide(w, { n: 4000 * crowding(w), over: 1, mix: { mite: 1 }, from: 0, to: 3 });
    for (let t = 0; t < 2; t += GAME.fixedDt) updateTide(w, GAME.fixedDt);
    let far = 0;
    for (let i = 0; i < w.tide.alive.length; i++) if (w.tide.alive[i]) far += w.tide.worth[i];
    return [w.enemies.reduce((sum, e) => sum + (e.type === 'mite' ? e.worth : 0), 0), far];
  });
  for (const k of [0, 1]) for (const sum of paid) assert.ok(Math.abs(sum[k] / paid[1][k] - 1) < (k ? 0.12 : 0.02), JSON.stringify(paid));
});
