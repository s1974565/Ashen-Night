// The beams of the giants (sim/enemies/beams.ts): one straight ray whose foot moves, what it goes over and what stops it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFENCE, ENEMIES, ENEMY_AI as AI, GAME, STRIKES } from '../src/config/index.ts';
import { besideGate } from '../src/core/world/gate.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { hullOf } from '../src/sim/combat.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { beamLine, restOf } from '../src/sim/enemies/beams.ts';
import { addHazard } from '../src/sim/hazards.ts';
import { addStation } from '../src/sim/supply.ts';
import { addSentry } from '../src/sim/sentries.ts';
import { heightAt } from '../src/sim/terrain.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const dt = GAME.fixedDt, X = 2700, Y = 3000, NORTH = 900, GREAT = { ...DEFENCE.turrets.siege, hp: 90000 };

/** The plain before Reedwater with nobody on it but the player, far away, and a giant `far` north of (X, Y) that looks at it and does nothing by itself. */
function plain(type = 'colossus', far = NORTH) {
  const w = createWorld(7, { seed: 5, giant: false });
  w.finale.over = true;
  w.allies.length = w.sentries.length = w.enemies.length = 0;
  Object.assign(w.player, { x: 300, y: 7000, mode: 'mech' });
  return { w, e: stand(w, type, X, Y - far) };
}
const stand = (w, type, x, y) => Object.assign(spawnEnemy(w, type, x, y), { hp: 1e9, maxHp: 1e9, facing: Math.PI / 2 });

/** The beam of `e` as the game has it, at a thing of the kind `at` at (x, y). */
function beam(w, e, x, y, at, more) {
  const b = ENEMIES[e.type].beam, past = b.range - Math.hypot(x - e.x, y - e.y);
  return addHazard(w, { ...beamLine(e, x, y, at, past, b.mouth), w: b.width, t: 0.1, active: b.time, dps: b.dps, batter: b.batter, maul: b.maul, up: 0, top: 1e4, owner: e, runs: true, once: true, source: 'beam', ...more });
}

/** `s` seconds go by, in which the giant stays where it is; fn(events) after each step. */
function go(w, e, s, fn = () => {}) {
  const { x, y } = e;
  for (let t = 0; t < s; t += dt) {
    stepWorld(w, emptyInput(), dt);
    Object.assign(e, { x, y, state: 'recover', st: 9, cds: Object.fromEntries(Object.keys(e.cds).map((k) => [k, 9])) });
    fn(w.events.drain());
  }
}

test('its foot runs along the marked line from the near end to the far one, always at the end of a straight ray, and leaves a trail of scorches', () => {
  const { w, e } = plain(), h = beam(w, e, X, Y, 'player'), at = [];
  assert.ok(Math.abs(h.y2 - (e.y + ENEMIES.colossus.beam.range)) < 1 && h.y > e.y);
  w.decals.length = 0;
  go(w, e, h.total + h.lasts + 0.1, () => { if (w.hazards.includes(h) && h.firing) at.push(h.spot.y); });
  assert.ok(at.length > 60 && at.every((y, i) => !i || y > at[i - 1]), 'onward');
  assert.ok(at[0] - h.y < 20 && h.y2 - at.at(-1) < 20, 'from one end to the other');
  assert.ok(w.decals.length > 10 && w.decals.every((d) => Math.abs(d.x - X) < 1));
  assert.ok(!w.hazards.includes(h));
});

test('it strikes nobody before its foot is there, everybody it goes over once, and nobody who has stepped aside', () => {
  const { w, e } = plain(), h = beam(w, e, X, Y, 'player'), hold = { mode: 'hold' };
  const row = [-200, 0, 150].map((dy) => spawnAlly(w, 'walker', X, Y + dy, hold)), aside = spawnAlly(w, 'walker', X + 130, Y, hold), places = [...row, aside].map((a) => [a, a.x, a.y]), struck = new Map();
  go(w, e, h.total + h.lasts, () => {
    for (const [a, x, y] of places) {
      if (a.hp < a.maxHp) struck.set(a, [...(struck.get(a) ?? []), { off: Math.abs(h.spot.y - a.y), lost: a.maxHp - a.hp }]);
      Object.assign(a, { x, y, hp: a.maxHp });
    }
  });
  assert.ok(row.every((a) => struck.get(a)?.length === 1), 'once each');
  assert.ok(row.every((a) => struck.get(a)[0].off < h.w / 2 + a.radius + 12), 'when it is there');
  assert.ok(!struck.has(aside));
});

