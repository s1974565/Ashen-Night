// What stands in the way of a strike (sim/reach.ts): the swarm's roof over the pit stops whatever comes from the ship, the ship jumps to a place from
// which the way is free (sim/gunnery.ts), and what would hardly get there at all is not called (sim/ward.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BREACH, GAME, SHIP, STRIKES, WARD } from '../src/config/index.ts';
import { roofPanels, roofSections } from '../src/core/world/roof.ts';
import { JUMP_TIME } from '../src/core/flight/ship.ts';
import { launchStrike } from '../src/sim/calls.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { bestPlace, lostShare, outOfReach } from '../src/sim/places.ts';
import { barredTo, endOf, stoppedShare } from '../src/sim/reach.ts';
import { openRoof, updateRoof } from '../src/sim/rooffall.ts';
import { judge, mayThrow } from '../src/sim/ward.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { underRoof } from '../src/sim/roof.ts';

const dt = GAME.fixedDt, W = BREACH.arena[0], mid = W / 2;

/** The breakthrough with nobody in it who does anything. open: how many sections of its roof have come down. */
function field(id = 'breach', open = 0) {
  const w = createWorld(id, { seed: 5 });
  w.enemies.length = w.allies.length = w.sentries.length = 0; // the camp's guns reach this far too, and so does the tank's cannon
  if (w.breach) Object.assign(w.breach, { tankT: 0, dropT: Infinity });
  for (let i = 0; i < open; i++) roofPanels.forEach((p, k) => { if (p.line === i) w.roof.up[k] = false; });
  if (open) w.roof.south = roofSections[open].from;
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
function dummy(w, x, y, type = 'colossus') {
  const e = spawnEnemy(w, type, x, y);
  Object.assign(e, { mine: true, stun: Infinity, hp: 1e9, maxHp: 1e9 });
  return e;
}

/** What the dummies have stepped on falls on them: that does not count. */
function settle(w) {
  watch(w, 2, () => {});
  for (const e of w.enemies) e.hp = e.maxHp;
}

test('from its usual place the roof lies between the ship and the ground just before it; from another the way is free', () => {
  const w = field(), y = w.roof.south + 260;
  const { stopped, y: at } = endOf(w, w.ship, 'shell', mid, y);
  assert.ok(stopped && at < w.roof.south && at > w.roof.south - 1500, `${stopped} at ${at}`);
  assert.ok(!endOf(w, w.ship, 'shell', mid, BREACH.arena[1] - 60).stopped, 'far from it nothing is in the way');
  const def = w.arsenal.barrage, best = bestPlace(w, def, { x: mid, y: w.roof.south + 700 }, 0, -1);
  assert.ok(best.place > 0 && best.share < WARD.roof.hint, JSON.stringify(best));
});

test('every place of the ship sees some of the ground before every section, and one of them all of it', () => {
  const w = field();
  for (const [i, line] of BREACH.lines.entries()) {
    if (i) BREACH.lines[i - 1].gates.forEach((g, k) => openRoof(w, i - 1, k, g.x));
    updateRoof(w, BREACH.roof.fall.cracks); // they give way
    for (const x of [500, mid, W - 500]) for (const y of i ? [line.y - 214, line.y, line.y + 500] : [180, 500, 900].map((off) => roofSections[0].from + off)) {
      const free = w.ship.places.filter((p) => !['shell', 'beam', 'canister', 'pod'].some((kind) => endOf(w, p, kind, x, y).stopped));
      assert.ok(free.length >= 1, `${x}, ${y}`);
    }
  }
});

test('the ship jumps, and the strike comes when it was announced, onto open ground', () => {
  for (const id of ['barrage', 'railgun', 'emp', 'sentry']) {
    const w = field(), y = w.roof.south + 540, log = [];
    dummy(w, mid, y);
    launchStrike(w, id, mid, y, 0, -1);
    const { delay } = w.events.drain().find((ev) => ev.type === 'beacon'), lands = { barrage: 'explosion', railgun: 'rail', emp: 'emp', sentry: 'pod' }[id];
    assert.ok(delay >= STRIKES[id].delay && delay < STRIKES[id].delay + JUMP_TIME + SHIP.falls.pod.flight, `${id}: ${delay}`);
    const took = watch(w, 12, (ev) => log.push(ev), (ev) => ev.type === lands);
    assert.ok(Math.abs(took - delay) < 0.1, `${id} after ${took}, announced ${delay}`);
    assert.deepEqual(log.filter((ev) => ev.type.startsWith('ship')).map((ev) => ev.type), ['shipLeaps', 'shipComes'], id);
    assert.ok(w.ship.place > 0 && !log.some((ev) => ev.type === 'roofHit'), id);
  }
});

test('the next strikes there need no other jump, and none jumps twice', () => {
  const w = field(), y = w.roof.south + 480;
  let jumps = 0;
  for (let i = 0; i < 4; i++) {
    launchStrike(w, 'barrage', 900 + i * 700, y, 0, -1);
    launchStrike(w, 'cluster', 900 + i * 700, y + 300, 0, -1);
    const before = jumps;
    watch(w, 24, (ev) => { if (ev.type === 'shipComes') jumps++; });
    assert.ok(jumps - before <= 2, `${jumps - before} jumps for two strikes`);
  }
  assert.ok(jumps >= 1 && jumps <= 3, `${jumps}`);
});

test('a jump waits for what is on its way down', () => {
  const w = field('breach', 1);
  launchStrike(w, 'barrage', mid, BREACH.start.y, 0, -1);
  launchStrike(w, 'emp', mid, w.roof.south + 300, 0, -1);
  let last = 0, left = null;
  watch(w, 30, (ev) => {
    if (ev.type === 'explosion' && ev.source === 'barrage') last = w.time;
    if (ev.type === 'shipLeaps') left = w.time;
  });
  assert.ok(left === null || left >= last - dt, `left at ${left}, the last shell was down at ${last}`);
});

test('where nothing is in the way the ship stays where it is', () => {
  const w = field(5);
  for (const id of ['barrage', 'railgun', 'sunlance', 'sentry']) launchStrike(w, id, 300, 300, 0, -1);
  watch(w, 8, (ev) => assert.notEqual(ev.type, 'shipLeaps'));
});

test('a strike most of which would be stopped is refused at no cost; with less than that it comes, and what strays bursts on the roof', () => {
  const w = field(), throwAt = (id, y) => {
    Object.assign(w.call, { ready: id });
    w.events.drain();
    const ok = mayThrow(w, id, { x: mid, y }, 0, -1);
    return { ok, ev: w.events.drain().find((e) => e.type === 'strikeDenied') };
  };
  for (const id of ['barrage', 'cluster', 'railgun', 'sunlance', 'emp', 'airstrike', 'strafe']) {
    const { ok, ev } = throwAt(id, w.roof.south - 900);
    assert.ok(!ok && ev.why === 'roof' && ev.share >= WARD.roof.refuse, id);
    assert.equal(w.call.ready, id, 'it stays in hand');
    assert.ok(!w.call.cooldowns[id] && !w.beacons.length, 'it was never called');
  }
  for (const id of ['sentry', 'squad', 'wing', 'resupply']) assert.ok(throwAt(id, w.roof.south + 700).ok, id);
  let y = w.roof.south;
  while (lostShare(w, 'barrage', { x: mid, y }, 0, -1).share > 0.45) y += 20;
  const part = lostShare(w, 'barrage', { x: mid, y }, 0, -1).share;
  assert.ok(part >= WARD.roof.hint && !outOfReach(part), `${part}`);
  assert.ok(throwAt('barrage', y).ok);
  const e = dummy(w, mid, w.roof.south - 300), hp = e.hp;
  let onRoof = 0, down = 0;
  launchStrike(w, 'barrage', mid, y, 0, -1);
  watch(w, 26, (ev) => {
    if (ev.type === 'explosion' && ev.source === 'barrage') ev.roof ? onRoof++ : down++;
    if (ev.type === 'explosion' && ev.source === 'barrage' && !ev.roof) assert.ok(!underRoof(w, ev.x, ev.y), 'open ground');
  });
  assert.equal(e.hp, hp);
  assert.ok(Math.abs(onRoof / (onRoof + down) - part) < 0.15, `${onRoof} of ${onRoof + down}, ${part} foretold`);
});

test('no beam gets through: the rail gun and the lance spare what stands under the roof, whatever they were thrown at', () => {
  const w = field(), hidden = [dummy(w, mid, w.roof.south - 260), dummy(w, mid + 300, w.roof.south - 120)], open = dummy(w, mid - 200, w.roof.south + 420), hp = open.hp;
  settle(w);
  for (const id of ['railgun', 'sunlance']) {
    launchStrike(w, id, mid, w.roof.south + 200, 0, -1);
    watch(w, 24, () => {});
  }
  for (const e of hidden) assert.equal(e.hp, e.maxHp);
  assert.ok(open.hp < hp, 'what stands in the open is hit');
  launchStrike(w, 'railgun', mid, w.roof.south - 800, 0, -1); // nobody asked first
  launchStrike(w, 'emp', mid, w.roof.south - 300, 0, -1);
  let hits = 0;
  watch(w, 8, (ev) => { if (ev.type === 'roofHit') hits++; assert.ok(!['emp', 'rail'].includes(ev.type)); });
  assert.ok(hits === 1 && hidden.every((e) => e.hp === e.maxHp), `${hits}`);
});

test('strikes all over the field, whatever is under way: nothing under the roof is ever hurt', () => {
  const w = field(), ids = ['barrage', 'cluster', 'napalm', 'railgun', 'sunlance', 'airstrike', 'strafe', 'emp', 'sentry', 'squad'];
  const under = [];
  for (let x = 300; x < W; x += 600) for (let y = 300; y < BREACH.lines[0].y - 900; y += 700) under.push(dummy(w, x, y));
  settle(w);
  for (let i = 0; i < 40; i++) {
    const id = ids[i % ids.length], a = i * 2.4, x = 200 + ((i * 977) % (W - 400)), y = id === 'sentry' || id === 'squad' ? w.frontier + 200 + ((i * 331) % 900) : 200 + ((i * 1471) % (BREACH.arena[1] - 400));
    launchStrike(w, id, x, y, Math.cos(a), Math.sin(a));
    watch(w, 1.6, (ev) => {
      if (ev.type === 'explosion' && ev.owner === 'strike' && !ev.roof && ev.source !== 'pod') assert.ok(ev.y >= w.roof.south - 1, `${ev.source} at ${ev.y}`);
    });
    assert.ok(Number.isFinite(w.ship.x + w.ship.y + w.ship.z + w.ship.yaw));
    w.sentries = w.sentries.filter((one) => one.town); // what a turret fires goes in along the ground
  }
  watch(w, 30, () => {});
  for (const e of under) assert.equal(e.hp, e.maxHp, `${e.x}, ${e.y}`);
  assert.ok(!w.ship.leap && stoppedShare(w, w.ship, w.arsenal.railgun, { x: mid, y: 200 }, 0, -1) === 1 && barredTo(w, mid, 200));
});

test('no strike wears the shields of the first wall, however near to the edge of the roof it is thrown, until a panel is down', () => {
  const [, gate] = BREACH.lines[0].gates;
  for (const id of ['barrage', 'cluster', 'napalm', 'airstrike', 'strafe', 'railgun', 'sunlance', 'wing']) {
    const w = field(), shields = w.breach.lines[0].gates.map((g) => g.shield), hp = shields.map((s) => s.hp), at = { x: gate.x - 150, y: BREACH.lines[0].y };
    while (judge(w, id, at, 0, -1).barred) at.y += 10;
    assert.ok(id === 'wing' || at.y > shields[1].y + shields[1].r, `${id} at ${at.y}`); // gunships find their own way
    Object.assign(w.player, at);
    launchStrike(w, id, at.x, at.y, 0, -1);
    watch(w, 28, () => {});
    assert.deepEqual(shields.map((s) => s.hp), hp, `${id} from ${at.y}`);
  }
  const w = field('breach', 1), { shield } = w.breach.lines[0].gates[1], { hp } = shield;
  launchStrike(w, 'airstrike', shield.x, shield.y + 300, 0, -1);
  watch(w, 8, () => {});
  assert.ok(shield.hp < hp * 0.95, 'under open sky they do');
});

test('while what it is about ties the ship, a strike that the roof would stop from there is refused, and may go once it is free', () => {
  const w = field('breach', 1), at = { x: mid, y: BREACH.lines[1].y + 60 }, ask = (id) => judge(w, id, at, 0, -1);
  assert.ok(!ask('railgun').barred && !ask('emp').barred, 'free: it will jump');
  launchStrike(w, 'barrage', mid, BREACH.start.y, 0, -1);
  assert.ok(bestPlace(w, w.arsenal.railgun, at, 0, -1).place === 0);
  for (const id of ['railgun', 'emp']) assert.deepEqual([ask(id).barred, ask(id).why], [true, 'tied'], id);
  assert.equal(judge(w, 'railgun', { x: mid, y: w.roof.south - 900 }, 0, -1).why, 'roof', 'no place helps there');
  assert.ok(!judge(w, 'emp', { x: mid, y: BREACH.start.y }, 0, -1).barred, 'what is in the open may go');
  watch(w, STRIKES.barrage.count * STRIKES.barrage.interval + 4, () => {});
  assert.ok(!ask('railgun').barred && !ask('emp').barred);
});

test('the guns take what they can hit from where the ship will be, and leave what has got behind the roof', () => {
  const w = field(), y = w.roof.south + 140, near = dummy(w, mid, y), other = dummy(w, mid + 330, y + 260);
  settle(w);
  assert.ok(barredTo(w, near.x, near.y), 'from its usual place it cannot be hit');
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

test('the rail gun leaves the shields of a wall that stands under the roof, however near its beacon they are', () => {
  for (const [x, y] of [[1650, 4600], [2500, 4300], [1800, 4500]]) {
    const w = field('breach', 1);
    w.roof.up[1] = false;
    for (const g of w.breach.lines[1].gates) g.shield.locked = false;
    assert.ok(!judge(w, 'railgun', { x, y }, 0, -1).barred);
    launchStrike(w, 'railgun', x, y, 0, -1);
    const seen = { rail: 0, roofHit: 0 };
    watch(w, 7, (ev) => { if (ev.type in seen) seen[ev.type]++; });
    assert.deepEqual(seen, { rail: STRIKES.railgun.shots, roofHit: 0 }, `${x}, ${y}`);
  }
});

test('with nothing left that it could hit the rail gun is called off and can be called again at once, unless it has fired already', () => {
  const call = (firedFirst) => {
    const w = field(), at = { x: mid, y: w.roof.south + 60 }, south = w.roof.south;
    Object.assign(w.player, { mode: 'mech', x: mid, y: at.y + 300 });
    Object.assign(w, { opening: null });
    Object.assign(w.call, { ready: 'railgun', cooldowns: {} });
    stepWorld(w, { ...emptyInput(), ax: at.x, ay: at.y, tx: at.x, ty: at.y, throwPressed: true }, dt);
    assert.ok(w.call.cooldowns.railgun > 50 && w.stats.strikesCalled === 1);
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

test('for a strike that aims for itself the ship goes where it gets at the largest machine near the beacon, though the beacon itself lies in the open', () => {
  for (const [id, type, off] of [['railgun', 'charger', 380], ['sunlance', 'colossus', 560]]) { // the lance leaves what is as small as a charger
    const w = field('breach', 1), at = { x: mid, y: 0 }, def = w.arsenal[id];
    for (at.y = w.roof.south; barredTo(w, mid, at.y); at.y += 20); // the first ground that lies open from where it hangs
    at.y += 40;
    assert.equal(bestPlace(w, def, at, 0, -1).place, 0, `${id}: nobody there`);
    const big = dummy(w, mid, at.y - off, type);
    settle(w);
    assert.ok(barredTo(w, big.x, big.y) && Math.hypot(big.x - at.x, big.y - at.y) < def.seek);
    assert.ok(bestPlace(w, def, at, 0, -1).place > 0, id);
    launchStrike(w, id, at.x, at.y, 0, -1);
    watch(w, 10, () => {});
    assert.ok(big.hp < big.maxHp, `${id} hits it`);
  }
});

test('the lance follows its prey up to the edge of the roof and halts there', () => {
  const w = field('breach', 1), prey = dummy(w, mid, w.roof.south + 420);
  settle(w);
  launchStrike(w, 'sunlance', mid, prey.y, 0, -1);
  const way = [], into = { ...emptyInput(), ax: mid, ay: 300, tx: mid, ty: 300 };
  for (let t = 0; t < 24; t += dt) {
    w.enemies = w.enemies.filter((e) => e.mine);
    stepWorld(w, into, dt); // the crosshair lies deep under the roof
    const f = w.fields.find((one) => one.id === 'sunlance');
    if (!f) continue;
    prey.y = Math.max(w.roof.south - 500, prey.y - 160 * dt);
    way.push(f.y);
  }
  const north = Math.min(...way);
  assert.ok(way[0] - north > 40, 'it goes after it');
  assert.ok(way.at(-1) === north && !underRoof(w, mid, north) && barredTo(w, mid, north - 20), `it halts at ${north}`);
});

test('the ship still swings for a strike that waits for its guns when it has to jump after it', () => {
  const w = field('breach', 1), { ship } = w, south = BREACH.start.y;
  launchStrike(w, 'railgun', 200, south, 0, -1);
  launchStrike(w, 'railgun', W - 200, south, 0, -1);
  assert.ok(ship.then, 'the second one waits for another swing');
  const { goal } = ship.then;
  launchStrike(w, 'emp', mid, w.roof.south + 260, 0, -1);
  assert.ok(ship.leap && ship.leap.at > ship.then.at);
  let swings = false;
  watch(w, 12, () => {}, () => (swings ||= ship.goal === goal && ship.place === 0));
  assert.ok(swings);
});

test('planes do not wait for a jump that has not begun, but for one that has', () => {
  const w = field('breach', 1), at = { x: mid, y: BREACH.start.y - 300 }, call = () => {
    Object.assign(w.call, { ready: 'strafe', cooldowns: {} });
    stepWorld(w, { ...emptyInput(), ax: at.x, ay: at.y, tx: at.x, ty: at.y, throwPressed: true }, dt);
    return w.events.drain().find((ev) => ev.type === 'throw').late;
  };
  Object.assign(w.player, { mode: 'mech' });
  w.opening = null;
  launchStrike(w, 'railgun', mid, BREACH.start.y, 0, -1);
  launchStrike(w, 'emp', mid, w.roof.south + 260, 0, -1);
  assert.ok(w.ship.leap && !w.ship.leap.begun);
  assert.equal(call(), 0);
  watch(w, 12, () => {}, (ev) => ev.type === 'shipLeaps');
  assert.ok(call() > 1);
});

test('the ship speaks of a jump only when a strike is what it is for', () => {
  for (const [id, fires] of [['railgun', true], ['sentry', false]]) {
    const w = field(), seen = [];
    launchStrike(w, id, mid, w.roof.south + 260, 0, -1);
    watch(w, 6, (ev) => { if (ev.type === 'shipLeaps') seen.push(ev.fires); });
    assert.deepEqual(seen, [fires], id);
  }
});
