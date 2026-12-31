// The last night (sim/director/finale.ts) and the fleet that ends it (sim/fleet.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARMADA, GAME, STRIKES } from '../src/config/index.ts';
import { availableStrikes, heldStrikes } from '../src/sim/calls.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { callFleet } from '../src/sim/fleet.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { watch } from './lib/battle.mjs';

test('the fleet beacon locks other strikes until thrown and leaves the pilot a way back', () => {
  const own = ['barrage', 'airstrike'];
  const w = createWorld(7, { seed: 3, giant: false, loadout: own });
  w.call.ready = own[0];
  w.finale.over = true;
  spawnEnemy(w, 'colossus', w.arena.w / 2, 100).hp = 1e9; // while one stands the night goes on
  callFleet(w);
  watch(w, ARMADA.lead + ARMADA.arrive + 0.5);
  assert.ok(w.fleet.firing);

  const { call, player: p } = w;
  const press = (input) => stepWorld(w, { ...emptyInput(), ax: p.x, ay: p.y - 600, ...input }, GAME.fixedDt);
  assert.deepEqual([availableStrikes(w), heldStrikes(w)], [['armada'], [...own, 'armada']]);
  assert.ok(!call.ready && !('barrage' in call.cooldowns), 'what was in hand is put away and has not to wait');
  for (const dir of STRIKES.barrage.code) press({ codes: [dir] });
  assert.ok(!call.ready);
  Object.assign(p, { mode: 'pilot' });
  assert.deepEqual(availableStrikes(w), ['mechdrop', 'armada'], 'nobody is stuck on foot');
  Object.assign(p, { mode: 'mech' });
  for (const dir of STRIKES.armada.code) press({ codes: [dir] });
  assert.equal(call.ready, 'armada');
  press({ throwPressed: true });
  assert.ok(w.fleet.called && w.beacons.some((b) => b.id === 'armada'));
  assert.deepEqual([availableStrikes(w), heldStrikes(w)], [own, own], 'it is thrown once, and the others are open again');
  assert.ok(watch(w, STRIKES.armada.delay + 6, (ev) => ev.type === 'bombard') < STRIKES.armada.delay + 6);
});
