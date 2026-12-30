// The planes of a strike (sim/planes.ts, core/flight/sortie.ts): how high they fly, over what, how their bombs come down, and what they do when the ship is gone meanwhile.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARMADA, BREACH, ENEMIES, FLIGHT, FX, GAME, SHIP, STRIKES } from '../src/config/index.ts';
import { planFlight } from '../src/core/flight/sortie.ts';
import { runNow } from '../src/core/tasks.ts';
import { buildBomberModel, buildFighterModel } from '../src/render/models.ts';
import { roofOver } from '../src/core/world/roof.ts';
import { moveShip } from '../src/core/flight/ship.ts';
import { launchStrike } from '../src/sim/calls.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { createGunShip } from '../src/sim/gunnery.ts';
import { bombAt, planeTop } from '../src/sim/planes.ts';
import { bombEnd } from '../src/sim/reach.ts';
import { jetRun, passSpeed } from '../src/sim/salvo.ts';
import { heightAt } from '../src/sim/terrain.ts';
import { callWing } from '../src/sim/wing.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const { airstrike, strafe } = STRIKES, dt = GAME.fixedDt;

test('they fly high over the ground, the roof of the pit and the tallest giant', () => {
  const plain = createWorld(5, { seed: 3 }), at = { x: 1500, y: 1500 }, over = (w, def, dy = -1) => planeTop(w, def, at, 0, dy) - heightAt(w.map, at.x, at.y);
  plain.enemies.length = 0;
  assert.ok(over(plain, airstrike) >= 2200 && over(plain, airstrike) <= 2700, `${over(plain, airstrike)}`);
  assert.ok(over(plain, strafe) < 1300, 'a fighter comes lower, for its guns');
  const giant = spawnEnemy(plain, 'massif', 2600, 2600);
  assert.ok(planeTop(plain, strafe, at, 0, -1) >= heightAt(plain.map, giant.x, giant.y) + ENEMIES.massif.height * FLIGHT.crown + FLIGHT.clear);
  const pit = createWorld('breach', { seed: 7 }), y = pit.roof.south + 200, run = jetRun({ x: 2100, y, dirX: 0, dirY: -1 }, strafe);
  for (const def of [strafe, airstrike]) {
    const top = planeTop(pit, def, { x: 2100, y }, 0, -1);
    for (let u = 0; u <= 1; u += 0.05) {
      const py = run.y0 + (run.y1 - run.y0) * u;
      if (py < pit.roof.south) assert.ok(top > roofOver(2100, py) + 100, 'clear of the roof all along the lane');
    }
  }
});

test('the first bomb lands about as long after the call as ever, and the planes have time to come', () => {
  const world = createWorld(5, { seed: 3 });
  world.enemies.length = world.allies.length = 0;
  world.events.drain();
  launchStrike(world, 'airstrike', 1500, 1500, 1, 0);
  let t = 0;
  while (!world.events.drain().some((ev) => ev.type === 'explosion' && ev.source === 'airstrike')) { stepWorld(world, emptyInput(), dt); assert.ok((t += dt) < 10); }
  assert.ok(Math.abs(t - 4.5) < 0.5, `${t} s`);
  assert.ok(airstrike.jet.lead / passSpeed(airstrike) >= FLIGHT.bomb.fall, 'they are let go over the lane, not in the turn');
  for (const def of [airstrike, strafe]) assert.ok(Math.abs(passSpeed(def) / ARMADA.wing.speed - 1) < 0.01, 'as fast as the wing of the ark');
});

test('a bomb leaves its plane, falls ever faster and lands where it should', () => {
  const [p, q, r] = [FLIGHT.bomb.fall, FLIGHT.bomb.fall / 2, 0].map((left) => bombAt(100, 5, 200, 0, -1, 880, 2300, left, {}));
  assert.deepEqual([p.y, r.x, r.y, r.z], [2300, 100, 5, 200]);
  assert.ok(p.y - q.y < q.y - r.y && p.z > q.z && q.z > r.z);
});

