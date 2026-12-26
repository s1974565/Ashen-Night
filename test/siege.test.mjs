// The breakthrough (sim/director/breach.js): open ways to all that has to be broken, how the field moves on with every wall, and gates that
// outlast a bombardment.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.js';
import { launchStrike } from '../src/sim/calls.js';
import { killEnemy } from '../src/sim/combat.js';
import { fieldBases } from '../src/sim/director.js';
import { reachable } from '../src/sim/terrain.js';
import { BREACH, MISSIONS } from '../src/config/index.js';
import { NAV } from '../src/config/maps.js';
import { watch } from './lib/battle.mjs';

/** A siege nobody comes to, except for what stands guard. */
function quiet(opts) {
  const w = createWorld('breach', { seed: 1, ...opts });
  const nobody = { rate: 0, mix: { mite: 1 }, size: [1, 1], assault: { every: Infinity, count: 0 }, big: { every: Infinity, groups: [['mite', 1]] }, bosses: 0 };
  w.mission = { ...w.mission, stages: w.mission.stages.map(() => nobody) };
  Object.assign(w.breach, { assaultT: Infinity, bigT: Infinity });
  return w;
}

test('every gate and base of the siege can be walked to', () => {
  for (const seed of [1, 2, 3]) {
    const { map, breach, bases } = createWorld('breach', { seed }), { mark, cols } = reachable(map);
    for (const { x, y, r = 0, name } of [...breach.lines.flatMap((l) => l.gates), ...bases]) {
      const near = [0, 1, 2, 3].some((k) => mark[Math.floor((y + Math.sin(k * Math.PI / 2) * r) / NAV.cell) * cols + Math.floor((x + Math.cos(k * Math.PI / 2) * r) / NAV.cell)]);
      assert.ok(near, `seed ${seed}: ${name}`);
    }
  }
});

test('with each wall the next bases wake up, allies drop farther in, and the giant comes after the second', () => {
  const w = quiet();
  assert.equal(MISSIONS.breach.stages.length, BREACH.lines.length + 1);
  for (const [i, line] of w.breach.lines.entries()) {
    assert.deepEqual(fieldBases(w), line.bases);
    assert.ok(line.bases.every((b) => b.raidT < Infinity) && w.breach.base.raidT === Infinity, `wall ${i + 1}: only its own bases send raids`);
    assert.equal(w.giant.t < Infinity, i === 2, `wall ${i + 1}: the giant`);
    for (const f of line.gates[0].furnaces) killEnemy(w, f, 'player');
    w.breach.dropT = 1;
    let drop = null;
    watch(w, 3, (ev) => { if (ev.type === 'allyDrop') drop = ev; return !!drop; });
    assert.equal(w.breach.index, i + 1);
    assert.deepEqual([drop.x, drop.y], [line.gates[0].x, line.y + BREACH.rally]);
    watch(w, BREACH.lull + 1);
  }
  assert.deepEqual(fieldBases(w), [w.breach.base]);
  assert.ok(w.breach.base.raidT < Infinity);
});

test('one fully upgraded airstrike or barrage leaves more than half of a gate', () => {
  for (const id of ['airstrike', 'barrage']) {
    const w = quiet({ loadout: [id], strikeLevels: { [id]: 3 } }), [gate] = w.breach.lines[0].gates, [a, b] = gate.furnaces;
    w.allies.length = 0;
    w.breach.dropT = Infinity;
    launchStrike(w, id, (a.x + b.x) / 2, a.y, 1, 0);
    watch(w, 15);
    assert.ok(gate.hp < gate.maxHp && gate.hp > gate.maxHp * 0.5, `${id}: ${Math.round(gate.hp)} of ${gate.maxHp}`);
  }
});
