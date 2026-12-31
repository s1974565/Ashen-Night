import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME, POSITIONS, STRIKE_RULES, STRIKES, TURRETS } from '../src/config/index.ts';
import { addSentry, callSentry, updateSentries } from '../src/sim/sentries.ts';
import { addStation, updatePickups } from '../src/sim/supply.ts';
import { createWorld } from '../src/sim/world.ts';

function alone() {
  const w = createWorld('defence', { seed: 3 });
  w.enemies.length = w.allies.length = w.sentries.length = 0;
  return w;
}

test('calling a turret at capacity replaces the oldest call and spares other guns', () => {
  const world = alone(), { x, y } = world.player;
  const given = addSentry(world, TURRETS.gun, x, y, { given: true });
  const post = addSentry(world, POSITIONS.guns.light, x, y, { town: true });
  const called = Array.from({ length: STRIKE_RULES.sentry.maxCalled }, () => callSentry(world, TURRETS.gun, x, y));
  called[0].ammo = 0;
  updateSentries(world, GAME.fixedDt);
  assert.ok(called.every(gun => !gun.dead));
  const newest = callSentry(world, TURRETS.gun, x, y);
  updateSentries(world, GAME.fixedDt);
  assert.equal(called[0].end, 'replaced');
  assert.ok(!world.sentries.includes(called[0]));
  for (const gun of [given, post, ...called.slice(1), newest]) assert.ok(world.sentries.includes(gun));
});

test('empty called turrets hold their slots and resume only after a station supplies enough rounds', () => {
  const world = alone(), { x, y } = world.player;
  const gun = callSentry(world, TURRETS.gun, x, y);
  gun.ammo = 0;
  updateSentries(world, GAME.fixedDt);
  assert.ok(world.sentries.includes(gun) && gun.empty && !gun.firing);
  addStation(world, STRIKES.resupply, x, y);
  const wait = STRIKE_RULES.sentry.resumeAmmo / STRIKE_RULES.station.rounds;
  updatePickups(world, wait - GAME.fixedDt);
  updateSentries(world, GAME.fixedDt);
  assert.ok(gun.empty && gun.ammo > 0);
  updatePickups(world, 2 * GAME.fixedDt);
  updateSentries(world, GAME.fixedDt);
  assert.ok(world.sentries.includes(gun) && !gun.empty);
});
