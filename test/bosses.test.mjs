// The last night (sim/director/bosses.ts, giant.js): several bosses at once, which of them the game follows, and when the night is won.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { blowShell, damageEnemy, spawnBullet } from '../src/sim/combat.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { BOSS_FOE, GIANT } from '../src/config/index.ts';
import { bosses, foeOf, foes } from '../src/sim/director.ts';
import { bringBosses } from '../src/sim/director/bosses.ts';
import { createTide } from '../src/sim/tide.ts';
import { watch } from './lib/battle.mjs';

/** The last night with nothing but the bosses of the given events, and a player nothing can hurt. */
function lastNight(events, giant) {
  const w = createWorld(7, { seed: 3, difficulty: 'story', giant });
  w.mission.events = events;
  w.mission.phases = [{ t: 0, rate: 0, mix: { mite: 1 } }];
  w.finale.over = true; // its own stages are not what this is about
  w.tide = null; // nor the horizon: they are to stand on the field at once
  w.sentries.length = w.allies.length = 0; // nor what the village has dug in
  return w;
}
const kill = (w, e) => { damageEnemy(w, e, 1e9, 0, 0); watch(w, 0.1); };
const safe = (w) => { w.player.hp = w.player.maxHp; };

test('as one of several bosses falls the game goes on to follow the next one, and that they have fallen ends nothing', () => {
  const w = lastNight([{ t: 1, spawn: 'colossus', count: 3 }], false);
  watch(w, 2);
  for (let left = 3; left > 0; left--) {
    assert.equal(bosses(w).length, left);
    assert.ok(!w.boss.dead && w.metAt === null);
    kill(w, w.boss);
  }
  assert.equal(w.metAt, null);
});

test('the two giants break out of the plain in the middle of the colossi that walk in with them, and one of their kind is the one to follow; their fall alone does not end the night', () => {
  const w = lastNight([{ t: 1, spawn: 'colossus', count: 1 }], true);
  watch(w, 1.5);
  w.tide = createTide();
  w.giant.t = 2;
  watch(w, 1);
  const massifs = (list) => list.filter((e) => e.type === 'massif');
  const { count, around } = GIANT.when[7], came = [...w.bigEnemies, ...w.rising].filter((e) => e.abroad), [near, far] = massifs(came).map((e) => e.x).sort((a, b) => a - b);
  assert.equal(massifs(came).length, count);
  assert.equal(came.length, count + around);
  assert.ok(came.every((e) => e.walked && e.y < 0 && w.rising.includes(e) === (e.type === 'massif')), 'out there, the colossi on their feet');
  assert.ok(came.some((e) => e.x < near) && came.some((e) => e.x > far), 'colossi to both sides of them');
  for (let s = 0; s < 150 && massifs(bosses(w)).length < count; s++) { watch(w, 1); safe(w); }
  assert.equal(w.boss.type, 'massif');
  for (let left = count; left > 0; left--) { // one after another the one to follow
    assert.equal(w.boss.type, 'massif');
    kill(w, w.boss);
  }
  assert.equal(w.boss.type, 'colossus');
  assert.ok(!w.boss.dead && w.metAt === null);
});

test('a boss held by a pulse before it has come in keeps to its way, whoever stands beside it', () => {
  const w = lastNight([], false);
  w.tide = createTide();
  bringBosses(w, 'colossus', 1, 'van');
  const e = w.bigEnemies.at(-1), { facing } = e, p = w.player;
  Object.assign(p, { x: e.x + Math.cos(facing + 2) * 900, y: e.y + Math.sin(facing + 2) * 900 }); // it would look back at them
  e.stun = 4;
  watch(w, 5);
  assert.ok(e.abroad && Math.abs(e.facing - facing) < 1e-6);
  Object.assign(p, { x: w.arena.w / 2, y: w.arena.h - 600 });
  watch(w, 90, () => !e.abroad);
  assert.ok(bosses(w).includes(e), 'it is on the field');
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

test('a boss still beyond the border has no bar until the player has hit it, and then it has one and counts among those that are left', () => {
  const w = createWorld(4, { seed: 2 }), p = w.player, shoot = (e) => { spawnBullet(w, { x: e.x - 200, y: e.y, vx: 3000, vy: 0, damage: 1, ap: 0, life: 1 }); watch(w, 0.2); };
  w.mission.colossi = null;
  const [{ x, y }] = w.map.passes, [far, farther] = [1200, 2000].map((out) => Object.assign(spawnEnemy(w, 'colossus', x, y - out, { abroad: true }), { facing: Math.PI / 2 }));
  watch(w, 0.1);
  assert.ok(far.abroad && foeOf(w, null) === null && !foes(w).length);
  shoot(far);
  assert.ok(far.abroad, 'still out there');
  assert.deepEqual([foeOf(w, null), foes(w).length, bosses(w).length], [far, 1, 0]);
  const near = spawnEnemy(w, 'colossus', p.x + 900, p.y);
  assert.deepEqual([foeOf(w, far), foes(w).length], [far, 2], 'the one they hit goes before one on the field');
  assert.ok(!foes(w).includes(farther));
  shoot(near);
  watch(w, BOSS_FOE.hold);
  shoot(near);
  assert.equal(foeOf(w, far), near);
  kill(w, far);
  assert.equal(foes(w).length, 1);
});

test('whose health is no number any more falls at the next hit', () => {
  const w = createWorld(1, { seed: 3 }), e = spawnEnemy(w, 'colossus', 1000, 1000);
  damageEnemy(w, e, NaN);
  assert.ok(e.dead);
});
