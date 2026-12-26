// The last night (sim/director/bosses.js, giant.js): several bosses at once, which of them the game follows, and when the night is won.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.js';
import { damageEnemy } from '../src/sim/combat.js';
import { bosses } from '../src/sim/director.js';
import { watch } from './lib/battle.mjs';

/** The last night with nothing but the bosses of the given events, and a player nothing can hurt. */
function lastNight(events, giant) {
  const w = createWorld(7, { seed: 3, difficulty: 'story', giant });
  w.mission.events = events;
  w.mission.phases = [{ t: 0, rate: 0, mix: { mite: 1 } }];
  w.mission.horde = null;
  return w;
}
const kill = (w, e) => { damageEnemy(w, e, 1e9, 0, 0); watch(w, 0.1); };
const safe = (w) => { w.player.hp = w.player.maxHp; };

test('the night is won when the last of several bosses has fallen, and the boss bar goes on to the next one', () => {
  const w = lastNight([{ t: 1, spawn: 'colossus', count: 3 }], false);
  watch(w, 2);
  for (let left = 3; left > 0; left--) {
    assert.equal(bosses(w).length, left);
    assert.ok(!w.boss.dead && w.metAt === null);
    kill(w, w.boss);
  }
  assert.notEqual(w.metAt, null);
});

test('the giant walks in with its escort and is the one to follow; its fall alone does not end the night', () => {
  const w = lastNight([{ t: 1, spawn: 'colossus', count: 1 }], true);
  w.giant.t = 2;
  for (let s = 0; s < 120 && w.giant.state !== 'here'; s++) { watch(w, 1); safe(w); }
  assert.equal(w.boss.type, 'massif');
  assert.ok(bosses(w).filter((e) => e.type === 'colossus').length >= 2);
  kill(w, w.boss);
  assert.equal(w.boss.type, 'colossus');
  assert.ok(!w.boss.dead && w.metAt === null);
});

test('a wave with `left` waits until enough of the bosses before it have fallen, and the night is not won meanwhile', () => {
  const w = lastNight([{ t: 1, spawn: 'colossus', count: 2 }, { t: 2, spawn: 'colossus', count: 3, left: 0 }], false);
  watch(w, 4);
  kill(w, w.boss);
  assert.equal(bosses(w).length, 1);
  kill(w, w.boss);
  assert.equal(bosses(w).length, 3);
  assert.equal(w.metAt, null);
});
