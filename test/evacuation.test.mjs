// The settlement within the walls of Reedwater: people leave it by bus on the first night, on the last nobody is left in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { updateEvacuation } from '../src/sim/director/evacuation.ts';
import { keepOut } from '../src/sim/player/keepout.ts';
import { EVACUATION as E, RAMPART } from '../src/config/index.ts';

const first = createWorld(1, { seed: 3 }), last = createWorld(7, { seed: 3 });

test('the buses leave one by one, down the road and out of the south, and nobody is left standing in their way', () => {
  const w = { ...first, allies: [], player: { ...first.player, z: 0 } }, { buses, way } = w.evacuation, left = [];
  const [bus] = buses;
  Object.assign(w.player, { x: bus.x + 4, y: bus.y + 30 });
  for (w.time = 0; w.time < Math.max(...buses.map((b) => b.leaves)) + 60; w.time += 0.25) {
    updateEvacuation(w);
    keepOut(w, w.player, 0.25);
    if (w.time === 1) assert.ok(Math.abs(w.player.x - bus.x) >= E.half + w.player.radius - 1e-6, 'the player is pushed out from under it');
    for (const b of buses) if (b.state === 'drive' && !left.includes(b)) left.push(b);
  }
  assert.equal(left.length, E.stops.length);
  assert.ok(buses.every((b) => b.state === 'gone' && b.y > w.arena.h), 'all of them are away');
  assert.ok(way.at(-1)[1] > w.arena.h);
  const inner = RAMPART.middle[1] * w.arena.h - RAMPART.inner.r;
  assert.ok(buses.every((b) => way[0][1] + b.stop > inner + 800), 'they stop in the village, far behind the walls');
});

test('the last bus is a flight only once the wall is broken', () => {
  for (const broken of [0, 2]) {
    const w = { ...createWorld(1, { seed: 3 }), allies: [] }, end = Math.max(...w.evacuation.buses.map((b) => b.leaves));
    w.rampart.broken = broken;
    w.events.drain();
    for (w.time = 0; w.time < end + 5; w.time += 0.5) updateEvacuation(w);
    assert.equal(w.events.drain().filter((ev) => ev.type === 'lastBus').length, broken ? 1 : 0);
  }
});

test('it is one place on both nights, whole on the first and battered and empty on the last', () => {
  const homes = (w) => w.map.obstacles.filter((o) => o.style === 'quarters'), at = (o) => `${Math.round(o.x)},${Math.round(o.y)}`, whole = new Set(homes(first).map(at));
  assert.ok(homes(first).length >= 6 && homes(first).every((o) => !o.damage));
  assert.ok(homes(last).length >= 4 && homes(last).every((o) => o.damage > 0.3 && whole.has(at(o))));
  assert.ok(first.evacuation.doors.length > 20);
  assert.equal(last.evacuation, null);
});

test('the square is open ground, and so is the way up to the inner gate', () => {
  const [mx, my] = [RAMPART.middle[0] * first.arena.w, RAMPART.middle[1] * first.arena.h];
  for (const w of [first, last]) for (const o of w.map.obstacles) {
    const reach = o.r ?? Math.hypot(o.hw, o.hh), far = Math.hypot(o.x - mx, o.y - (my - 760)) - reach;
    assert.ok(far > 140 || o.height < 20, `${o.kind} ${o.style} stands in the last stand`);
    if (o.kind !== 'bush' && o.y < my - 760 && o.y > my - 1160) assert.ok(Math.abs(o.x - mx) - reach > 100, `${o.kind} ${o.style} blocks the main street`);
  }
});
