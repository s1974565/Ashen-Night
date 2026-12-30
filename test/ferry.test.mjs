// The carriers that fetch the machines that are left once a night is won (src/sim/director/ferry.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALLIES, CARRIER, FERRY, MISSIONS, SURFACE_ID, VISUALS } from '../src/config/index.ts';
import { alongHull, carrierAt, footOf, fromHull, grippedAt, rampAt, wayUp } from '../src/core/flight/carrier.ts';
import { missionResult } from '../src/sim/director.ts';
import { breakDawn } from '../src/sim/director/dawn.ts';
import { fitsIn } from '../src/sim/director/ferryhold.ts';
import { fellEnemy } from '../src/sim/combat.ts';
import { spawnAlly } from '../src/sim/allies.ts';
import { spawnEnemy } from '../src/sim/enemies/body.ts';
import { heightAt, overlapsObstacle, surfaceAt } from '../src/sim/terrain.ts';
import { vehiclesOf } from '../src/sim/vehicles.ts';
import { buildAllyModel } from '../src/render/models.ts';
import { runNow } from '../src/core/tasks.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const DT = 1 / 30;
const step = (world, input = {}) => { stepWorld(world, { ...emptyInput(), ...input }, DT); return world.events.drain(); };

/** A night that is won now with nobody of the swarm left; crew: [[type, how many]] beside its own machines, or in their place (alone), within `spread` of the player. */
function won(id, crew, { alone = false, spread = 400, seed = 5 } = {}) {
  const world = createWorld(id, { seed }), { player: p, rng } = world;
  if (alone) world.allies.length = 0;
  p.hp = p.maxHp = 1e9;
  for (const [type, n] of crew) for (let i = 0; i < n; i++) spawnAlly(world, type, p.x + rng.range(-spread, spread), p.y + rng.range(-spread, spread), { mode: 'hold', crew: true });
  world.time = Math.max(world.time, MISSIONS[id].duration || 60);
  world.metAt ??= world.time;
  breakDawn(world);
  for (const e of [...world.enemies]) fellEnemy(world, e, 'dawn');
  while (!world.after) step(world);
  return world;
}

/** Runs until all have been fetched, `each` after every step; returns what happened. */
function fetchAll(world, each = () => {}, most = 200) {
  const seen = [], until = world.time + most, busy = () => !world.ferry || world.allies.length || world.ferry.queue.length || world.ferry.out.length;
  while (busy() && world.time < until && world.status === 'running') {
    seen.push(...step(world));
    each(world);
  }
  assert.equal(world.allies.length, 0, 'nobody is left behind');
  return seen;
}

test('a hold takes so many light ones, a walker the room of several, and never more than there is', () => {
  const room = fitsIn(), many = (n, type) => { let k = 0; for (let i = 0; i < n; i++) k += room({ type }); return k; };
  const { front, lanes, places, pitch, takes } = FERRY.hold;
  assert.equal(many(2, 'walker'), 2);
  assert.equal(many(60, 'trooper'), lanes.length * places - 2 * takes.walker);
  assert.equal(many(1, 'launcher'), 0);
  assert.ok(Object.values(takes).every((n) => places % n === 0));
  assert.ok(front - places * pitch > FERRY.ramp.hinge, 'the last of them stands before the ramp that shuts behind it');
});

for (const id of [1, 2, 3, 5, 6]) test(`night ${id}: all that are left are fetched, few carriers at once, nobody is lost, and the player may stay`, () => {
  const world = won(id, [['trooper', 14], ['launcher', 4], ['walker', 3], ['tank', 1]]), fetched = new Set(), n = world.allies.length;
  let most = 0, holds = 0;
  const seen = fetchAll(world, () => {
    most = Math.max(most, world.ferry?.out.length ?? 0);
    for (const c of world.carriers) {
      if (c.job === 'hold' && !fetched.has(c)) { fetched.add(c); holds++; }
      assert.ok(!(c.job === 'hold' && !c.holds && c.ramp > 0), 'none lifts off with its ramp open');
    }
  });
  assert.ok(holds >= 1 && most <= FERRY.most, `${holds} with a hold, ${most} at once`);
  assert.equal(seen.filter((ev) => ev.type === 'allyDown').length, 0);
  assert.ok(seen.slice(seen.findIndex((ev) => ev.type === 'ferryCall')).every((ev) => !['tankWarn', 'chainBlast'].includes(ev.type) && ev.source !== 'topple'), 'what it throws over as it lands does no harm');
  assert.deepEqual(seen.filter((ev) => ev.type === 'ferryCall').map((ev) => ev.n), [n]);
  assert.equal(world.status, 'running');
  assert.ok(world.lift, 'the one for the player is still there');
});

