// The player's setting of the numbers (SETTINGS.swarm) on both sides: squads, crews, tanks and colossi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLY_AI, BREACH, FINALE, MISSIONS, MISSION_ALLIES, SETTINGS } from '../src/config/index.ts';
import { nextShare, scaled, scaledForce, taken } from '../src/core/battle/heads.ts';
import { describeMods } from '../src/story/consequences.ts';
import { calledForce, squadsFull, strengthOf } from '../src/sim/squad/room.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { missionResult } from '../src/sim/director.ts';
import { createWorld } from '../src/sim/world.ts';
import { watch } from './lib/battle.mjs';

const LOW = SETTINGS.swarm.min, HIGH = SETTINGS.swarm.max;
const kinds = (list) => list.reduce((n, a) => ({ ...n, [a.type]: (n[a.type] ?? 0) + 1 }), {});

test('a number at the usual setting stays as it is, and nobody is left out altogether', () => {
  for (let n = 0; n < 40; n++) assert.equal(scaled(n, 1), n);
  assert.deepEqual([scaled(0, HIGH), scaled(1, LOW), scaled(16, LOW), scaled(16, HIGH)], [0, 1, 8, 24]);
  assert.deepEqual(scaledForce({ trooper: 16, launcher: 4, walker: 2 }, LOW), { trooper: 8, launcher: 2, walker: 1 });
  assert.equal(scaled(Infinity, LOW), Infinity);
});

test('those that come a few at a time are as many in all as they should be', () => {
  for (const by of [LOW, 0.8, 1, 1.2, HIGH]) {
    const shares = Array.from({ length: 8 }, (_, k) => nextShare(k, 1, by));
    assert.equal(shares.reduce((a, b) => a + b, 0), scaled(8, by), `${by}`);
    assert.ok(shares[0] >= 1 && shares.every((n) => n >= 0));
  }
});

test('posts are taken all over the line, kind by kind, in the order they have', () => {
  const posts = [...Array(10).keys()].map((k) => ({ k, type: k % 5 ? 'trooper' : 'launcher' })), at = (by) => taken(posts, by, (p) => p.type, (p) => ({ ...p, second: true }));
  assert.deepEqual(at(1), posts);
  assert.deepEqual(kinds(at(LOW)), { launcher: 1, trooper: 4 });
  assert.ok(Math.max(...at(LOW).map((p) => p.k)) >= 7 && Math.min(...at(LOW).map((p) => p.k)) <= 2);
  assert.deepEqual([kinds(at(HIGH)), at(HIGH).filter((p) => !p.second).length], [{ launcher: 3, trooper: 12 }, 10]);
});

test('every night begins with as many machines of ours as the setting makes of them', () => {
  for (const id of [1, 2, 3, 5]) {
    const start = (swarm) => createWorld(id, { seed: 3, swarm }).allies.filter((a) => !a.crew), usual = kinds(MISSION_ALLIES[id].flatMap(({ type, count }) => Array(count).fill({ type })));
    assert.deepEqual(kinds(start(1)), usual, `night ${id}`);
    for (const swarm of [LOW, HIGH]) {
      const there = kinds(start(swarm)), groups = MISSION_ALLIES[id].reduce((n, { type, count }) => ({ ...n, [type]: (n[type] ?? 0) + scaled(count, swarm) }), {});
      assert.deepEqual(there, groups, `night ${id} at ${swarm}`);
    }
  }
});

test('the garrison of the first night goes along, its guns do not', () => {
  const [low, usual, high] = [LOW, 1, HIGH].map((swarm) => createWorld(1, { seed: 3, swarm })), crew = (w) => w.allies.filter((a) => a.crew).length;
  assert.deepEqual([crew(low), crew(high)], [scaled(crew(usual), LOW), scaled(crew(usual), HIGH)]);
  assert.ok(low.sentries.length === usual.sentries.length && usual.sentries.length === high.sentries.length);
});

test('a squad that is called is as strong as the setting says, and so is the most there may be of them', () => {
  for (const swarm of [LOW, 1, HIGH]) {
    const w = createWorld(3, { seed: 3, swarm }), size = strengthOf(calledForce(w));
    assert.equal(size, strengthOf(scaledForce({ ...w.arsenal.squad.force }, swarm)));
    for (let i = 0; i < ALLY_AI.called * size - 1; i++) spawnAlly(w, 'trooper', 500, 500, { mode: 'follow', called: true });
    assert.ok(!squadsFull(w));
    spawnAlly(w, 'trooper', 500, 500, { mode: 'follow', called: true });
    assert.ok(squadsFull(w), `${swarm}`);
  }
});

test('squads and the first tanks of the breakthrough', () => {
  const first = (swarm) => {
    const w = createWorld(6, { seed: 3, swarm }), pushers = new Set();
    let tanks = 0;
    watch(w, 24, (ev) => { if (ev.type === 'allySpawn' && ev.allyType === BREACH.tank) tanks++; for (const a of w.allies) if (a.mode === 'push' && a.type !== BREACH.tank) pushers.add(a.id); });
    return [pushers.size, tanks];
  };
  const squads = BREACH.squads.atOnce[0][1], { force } = BREACH.squads.squad;
  for (const swarm of [LOW, 1, HIGH]) {
    const [pushers, tanks] = first(swarm), least = squads * strengthOf(scaledForce(force, swarm));
    assert.ok(pushers >= least && pushers < least * 1.7, `${swarm}: ${pushers}, ${least}`); // more only where some have fallen
    assert.equal(tanks, scaled(BREACH.tankAtStart.beside.length, swarm));
  }
});

test('who came back is kept as at the usual number, and comes down at the setting of the last night', () => {
  const w = createWorld(6, { seed: 3, swarm: LOW });
  w.allies.length = 0;
  for (let i = 0; i < 30; i++) spawnAlly(w, 'trooper', 500, 500, { mode: 'push' });
  spawnAlly(w, 'tank', 500, 500, { mode: 'push' });
  const { machinesLeft: returned } = missionResult(w);
  assert.deepEqual([returned.trooper, returned.tank, returned.walker], [60, 2, 0]);
  const crew = (swarm) => createWorld(7, { seed: 3, swarm, mods: { returned } }).returning, n = (swarm) => kinds(crew(swarm).crew.map((type) => ({ type }))).trooper;
  assert.deepEqual([n(LOW), n(1), n(HIGH)], [30, 60, 90]);
  assert.equal(crew(LOW).tanks, 1);
  assert.equal(crew(1).told.short, false);
  const [[, said]] = describeMods({ returned: { trooper: 60 } }, undefined, LOW);
  assert.match(said, /30/);
});

test('colossi come in the same measure, the largest ones as ever', () => {
  const { t, most, abreast } = MISSIONS[4].colossi;
  for (const swarm of [LOW, 1, HIGH]) {
    const w = createWorld(4, { seed: 3, swarm });
    let peak = 0;
    watch(w, t + 3, () => { peak = Math.max(peak, w.colossi?.list.length ?? 0); });
    assert.equal(peak, scaled(abreast, swarm));
    assert.ok(scaled(most.normal, swarm) >= peak);
    for (const { e } of w.colossi.list) assert.ok(Math.abs(e.worth * swarm - 1) < 1e-9, 'all of them together pay the same');
  }
  const { walk } = FINALE.press;
  assert.equal(walk[1].enemy, 'massif');
});
