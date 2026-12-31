import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BREACH } from '../src/config/index.ts';
import { roofPanels } from '../src/core/world/roof.ts';
import { launchStrike } from '../src/sim/calls.ts';
import { killEnemy } from '../src/sim/combat.ts';
import { underRoof } from '../src/sim/roof.ts';
import { judge } from '../src/sim/ward.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const over = (i) => { const { from, to, x0, x1 } = roofPanels[i]; return [(Math.max(0, x0) + Math.min(BREACH.arena[0], x1)) / 2, (from + Math.max(0, to)) / 2]; };

/** Opens a gate and gives back the panels that fell with it. */
function open(w, line, gate) {
  const fell = [];
  for (const f of w.breach.lines[line].gates[gate].furnaces) killEnemy(w, f, 'player');
  for (let i = 0; i < (BREACH.roof.fall.cracks + 0.5) * 60; i++) {
    stepWorld(w, emptyInput(), 1 / 60);
    for (const ev of w.events.drain()) if (ev.type === 'roofFall') fell.push(ev.panel);
  }
  return fell;
}

test('opening one gate permits strikes only under its fallen panel', () => {
  const w = createWorld('breach', { seed: 7 });
  assert.deepEqual(open(w, 0, 0), [0]);
  const [west, middle] = [over(0), over(1)];
  assert.ok(!underRoof(w, ...west) && underRoof(w, ...middle) && underRoof(w, ...over(2)));
  assert.equal(w.breach.index, 1, 'one gate is enough to go on');
  assert.equal(judge(w, 'barrage', { x: middle[0], y: middle[1] }, 0, -1).why, 'roof');
  assert.ok(!judge(w, 'barrage', { x: west[0], y: west[1] }, 0, -1).barred, 'the sky is open there');
});

test('nothing is set down through the roof: supplies are refused under it, a mech comes down beside it', () => {
  const w = createWorld('breach', { seed: 7 }), [x, y] = over(1), pods = [];
  open(w, 0, 0);
  for (const id of ['sentry', 'resupply', 'squad']) assert.equal(judge(w, id, { x, y }, 0, -1).why, 'roof', id);
  assert.ok(!judge(w, 'mechdrop', { x, y }, 0, -1).barred);
  launchStrike(w, 'mechdrop', x, y, 0, -1);
  for (let i = 0; i < 900 && !pods.length; i++) {
    stepWorld(w, emptyInput(), 1 / 60);
    for (const ev of w.events.drain()) if (ev.type === 'pod' && ev.id === 'mechdrop') pods.push(ev);
  }
  assert.ok(pods.length && !underRoof(w, pods[0].x, pods[0].y) && pods[0].y > w.frontier, JSON.stringify(pods[0]));
});
