import test from 'node:test';
import assert from 'node:assert/strict';
import { ASHPALL, MISSIONS, OPENING, PLATFORM, PLAYER } from '../src/config/index.ts';
import { FALL_SPEED, OPENING_TIME, TOUCH_TIME, cloudsOver, dropAt, dropCues, gazeAt, heightAtTime, isClosed, rushAt, timeAtHeight } from '../src/core/flight/opening.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';
import { startOpening } from '../src/sim/player.ts';
import { behindGate } from '../src/core/world/gate.ts';
import { isBusy, isPeopled, isRoofed } from '../src/sim/clearsky.ts';
import { stepBack } from '../src/sim/residents.ts';
import { overlapsObstacle } from '../src/sim/terrain.ts';

const DT = 1 / 60;
const dropped = (night, input = {}) => {
  const world = createWorld(night, { seed: 5 });
  startOpening(world, 0.4);
  const { x, y } = world.player, events = [];
  let steps = 0;
  while (world.opening) {
    stepWorld(world, { ...emptyInput(), jump: true, dash: true, fire: true, mx: 1, ...input }, DT);
    events.push(...world.events.drain().map(({ type }) => type));
    steps++;
  }
  return { world, x, y, events, steps };
};

test('the drop falls ever faster, then steadily, and its brake ends on the ground', () => {
  assert.equal(heightAtTime(0), OPENING.height);
  assert.equal(heightAtTime(OPENING.hold), OPENING.height);
  assert.ok(Math.abs(heightAtTime(TOUCH_TIME)) < 1e-6);
  const at = dropAt(0, {});
  let last = OPENING.height, fastest = 0;
  for (let t = DT; t <= TOUCH_TIME; t += DT) {
    dropAt(t, at);
    const speed = (last - at.height) / DT;
    assert.ok(speed > -1e-6 && speed < FALL_SPEED * 1.001, `${speed} at ${t}`);
    fastest = Math.max(fastest, speed);
    last = at.height;
  }
  assert.ok(fastest > FALL_SPEED * 0.999);
  assert.ok(Math.abs(heightAtTime(timeAtHeight(5000)) - 5000) < 1e-6);
  assert.deepEqual(dropCues(0, OPENING_TIME), ['dropRelease', 'dropClouds', 'dropView', 'dropBrake', 'dropLand']);
});

test('what it rains from hangs lower than heaps of fair weather, and under an open sky nobody hears any', () => {
  const over = (weather, pall = null) => cloudsOver({ weather, pall }), fair = over({ kind: 'clear' }), rain = over({ kind: 'rain' });
  assert.ok(rain < fair && rain > 5000 && fair < OPENING.height);
  assert.equal(over({ kind: 'snow', open: true }), null);
  assert.equal(over({ kind: 'ash' }, true), null);
  assert.ok(isClosed({ weather: { kind: 'storm' } }) && !isClosed({ weather: { kind: 'ash' } }) && !isClosed({ weather: { kind: 'rain' }, pall: true }));
  assert.ok(!dropCues(0, OPENING_TIME, { clear: true }).includes('dropClouds'));
  assert.ok(timeAtHeight(rain) + OPENING.words < TOUCH_TIME - OPENING.brake, 'there is time left to look at the land');
});

test('the seat looks down on the way, and ahead as it lands, and turns to no side', () => {
  assert.equal(gazeAt(0), OPENING.view.calm);
  assert.ok(Math.abs(gazeAt(timeAtHeight(6000)) - OPENING.view.down) < 1e-9);
  assert.ok(Math.abs(gazeAt(TOUCH_TIME)) < 1e-9);
});

test('every night begins with the whole drop, which nothing hurries, and on a platform one walks off', () => {
  for (const night of Object.keys(MISSIONS)) {
    const { world, x, y, events, steps } = dropped(+night || night), p = world.player;
    assert.ok(Math.abs(steps * DT - OPENING_TIME - (world.map.pall ? ASHPALL.fall.extra : 0)) < 0.05, `night ${night}: ${steps * DT} s`);
    assert.equal(world.time, 0, 'the battle has not begun');
    assert.equal(p.mode, 'mech');
    assert.equal(events.filter((type) => type.startsWith('drop')).at(-1), 'dropFree');
    assert.deepEqual([p.x, p.y], [x, y]);
    assert.ok(Math.abs(p.z - PLATFORM.deck) < 1e-6, `night ${night}: on the deck, ${p.z}`);
    assert.equal(world.platforms.length, 1);
    assert.ok(!world.allies.some((a) => Math.hypot(a.x - x, a.y - y) < PLATFORM.flat), 'nobody under it');
    p.hp = p.maxHp = 1e9;
    let air = false;
    for (let i = 0; i < 180; i++) { stepWorld(world, { ...emptyInput(), mx: Math.cos(0.4), my: Math.sin(0.4) }, DT); air ||= p.air; }
    assert.ok(Math.hypot(p.x - x, p.y - y) > PLATFORM.ramp && !air, `night ${night}: down its ramp, not over an edge`);
    assert.equal(world.platforms.length, 1, 'which stays there');
  }
});

test('the platform comes down where it hits nobody and nothing, on the player’s side of every door and line, and the people near it step back', () => {
  for (const night of Object.keys(MISSIONS)) for (const seed of [1, 4]) {
    const world = createWorld(+night || night, { seed }), { player: p, map } = world;
    startOpening(world, 0);
    const { x, y } = p, name = `night ${night}, seed ${seed}`;
    assert.ok(!isPeopled(world, x, y, OPENING.site.people) && !isBusy(world, x, y, PLATFORM.ramp) && !isRoofed(map, x, y, PLATFORM.ramp) && !overlapsObstacle(map, x, y, PLATFORM.flat), name);
    assert.ok(world.structures.every((s) => !s.door || s.line > 0 || Math.abs(s.x - x) > 700 || behindGate(s, x, y) > 0), `${name}: inside the first doors`);
    if (night === '2') assert.ok(world.ward.inside(x, y), `${name}: inside the line`);
  }
  const { world, x, y } = dropped(2), far = () => world.residents.list.filter((p) => !p.kin).map((p) => Math.hypot(p.x - x, p.y - y));
  world.residents.list[0].kin = null;
  Object.assign(world.residents.list[0], { x: x + 260, y, run: 0 });
  stepBack(world, x, y, OPENING.watched.back, OPENING.watched.time);
  const before = far()[0];
  for (let i = 0; i < 60; i++) stepWorld(world, emptyInput(), DT);
  assert.ok(far()[0] > before + 10);
});

test('a new machine comes down on a platform within the time that the battle gives it', () => {
  const at = {};
  let last = Infinity;
  for (let left = PLAYER.reinforce.delay; left >= 0; left -= 0.02) {
    rushAt(left, at);
    assert.ok(at.height <= last && at.height >= 0);
    last = at.height;
  }
  assert.ok(rushAt(PLAYER.reinforce.delay, at).height > PLATFORM.fight.height, 'it is not seen to begin in the middle of the sky');
  assert.equal(rushAt(0, at).height, 0);
  assert.ok(rushAt(PLATFORM.fight.brake / 2, at).thrust > 0.99 && rushAt(PLATFORM.fight.brake * 1.5, at).thrust < 0.01);
});
