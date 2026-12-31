import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME, OPENING, STRIKES } from '../src/config/index.ts';
import { OPENING_TIME, SHIP_THERE } from '../src/core/flight/opening.ts';
import { startOpening } from '../src/sim/player.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

test('craft leave only a ship that has come back from the drop, and their strike is as much later', () => {
  const dt = GAME.fixedDt, there = SHIP_THERE - OPENING.clamps;
  for (const id of ['strafe', 'wing']) {
    const world = createWorld(1, { seed: 3 }), { player: p } = world, called = [];
    startOpening(world, 0);
    for (let t = 0; world.opening && t < OPENING_TIME + 1; t += dt) stepWorld(world, emptyInput(), dt);
    assert.ok(!world.opening);
    for (let i = 0; i < 2; i++) { // right after the landing, and once the ship is there
      world.events.drain();
      world.call.ready = id;
      stepWorld(world, { ...emptyInput(), throwPressed: true, tx: p.x + 400, ty: p.y }, dt);
      const thrown = world.time, { flight } = world.events.drain().find((ev) => ev.type === 'throw');
      let beacon = null;
      for (let t = 0; !beacon && t < flight + 1; t += dt) {
        stepWorld(world, emptyInput(), dt);
        beacon = world.events.drain().find((ev) => ev.type === 'beacon');
      }
      assert.ok(beacon, id);
      called.push({ ...beacon, leaves: thrown + flight + beacon.delay - (id === 'strafe' ? flight + STRIKES[id].delay : 0) });
      if (i === 0) {
        for (let t = world.time; t < there + 1; t += dt) stepWorld(world, emptyInput(), dt);
      }
    }
    assert.ok(called[0].leaves > there - 0.05, `${id} leaves ${called[0].leaves} s after the clamps let go`);
    assert.ok(Math.abs(called[1].delay - STRIKES[id].delay) < 1e-9, 'no later than usual afterwards');
  }
});
