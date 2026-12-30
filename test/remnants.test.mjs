// What the HUD shows of the machines that are left after dawn (ui/hud/remnants.ts, targets.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { createTargets } from '../src/ui/hud/targets.ts';
import { DAWN_UI } from '../src/config/presentation/ui.ts';

const marks = (targets) => { targets.update(); return targets.list.filter((t) => t.kind === 'straggler'); };

test('after dawn everything that is left is marked: many as a few groups with their number, the last ones one by one', () => {
  const w = createWorld(3, { seed: 3 }), targets = createTargets(w), { x, y } = w.player;
  w.enemies.length = 0;
  const crowd = (n, dx, dy) => { for (let i = 0; i < n; i++) spawnEnemy(w, 'mite', x + dx + (i % 10) * 20, y + dy + Math.floor(i / 10) * 20); };
  crowd(300, 1500, 0);
  crowd(80, -1500, 0);
  crowd(20, 0, -1800);
  assert.equal(marks(targets).length, 0);
  w.dawn = { t: 0, left: 400, quiet: 0 };
  let list = marks(targets);
  assert.equal(list.length, 3);
  assert.deepEqual(list.map((t) => Number(t.label.match(/\d+/)[0])).sort((a, b) => a - b), [20, 80, 300]);
  assert.equal(list.filter((t) => t.edge).length, 1);
  assert.ok(list.every((t) => t.far && t.blip && t.marker));

  for (let i = 0; i < 24; i++) crowd(1, Math.cos(i) * 400 * (i + 2), Math.sin(i) * 400 * (i + 2));
  w.time += DAWN_UI.every;
  list = marks(targets);
  assert.ok(list.length <= DAWN_UI.groups);
  assert.equal(list.reduce((n, t) => n + Number(t.label.match(/\d+/)[0]), 0), w.enemies.length);

  w.enemies.length = 5;
  w.dawn.left = 5;
  assert.equal(marks(targets).length, 5);
});
