import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STRIKES } from '../src/config/index.ts';
import { explode } from '../src/sim/combat.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { createWorld } from '../src/sim/world.ts';

test('railgun damage distinguishes direct hits, splash and misses for both sides', () => {
  const w = createWorld('defence', { seed: 3 }), p = w.player, { damage, radius, ap, apBlast, blast, fall } = STRIKES.railgun;
  const lost = (off) => {
    Object.assign(p, { x: 1800, y: 5000, hp: 1e5, maxHp: 1e5, iframes: 0, flinch: 0 });
    const e = Object.assign(spawnEnemy(w, 'leaper', 1800, 5000), { hp: 1e5, maxHp: 1e5, emerge: 0 }), a = Object.assign(spawnAlly(w, 'tank', 1800, 5000, { mode: 'hold' }), { x: 1800, y: 5000, hp: 1e5, maxHp: 1e5 });
    w.enemies = [e];
    e.facing = Math.PI; // the rail blast reaches its back
    w.grid.insert(e);
    explode(w, 1800 + off, 5000, radius, damage, { ap, apBlast, blast, fall, own: true });
    e.dead = a.dead = true;
    return [e, a, p].map((one) => Math.round(1e5 - one.hp));
  };
  const direct = lost(0), nearby = lost(80);
  assert.ok(nearby.every((amount, i) => amount > 0 && amount < direct[i]));
  assert.deepEqual(lost(400), [0, 0, 0]);
});
