import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHIP, STRIKES } from '../src/config/index.js';
import { planFlight } from '../src/core/flight.js';
import { flightTime, onWay, progress, shipOver } from '../src/core/ship.js';
import { jetRun, passSpeed } from '../src/sim/salvo.js';

const ARENAS = [[3000, 3000], [4000, 6000], [6000, 6000]].map(([w, h]) => ({ w, h }));

test('the ship hangs outside every arena, high in view from all of it', () => {
  for (const arena of ARENAS) {
    const s = shipOver(arena);
    assert.equal(shipOver(arena), s, 'placed once');
    for (const [x, y] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) {
      const up = (Math.atan2(s.y, Math.hypot(s.x - arena.w * x, s.z - arena.h * y)) * 180) / Math.PI;
      assert.ok(up > 20 && up < 52, `${arena.w}x${arena.h} from ${x}, ${y}: ${up.toFixed(0)} degrees up`);
    }
    for (const p of Object.values(s.ports).flat()) assert.ok(Object.values(p).every(Number.isFinite));
  }
});

test('what falls leaves its port, lands on the spot when its time is up and never dips below it on the way', () => {
  const from = shipOver(ARENAS[1]).ports.bays[0], at = {};
  for (const kind of Object.keys(SHIP.falls)) {
    const flight = flightTime(kind, 2);
    assert.equal(progress(kind, flight + 0.01, flight), -1, 'still aboard');
    assert.equal(progress(kind, 0, flight), -1, 'down');
    let last = from.y + 1;
    for (let left = flight; left > 0; left -= flight / 40) {
      const u = progress(kind, left, flight);
      onWay(kind, from, 900, 40, 1200, u, at);
      assert.ok(at.y < last && at.y >= 40, `${kind} at ${u}`);
      last = at.y;
    }
    onWay(kind, from, 900, 40, 1200, 0, at);
    assert.deepEqual([at.x, at.y, at.z], [from.x, from.y, from.z]);
    onWay(kind, from, 900, 40, 1200, 1, at);
    assert.deepEqual([at.x, at.y, at.z], [900, 40, 1200]);
  }
});

test('nothing takes longer to fall than its strike takes to land', () => {
  for (const def of Object.values(STRIKES)) for (const kind of Object.keys(SHIP.falls)) assert.ok(flightTime(kind, def.delay) <= def.delay);
  assert.ok(STRIKES.barrage.delay >= SHIP.falls.shell.flight && STRIKES.cluster.delay >= SHIP.falls.shell.flight);
});

test('strike planes fly in and off in wide banked turns, without a jump, and straight along their lane', () => {
  const { radius, maxBank, seen } = SHIP.aircraft, dt = 1 / 60;
  for (const def of Object.values(STRIKES).filter((d) => d.jet)) {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * 2 * Math.PI, run = jetRun({ x: 2000, y: 3000, dirX: Math.cos(a), dirY: Math.sin(a) }, def);
      const way = planFlight(run, k % 2, shipOver(ARENAS[1]), 300), speed = passSpeed(def), last = {}, at = {};
      way(-seen.before, 0, last);
      for (let t = -seen.before + dt; t < run.dur + seen.after; t += dt) {
        way(t, 0, at);
        const step = Math.hypot(at.x - last.x - at.dx * dt, at.y - last.y - at.dy * dt, at.z - last.z - at.dz * dt);
        const turn = Math.acos(Math.min(1, (at.dx * last.dx + at.dz * last.dz) / Math.hypot(at.dx, at.dz) / Math.hypot(last.dx, last.dz))) / dt;
        assert.ok(step < 1, `no jump at ${t}: ${step}`);
        assert.ok(turn < (speed / radius) * 1.02 && Math.abs(at.bank) <= maxBank + 1e-6, `a gentle turn at ${t}: ${turn}`);
        Object.assign(last, at);
      }
      way(run.lead, 0, at);
      assert.ok(Math.hypot(at.x - 2000, at.z - 3000) < 1e-6 && at.bank === 0, 'over the beacon, wings level, when the drops begin');
    }
  }
});
