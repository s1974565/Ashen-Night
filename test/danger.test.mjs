// What our machines get out of the way of (sim/squad/danger.js), and what some of them take no notice of.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLY_AI } from '../src/config/index.js';
import { spawnAlly } from '../src/sim/allies.js';
import { addHazard } from '../src/sim/hazards.js';
import { collectDanger, pushOn } from '../src/sim/squad/danger.js';
import { createWorld } from '../src/sim/world.js';

const OUT = [0, 0];
/** Of 40 troopers in each of 25 circles that `what` tells: who heeds it, a list for every circle. */
function heeding(mission, what) {
  const w = createWorld(mission, { seed: 3 }), { x, y } = w.player;
  w.allies.length = w.hazards.length = 0;
  const crew = Array.from({ length: 40 }, () => Object.assign(spawnAlly(w, 'trooper', x, y, { mode: 'hold', crew: true }), { x, y }));
  return Array.from({ length: 25 }, () => {
    w.hazards = [];
    addHazard(w, { kind: 'circle', x: x + 20, y, r: 120, t: 2, damage: 10, ...what });
    const look = () => { collectDanger(w); return crew.map((a) => pushOn(a, a.x, a.y, OUT)); }, first = look();
    assert.deepEqual(look(), first, 'they keep to it');
    return first;
  });
}
const share = (told) => told.flat().filter((h) => !h).length / told.flat().length;

test('each of our machines takes no notice of a share of the lesser attacks, each of others; of what falls and of a giant’s blows all take notice', () => {
  const shells = heeding('breach', { source: 'mortar', by: 'mortar' });
  assert.ok(Math.abs(share(shells) - ALLY_AI.flee.bold) < 0.05, `${share(shells)}`);
  assert.ok(shells.every((one) => one.some(Boolean) && !one.every(Boolean)), 'never all of them, nor none');
  assert.deepEqual(heeding('breach', { source: 'mortar', by: 'mortar' }), shells, 'the same night goes the same way');
  for (const what of [{ source: 'topple' }, { source: 'slam', owner: { type: 'colossus' } }, { source: 'barrage', by: 'colossus' }]) assert.equal(share(heeding('breach', what)), 0, what.source);
  assert.ok(Math.abs(share(heeding(4, { source: 'mortar', by: 'mortar' })) - ALLY_AI.flee.bold) < 0.05, 'on every night');
});
