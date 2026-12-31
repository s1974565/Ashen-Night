// Newfield Station, its evacuation trains and the perimeter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, stepWorld, emptyInput } from '../src/sim/world.ts';
import { explode } from '../src/sim/combat.ts';
import { judge } from '../src/sim/ward.ts';
import { missionResult, stillWaiting } from '../src/sim/director.ts';
import { EXODUS } from '../src/config/index.ts';

const station = () => createWorld(2, { seed: 7, mods: { defendTarget: 'clinic' } });

function quiet(w, seconds, each = () => {}) {
  for (let i = 0; i < seconds * 60; i++) {
    w.enemies.length = 0;
    w.player.hp = w.player.maxHp;
    stepWorld(w, emptyInput(), 1 / 60);
    w.events.drain();
    each();
  }
}

test('boarding and departures conserve the evacuation headcount', () => {
  const w = station(), all = w.exodus.total;
  quiet(w, 30, () => {
    const boarding = w.trains.reduce((total, train) => total + (train.state === 'stand' ? train.aboard : 0), 0);
    assert.equal(w.exodus.hall + boarding + w.exodus.tonight + w.residents.list.length, all);
  });
  assert.ok(w.exodus.tonight > 0);
  assert.equal(stillWaiting(w), all - w.exodus.tonight);
});

test('a wrecked train takes its passengers with it', () => {
  const w = station();
  quiet(w, 2);
  const [t] = w.trains, { aboard } = t;
  assert.ok(t.state === 'stand' && aboard > 0);
  for (let k = 0; k < 46 && t.hp > 0; k++) explode(w, t.x, t.y, 125, 240, { friendly: true });
  quiet(w, 1);
  assert.ok(t.state === 'wreck' && w.stats.peopleLost >= aboard);
});

test('the hall and platforms stay protected when a breach opens the rest of the perimeter', () => {
  const w = station(), [x, y] = w.map.anchors.station, at = (dx, dy) => judge(w, 'barrage', { x: x + dx, y: y + dy }, 0, -1), track = w.trains[1].x - x;
  assert.ok(at(track, 700).barred);
  assert.ok(at(0, 30).barred && at(0, -200).barred);
  Object.assign(w.ward, { broken: true, brokenAt: { x, y: y - 500, t: w.time } });
  assert.ok(at(track, 700).barred && at(0, 30).barred);
  const fire = judge(w, 'airstrike', { x: x - 450, y: y - 330 }, 1, 0);
  assert.ok(!fire.barred && fire.people > 0, 'open, but there are people');
});

test('the night counts as held when enough are away and a line is open', () => {
  const w = station();
  assert.equal(missionResult(w).structureAlive, false);
  w.exodus.tonight = Math.ceil(EXODUS.held * w.exodus.total);
  assert.equal(missionResult(w).structureAlive, true);
  for (const t of w.trains) t.state = 'wreck';
  assert.equal(missionResult(w).structureAlive, false);
});

test('the player cannot walk into the station hall', () => {
  const w = station(), [x, y] = w.map.anchors.station, { player: p } = w;
  Object.assign(p, { x, y: y - 200, z: 0 });
  for (let i = 0; i < 120; i++) { p.y += 5; stepWorld(w, emptyInput(), 1 / 60); }
  assert.ok(p.y < y, 'stopped before the hall');
});
