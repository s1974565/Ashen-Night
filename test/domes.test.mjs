// The dome over a supply station from orbit (sim/domes.ts): it stops the swarm and all it sends from outside, is worn down by it, and lets the player's side through both ways.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, GAME, GIANT, STRIKES } from '../src/config/index.ts';
import { strikeAt } from '../src/core/campaign/arsenal.ts';
import { besideGate } from '../src/core/world/gate.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { launchStrike } from '../src/sim/calls.ts';
import { domeAgainst, domeOver } from '../src/sim/domes.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { blast, circleAt, strike } from '../src/sim/enemies/attacks.ts';
import { addHazard } from '../src/sim/hazards.ts';
import { addResident } from '../src/sim/residents.ts';
import { addStation, giveStation } from '../src/sim/supply.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const SPEC = STRIKES.resupply, [X, Y] = [4300, 4350]; // the most open place of that map

/** Open ground with nobody on it but the player, in a station with a dome unless `open`; hp: of the dome. */
function field({ hp = 1e9, open = false } = {}) {
  const w = createWorld('skirmish', { seed: 3 });
  for (const list of [w.enemies, w.bigEnemies, w.allies, w.sentries, w.bases, w.shielded]) list.length = 0;
  w.mine = new Set();
  Object.assign(w.player, { x: X, y: Y });
  if (open) giveStation(w, { life: SPEC.life }, X, Y);
  else addStation(w, { ...SPEC, dome: { ...SPEC.dome, hp } }, X, Y);
  return { w, p: w.player, dome: w.domes[0] };
}

function add(w, type, dx, dy = 0) {
  const e = Object.assign(spawnEnemy(w, type, X + dx, Y + dy), { cd: 0 });
  w.mine.add(e);
  return e;
}
const off = (e) => Math.hypot(e.x - X, e.y - Y);

/** Steps on for `seconds` with nobody but those that were added; each: every step. Returns the events. */
function run(w, seconds, each = () => {}) {
  const told = [];
  for (let t = 0; t < seconds; t += GAME.fixedDt) {
    w.enemies = w.enemies.filter((e) => w.mine.has(e));
    stepWorld(w, emptyInput(), GAME.fixedDt);
    told.push(...w.events.drain());
    each();
  }
  return told;
}

test('whoever walks, leaps, flies, rams or strides at it stops at its foot, and wears it', () => {
  for (const type of ['mite', 'leaper', 'beetle', 'charger', 'flyer', 'bomber', 'brood', 'colossus']) {
    const { w, p, dome } = field(), e = add(w, type, dome.r + ENEMIES[type].radius + 60);
    let nearest = Infinity;
    run(w, type === 'brood' ? 9 : 7, () => { if (!e.dead) nearest = Math.min(nearest, off(e)); });
    assert.ok(nearest > dome.r - 1, `${type} came as near as ${nearest.toFixed(0)} of ${dome.r}`);
    assert.ok(dome.hp < dome.maxHp, `${type} wore it`);
    assert.equal(p.hp, p.maxHp, type);
  }
});

test('shots, shells, beams and stamps from outside end on it and hurt nobody in it', () => {
  for (const [type, from] of Object.entries({ reaver: 460, spitter: 460, mortar: 600, thorn: 460, massif: 1100 })) {
    const { w, p, dome } = field(), a = spawnAlly(w, 'trooper', X, Y + 60, { mode: 'hold' });
    add(w, type, from);
    const told = run(w, 14, () => { for (const e of w.enemies) e.hp = e.maxHp; });
    assert.ok(told.some((ev) => ev.type === 'domeHit'), `${type} hit it`);
    assert.ok(dome.hp < dome.maxHp && p.hp === p.maxHp && a.hp === a.maxHp, type);
  }
});

test('a ring that runs out from a stamp beside it does not reach those in it, one that starts in it does', () => {
  const { ring } = ENEMIES[GIANT.enemy].quake;
  for (const [dx, hurt] of [[700, false], [120, true]]) {
    const { w, p } = field(), e = add(w, 'mite', dx + 5);
    Object.assign(e, { emerge: 99, x: X + dx + 5, within: domeOver(w, X + dx + 5, Y) });
    addHazard(w, { kind: 'circle', x: X + dx, y: Y, r: 10, t: 1, damage: 0, ring, owner: e, source: 'quake' });
    let least = p.hp;
    run(w, 4, () => { least = Math.min(least, p.hp); });
    assert.equal(least < p.maxHp - 5, hurt, `${dx}`);
  }
});

test('who was in it stays in and can be killed, and does not come back once out', () => {
  const w = field({ open: true }).w, inside = add(w, 'beetle', 150);
  addStation(w, { ...SPEC, dome: { h: 0.6, hp: 1e9 } }, X, Y);
  const [dome] = w.domes, { hp } = w.player;
  assert.equal(inside.within, dome);
  run(w, 6, () => assert.ok(off(inside) < dome.r));
  assert.ok(w.player.hp < hp, 'it bites');
  Object.assign(inside, { x: X + dome.r + 40 });
  run(w, 3);
  assert.ok(off(inside) > dome.r && !inside.within);
});

test('it breaks once its hull is spent, everybody pours in, and the station goes on serving', () => {
  const { w, dome } = field({ hp: 60 });
  for (let i = 0; i < 12; i++) add(w, 'mite', dome.r + 40, (i - 6) * 30);
  const told = run(w, 6);
  assert.equal(told.filter((ev) => ev.type === 'domeDown').length, 1);
  assert.deepEqual([w.domes.length, w.pickups.length], [0, 1]);
  assert.ok(w.enemies.some((e) => off(e) < dome.r - 50));
  assert.ok(w.player.atStation);
});

