// What stands in the way of a strike (sim/reach.ts): the swarm's roof over the pit stops whatever comes from the ship, the ship jumps to a place from
// which the way is free (sim/gunnery.ts), and what would hardly get there at all is not called (sim/ward.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BREACH, GAME } from '../src/config/index.ts';
import { launchStrike } from '../src/sim/calls.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { mayThrow } from '../src/sim/ward.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const dt = GAME.fixedDt, mid = BREACH.arena[0] / 2;

/** Isolate the ship and its targets in the breach. */
function field() {
  const w = createWorld('breach', { seed: 5 });
  w.enemies.length = w.allies.length = w.sentries.length = 0; // the camp's guns reach this far too, and so does the tank's cannon
  w.landed = true;
  Object.assign(w.breach, { tankT: 0, dropT: Infinity });
  w.player.hp = w.player.maxHp = Infinity;
  w.events.drain();
  return w;
}

/** Steps it for `time` s, or until `done(ev)`; calls fn(ev) for every event. */
function watch(w, time, fn, done = () => false) {
  for (let t = 0; t < time; t += dt) {
    w.enemies = w.enemies.filter((e) => e.mine);
    stepWorld(w, emptyInput(), dt);
    for (const ev of w.events.drain()) {
      fn(ev);
      if (done(ev)) return t;
    }
  }
  return null;
}

/** Stands a machine that takes no notice of anything at (x, y). */
function dummy(w, x, y) {
  const e = spawnEnemy(w, 'colossus', x, y);
  Object.assign(e, { mine: true, stun: Infinity, hp: 1e9, maxHp: 1e9 });
  return e;
}

test('a blocked strike stays in hand without spending a cooldown', () => {
  const w = field(), throwAt = (id, y) => {
    Object.assign(w.call, { ready: id });
    w.events.drain();
    const ok = mayThrow(w, id, { x: mid, y }, 0, -1);
    return { ok, ev: w.events.drain().find((e) => e.type === 'strikeDenied') };
  };
  for (const id of ['barrage', 'railgun', 'airstrike']) {
    const { ok, ev } = throwAt(id, w.roof.south - 900);
    assert.ok(!ok && ev.why === 'roof', id);
    assert.equal(w.call.ready, id, 'it stays in hand');
    assert.ok(!w.call.cooldowns[id] && !w.beacons.length, 'it was never called');
  }
});

test('the guns take what they can hit from where the ship will be, and leave what has got behind the roof', () => {
  const w = field(), y = w.roof.south + 140, near = dummy(w, mid, y), other = dummy(w, mid + 330, y + 260);
  watch(w, 2, () => {});
  for (const e of w.enemies) e.hp = e.maxHp;
  near.hp = near.maxHp = 2e9; // the one with the most hull
  launchStrike(w, 'railgun', mid, y, 0, -1);
  const roof = [];
  watch(w, 1, (ev) => { if (ev.type === 'roofHit') roof.push(ev); });
  assert.ok(w.beacons[0].prey === near);
  Object.assign(near, { y: w.roof.south - 200 });
  watch(w, 6, (ev) => { if (ev.type === 'roofHit') roof.push(ev); });
  assert.equal(near.hp, near.maxHp);
  assert.ok(other.hp < other.maxHp && !roof.length, `${roof.length} shots on the roof`);
});

test('with nothing left that it could hit the rail gun is called off and can be called again at once, unless it has fired already', () => {
  const call = (firedFirst) => {
    const w = field(), at = { x: mid, y: w.roof.south + 60 }, south = w.roof.south;
    Object.assign(w.player, { mode: 'mech', x: mid, y: at.y + 300 });
    Object.assign(w, { opening: null });
    Object.assign(w.call, { ready: 'railgun', cooldowns: {} });
    stepWorld(w, { ...emptyInput(), ax: at.x, ay: at.y, tx: at.x, ty: at.y, throwPressed: true }, dt);
    assert.ok(w.call.cooldowns.railgun > 0 && w.stats.strikesCalled === 1);
    const cover = () => { w.beacons[0].y = south - 400; w.beacons[0].spot = undefined; }, denied = [];
    if (firedFirst) watch(w, 12, () => {}, (ev) => ev.type === 'rail');
    else watch(w, 12, () => {}, () => w.beacons[0].landed);
    cover();
    watch(w, 8, (ev) => { if (ev.type === 'strikeDenied') denied.push(ev.why); assert.ok(!['rail', 'roofHit'].includes(ev.type)); });
    return { denied, waits: w.call.cooldowns.railgun > 0, called: w.stats.strikesCalled };
  };
  assert.deepEqual(call(false), { denied: ['roof'], waits: false, called: 0 });
  assert.deepEqual(call(true), { denied: [], waits: true, called: 1 });
});
