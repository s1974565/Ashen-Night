import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME, STRIKES, TURRETS } from '../src/config/index.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { armorOf } from '../src/sim/combat/armor.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { loadOf, paceOf } from '../src/sim/overcharge.ts';
import { addSentry } from '../src/sim/sentries.ts';
import { addStation, giveStation } from '../src/sim/supply.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

test('stations apply repairs and faster reloading and firing in range without accelerating strike cooldowns', () => {
  for (const add of [(w, p) => addStation(w, STRIKES.resupply, p.x, p.y), (w, p) => giveStation(w, {}, p.x, p.y)]) {
    const w = createWorld('defence', { seed: 3, weapon: 'scatter' }), p = w.player, spent = { rocketCd: 5, rounds: 0, reload: 1 };
    w.enemies.length = w.allies.length = w.sentries.length = 0;
    const tank = spawnAlly(w, 'tank', p.x + 60, p.y, { mode: 'hold' }), gun = addSentry(w, TURRETS.gun, p.x, p.y + 60), far = spawnAlly(w, 'trooper', p.x + 900, p.y, { mode: 'hold' });
    add(w, p);
    stepWorld(w, emptyInput(), GAME.fixedDt);
    Object.assign(p, spent);
    w.call.cooldowns.barrage = 50;
    for (const one of [tank, gun]) one.hp = one.maxHp / 2;
    stepWorld(w, emptyInput(), GAME.fixedDt);
    assert.ok(Math.abs(50 - w.call.cooldowns.barrage - GAME.fixedDt) < 1e-9);
    assert.ok(p.rocketCd < 5 - GAME.fixedDt && p.reload < 1 - GAME.fixedDt);
    for (const one of [p, tank, gun]) assert.ok(loadOf(one) > 1 && paceOf(one) > 1);
    for (const one of [tank, gun]) assert.ok(one.hp > one.maxHp / 2, 'repaired');
    assert.equal(loadOf(far), 1);
    assert.equal(paceOf(far), 1);
  }
});

test('EMP slows and weakens giants, disables turrets and downs flyers only in range', () => {
  const w = createWorld('defence', { seed: 3 }), p = w.player, { radius } = STRIKES.emp;
  w.enemies.length = w.bigEnemies.length = w.allies.length = 0;
  const [colossus, beetle, thorn, flyer] = [['colossus', 300], ['beetle', 200], ['thorn', 260], ['flyer', 150]].map(([type, dx]) => spawnEnemy(w, type, p.x + dx, p.y - 200));
  const outside = spawnEnemy(w, 'beetle', p.x + 200, p.y - 200 + radius + 100);
  w.fields.push({ id: 'emp', def: STRIKES.emp, x: p.x + 200, y: p.y - 200, t: 0 });
  for (let i = 0; i < 2; i++) stepWorld(w, emptyInput(), GAME.fixedDt);
  for (const e of [colossus, beetle]) assert.ok(e.slow < 1 && armorOf(e, 5) < 5, e.type);
  assert.ok(thorn.stun > 0 && flyer.dead);
  assert.ok(outside.slow === 1 && armorOf(outside, 5) === 5);
});
