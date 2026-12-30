import test from 'node:test';
import assert from 'node:assert/strict';
import { CARRIER, ENEMIES, FINALE, MISSIONS, PICKUP, VISUALS } from '../src/config/index.ts';
import { carrierAt, riderAt } from '../src/core/flight/carrier.ts';
import { behindGate, besideGate } from '../src/core/world/gate.ts';
import { missionResult } from '../src/sim/director.ts';
import { breakDawn } from '../src/sim/director/dawn.ts';
import { headingAt, pickupSpot } from '../src/sim/director/carrierplaces.ts';
import { bombard, callFleet } from '../src/sim/fleet.ts';
import { fellEnemy, hurtPlayer } from '../src/sim/combat.ts';
import { spawnEnemy } from '../src/sim/enemies/body.ts';
import { heightAt, obstaclesNear } from '../src/sim/terrain.ts';
import { inFlight } from '../src/sim/player.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const DT = 1 / 30, WITH_LIFT = Object.keys(MISSIONS).filter((id) => MISSIONS[id].lift);
const step = (world, input = {}) => { stepWorld(world, { ...emptyInput(), ...input }, DT); return world.events.drain(); };

/** A night whose day breaks now, with everything on the field that stands there from the start. */
function atDawn(id) {
  const world = createWorld(+id || id, { seed: 5 });
  world.time = Math.max(world.time, MISSIONS[id].duration || 60);
  world.player.hp = world.player.maxHp = 1e9;
  if (world.metAt === null) world.metAt = world.time;
  breakDawn(world);
  if (!world.after) { for (const e of [...world.enemies]) fellEnemy(world, e, 'dawn'); step(world); }
  while (!world.lift) step(world); // on the last night it takes its time
  return world;
}

test('every night of the story ends with a ride home', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(MISSIONS).filter(([id]) => +id).map(([id, m]) => [id, m.lift])), { 1: 'clear', 2: 'now', 3: 'now', 4: 'now', 5: 'now', 6: 'clear', 7: 'clear' });
});

for (const id of WITH_LIFT) test(`night ${id}: a carrier waits as long as the player likes, takes them up, and only then is it over`, () => {
  const world = atDawn(id), { lift, player: p } = world, seen = [];
  assert.ok(world.after && lift, 'the night is won and a carrier is on its way');
  assert.ok(missionResult(world).won);
  const { pickup } = world.map.anchors, [cx, cy, within] = pickup ? [...pickup, PICKUP.around[1]] : [p.x, p.y, PICKUP.near[1]]; // on the first night by the square of the village
  assert.ok(Math.hypot(lift.x - cx, lift.y - cy) < within + 1);
  const until = (done, input) => { for (let i = 0; i < 4000 && !done(); i++) seen.push(...step(world, input)); };
  until(() => lift.state === 'waiting');
  for (let i = 0; i < 40 / DT; i++) seen.push(...step(world));
  assert.equal(lift.state, 'waiting', 'no hurry');
  assert.equal(world.status, 'running');
  // under it for a moment, away, and back
  Object.assign(p, { x: lift.x + 20, y: lift.y });
  until(() => lift.board > 0.5);
  p.x += lift.r * 2;
  until(() => lift.board === 0);
  assert.equal(lift.from, null);
  p.x = lift.x + 20;
  until(() => world.status !== 'running');
  assert.equal(world.status, 'won');
  assert.ok(p.z > PICKUP.ride.rise * 0.5, `carried up: ${p.z}`);
  const order = ['liftHere', 'liftGrab', 'liftLatch', 'liftAway', 'missionWon'].map((type) => seen.findIndex((ev) => ev.type === type));
  assert.ok(order.every((at, i) => at >= 0 && (!i || at > order[i - 1])), `${order}`);
  assert.equal(seen.filter((ev) => ev.type === 'missionWon').length, 1);
  assert.equal(missionResult(world).time, Math.round(world.after.at), 'looking around is not counted');
});

