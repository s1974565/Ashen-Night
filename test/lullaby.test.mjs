import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FINALE } from '../src/config/index.ts';
import { createWorld } from '../src/sim/world.ts';
import { watch } from './lib/battle.mjs';

test('Echo’s song cannot stall the fleet call when reserves run out', () => {
  const mods = { echo: true };
  const w = createWorld(7, { seed: 3, mods, giant: false });
  const index = FINALE.stages.findIndex((stage) => stage.id === 'flood');
  Object.assign(w.finale, { index, stage: { ...FINALE.stages[index], events: [] }, events: [], sent: FINALE.press.walk.map(() => 1e9), t: 0 });
  Object.assign(w, { lifeline: true, reinforce: 0 });

  const heard = [];
  watch(w, 180, (ev) => {
    if (ev.type === 'lullaby' || ev.type === 'fleetCall') heard.push(ev.type);
    return ev.type === 'fleetCall';
  });
  assert.deepEqual(heard, ['lullaby', 'fleetCall']);
});
