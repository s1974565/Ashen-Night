import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLIES, BREACH } from '../src/config/index.ts';
import { spawnAlly } from '../src/sim/allies.ts';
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
  for (const b of w.bases) b.canRaid = false;
  w.packs.pool = -1e9;
  Object.assign(w.player, { x: 300, y: 7600 });
  return w;
}

test('a tank shell pierces a row of enemies but stops at a giant or a base', () => {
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
    for (let t = 0; t < 8 && flies(); t += dt) step();
    return there.map((e) => e.maxHp - e.hp >= ALLIES.tank.damage);
  };
  assert.deepEqual(met(row), row.map(() => true));
  for (const stop of ['colossus', 'furnace']) assert.deepEqual(met([[stop, -900], ['mite', -1250]]), [true, false], stop);
});