test('bombs that come out from over the roof end on it, those thrown toward it land before it', () => {
  const w = createWorld('breach', { seed: 7 }), y = w.roof.south + 60, end = (dirY) => ({ ...bombEnd(w, airstrike, 0, dirY, planeTop(w, airstrike, { x: 2100, y }, 0, dirY), 2100, y) });
  const south = end(1), north = end(-1);
  assert.ok(!north.stopped && north.y === y);
  assert.ok(south.stopped && south.y < w.roof.south && south.lift > 300, JSON.stringify(south));
});

test('planes on their way when the ship jumps fly on without a leap', () => {
  const { w, h } = { w: BREACH.arena[0], h: BREACH.arena[1] }, run = jetRun({ x: 2100, y: 6000, dirX: 1, dirY: 0 }, airstrike);
  for (const gone of [-1.5, 0.5, run.dur + 1, run.dur + 2.5]) {
    const ship = createGunShip({ w, h }, SHIP.places), way = planFlight(run, ship, 2400, 4), now = {}, before = way(-3.5, 0, {});
    const ends = (at) => Math.hypot(at.x - ship.ports.hangar[0].x, at.z - ship.ports.hangar[0].z);
    let moved = false, last = null;
    for (let t = -3.5; t < run.dur + SHIP.aircraft.home; t += dt) {
      if (!moved && t >= gone) { moveShip(ship, 4, 0); moved = true; }
      way(t, 0, now);
      const step = Math.hypot(now.x - before.x, now.y - before.y, now.z - before.z), v = Math.hypot(now.dx, now.dy, now.dz) * dt;
      assert.ok(step < v * 4 + 260, `a step of ${step.toFixed(0)} at ${t.toFixed(2)} s, gone at ${gone}`);
      last = Object.assign(before, now);
    }
    if (gone < run.dur) assert.ok(ends(last) < 400, 'home to where the ship is by now');
  }
});

test('escorts keep out of a giant', () => {
  const w = createWorld(5, { seed: 3 }), p = w.player;
  w.enemies.length = w.allies.length = 0;
  const e = spawnEnemy(w, 'massif', p.x + 300, p.y);
  e.stun = Infinity;
  callWing(w, w.arsenal.wing);
  for (let t = 0; t < 8; t += dt) {
    p.hp = p.maxHp;
    p.aim = t;
    stepWorld(w, emptyInput(), dt);
    if (t > 4) for (const c of w.wings[0]?.craft ?? []) assert.ok(Math.hypot(c.x - e.x, c.y - e.y) > ENEMIES.massif.radius - 1 || c.z > heightAt(w.map, e.x, e.y) + ENEMIES.massif.height, 'none in it');
  }
});

test('there is air between the wings of planes that fly abreast, and their lights sit where the model has them', () => {
  const { craft } = FX.strike.jet, models = { fighter: runNow(buildFighterModel()), bomber: runNow(buildBomberModel()) };
  for (const [name, { body }] of Object.entries(models)) {
    const { scale, tail, wing } = craft[name];
    body.computeBoundingBox();
    const { min, max } = body.boundingBox;
    assert.ok(Math.abs(max.z - wing.half) < 6 && Math.abs(min.z + wing.half) < 6, `${name}: wingtips at ${max.z}`);
    assert.ok(tail > 0 && -tail > min.x - 5 && tail > 100, `${name}: engines at the stern`);
    if (craft[name].apart) assert.ok(craft[name].apart > 2 * max.z * scale + 40, `${name}s have ${craft[name].apart} to themselves`);
  }
  const { formation, jet } = STRIKES.airstrike, behind = passSpeed(STRIKES.airstrike) * formation.follow, { min, max } = models[jet.craft].body.boundingBox;
  assert.ok(behind > 1.3 * (max.x - min.x), `the second wave is ${behind} behind the first`);
});
