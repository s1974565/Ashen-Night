// The carriers that fetch the machines that are left once a night is won (src/sim/director/ferry.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from '../src/config/index.ts';
import { missionResult } from '../src/sim/director.ts';
import { breakDawn } from '../src/sim/director/dawn.ts';
import { fellEnemy } from '../src/sim/combat.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const DT = 1 / 30;
const step = (world) => { stepWorld(world, emptyInput(), DT); world.events.drain(); };

function won(id, crew) {
  const world = createWorld(id, { seed: 5 }), { player: p, rng } = world, spread = 400;
  world.allies.length = 0;
  p.hp = p.maxHp = 1e9;
  for (const [type, n] of crew) for (let i = 0; i < n; i++) spawnAlly(world, type, p.x + rng.range(-spread, spread), p.y + rng.range(-spread, spread), { mode: 'hold', crew: true });
  world.time = Math.max(world.time, MISSIONS[id].duration || 60);
  world.metAt ??= world.time;
  breakDawn(world);
  for (const e of [...world.enemies]) fellEnemy(world, e, 'dawn');
  for (let i = 0; i < 600 && !world.after; i++) step(world);
  return world;
}

/** Run until everyone has been fetched. */
function fetchAll(world, each = () => {}) {
  const until = world.time + 200, busy = () => !world.ferry || world.allies.length || world.ferry.queue.length || world.ferry.out.length;
  while (busy() && world.time < until && world.status === 'running') {
    step(world);
    each(world);
  }
  assert.equal(world.allies.length, 0, 'nobody is left behind');
}

test('who came back from the breakthrough is the same before and after they are fetched', () => {
  const world = won(6, [['trooper', 5], ['walker', 1], ['tank', 1]]), before = missionResult(world).machinesLeft;
  assert.deepEqual(before, { tank: 1, walker: 1, launcher: 0, trooper: 5 });
  fetchAll(world);
  assert.deepEqual(missionResult(world).machinesLeft, before);
});

test('whoever cannot get there holds nobody up: a grip fetches it where it stands', () => {
  const world = won(2, [['trooper', 6]]), [stuck] = world.allies, { x, y } = stuck;
  let hold = null, left = 0;
  fetchAll(world, () => {
    if (world.allies.includes(stuck)) Object.assign(stuck, { x, y, vx: 0, vy: 0 });
    hold ??= world.carriers.find((c) => c.job === 'hold');
    if (hold && !hold.holds) left ||= world.time;
  });
  assert.ok(left > 0 && stuck.ai.stray);
});
