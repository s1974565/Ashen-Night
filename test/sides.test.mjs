// Side objectives (sim/director/sides.ts): each is done after the same few seconds in its circle, whoever else is in there, and keeps what is done while the player is outside.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SIDES, SIDE_RULES } from '../src/config/index.ts';
import { startSide, updateSides } from '../src/sim/director/sides.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { createWorld } from '../src/sim/world.ts';
import { dt } from './lib/battle.mjs';

/** Steps the job until it ends or `seconds` are over; returns s taken. */
function wait(w, s, seconds) {
  let t = 0;
  while (t < seconds && s.state === 'active') { updateSides(w, dt); t += dt; }
  return t;
}

for (const kind of Object.keys(SIDES)) {
  test(`${kind}: done in ${SIDE_RULES.hold} s in the middle of a crowd; outside of the circle it stands still`, () => {
    const w = createWorld(SIDES[kind].near === 'position' ? 3 : 'skirmish', { seed: 3 }), s = startSide(w, kind), { player: p } = w;
    assert.ok(s);
    for (let i = 0; i < 20; i++) spawnEnemy(w, 'mite', s.x + (i - 10) * 4, s.y);
    p.mode = 'mech';
    Object.assign(p, { x: s.x, y: s.y });
    assert.ok(wait(w, s, SIDE_RULES.hold / 2) && Math.abs(s.progress - 0.5) < 0.01, `${s.progress}`);
    p.x = s.x + s.r + 200;
    wait(w, s, 3);
    assert.ok(!s.holding && Math.abs(s.progress - 0.5) < 0.01, 'it keeps what it has');
    p.x = s.x;
    assert.ok(Math.abs(wait(w, s, 10) - SIDE_RULES.hold / 2) < 0.1);
    assert.equal(s.state, 'done');
  });
}
