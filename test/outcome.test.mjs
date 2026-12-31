// A night lost with what was to be held (sim/outcome.ts): the battle goes on for as long as the radio speaks, and nothing in that time changes what the night came to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME } from '../src/config/index.ts';
import { hurtPlayer } from '../src/sim/combat.ts';
import { missionResult } from '../src/sim/director.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

function battle(night) {
  const w = createWorld(night, { seed: 3 });
  w.opening = null;
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += GAME.fixedDt) {
      stepWorld(w, emptyInput(), GAME.fixedDt);
      w.events.drain();
    }
  };
  run(1);
  return { w, run };
}

test('a fatal hit after losing the refuge cannot replace the mission result', () => {
  const { w, run } = battle(1);
  w.structures[0].hp = 0;
  run(0.1);
  const { time } = w;
  run(0.1);
  assert.ok(w.time > time, 'the battle goes on');
  w.player.iframes = 0;
  assert.equal(hurtPlayer(w, 1e6), 0);
  const { won, lost, ownFault } = missionResult(w);
  assert.deepEqual([w.status, won, lost, ownFault], ['lost', false, 'refuge', null]);
});

test('with the pilot the battle stands still at once', () => {
  const { w, run } = battle(4);
  Object.assign(w.player, { mode: 'pilot', iframes: 0 });
  w.reinforce = 0;
  hurtPlayer(w, 1e6, { own: true });
  assert.deepEqual([w.status, w.lost, w.ending], ['lost', 'pilot', 0]);
  const { time } = w;
  run(1);
  assert.equal(w.time, time);
});
