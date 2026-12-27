// The breakthrough (sim/director/breach.js): open ways to all that has to be broken, how the field moves on with every wall, and gates that
// outlast a bombardment.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.js';
import { spawnAlly } from '../src/sim/allies.js';
import { launchStrike } from '../src/sim/calls.js';
import { killEnemy } from '../src/sim/combat.js';
import { fieldBases } from '../src/sim/director.js';
import { reachable } from '../src/sim/terrain.js';
import { BREACH, MISSIONS } from '../src/config/index.js';
import { NAV } from '../src/config/maps.js';
import { dt, watch } from './lib/battle.mjs';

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

test('each gate opens by itself: the first breaks the wall, the others hold until their own furnaces are out', () => {
  const w = quiet(), [first, second] = w.breach.lines[0].gates, p = w.player, seen = [];
  for (const f of first.furnaces) killEnemy(w, f, 'player');
  watch(w, 1, (ev) => { if (ev.type === 'lineBreak') seen.push(ev); });
  assert.deepEqual([first.dead, second.dead, second.lit, seen[0].left], [true, false, 2, 2]);
  assert.ok(second.furnaces.every((f) => !f.dead && !f.screened));
  for (const side of [1, -1]) { // from the south and from the north
    Object.assign(p, { x: second.x, y: second.y + side * 30, vx: 0, vy: 0 });
    w.enemies.forEach((e) => { e.stun = 9; });
    watch(w, 0.1);
    assert.ok((p.y - second.y) * side >= second.radius + p.radius, `held on side ${side}`);
  }
  Object.assign(p, { x: first.x, y: first.y, vx: 0, vy: 0 });
  watch(w, 0.1);
  assert.ok(Math.abs(p.y - first.y) < second.radius, 'nothing holds anybody in the open one');
  let opened = null;
  for (const f of second.furnaces) killEnemy(w, f, 'player');
  watch(w, 1, (ev) => { if (ev.type === 'gateOpen') opened = ev; });
  assert.deepEqual([second.dead, opened?.name, w.breach.index], [true, second.name, 1]);
});

test('every gate that opens gets a camp of its line, supplies and a tank; the reinforcements stay with the first of a wall', () => {
  for (const later of [false, true]) { // the side gates right after the first, or once every wall is broken
    const w = quiet(), { lines } = w.breach, seen = { campUp: [], allyTank: [] }, tanks = [];
    const step = (s) => watch(w, s, (ev) => { seen[ev.type]?.push(ev.x); if (ev.type === 'allySpawn' && ev.allyType === 'tank') tanks.push(ev.x); });
    w.events.drain(); // the first camp's own
    const open = (gate, first) => {
      const { turrets, crew } = BREACH.camps[gate.line + 1], crews = () => w.allies.filter((a) => a.crew), before = crews(), guns = w.sentries.length, { rally } = w;
      const stations = w.pickups.length;
      for (const f of gate.furnaces) killEnemy(w, f, 'player');
      step(dt * 1.5);
      const fresh = crews().filter((a) => !before.includes(a));
      assert.equal(w.sentries.length - guns, turrets.length, gate.name);
      assert.equal(w.pickups.length - stations, 1, gate.name);
      if (first) assert.deepEqual(w.rally, [gate.x, gate.y + BREACH.rally]);
      else {
        assert.equal(w.rally, rally);
        assert.deepEqual(fresh.map((a) => a.type), crew.map(([type]) => type), gate.name);
        assert.ok(fresh.every((a) => Math.hypot(a.x - gate.x, a.y - gate.y) < 300), 'they come in at that gate');
      }
    };
    for (const { gates } of lines) {
      open(gates[0], true);
      if (!later) gates.slice(1).forEach((g) => open(g, false));
      step(BREACH.lull + 1);
    }
    if (later) for (const { gates } of lines) gates.slice(1).forEach((g) => open(g, false));
    step(20);
    const all = lines.flatMap((l) => l.gates.map((g) => g.x)).sort();
    assert.equal(all.length, 6);
    assert.deepEqual([seen.campUp.sort(), seen.allyTank.sort(), tanks.length], [all, all, 6]);
    assert.equal(w.map.stowed.length, 0, 'every barricade is up');
  }
});

test('allies in front of a gate that is still shut find the open one of its wall', () => {
  const w = quiet(), [first, second] = w.breach.lines[0].gates;
  for (const f of first.furnaces) killEnemy(w, f, 'player');
  watch(w, 0.5);
  w.allies.length = 0;
  w.breach.dropT = Infinity;
  const off = w.garrisons.flatMap((g) => g.members);
  const a = spawnAlly(w, 'trooper', second.x, second.y + 200, { mode: 'follow' });
  let through = false;
  for (let t = 0; t < 40 && !through; t += dt) {
    for (const e of off) e.stun = 9;
    Object.assign(w.player, { x: second.x, y: second.y - 330, vx: 0, vy: 0 });
    a.hp = a.maxHp;
    watch(w, dt / 2);
    through = a.y < second.y - 60;
  }
  assert.ok(through, `it stands at ${Math.round(a.x)}, ${Math.round(a.y)}`);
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