test('on the last night the carrier waits until the fleet has swept away all who are left, and then comes soon', () => {
  const world = createWorld(7, { seed: 5, swarm: 0.4 }), { player: p, mission: { liftAfter } } = world, until = (done) => { for (let i = 0; i < 6000 && !done(); i++) { p.hp = p.maxHp; step(world); } };
  Object.assign(world.finale, { index: 1, stage: FINALE.stages[1], t: Infinity }); // the stages before the fleet have had their time
  until(() => world.finale.stage.id === 'flood');
  callFleet(world);
  until(() => world.finale.stage.id === 'relief');
  bombard(world, p.x, p.y - 700, 0, -1);
  world.finale.t = world.finale.stage.ends;
  until(() => world.dawn);
  assert.ok(!world.after && !world.lift && !world.tide.sends.length && world.dawn.left, 'not won while anybody is left, and nobody new sets off');
  until(() => world.after);
  assert.ok(!world.dawn.left && !world.tide.left && !world.lift);
  until(() => world.lift);
  assert.ok(Math.abs(world.time - world.after.at - liftAfter) < 0.1);
  until(() => world.lift.state === 'waiting');
  Object.assign(p, { x: world.lift.x, y: world.lift.y });
  until(() => world.status !== 'running');
  assert.ok(world.status === 'won' && missionResult(world).won);
});

test('once won, a night is not lost any more: not by the player falling, not by what falls after', () => {
  const world = atDawn('2'), { player: p } = world;
  for (const s of world.structures) s.hp = 0;
  p.mode = 'pilot';
  p.hp = 1e-3;
  world.reinforcements = 0;
  world.enemies.length = 0;
  for (let i = 0; i < 20 / DT; i++) step(world);
  assert.equal(world.status, 'running');
  assert.ok(world.after);
});

test('a pilot thrown into the air no longer flies once the carrier has taken hold of them, or once they have fallen', () => {
  const hurt = (world) => { Object.assign(world.player, { hp: 1, iframes: 0 }); hurtPlayer(world, 1e12); };
  const world = atDawn('4'), { lift, player: p } = world, night = createWorld(4, { seed: 5 });
  while (lift.state === 'coming') step(world);
  Object.assign(p, { x: lift.x, y: lift.y, maxHp: 100 });
  hurt(world);
  assert.ok(inFlight(p) && p.thrusts > 0);
  lift.board = 1;
  step(world);
  assert.deepEqual([lift.state, p.mode, inFlight(p)], ['reel', 'dropping', false]);
  hurt(night);
  assert.ok(inFlight(night.player));
  hurt(night);
  assert.deepEqual([night.player.mode, inFlight(night.player)], ['dropping', false]);
});

test('the ride can be cut short, but never the look around', () => {
  const world = atDawn('4'), { lift, player: p } = world;
  while (lift.state === 'coming') step(world, { jump: true });
  Object.assign(p, { x: lift.x, y: lift.y });
  while (lift.state !== 'away') step(world);
  let t = 0;
  while (world.status === 'running') { step(world, { jump: true }); t += DT; }
  assert.ok(t < PICKUP.ride.deaf + PICKUP.ride.fade + 0.5, `${t} s`);
});

test('the carrier has room for a tank under it, hangs clear of a machine, and never jolts', () => {
  const { bay, scale, nozzle } = VISUALS.carrier, eye = 60; // the height of a machine
  assert.ok(bay.edge * scale + PICKUP.hover > eye * 1.8 && bay.half * scale * 2 > 90);
  assert.ok(nozzle[0] * scale * 2 > 200, 'its engines stand far apart');
  const world = atDawn('5'), { lift } = world, at = {}, rider = {};
  let last = null;
  const speedOf = (o) => { const v = last ? Math.hypot(o.x - last.x, o.y - last.y, o.z - last.z) / DT : 0; last = { ...o }; return v; };
  for (let i = 0; i < (CARRIER.arrive + 6) / DT; i++) {
    step(world);
    const v = speedOf(carrierAt(lift.carrier, world.ship, at));
    if (lift.state === 'waiting') assert.ok(v < 30 && at.y - heightAt(world.map, at.x, at.z) > PICKUP.hover * 0.6, `${v}`);
  }
  Object.assign(world.player, { x: lift.x, y: lift.y });
  while (!lift.from) step(world);
  last = null;
  const { x, y, yaw } = { ...carrierAt(lift.carrier, world.ship, at) };
  for (let was = 0, i = 0, high = y; world.status === 'running'; i++) {
    step(world);
    carrierAt(lift.carrier, world.ship, at);
    assert.ok(at.x === x && at.z === lift.y && at.yaw === yaw && at.pitch === 0, 'straight up, and it turns nowhere');
    if (lift.t > 2 && lift.state === 'away') assert.ok(at.y > high);
    high = at.y;
    const v = speedOf(riderAt(lift, world.ship, rider));
    if (i > 1 && world.status === 'running') assert.ok(Math.abs(v - was) < 90, `from ${was} to ${v} units/s in one step`);
    was = v;
  }
});

