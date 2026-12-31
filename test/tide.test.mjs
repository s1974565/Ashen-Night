import { test } from 'node:test';
import assert from 'node:assert/strict';
import { explode, placeOf, tideAt } from '../src/sim/combat.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { createWorld } from '../src/sim/world.ts';
import { sendTide } from '../src/sim/tide.ts';
import { watch } from './lib/battle.mjs';

test('a blast out there takes those it would have killed as machines, and they count', () => {
  const w = createWorld(7, { seed: 3, giant: false });
  w.finale.over = true;
  w.sentries.length = w.allies.length = 0;
  spawnEnemy(w, 'colossus', 100, 7000).hp = 1e12; // while one stands the night goes on
  const { tide } = w;
  sendTide(w, { n: 2000, over: 0.1, r: 7000, from: -0.2, to: 0.2, mix: { mite: 1 } });
  watch(w, 1);
  const i = tide.alive.indexOf(1), { x, y } = { ...placeOf(tide, i) }, there = tideAt(w, x, y, 300), all = tide.left;
  assert.ok(there > 0);
  explode(w, x, y, 300, 1, {});
  assert.equal(tide.left, all, 'too weak');
  explode(w, x, y, 300, 500, {});
  assert.equal(tideAt(w, x, y, 299), 0);
  assert.equal(all - tide.left, there);
  assert.equal(w.stats.kills, there);
});
