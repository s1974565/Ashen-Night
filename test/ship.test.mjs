import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPENING, PLAYER, SHIP, STRIKES } from '../src/config/index.ts';
import { planFlight } from '../src/core/flight/sortie.ts';
import { SHIP_THERE, TOUCH_TIME, shipLeaves } from '../src/core/flight/opening.ts';
import { aboard, flightTime, onWay, progress, shipAt, shipOver, swingShip } from '../src/core/flight/ship.ts';
import { startOpening } from '../src/sim/player.ts';
import { jetRun } from '../src/sim/salvo.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const ARENAS = [[3000, 3000], [4000, 6000], [6000, 6000]].map(([w, h]) => ({ w, h }));

test('the ship hangs outside every arena, high in view from all of it', () => {
  for (const arena of ARENAS) {
    const s = shipOver(arena);
    for (const [x, y] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) {
      const up = (Math.atan2(s.y, Math.hypot(s.x - arena.w * x, s.z - arena.h * y)) * 180) / Math.PI;
      assert.ok(up > 20 && up < 52, `${arena.w}x${arena.h} from ${x}, ${y}: ${up.toFixed(0)} degrees up`);
    }
    for (const p of Object.values(s.ports).flat()) assert.ok(Object.values(p).every((v) => Number.isFinite(v) && v));
  }
});

test('the ship lets the player go from its bay, sails off heavily, and is out of sight wherever it jumps', () => {
  const ship = shipOver(ARENAS[1]), berth = { x: 100, y: 2000, z: 300, yaw: 0.7, ...shipLeaves(0, -1, {}) }, at = shipAt(ship, berth, {}), bay = {};
  aboard(at, SHIP.ports.bays[OPENING.berth.bay], bay);
  assert.ok(Math.hypot(bay.x - 100, bay.y - 2000, bay.z - 300) < 1e-6);
  const { wait, go, gone, come } = OPENING.jump, fall = TOUCH_TIME - OPENING.hold, dt = 1 / 60;
  let last = null;
  for (let t = 0; t < fall + SHIP_THERE + OPENING.jump.settle + 1; t += dt) {
    const landed = t - fall;
    Object.assign(berth, shipLeaves(t, landed, {}));
    const now = shipAt(ship, berth, {}), speed = last && Math.hypot(now.x - last.x, now.y - last.y, now.z - last.z) / dt;
    const jumps = landed > wait && landed < wait + go + gone + come;
    if (last && !jumps) assert.ok(speed < 1000, `${speed.toFixed(0)} units/s at ${t.toFixed(2)}`);
    if (last && speed > 1e6) assert.equal(berth.seen, 0, 'from above the drop to its place unseen');
    last = now;
  }
  assert.deepEqual([last.x, last.y, last.z, last.yaw], [ship.x, ship.y, ship.z, ship.yaw]);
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

test('strike planes come out of the hangar, fly straight along their lane and go back into it, in turns they can fly and without a jump', () => {
  const { rate, maxBank, home } = SHIP.aircraft, dt = 1 / 120;
  for (const def of Object.values(STRIKES).filter((d) => d.jet)) {
    for (const arena of ARENAS) {
      for (let k = 0; k < 12; k++) {
        const ship = shipOver(arena), [door] = ship.ports.hangar, out = PLAYER.beacon.minFlight + def.delay, from = `${arena.w}, ${k * 30} degrees`;
        const a = (k / 12) * 2 * Math.PI, run = jetRun({ x: 2000, y: 1500, dirX: Math.cos(a), dirY: Math.sin(a) }, def), way = planFlight(run, ship, 400, out), at = {};
        const last = { ...way(-out, 75, at) }, gap = () => Math.hypot(at.x - door.x, at.y - door.y, at.z - door.z);
        assert.ok(gap() < 1, `from the hangar: ${from}`);
        for (let t = -out + dt; t < run.dur + home; t += dt) {
          way(t, 75, at);
          const step = Math.hypot(at.x - last.x - at.dx * dt, at.y - last.y - at.dy * dt, at.z - last.z - at.dz * dt), speed = Math.hypot(at.dx, at.dy, at.dz);
          assert.ok(step < speed * dt * 0.25 + 1, `no jump at ${t}: ${step} (${from})`);
          assert.ok(Math.abs(at.turn) < rate * 1.01 && Math.abs(at.bank) <= maxBank * 1.01, `a turn it can fly at ${t}: ${at.turn} (${from})`);
          assert.ok(at.y > 399, `never below its lane at ${t} (${from})`);
          Object.assign(last, at);
        }
        way(run.lead, 0, at);
        assert.ok(Math.hypot(at.x - 2000, at.z - 1500) < 1e-6 && at.bank === 0, 'over the beacon, wings level, when the drops begin');
        swingShip(ship, 0.02); // it sails on while they are out
        way(run.dur + home, 75, at);
        assert.ok(gap() < 1, `back in the hangar: ${from}`);
      }
    }
  }
});

test('craft leave only a ship that has come back from the drop, and their strike is as much later', () => {
  for (const id of ['strafe', 'wing']) {
    const world = createWorld(1, { seed: 3 }), { player: p } = world, called = [];
    startOpening(world, 0);
    while (world.opening) stepWorld(world, emptyInput(), 1 / 60);
    const there = SHIP_THERE - OPENING.clamps;
    for (let i = 0; i < 2; i++) { // right after the landing, and once the ship is there
      world.events.drain();
      world.call.ready = id;
      stepWorld(world, { ...emptyInput(), throwPressed: true, tx: p.x + 400, ty: p.y }, 1 / 60);
      const thrown = world.time, { flight } = world.events.drain().find((ev) => ev.type === 'throw');
      let beacon = null;
      while (!beacon) { stepWorld(world, emptyInput(), 1 / 60); beacon = world.events.drain().find((ev) => ev.type === 'beacon'); }
      called.push({ ...beacon, leaves: thrown + flight + beacon.delay - (id === 'strafe' ? flight + STRIKES[id].delay : 0) });
      while (world.time < there + 1) stepWorld(world, emptyInput(), 1 / 60);
    }
    assert.ok(called[0].leaves > there - 0.05, `${id} leaves ${called[0].leaves} s after the clamps let go`);
    assert.ok(Math.abs(called[1].delay - STRIKES[id].delay) < 1e-9, 'no later than usual afterwards');
  }
});
