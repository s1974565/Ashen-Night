// A panel of the swarm's roof comes down (sim/roof.ts): how long there is to get out, and what it does to whoever stays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BREACH, ENEMIES, PLAYER } from '../src/config/index.ts';
import { insets, panelAt, roofPanels, wayOut } from '../src/core/world/roof.ts';
import { killEnemy } from '../src/sim/combat.ts';
import { fallOver } from '../src/sim/roof.ts';
import { dropShield } from '../src/sim/shields.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { swarmEvents } from '../src/ui/hud/events/swarm.ts';
import { mainGoal } from '../src/ui/hud/goals.ts';
import { T } from '../src/text/index.ts';

const { fall: F, crush: C } = BREACH.roof, warned = F.cracks + F.lands, dt = 1 / 60;

/** A siege nobody comes to; what stands in the field before the walls is gone. */
function quiet() {
  const w = createWorld('breach', { seed: 7 });
  w.mission = { ...w.mission, stages: w.mission.stages.map(() => ({ rate: 0, mix: { mite: 1 }, size: [1, 1], assault: { every: Infinity, count: 0 }, big: { every: Infinity, groups: [['mite', 1]] } })) };
  Object.assign(w.breach, { assaultT: Infinity, bigT: Infinity, colossusT: Infinity, dropT: Infinity, tankT: 0 });
  for (const b of w.breach.lines.flatMap((l) => l.bases)) killEnemy(w, b.core, 'player');
  for (const e of w.enemies) if (!e.dead && e.type !== 'furnace') killEnemy(w, e, 'player');
  return w;
}
const break1 = (w, gate = 1) => { for (const f of w.breach.lines[0].gates[gate].furnaces) killEnemy(w, f, 'player'); };
/** Steps for s seconds; each(ev) sees the events; input(w): what the player does. */
function run(w, s, each = () => {}, input = emptyInput) {
  for (let i = 0; i < s / dt; i++) { stepWorld(w, input(w), dt); for (const ev of w.events.drain()) each(ev); }
}
const UNDER = [2100, 5200];
const put = (w, [x, y]) => Object.assign(w.player, { x, y, iframes: 0 });

test('from the first crack there are ten seconds and more; then a mech loses 80 % of its full hull, once, and less than that left is the end of it', () => {
  assert.equal(warned, 10);
  for (const [share, mode] of [[1, 'mech'], [0.4, 'pilot']]) {
    const w = quiet(), hurt = [], p = w.player;
    run(w, 5);
    break1(w);
    run(w, 0.1);
    put(w, UNDER);
    p.hp = p.maxHp * share;
    assert.equal(mainGoal(w).text, T.hud.goals.roofFalls);
    const full = p.maxHp, since = w.time;
    run(w, warned + 3, (ev) => { if (ev.type === 'hurt') hurt.push([ev.amount, w.time - since]); }, () => { if (p.mode === 'mech') Object.assign(p, { iframes: 0.2, hp: hurt.length ? p.hp : full * share }); return emptyInput(); }); // no dash or landing protects from it
    assert.equal(p.mode, mode);
    assert.equal(hurt.length, 1);
    if (mode === 'mech') assert.ok(Math.abs(hurt[0][0] - full * C.mech) < 1, `${hurt[0][0]} of ${full}`);
    assert.ok(hurt[0][1] >= warned - 0.2, `${hurt[0][1]} s`);
    assert.equal(w.falls.length, 0);
  }
});

test('beside the marked ground nothing happens, and whoever runs gets out from everywhere under a panel over an open field', () => {
  const { speed: walk, dash } = PLAYER.mech, speed = (walk * (dash.cooldown - dash.time) + dash.speed * dash.time) / dash.cooldown; // running and dashing
  roofPanels.slice(0, 5).forEach(({ from, to, x0, x1, line, gate }, i) => {
    const { x } = BREACH.lines[line].gates[gate], broke = BREACH.lines[line].y - BREACH.roof.behind;
    for (let px = Math.max(60, x0 - 200); px < Math.min(BREACH.arena[0] - 60, x1 + 200); px += 90) for (let y = Math.max(to, BREACH.lines[line + 1].y) + 60; y < from + 200; y += 90) {
      const inside = panelAt(px, y) === i;
      assert.equal(inside, Math.min(...insets(i, px, y)) > 0, `${i}: ${px}, ${y}`);
      if (!inside) continue;
      const { left } = wayOut(i, px, y), time = warned + Math.max(0, Math.hypot(px - x, y - broke) - left) / F.speed;
      if (left > time * speed) assert.fail(`panel ${i}, ${Math.round(px)}, ${Math.round(y)}: ${Math.round(left)} units in ${time.toFixed(1)} s`);
    }
  });
});

