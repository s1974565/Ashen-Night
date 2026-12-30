// What stays on the field for a while runs out before the player can call it again, by its numbers alone, with every upgrade.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strikeAt } from '../src/core/campaign/arsenal.ts';
import { GAME, STRIKES, UPGRADES } from '../src/config/index.ts';
import { strikeCooldown } from '../src/sim/calls.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const TOP = { upgrades: { uplink: UPGRADES.uplink.costs.length } };

/** Seconds from a throw of `id` until it can be called again, and for how many of them it was at work. */
function throwOnce(id) {
  const w = createWorld(4, { seed: 5, loadout: [id], strikeLevels: { [id]: 3 }, giant: false, ...TOP }), p = w.player;
  w.call.ready = id;
  let end = 0;
  const from = w.time;
  do {
    w.enemies.length = w.bigEnemies.length = 0;
    p.hp = p.maxHp;
    stepWorld(w, { ...emptyInput(), ax: p.x + 250, ay: p.y, throwPressed: w.time === from }, GAME.fixedDt);
    w.events.drain();
    if (w.fields.length || w.pickups.length || w.wings.some((g) => !g.gone)) end = w.time - from;
  } while (strikeCooldown(w, id) > 0);
  return { wait: w.time - from, end };
}

for (const id of Object.keys(STRIKES).filter((id) => STRIKES[id].life)) {
  test(`${id} is over before the next can be called, with all upgrades`, () => {
    const { wait, end } = throwOnce(id);
    assert.ok(end > strikeAt(id, 3).life, 'it was there');
    assert.ok(wait > end + 2, `over after ${end.toFixed(1)} s, back after ${wait.toFixed(1)} s`);
  });
}

test('the escort of a fully upgraded mech is back after about a minute', () => {
  const { wait } = throwOnce('wing');
  assert.ok(wait > 62 && wait < 68, `${wait} s`);
});
