import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLIES, ENEMIES } from '../src/config/index.ts';
import { spawnBullet } from '../src/sim/combat.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { openField, watch } from './lib/battle.mjs';

test('a tank shell pierces a row of enemies but stops at a giant or a base', () => {
  const gun = ALLIES.tank;
  const met = (row) => {
    const { world: w, center: [x, y] } = openField([60, 60]);
    const targets = row.map(([type, dy]) => Object.assign(spawnEnemy(w, type, x, y + dy), { stun: Infinity, hp: 1e6, maxHp: 1e6 }));
    const first = ENEMIES[targets[0].type], z = first.strides ? first.height / 2 : gun.skims;
    spawnBullet(w, { ...gun, owner: 'ally', gun: 'cannon', x, y, z, vx: 0, vy: -gun.bulletSpeed, radius: gun.wide, life: 1 });
    watch(w, 1);
    return targets.map(e => e.maxHp - e.hp >= gun.damage);
  };
  const row = [['mite', -400], ['charger', -470], ['brood', -560], ['mite', -640], ['mite', -720]];
  assert.deepEqual(met(row), row.map(() => true));
  for (const stop of ['colossus', 'furnace']) assert.deepEqual(met([[stop, -900], ['mite', -1250]]), [true, false], stop);
});
