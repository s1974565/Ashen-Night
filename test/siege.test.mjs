import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { launchStrike } from '../src/sim/calls.ts';
import { explode, killEnemy } from '../src/sim/combat.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { wearShield } from '../src/sim/shields.ts';
import { BREACH } from '../src/config/index.ts';
import { dt, watch } from './lib/battle.mjs';

/** A siege nobody comes to, except for what stands guard. */
function quiet() {
  const w = createWorld('breach', { seed: 1 });
  const nobody = { rate: 0, formation: 'mites', size: [1, 1], assault: { every: Infinity, budget: 0, formation: 'mites' }, big: { every: Infinity, groups: [['mite', 1]] }, surge: { high: Infinity, low: 0, rest: 0 } };
  w.mission = { ...w.mission, stages: w.mission.stages.map(() => nobody) };
  Object.assign(w.breach, { assaultT: Infinity, bigT: Infinity, colossusT: Infinity });
  return w;
}

test('each gate opens by itself: the first breaks the wall, the others hold until their own furnaces are out', () => {
  const w = quiet(), [first, second] = w.breach.lines[0].gates, p = w.player;
  for (const f of first.furnaces) killEnemy(w, f, 'player');
  watch(w, 1, (ev) => ev.type === 'lineBreak');
  assert.ok(first.dead && !second.dead);
  assert.ok(!first.shield && second.shield.hp === second.shield.maxHp && second.furnaces.every((f) => !f.dead && f.sheltered));
  for (const side of [1, -1]) { // from the south and from the north
    const { x, y, r } = second.shield;
    Object.assign(p, { x, y: y + side * (r - 30), vx: 0, vy: 0 });
    w.enemies.forEach((e) => { e.stun = 9; });
    watch(w, 0.1);
    assert.ok((p.y - y) * side >= r - 1, `held on side ${side}`);
  }
  Object.assign(p, { x: first.x, y: first.y, vx: 0, vy: 0 });
  watch(w, 0.1);
  assert.ok(Math.abs(p.y - first.y) < second.radius, 'nothing holds anybody in the open one');

  for (const f of second.furnaces) killEnemy(w, f, 'player');
  watch(w, 1);
  assert.ok(second.dead && w.breach.index === 1);
});

test('a gate shield stops entry and absorbs hits until it is destroyed', () => {
  const w = quiet(), [first, second] = w.breach.lines[0].gates, p = w.player, whole = (g) => g.furnaces.every((f) => f.hp === f.maxHp);
  const bomb = () => { for (const { x, y } of [...first.furnaces]) explode(w, x, y, 120, 4000, { friendly: true }); watch(w, dt * 2); };
  const goIn = () => {
    Object.assign(p, { x: first.x, y: first.y - 60, vx: 0, vy: 0, hp: p.maxHp });
    w.enemies.forEach((e) => { e.stun = 9; });
    watch(w, 0.1);
    return Math.hypot(p.x - first.x, p.y - first.y + 60) < 40;
  };
  watch(w, dt * 2);
  bomb();
  assert.ok(first.shield.hp < first.shield.maxHp && whole(first), 'it takes the blow for them');
  assert.ok(!goIn(), 'nobody gets in');
  wearShield(w, first, Infinity, first.x, first.y, 0);
  watch(w, dt * 2);
  assert.ok(!first.shield && second.shield.hp === second.shield.maxHp && w.breach.index === 0, 'gone, and that one alone');
  assert.ok(goIn(), 'the way in is free');
  bomb();
  assert.ok(!whole(first) && whole(second));
});

test('strikes burst on the roof over the first wall and behind it, and reach what is under it once a gate is down', () => {
  const w = quiet(), roof = w.breach.lines[0].y - BREACH.roof.behind;
  w.breach.tankT = Infinity; // Keep allied tank shells from hitting the target under the roof.
  const strike = (id, y = roof - 300) => {
    const hits = { roof: 0 };
    const e = spawnEnemy(w, 'colossus', w.arena.w / 2, y), hp = e.hp;
    e.stun = Infinity;
    launchStrike(w, id, e.x, e.y, 1, 0);
    watch(w, 12, (ev) => { if (ev.type === 'roofHit') hits.roof++; });
    hits.lost = hp - Math.max(0, e.hp);
    if (!e.dead) killEnemy(w, e, 'player');
    return hits;
  };
  for (const id of ['airstrike', 'sunlance']) {
    const { roof: burst, lost } = strike(id, roof - 1100);
    assert.ok(burst > 0 && lost === 0, `${id} on the roof: ${burst}, ${lost}`);
  }
  for (const f of w.breach.lines[0].gates[1].furnaces) killEnemy(w, f, 'player');
  watch(w, BREACH.roof.fall.cracks + 1);
  assert.ok(strike('airstrike').lost > 0, 'open ground now');
});

test('the siege ends when the final enemy of the last horde falls', () => {
  const w = quiet(), b = w.breach;
  Object.assign(b, { index: b.lines.length });
  for (const base of b.finalBases) base.state = 'done';
  w.giant.state = 'gone';
  let dawn = null;
  const see = (ev) => { if (ev.type === 'dawn') dawn = w.time; };
  for (let i = 0; i < 120 && !w.horde; i++) watch(w, 1, see);
  assert.ok(w.horde && dawn === null);

  w.horde.sent = w.horde.n;
  w.assault = null;
  w.queue.n = 0;
  const last = spawnEnemy(w, 'mite', 2100, 400);
  last.stun = Infinity;
  for (const e of w.enemies) if (e !== last) e.dead = true;
  watch(w, 5, see);
  assert.equal(dawn, null, 'one is left');
  killEnemy(w, last, 'player');
  watch(w, 1, see);
  assert.ok(dawn !== null && w.status === 'won');
});