test('who came back from the breakthrough is the same before and after they are fetched', () => {
  const world = won(6, [['trooper', 5], ['walker', 1], ['tank', 1]], { alone: true }), before = missionResult(world).machinesLeft;
  assert.deepEqual(before, { tank: 1, walker: 1, launcher: 0, trooper: 5 });
  fetchAll(world);
  assert.deepEqual(missionResult(world).machinesLeft, before);
});

test('where nobody is left none comes, and turrets stay', () => {
  const world = won(1, [], { alone: true }), guns = world.sentries.length;
  for (let i = 0; i < 20 / DT; i++) assert.ok(step(world).every((ev) => ev.type !== 'ferryCall'));
  assert.ok(world.carriers.every((c) => c.job === 'home') && world.sentries.length === guns);
});

test('they walk to the ramp and up it, never through the hull, and stand in the hold when it shuts', () => {
  const world = won(2, [['trooper', 10], ['walker', 2]], { alone: true }), last = new Map();
  let aboard = 0;
  fetchAll(world, () => {
    const { hull, ramp } = FERRY;
    for (const c of world.carriers) {
      if (c.job !== 'hold' || !c.down) continue;
      if (c.ramp === 0 && c.riders.length) {
        aboard = Math.max(aboard, c.riders.length);
        for (const { a } of c.riders) assert.ok(fromHull(c, a.x, a.y)[0] > ramp.hinge);
      }
      if (!c.holds) continue;
      assert.ok(vehiclesOf(world).length > 0, 'it bars the way');
      for (const a of world.allies) {
        const [ahead, right] = fromHull(c, a.x, a.y);
        assert.ok(ahead < ramp.hinge || ahead > hull.ahead || Math.abs(right) > hull.half - 1, `${a.type} in the hull at ${ahead | 0}, ${right | 0}`);
      }
      for (const { a } of c.riders) {
        const at = last.get(a), z = heightAt(world.map, a.x, a.y) + a.up;
        if (at) assert.ok(Math.hypot(a.x - at[0], a.y - at[1]) < ALLIES[a.type].speed * DT * 1.5 && Math.abs(z - at[2]) < 6, 'no jumps');
        last.set(a, [a.x, a.y, z]);
      }
    }
  });
  assert.equal(last.size, 12);
  assert.ok(aboard > 6, `${aboard} in one`);
});

test('it comes down on open ground, clear of the others, and its ramp reaches that', () => {
  for (const id of [1, 2, 3, 5]) {
    const world = won(id, [['trooper', 30]]), met = new Set();
    fetchAll(world, () => {
      for (const c of world.carriers) {
        if (c.job !== 'hold' || met.has(c)) continue;
        met.add(c);
        for (const o of world.carriers) if (o !== c && o.t < CARRIER.arrive) assert.ok(Math.hypot(o.x - c.x, o.y - c.y) >= FERRY.site.apart - 1);
        assert.notEqual(surfaceAt(world.map, c.x, c.y), SURFACE_ID.water);
      }
      for (const c of met) if (c.t === CARRIER.arrive && c.ramp === 1) {
        for (const [u, v] of FERRY.site.body) if (!c.hovers) assert.ok(!overlapsObstacle(world.map, ...alongHull(c, u, v), 20), 'nothing under it');
        const [x, y] = footOf(c), tip = c.z + FERRY.ramp.floor - Math.sin(rampAt(c)) * FERRY.ramp.long;
        assert.ok(Math.abs(tip - heightAt(world.map, x, y)) < 2, `${tip - heightAt(world.map, x, y)}`);
        assert.equal(wayUp(c, 7, 0), 7);
      }
    });
  }
});

test('a tank is taken by the grip from where it stands, without a jolt', () => {
  const world = won(2, [['tank', 1]], { alone: true, spread: 200 }), at = {}, seen = fetchAll(world, () => {
    const c = world.carriers.find((o) => o.from);
    if (!c) return;
    grippedAt(c, world.ship, at);
    if (c.t <= CARRIER.arrive + DT) assert.ok(Math.hypot(at.x - c.from.x, at.z - c.from.y) < 3);
    const hull = carrierAt(c, world.ship, {});
    if (c.t > CARRIER.arrive + CARRIER.wait) assert.ok(Math.hypot(at.x - hull.x, at.y - hull.y, at.z - hull.z) < 1);
  });
  assert.equal(seen.filter((ev) => ev.type === 'rampMoves').length, 0, 'none with a hold comes');
});

/** How far the body of a machine reaches from its middle, in units: {x: ahead, back, z: to a side}. */
function bodyOf(type) {
  const { body, height } = runNow(buildAllyModel(type, 0)), k = ALLIES[type].height / height;
  body.computeBoundingBox();
  const { min, max } = body.boundingBox;
  return { x: max.x * k, back: -min.x * k, z: Math.max(max.z, -min.z) * k };
}

