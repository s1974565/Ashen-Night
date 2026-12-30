// What the tank's cannon takes first (sim/squad/perceive.ts), and how firmly the tank stands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLIES, BREACH, ENEMIES } from '../src/config/index.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { damageAlly } from '../src/sim/combat/damage.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { shotBlocked } from '../src/sim/terrain.ts';
import { createWorld } from '../src/sim/world.ts';
import { dt, watch } from './lib/battle.mjs';

const { start: { x, y } } = BREACH;

/** The ground before the first wall with nobody about. */
function field() {
  const w = createWorld('breach', { seed: 1 });
  w.enemies.length = w.allies.length = w.sentries.length = 0;
  Object.assign(w.breach, { tankT: 0, dropT: Infinity, assaultT: Infinity, bigT: Infinity, colossusT: Infinity });
  for (const b of w.bases) b.raidT = Infinity;
  w.packs.pool = -1e9;
  Object.assign(w.player, { x: 300, y: 7600 });
  return w;
}

/** A tank there and these [type, dx, dy], who do not move; what it aims at after a while. */
function aimedAt(...others) {
  const w = field(), tank = spawnAlly(w, 'tank', x, y - 200, { mode: 'hold' }), there = others.map(([type, dx, dy]) => Object.assign(spawnEnemy(w, type, tank.x + dx, tank.y + dy), { stun: Infinity, hp: 1e9, maxHp: 1e9 }));
  watch(w, 1.5);
  return others[there.indexOf(tank.ai.target)]?.[0];
}

test('the tank goes for a giant first, then for the nearest of what is large, then for the small ones; what is large and right beside it comes before all', () => {
  const { beside } = ALLIES.tank, giant = ['colossus', 0, -1100], charger = ['charger', 100, -500], brood = ['brood', -200, -700], mite = ['mite', 60, -200];
  assert.equal(aimedAt(mite, charger, brood, giant), 'colossus');
  assert.equal(aimedAt(mite, brood, charger), 'charger');
  assert.equal(aimedAt(mite), 'mite');
  assert.equal(aimedAt(giant, ['charger', beside * 0.4, beside * 0.4]), 'charger', 'it is rammed');
  assert.equal(aimedAt(giant, ['mite', 50, 0], ['charger', beside * 2.5, 0]), 'colossus');
});

test('its shell goes through a whole row, those it only wounds too, and stops at a giant or a piece of a base', () => {
  const row = [['mite', -400], ['charger', -470], ['brood', -560], ['mite', -640], ['mite', -720]];
  /** Who of these lost as much as one shell takes. */
  const met = (these) => {
    const w = field(), isOpen = (lane) => Array.from({ length: 75 }, (_, i) => y - 200 - i * 10).every((at) => !shotBlocked(w.map, lane, at, ALLIES.tank.skims));
    const tank = spawnAlly(w, 'tank', [0, 150, -150, 300, -300, 450, -450, 600, -600].map((off) => x + off).find(isOpen), y - 200, { mode: 'hold' });
    const there = these.map(([type, dy]) => Object.assign(spawnEnemy(w, type, tank.x, tank.y + dy), { stun: Infinity, hp: 1e6, maxHp: 1e6 }));
    const flies = () => w.bullets.some((b) => b.gun === 'cannon'), step = () => {
      watch(w, dt / 2);
      there.forEach((e, i) => Object.assign(e, { x: tank.x, y: tank.y + these[i][1] })); // whatever its machine guns do to them
    };
    for (let t = 0; t < 8 && !flies(); t += dt) step();
    while (flies()) step();
    return there.map((e) => e.maxHp - e.hp >= ALLIES.tank.damage);
  };
  assert.deepEqual(met(row), row.map(() => true));
  for (const stop of ['colossus', 'furnace']) assert.deepEqual(met([[stop, -900], ['mite', -1250]]), [true, false], stop);
});

test('a mine hurts the tank but does not throw it off its way', () => {
  const w = createWorld('breach', { seed: 1 }), at = (type) => spawnAlly(w, type, x, y - 200, { mode: 'hold' }), { knock, damage } = ENEMIES.mine.blast;
  const [tank, trooper] = ['tank', 'trooper'].map(at);
  for (const a of [tank, trooper]) damageAlly(w, a, damage, { kx: knock });
  assert.ok(tank.hp < tank.maxHp && tank.vx < ALLIES.tank.speed, `${tank.vx}`);
  assert.equal(trooper.vx, knock);
});

test('its shell meets a colossus far down the slope, though it grazes the brow of the terrace on its way', () => {
  for (const far of [2200, 3200]) {
    const w = createWorld(7, { seed: 3 });
    w.finale.t = -1e9; // nobody else comes
    w.enemies.length = w.bigEnemies.length = w.allies.length = w.sentries.length = w.tide.sends.length = 0;
    const tank = spawnAlly(w, 'tank', 2700, 5300, { mode: 'hold', returned: true }), e = Object.assign(spawnEnemy(w, 'colossus', 2700 + far / 8, 5300 - far), { hp: 1e6, maxHp: 1e6 }), still = [tank, e].map((o) => [o, o.x, o.y]);
    for (let t = 0; t < 8; t += dt) {
      watch(w, dt / 2);
      for (const [o, ox, oy] of still) Object.assign(o, { x: ox, y: oy });
    }
    assert.ok(e.maxHp - e.hp > ALLIES.tank.damage * 0.9, `${far} away: ${e.maxHp - e.hp}`);
  }
});
