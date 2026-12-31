import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { spawnEnemy, updateEnemies } from '../src/sim/enemies.ts';
import { ENEMIES, GAME } from '../src/config/index.ts';

test('small machines are pushed out of a big body kept outside the grid', () => {
  const w = createWorld(1, { seed: 5 });
  const nest = spawnEnemy(w, 'nest', 600, 600);
  const mite = spawnEnemy(w, 'mite', 600 + ENEMIES.nest.radius * 0.7, 600);
  updateEnemies(w, GAME.fixedDt);
  updateEnemies(w, GAME.fixedDt);
  assert.ok(Math.hypot(mite.x - nest.x, mite.y - nest.y) > ENEMIES.nest.radius * 0.7 + 1);
});

test('under a giant only those find room who are low enough, and the giants themselves keep apart', () => {
  const w = createWorld(1, { seed: 5 }), apart = (type, under) => {
    w.enemies.length = 0;
    const giant = Object.assign(spawnEnemy(w, under, 1200, 1200), { stun: Infinity }), e = Object.assign(spawnEnemy(w, type, 1240, 1200), { stun: Infinity });
    for (let i = 0; i < 60; i++) updateEnemies(w, GAME.fixedDt);
    return Math.hypot(e.x - giant.x, e.y - giant.y);
  };
  for (const type of ['mite', 'charger', 'brood']) assert.ok(apart(type, 'colossus') < 60, type);
  assert.ok(apart('reaver', 'massif') < 60);
  assert.ok(apart('reaver', 'colossus') > ENEMIES.colossus.radius);
  assert.ok(apart('colossus', 'massif') > ENEMIES.massif.radius);
});
