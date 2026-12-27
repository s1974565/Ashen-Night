// The last night (sim/director/bosses.js, giant.js): several bosses at once, which of them the game follows, and when the night is won.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.js';
import { blowShell, damageEnemy, spawnBullet } from '../src/sim/combat.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { BOSS_FOE } from '../src/config/index.js';
import { bosses, foeOf } from '../src/sim/director.js';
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

test('the night is won when the last of several bosses has fallen, and the game goes on to follow the next one', () => {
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

test('the boss bar shows the one the player fights: the nearest at first, then whichever was hit last', () => {
  const w = lastNight([], false), p = w.player;
  const giant = spawnEnemy(w, 'massif', p.x + 1500, p.y), other = spawnEnemy(w, 'colossus', p.x - 900, p.y);
  let shown = null;
  const see = () => (shown = foeOf(w, shown));
  const strike = (...on) => on.forEach((e) => blowShell(w, e, 1, 0, 0, 0, 0, undefined)); // too weak for either: it counts all the same
  const shoot = (e) => { spawnBullet(w, { x: e.x - 200, y: e.y, vx: 3000, vy: 0, damage: 1, ap: 0, life: 1 }); watch(w, 0.2); };
  watch(w, 0.1);
  assert.equal(w.boss, giant); // music and camera
  assert.equal(see(), other);
  shoot(giant);
  assert.equal(see(), giant, 'a round that glances off is a hit');
  shoot(other);
  watch(w, BOSS_FOE.hold);
  shoot(other);
  assert.equal(see(), other);
  strike(giant);
  assert.equal(see(), other, 'own weapons go before a strike');
  watch(w, BOSS_FOE.strike + BOSS_FOE.hold);
  strike(giant);
  assert.equal(see(), giant);
  for (let i = 0; i < 10; i++) { // a strike on both
    strike(giant, other);
    assert.equal(see(), giant);
    watch(w, 0.1);
  }
  kill(w, giant);
  assert.equal(see(), other);
  kill(w, other);
  assert.equal(see(), null);
});