test('in the canyon it finds a place where its whole length hangs clear of the rock', () => {
  const world = createWorld(3, { seed: 7 }), p = world.player;
  for (const [x, y] of [[p.x, p.y], ...world.enemies.filter((_, i) => i % 40 === 0).slice(0, 6).map((e) => [e.x, e.y])]) {
    Object.assign(p, { x, y });
    assert.notEqual(headingAt(world, ...pickupSpot(world)), null, `from ${x | 0}, ${y | 0}`);
  }
});

test('while a giant walks near its place the carrier waits high above, and comes down once that has fallen or a minute has gone', () => {
  for (const kill of [true, false]) {
    const world = atDawn('5'), { lift } = world, high = () => carrierAt(lift.carrier, world.ship, {}).y - lift.z;
    const giant = spawnEnemy(world, 'colossus', lift.x + 900, lift.y);
    const wait = (s) => { for (let i = 0; i < s / DT && lift.state === 'coming'; i++) { giant.hp = giant.maxHp; giant.stun = 9; step(world); } };
    wait(25);
    assert.ok(lift.waits && lift.state === 'coming' && high() > PICKUP.wait.high, `${high()}`);
    if (kill) fellEnemy(world, giant, 'strike');
    wait(kill ? CARRIER.arrive + 2 : PICKUP.wait.time);
    assert.equal(lift.state, 'waiting');
    assert.ok(!lift.waits && high() < PICKUP.hover * 1.3);
  }
});

test('no large wreck that still lies there hides it, and a colossus does not lie there for long', () => {
  const world = createWorld(5, { seed: 3 }), { player: p } = world, [x, y] = pickupSpot(world);
  const between = { x: p.x + (x - p.x) * 0.6, y: p.y + (y - p.y) * 0.6, r: 150 };
  world.remains.push({ ...between, until: world.time + 1 });
  assert.deepEqual(pickupSpot(world), [x, y]);
  world.remains.push({ ...between, until: Infinity });
  const [u, v] = pickupSpot(world), k = Math.max(0, Math.min(1, ((between.x - p.x) * (u - p.x) + (between.y - p.y) * (v - p.y)) / ((u - p.x) ** 2 + (v - p.y) ** 2)));
  assert.ok(Math.hypot(p.x + (u - p.x) * k - between.x, p.y + (v - p.y) * k - between.y) >= between.r);
  fellEnemy(world, spawnEnemy(world, 'colossus', 3000, 1800), 'strike');
  const { stands, goes } = ENEMIES.colossus.lies;
  assert.equal(world.remains.at(-1).until, world.time + stands + goes);
});

test('it comes down in the open, however far that is, and not by the wreck of a massif at the dam', () => {
  const world = createWorld(4, { seed: 3 }), { player: p, map, nav } = world, { reach } = ENEMIES.massif.lies;
  for (const gate of world.structures.filter((s) => s.door)) for (const ahead of [300, 540, 900]) for (const at of [-250, 80]) {
    const [x, y] = besideGate(gate, 0, -ahead);
    world.remains = [{ x, y, r: reach, until: Infinity }];
    [p.x, p.y] = besideGate(gate, 0, at);
    for (let t = 0; t < 4; t += 0.05) nav.update(world, 0.05);
    const [u, v] = pickupSpot(world), said = `${gate.x | 0},${gate.y | 0} ${ahead} ${at}`;
    assert.ok(Math.hypot(u - x, v - y) > reach + PICKUP.hull.along[0], `${said}: by the wreck`);
    assert.ok(nav.way(u, v) < 4000, `${said}: ${nav.way(u, v)} to walk`);
    obstaclesNear(map, u, v, PICKUP.span, (o) => assert.ok(!(o.height > PICKUP.low), `${said}: ${o.kind} beside it`));
  }
});

test('at the dam the carrier comes down on the player’s side of a door that is shut', () => {
  for (const seed of [3, 4, 5]) {
    const world = createWorld(4, { seed }), [gate] = world.structures, back = (s) => behindGate(gate, s.x, s.y);
    for (const along of [-0.6, 0, 0.6]) {
      const [x, y] = besideGate(gate, along * gate.half, 40);
      Object.assign(world.player, { x, y });
      const [u, v] = pickupSpot(world);
      assert.ok(back({ x: u, y: v }) > 0, `seed ${seed}: ${Math.round(back({ x: u, y: v }))}`);
    }
  }
});