test('a gate, a great gun and a wall lose the same to one beam in all, whether it was aimed at them or its foot only went over them, and nothing before it is there', () => {
  for (const at of ['sentry', 'player']) {
    const { w, e } = plain(), gun = addSentry(w, GREAT, X, Y, { aim: -Math.PI / 2, town: true }), h = beam(w, e, X, Y, at), was = hullOf(gun).hp;
    w.gunsAwake = false;
    let first = null;
    go(w, e, h.total + h.lasts + 0.1, () => { if (first === null && hullOf(gun).hp < was) first = Math.abs(h.spot.y - Y); });
    const lost = was - hullOf(gun).hp, whole = h.maul + h.dps * h.lasts * w.diff.enemyDmg;
    assert.ok(Math.abs(lost - whole) < whole * 0.02, `${at}: ${lost} of ${whole}`);
    assert.ok(first <= h.w / 2 + gun.radius + 120, `${at}: ${first}`);
  }
  const w = createWorld('defence', { seed: 3, giant: false }), [gate] = w.structures;
  w.mission.events.length = w.allies.length = w.sentries.length = w.enemies.length = w.bigEnemies.length = 0;
  w.mission.phases = [{ t: 0, rate: 0, mix: { mite: 1 } }];
  const e = stand(w, 'colossus', ...besideGate(gate, 0, -700)), h = beam(w, e, gate.x, gate.y, 'site');
  let share = 0;
  go(w, e, h.total + h.lasts + 0.1, (evs) => { for (const ev of evs) if (ev.type === 'gateStruck') share += ev.share; });
  assert.ok(Math.abs(share * gate.maxHp - h.batter) < h.batter * 0.02, `${share * gate.maxHp} of ${h.batter}`);
});

test('what burns into the high wall of Reedwater from below meets it on its face, and the gun up on it, higher than the giant reaches, loses nothing', () => {
  const w = createWorld(1, { seed: 7 }), p = w.rampart.pieces.find((o) => o.k === 2), [gun] = p.guns, out = [Math.cos(p.aim), Math.sin(p.aim)];
  w.allies.length = 0;
  const e = stand(w, 'colossus', p.x + out[0] * 1080, p.y + out[1] * 1080), { height } = ENEMIES.colossus, top = heightAt(w.map, e.x, e.y) + height, h = beam(w, e, p.x, p.y, 'wall', { top, maul: 0, batter: 0 }), was = hullOf(gun).hp;
  assert.ok(gun.up + heightAt(w.map, gun.x, gun.y) > top);
  let met = null;
  go(w, e, h.total + h.lasts, () => { if (h.rests) met = h.stop; });
  assert.ok(met && (met.x - p.x) * out[0] + (met.y - p.y) * out[1] > 10 && met.z < heightAt(w.map, p.x, p.y), 'on its face');
  assert.equal(hullOf(gun).hp, was);
});

test('at what has a hull its line ends there, and its foot rests on it for the rest of the time', () => {
  const { w, e } = plain(), h = beam(w, e, X, Y, 'sentry');
  assert.deepEqual([h.x2, h.y2], [X, Y]);
  let rests = 0;
  go(w, e, h.total + h.lasts, () => { if (h.rests && w.hazards.includes(h)) rests += dt; });
  assert.ok(Math.abs(rests - restOf(h)) < 0.05, `${rests} of ${restOf(h)}`);
});

test('the giant’s beam at the player comes after them: who stands still loses no more than its share, who walks on gets away', () => {
  const { most, beam: { follow, width, time, windup } } = ENEMIES.massif;
  for (const pace of [0, follow * 1.3]) {
    const { w, e } = plain('massif', 1400), p = w.player;
    const h = beam(w, e, X, Y, 'player', { ...beamLine(e, X, Y, 'player', width, ENEMIES.massif.beam.mouth), runs: undefined, once: undefined, follow, t: windup, purse: undefined });
    h.purse = { left: most, pace: (most * AI.beamTick) / time };
    let y = Y, least = p.maxHp, near = Infinity;
    p.hp = p.maxHp;
    go(w, e, h.total + time, () => {
      if (h.firing) y += pace * dt;
      Object.assign(p, { x: X, y, z: 0, mode: 'mech' });
      least = Math.min(least, p.hp);
      if (h.firing) near = Math.min(near, Math.hypot(h.spot.x - X, h.spot.y - y));
    });
    if (pace) assert.ok(least === p.maxHp && near > width / 2, `${near}`);
    else assert.ok(near < 1 && least < p.maxHp * (1 - most * 0.6) && least >= p.maxHp * (1 - most) - 1, `${least} of ${p.maxHp}`);
  }
});

test('a dome takes it and nothing past it burns', () => {
  const { w, e } = plain();
  addStation(w, { ...STRIKES.resupply, dome: { ...STRIKES.resupply.dome, hp: 1e6 } }, X, Y);
  const [dome] = w.domes, a = spawnAlly(w, 'walker', X, Y, { mode: 'hold' }), h = beam(w, e, X, Y, 'player');
  let taken = false;
  go(w, e, h.total + h.lasts, () => { taken ||= h.stop?.dome === dome; });
  assert.ok(taken && dome.hp < dome.maxHp && a.hp === a.maxHp);
});