test('a full hold: as many as there is room for, none in another, all aboard within seconds', () => {
  for (const mix of [['trooper'], ['launcher', 'trooper', 'walker'], ['walker']]) {
    const world = won(2, [], { alone: true }), { player: p, rng } = world, room = fitsIn();
    for (let i = 0; ; i++) {
      const type = mix[i % mix.length];
      if (!room({ type })) break;
      spawnAlly(world, type, p.x + rng.range(-260, 260), p.y + rng.range(-260, 260), { mode: 'hold', crew: true });
    }
    const n = world.allies.length;
    let opened = 0, full = null, t = 0;
    fetchAll(world, () => {
      const c = world.carriers.find((o) => o.job === 'hold' && o.ramp > 0);
      if (c?.ramp === 1) opened ||= world.time;
      if (!full && c?.riders.length === n && c.riders.every((r) => r.s === r.place)) { full = c.riders.map(({ a }) => ({ type: a.type, at: fromHull(c, a.x, a.y) })); t = world.time - opened; }
    });
    assert.ok(full && t < 12, `${n} of ${mix}: ${t} s`);
    for (const [i, a] of full.entries()) for (const b of full.slice(i + 1)) {
      const A = bodyOf(a.type), B = bodyOf(b.type), [front, back, f, r] = a.at[0] > b.at[0] ? [a, b, B, A] : [b, a, A, B];
      assert.ok(Math.abs(a.at[1] - b.at[1]) > A.z + B.z || front.at[0] - r.back > back.at[0] + f.x, `${a.type} ${a.at.map(Math.round)} in ${b.type} ${b.at.map(Math.round)}`);
    }
  }
});

test('whoever cannot get there holds nobody up: a grip fetches it where it stands', () => {
  const world = won(2, [['trooper', 6]], { alone: true }), [stuck] = world.allies, { x, y } = stuck;
  let hold = null, left = 0;
  fetchAll(world, () => {
    if (world.allies.includes(stuck)) Object.assign(stuck, { x, y, vx: 0, vy: 0 });
    hold ??= world.carriers.find((c) => c.job === 'hold');
    if (hold && !hold.holds) left ||= world.time;
  });
  assert.ok(left > 0 && stuck.ai.stray);
});

test('it goes nowhere near what is left of the swarm at first, but not for ever', () => {
  const world = won(2, [['trooper', 6]], { alone: true, spread: 100 }), { player: p } = world, wild = spawnEnemy(world, 'beetle', p.x + 700, p.y);
  world.after.calm = true;
  const hold = () => { Object.assign(wild, { x: p.x + 700, y: p.y, hp: wild.maxHp, stun: 9 }); step(world); };
  for (let t = 0; t < FERRY.beset.time * 0.6; t += DT) hold();
  assert.ok(world.carriers.every((c) => c.job === 'home'));
  for (let t = 0; t < FERRY.beset.time; t += DT) hold();
  assert.ok(world.carriers.some((c) => c.job !== 'home') || !world.allies.length);
});

test('the player may leave before they do, and then they come as well', () => {
  const world = won(2, [['trooper', 8]]), { lift, player: p } = world;
  while (lift.state === 'coming') step(world);
  Object.assign(p, { x: lift.x, y: lift.y });
  while (!lift.from) step(world);
  while (world.status === 'running') step(world);
  assert.equal(world.status, 'won');
  assert.ok(world.ferry);
});

test('the player is no more in the way of one that comes down than it of them', () => {
  const world = won(2, [['trooper', 5]], { alone: true }), { player: p } = world;
  let c = null;
  while (!(c = world.carriers.find((o) => o.job === 'hold'))) step(world);
  Object.assign(p, { x: c.x, y: c.y });
  let hovered = 0;
  while (!c.down) { step(world); hovered = c.hovered; }
  assert.ok(hovered > 0 && hovered <= FERRY.under.time + DT);
  for (let i = 0; i < 10; i++) step(world);
  const [ahead, right] = fromHull(c, p.x, p.y);
  assert.ok(ahead < FERRY.ramp.hinge || ahead > FERRY.hull.ahead || Math.abs(right) >= FERRY.hull.half, 'beside it, not in it');
});

test('the hull that is drawn and the one that bars the way agree', () => {
  const { scale, bay, nozzle } = VISUALS.carrier, { ramp, hull } = FERRY;
  assert.ok(ramp.half < bay.half * scale && hull.half >= bay.half * scale && nozzle[0] * scale < hull.ahead);
  assert.ok(ALLIES.walker.height < bay.roof * scale - ramp.floor && Math.max(...FERRY.hold.lanes) + bodyOf('walker').z < ramp.half);
});