test('it goes with its station, and the stations that a night sets up have none', () => {
  const { w } = field();
  w.pickups[0].life = 0.1;
  assert.ok(!run(w, 0.5).some((ev) => ev.type === 'domeDown'));
  assert.deepEqual([w.domes.length, w.pickups.length], [0, 0]);
  giveStation(w, {}, X, Y);
  assert.equal(w.domes.length, 0);
});

test("the player's side and its strikes pass, and nobody climbs out of the ground in it", () => {
  const { w, p, dome } = field(), a = spawnAlly(w, 'trooper', X + dome.r + 80, Y, { mode: 'follow' });
  for (let t = 0; t < 1.5; t += GAME.fixedDt) stepWorld(w, { ...emptyInput(), my: 1, yaw: 0, ax: X, ay: Y - 500 }, GAME.fixedDt);
  assert.ok(off(p) > 50 && !a.dead);
  p.x = X;
  p.y = Y;
  launchStrike(w, 'railgun', X, Y, 0, -1, true);
  const told = run(w, 3);
  assert.ok(told.some((ev) => ev.type === 'hurt'), 'its own fire comes through');

  assert.ok(off(spawnEnemy(w, 'mite', X + 40, Y, { emerge: 0.6 })) > dome.r);
});

test('upgrades make the circle and the dome wider, the dome harder and both last longer', () => {
  const top = strikeAt('resupply', 3);
  assert.ok(top.radius > SPEC.radius * 1.4 && top.dome.hp > SPEC.dome.hp * 1.5 && top.life > SPEC.life);
});

test('nobody gets in by coming out of a machine at its foot, in from the horizon or round behind the player', () => {
  const { w, dome } = field(), hive = add(w, 'brood', dome.r + ENEMIES.brood.radius);
  Object.assign(hive, { spawnT: 0 });
  stepWorld(w, emptyInput(), GAME.fixedDt);
  const young = w.enemies.filter((e) => e !== hive);
  assert.ok(young.length > 2 && young.every((e) => off(e) >= dome.r && !e.within), young.map((e) => off(e).toFixed(0)).join());
  for (const opts of [{ march: true, walked: true }, { flank: 1 }]) assert.ok(off(spawnEnemy(w, 'mite', X + 40, Y, opts)) >= dome.r);
  Object.assign(hive, { x: X + 60, y: Y, spawnT: 0, state: 'move', within: dome });
  stepWorld(w, emptyInput(), GAME.fixedDt);
  assert.ok(w.enemies.some((e) => e !== hive && e.within === dome), 'out of one that is in it they do');
});

test('a dome over the middle of a gate covers that alone, not its ends', () => {
  const w = createWorld('defence', { seed: 3 }), [gate] = w.defence.stands[0].sites, { half } = gate;
  addStation(w, SPEC, gate.x, gate.y);
  const [dome] = w.domes, bite = (u) => {
    const { hp } = gate, [x, y] = besideGate(gate, u, -1000);
    gate.guard = Infinity;
    strike(w, gate, 'site', 100, { x, y }, 0);
    return hp - gate.hp;
  };
  Object.assign(dome, { r: half * 0.5 });
  assert.equal(bite(half * 0.3), 0);
  assert.ok(bite(half * 0.9) > 0);
});

test('where two of them overlap each stops what comes from outside of it', () => {
  const { w, p } = field();
  addStation(w, SPEC, X + 300, Y);
  assert.ok(domeAgainst(w, p.x + 150, p.y, { x: X - 100, y: Y }) === w.domes[1] && domeAgainst(w, p.x + 150, p.y, { x: X + 400, y: Y }) === w.domes[0]);
  assert.equal(domeAgainst(w, p.x + 150, p.y, { x: X + 100, y: Y }), undefined);
});

test('whoever waits beside it is as open to a blast that touches it as ever, whoever is in it is not', () => {
  const { w, dome } = field(), inside = addResident(w, X + dome.r - 30, Y), beside = addResident(w, X + dome.r + 30, Y);
  blast(w, circleAt(X + dome.r + 40, Y, 120), 10, 0);
  assert.deepEqual([inside.dead, beside.dead], [false, true]);
});

test('a leaper that crouched before the dome went up comes down in front of it', () => {
  const { w } = field({ open: true }), e = add(w, 'leaper', SPEC.radius + 60);
  Object.assign(e, { state: 'windup', st: 0.1, tx: X + 60, ty: Y, airT: 0.5 });
  addStation(w, { ...SPEC, dome: { h: 0.6, hp: 1e9 } }, X, Y);
  let nearest = Infinity;
  run(w, 2, () => { nearest = Math.min(nearest, off(e)); });
  assert.ok(nearest > w.domes[0].r - 1, `${nearest}`);
});

test('nor does anybody squeeze in where two of them overlap', () => {
  const { w } = field(), { radius } = SPEC, [far, corner] = [radius * 1.1, Math.sqrt(radius ** 2 - (radius * 0.55) ** 2)];
  addStation(w, { ...SPEC, dome: { ...SPEC.dome, hp: 1e9 } }, X + far, Y);
  for (let i = 0; i < 60; i++) add(w, 'mite', far / 2 + (i % 10 - 5) * 14, corner + 40 + i * 3);
  let deep = 0;
  run(w, 8, () => { for (const e of w.enemies) for (const d of w.domes) if (Math.hypot(e.x - d.x, e.y - d.y) < d.r - 60) deep++; });
  assert.equal(deep, 0);
});
