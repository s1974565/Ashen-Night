import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, stepWorld, emptyInput } from '../src/sim/world.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { overlapsObstacle } from '../src/sim/terrain.ts';
import { hurtPlayer } from '../src/sim/combat.ts';
import { embark } from '../src/sim/player.ts';
import { updateCaches } from '../src/sim/finds.ts';
import { STRIKES, PLAYER, GAME } from '../src/config/index.ts';

test('strike codes are unique and prefix-free', () => {
  const codes = Object.values(STRIKES).map((d) => d.code.join(''));
  for (const [i, a] of codes.entries()) {
    for (const [j, b] of codes.entries()) if (i !== j) assert.ok(!b.startsWith(a), `${a} is a prefix of ${b}`);
  }
});

test('allies fight on their own in night 2', () => {
  const w = createWorld(2, { seed: 2 });
  w.sentries.length = 0; // The forecourt guns would otherwise intercept the target.
  const [x, y] = w.map.anchors.station, target = spawnEnemy(w, 'mite', x, y - 300);
  for (let elapsed = 0; elapsed < 3 && !target.dead; elapsed += GAME.fixedDt) {
    stepWorld(w, emptyInput(), GAME.fixedDt);
  }
  assert.equal(target.felledBy, 'ally');
});

test('a replacement mech lands where the pilot can reach it, even when its beacon is inside a rock', () => {
  const w = createWorld(3, { seed: 7 }), { map } = w, r = PLAYER.pilot.radius;
  const { x, y } = map.obstacles.find((o) => o.x > 300 && o.y > 300 && overlapsObstacle(map, o.x, o.y, r));
  w.beacons.push({ id: 'mechdrop', x, y, tx: x, ty: y, dirX: 1, dirY: 0, landed: true, timer: 0, t: 0 });
  stepWorld(w, emptyInput(), GAME.fixedDt);
  const pod = w.pickups.find((k) => k.kind === 'mech');
  assert.ok(!overlapsObstacle(map, pod.x, pod.y, r));
});

test('a pilot death spends exactly one reserve, including any replacement already on the way', () => {
  for (const called of [false, true]) {
    const w = createWorld(2, { seed: 7 }), p = w.player, had = w.reinforce;
    p.iframes = 0;
    hurtPlayer(w, 1e6, { own: true });
    if (called) {
      w.call.ready = 'mechdrop';
      stepWorld(w, { ...emptyInput(), ax: p.x + 100, ay: p.y, throwPressed: true }, GAME.fixedDt);
      assert.ok(w.mechPending && w.reinforce === had - 1);
    }
    p.iframes = 0;
    hurtPlayer(w, 1e6, { own: true });
    assert.ok(w.status === 'running' && w.respawn && !w.mechPending);
    assert.equal(w.reinforce, had - 1);
  }
});

test('a pilot dying with a mech call armed spends one reserve and can call again after landing', () => {
  const world = createWorld(2, { seed: 7 });
  const { player, reinforce } = world;
  const loseVehicleOrPilot = () => {
    player.iframes = 0;
    hurtPlayer(world, 1e6, { own: true });
  };
  const armMech = () => stepWorld(world, { ...emptyInput(), codes: STRIKES.mechdrop.code }, GAME.fixedDt);
  const tryThrow = () => stepWorld(world, { ...emptyInput(), ax: player.x + 100, ay: player.y, throwPressed: true }, GAME.fixedDt);

  loseVehicleOrPilot();
  armMech();
  assert.equal(world.call.ready, 'mechdrop');
  loseVehicleOrPilot();
  assert.equal(player.mode, 'dropping');
  assert.equal(world.call.ready, null);
  for (let elapsed = 0; player.mode === 'dropping' && elapsed < PLAYER.reinforce.delay + 1; elapsed += GAME.fixedDt) tryThrow();
  assert.equal(player.mode, 'mech');
  assert.equal(world.reinforce, reinforce - 1);
  assert.equal(world.stats.strikesCalled, 0);
  assert.equal(world.mechPending, false);
  assert.ok(!world.beacons.some(beacon => beacon.id === 'mechdrop'));

  loseVehicleOrPilot();
  armMech();
  tryThrow();
  assert.equal(world.reinforce, reinforce - 2);
  assert.ok(world.mechPending);
  assert.ok(world.beacons.some(beacon => beacon.id === 'mechdrop' && Number.isFinite(beacon.z)));
});

test('passing over a cache leaves it for the mech or pilot to collect at crate height', () => {
  const world = createWorld(2, { seed: 7 }), player = world.player;
  for (const mode of ['mech', 'pilot']) {
    const cache = { id: 1, kind: 'salvage', x: player.x, y: player.y, taken: false };
    world.map.caches = [cache];
    world.events.drain();
    Object.assign(player, { mode, radius: PLAYER[mode].radius, air: true, z: 80 });
    updateCaches(world);
    assert.ok(!cache.taken, mode);
    Object.assign(player, { air: false, z: 0 });
    updateCaches(world);
    updateCaches(world);
    assert.ok(cache.taken);
    assert.equal(world.events.drain().filter(event => event.type === 'cache').length, 1);
  }
});

test('a pilot’s cache bonuses survive boarding and expire independently', () => {
  const w = createWorld(2, { seed: 7 }), p = w.player;
  const tick = () => stepWorld(w, emptyInput(), GAME.fixedDt);
  const take = (kind) => {
    w.map.caches = [{ id: 1, kind, x: p.x, y: p.y, taken: false }];
    tick();
  };
  Object.assign(p, { mode: 'pilot', maxHp: 100, hp: 10, rocketCd: 5 });
  take('ammo');
  assert.equal(p.hp, 10);
  take('medkit');
  assert.equal(p.hp, p.maxHp);
  assert.equal(hurtPlayer(w, 10, { own: true }), 0);
  embark(w, p.x, p.y);
  const before = p.rocketCd;
  tick();
  assert.ok(p.rocketCd < before - GAME.fixedDt);
  p.rocketBoost = GAME.fixedDt / 2;
  tick();
  assert.equal(p.rocketBoost, 0);
  assert.ok(p.medkitTime > 0 && p.iframes > 0);
});