test('the first section covers the shields of its gates amply, and who takes one of these comes out from under it at a walk; the others begin behind their wall', () => {
  const w = quiet(), widest = Math.max(...Object.values(w.arsenal).map((d) => d.splash ?? 0));
  for (const [line, { y, gates }] of w.breach.lines.entries()) for (const [gate, { x, furnaces, shield }] of gates.entries()) {
    const i = roofPanels.findIndex((p) => p.line === line && p.gate === gate);
    if (line) {
      for (const f of furnaces) assert.ok(Math.min(...insets(i, f.x, f.y)) < -100, `${line} ${gate}: ${Math.round(f.x)}, ${Math.round(f.y)}`);
      for (let d = -900; d <= 900; d += 100) assert.notEqual(panelAt(x + d, y + BREACH.gate.thick), i);
      continue;
    }
    for (let a = 0; a < 6.28; a += 0.2) {
      const far = shield.r + widest, at = [shield.x + Math.cos(a) * far, shield.y + Math.sin(a) * far];
      assert.ok(insets(i, ...at)[2] > 0, `${gate}: no blast on open ground reaches it, ${at.map(Math.round)}`);
    }
    for (let d = -300; d <= 300; d += 100) assert.ok(wayOut(i, x + d, y).left < warned * PLAYER.mech.speed * 0.6, `${gate}: ${wayOut(i, x + d, y).left}`);
  }
  for (const [x, y] of BREACH.lines[0].bases) assert.ok(panelAt(x, y - 150) < 0, 'the bases before it lie open');
});

test('an open gate gets its camp once the roof over it is down', () => {
  const w = quiet(), up = [], [gate] = w.breach.lines[0].gates;
  run(w, 5);
  let down = 0;
  break1(w, 0);
  run(w, warned + 3, (ev) => { if (ev.type === 'campUp') up.push(w.time); if (ev.type === 'roofFall') down = w.time; });
  assert.ok(up.length === 1 && up[0] >= down + F.lands, `${up} after ${down}`);
  assert.ok(w.allies.filter((a) => a.crew).every((a) => a.hp > a.maxHp * 0.9), 'nobody of its crew was under it');
  assert.ok(Math.hypot(w.rally[0] - gate.x, w.rally[1] - gate.y - BREACH.rally) < 1);
});

test('allies walk out from under it in time; one that cannot is hit hard, the swarm is crushed and what is dug in stays', () => {
  const w = quiet();
  run(w, 5);
  break1(w);
  run(w, 0.1);
  const runner = spawnAlly(w, 'trooper', UNDER[0] - 500, UNDER[1], { mode: 'hold' }), caught = spawnAlly(w, 'walker', UNDER[0], UNDER[1] - 300, { mode: 'hold' });
  const mites = [0, 1, 2].map((k) => spawnEnemy(w, 'mite', UNDER[0] + k * 40, UNDER[1])), big = spawnEnemy(w, 'colossus', UNDER[0] + 200, UNDER[1] - 100), rooted = spawnEnemy(w, 'nest', UNDER[0] - 200, UNDER[1] - 200), beside = spawnEnemy(w, 'colossus', 700, 5000);
  const hp = big.hp;
  for (const a of [runner, caught]) a.hp = a.maxHp;
  run(w, warned + 3, () => {}, (world) => { put(world, [2100, 7300]); Object.assign(caught, { x: UNDER[0], y: UNDER[1] - 300 }); for (const e of [big, beside, ...mites]) e.stun = 1; return emptyInput(); });
  assert.ok(!runner.dead && !fallOver(w, runner.x, runner.y));
  assert.ok(caught.dead || caught.hp <= caught.maxHp * (1 - C.ally) + 1, `${caught.hp}`);
  assert.ok(mites.every((e) => e.dead) && !rooted.dead);
  assert.ok(big.dead || big.hp <= hp * (1 - C.large) + 1);
  assert.ok(!beside.dead && ENEMIES.colossus.boss);
});

test('a tank leaves from under a panel before it cracks, once only the last furnace of its gate burns; the others stay until it does', () => {
  const w = quiet(), [, gate] = w.breach.lines[0].gates;
  run(w, 5);
  const [tank, trooper] = ['tank', 'trooper'].map((type, k) => Object.assign(spawnAlly(w, type, UNDER[0] + 250 + k * 80, UNDER[1], { mode: 'hold' })));
  dropShield(w, gate);
  killEnemy(w, gate.furnaces[0], 'player');
  run(w, 14, () => {}, () => { Object.assign(gate.furnaces[1], { hp: gate.furnaces[1].maxHp }); return emptyInput(); });
  const i = roofPanels.findIndex((p) => p.line === 0 && p.gate === 1);
  assert.ok(!w.falls.length && panelAt(tank.x, tank.y) !== i && panelAt(trooper.x, trooper.y) === i, `${tank.x}, ${tank.y}`);
});

test('as the first wall breaks the radio speaks of the roof first, then of where our machines land; at once where no roof is left to fall', () => {
  for (const [roof, order] of [[true, ['roofCracks', 'roofFirst', 'lineBreak']], [false, ['lineBreak']]]) {
    const w = quiet(), told = [], radio = { once: (key) => told.push(key), react: (key) => told.push(key) };
    if (!roof) w.roof = null;
    const on = swarmEvents({ world: w, banner() {}, notice() {}, radio, targets: {}, title: {}, approaches: {} });
    run(w, 5);
    break1(w);
    run(w, warned + 3, (ev) => { if (['lineBreak', 'roofCrack', 'roofFall'].includes(ev.type)) on[ev.type](ev); });
    assert.deepEqual(told, order);
  }
});
