import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME, SHIP, STRIKES } from '../src/config/index.ts';
import { layGun, muzzleOf, offArc, onWay, swingToBear } from '../src/core/flight/ship.ts';
import { launchStrike } from '../src/sim/calls.ts';
import { createGunShip } from '../src/sim/gunnery.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { createGunDeck, restingGuns } from '../src/render/effects/gundeck.ts';

const { arc } = SHIP.guns, dt = GAME.fixedDt;
const bears = (ship, x, y) => Math.abs(offArc(ship, ship.swing.q, x, y)) <= arc.half + 1e-6;

/** Places all over an arena, in or out of the guns' arc from where the ship usually hangs. */
function places(world, outside) {
  const { w, h } = world.arena, list = [];
  for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) if (bears(world.ship, (w * i) / 20, (h * j) / 20) !== outside) list.push([(w * i) / 20, (h * j) / 20]);
  return list;
}

/** Steps an empty night until `done(events)`; resolves the seconds that took. */
function until(world, done) {
  world.enemies.length = world.allies.length = 0;
  for (let t = dt; t < 40; t += dt) {
    stepWorld(world, emptyInput(), dt);
    if (done(world.events.drain())) return t;
  }
  return assert.fail('it never came');
}

const lands = (id) => (events) => events.some((ev) => (ev.type === 'explosion' && ev.source === id) || (ev.type === 'rail' && ev.id === id));

test('the ship can bring its guns to bear on every place of every arena', () => {
  for (const [w, h] of [[3000, 3000], [4000, 6000], [6000, 6000]]) {
    const ship = createGunShip({ w, h });
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
      const x = (w * i) / 10, y = (h * j) / 10;
      assert.ok(Math.abs(offArc(ship, swingToBear(ship, 0, x, y), x, y)) <= arc.half, `${x}, ${y} of ${w}x${h}`);
    }
  }
});

test('a strike within the arc comes on time, and the ship stays where it is', () => {
  for (const id of ['barrage', 'cluster', 'railgun']) {
    const world = createWorld(5, { seed: 3 }), [x, y] = places(world, false)[40];
    world.events.drain();
    launchStrike(world, id, x, y);
    assert.equal(world.events.drain().find((ev) => ev.type === 'beacon').delay, STRIKES[id].delay);
    assert.ok(Math.abs(until(world, lands(id)) - STRIKES[id].delay) < 0.05, id);
    assert.equal(world.ship.swing.q, 0);
  }
});

test('a strike outside it waits for the ship to swing, just as long as was announced, and then the guns bear', () => {
  const far = (world) => places(world, true).sort((a, b) => Math.abs(offArc(world.ship, 0, ...b)) - Math.abs(offArc(world.ship, 0, ...a)))[0];
  for (const id of ['barrage', 'cluster', 'railgun']) {
    const world = createWorld(5, { seed: 3 }), [x, y] = far(world), first = STRIKES[id].split || id === 'railgun' ? 0 : SHIP.falls.shell.flight;
    world.events.drain();
    launchStrike(world, id, x, y);
    const { delay } = world.events.drain().find((ev) => ev.type === 'beacon');
    assert.ok(delay > STRIKES[id].delay + 0.5 && delay < STRIKES[id].delay + SHIP.swing.patience, `${id}: ${delay}`);
    assert.ok(!bears(world.ship, x, y));
    let aimed = 0;
    const took = until(world, (events) => { if (!aimed && bears(world.ship, x, y)) aimed = world.time; return lands(id)(events); });
    assert.ok(Math.abs(took - delay) < 0.05, `${id} lands after ${took}, announced ${delay}`);
    assert.ok(aimed && aimed <= world.time - first, 'the guns bore before the first shot');
  }
});

test('a salvo under way keeps its angle: the next strike waits for it a while, or the ship stays', () => {
  const world = createWorld(5, { seed: 3 }), out = places(world, true).sort((a, b) => offArc(world.ship, 0, ...a) - offArc(world.ship, 0, ...b));
  const [left, right] = [out[0], out.at(-1)];
  launchStrike(world, 'cluster', ...left);
  launchStrike(world, 'barrage', ...right);
  const [cluster, barrage] = world.beacons;
  until(world, (events) => {
    if (world.beacons.includes(cluster) && cluster.timer < SHIP.falls.shell.flight) assert.ok(bears(world.ship, ...left));
    return lands('barrage')(events);
  });
  assert.ok(barrage.delay <= STRIKES.barrage.delay + SHIP.swing.patience, `${barrage.delay} s`);
});

test('the barrels lie along the start of the way their shells take', () => {
  const ship = createGunShip({ w: 4000, h: 4000 }), guns = restingGuns(), deck = createGunDeck(guns), key = {}, to = { x: 2600, y: 30, z: 2300 };
  for (let i = 0; i < 90; i++) {
    deck.begin(ship, dt);
    deck.fire(key, to.x, to.y, to.z, 1.2 - i * dt, true);
  }
  const barrels = SHIP.guns.mounts.length * 2;
  for (let n = 0; n < barrels; n++) {
    const muzzle = deck.shot(key, n), way = onWay('shell', muzzle, to.x, to.y, to.z, 0, {}), turret = n % SHIP.guns.mounts.length;
    const next = { x: muzzle.x + way.dx, y: muzzle.y + way.dy, z: muzzle.z + way.dz }, lay = layGun(ship, SHIP.guns.mounts[turret], next, {});
    assert.ok(Math.abs(lay.yaw - guns.lay[turret].yaw) < 0.04 && Math.abs(lay.down - guns.lay[turret].down) < 0.04, `barrel ${n}`);
    assert.equal(deck.shot(key, n), muzzle, 'a shell in the air keeps the muzzle it left');
  }
  assert.equal(guns.kick.filter((k) => k === 1).length, barrels, 'every barrel had its turn');
  const at = muzzleOf(ship, SHIP.guns.mounts[0], 0, 0, guns.lay[0], {});
  assert.ok(Math.hypot(at.x - ship.x, at.y - ship.y, at.z - ship.z) < 400 * SHIP.scale);
});
