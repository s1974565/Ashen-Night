import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { wearShield } from '../src/sim/shields.ts';
import { killEnemy } from '../src/sim/combat.ts';
import { BREACH, ENEMIES } from '../src/config/index.ts';
import { dt, watch } from './lib/battle.mjs';

test('destroying the external generators exposes the final core but leaves the dome to shoot down', () => {
  const w = createWorld('breach', { seed: 1 });
  const nobody = { rate: 0, formation: 'mites', size: [1, 1], assault: { every: Infinity, budget: 0, formation: 'mites' }, big: { every: Infinity, groups: [['mite', 1]] } };
  w.mission = { ...w.mission, stages: w.mission.stages.map(() => nobody) };
  Object.assign(w.breach, { assaultT: Infinity, bigT: Infinity, colossusT: Infinity, dropT: Infinity });
  const { base, lines } = w.breach;
  for (const { gates } of lines) {
    for (const f of gates[0].furnaces) killEnemy(w, f, 'player');
    watch(w, BREACH.lull + 0.1);
  }
  const { shield, furnaces, core } = base;
  assert.ok(furnaces.length && furnaces.every(f => f.sheltered && Math.hypot(f.x - base.x, f.y - base.y) > shield.r + ENEMIES[f.type].radius));
  for (const f of furnaces) {
    const site = w.shielded.find(s => s.generator === f);
    wearShield(w, site, site.shield.hp, f.x, f.y, 0, 'player');
    assert.ok(!f.sheltered && core.sheltered);
  }
  const before = shield.hp;
  for (const f of furnaces) killEnemy(w, f, 'player');
  watch(w, dt);
  assert.ok(shield.hp < before && !core.screened && core.sheltered);
});
