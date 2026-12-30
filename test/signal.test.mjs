// The distress signal out of the canyon: whose calls they are, the house they come from, and what is left to do once the last nest has fallen.
// node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ECHO, ENEMIES, GAME, HORDE, MISSIONS, SIGNAL } from '../src/config/index.ts';
import { climbOf, runOf } from '../src/core/battle/echo.ts';
import { hurtPlayer, killEnemy } from '../src/sim/combat.ts';
import { nestsLeft } from '../src/sim/director.ts';
import { heightAt, overlapsObstacle } from '../src/sim/terrain.ts';
import { createWorld, emptyInput, stepWorld } from '../src/sim/world.ts';

const NIGHT = 3, DT = GAME.fixedDt;
const night = (opts = {}) => createWorld(NIGHT, { seed: 5, difficulty: 'normal', loadout: ['barrage'], ...opts });
/** Step the world for s seconds with the player kept alive; returns the events, each with the time it came at. */
function run(world, s, each = () => {}) {
  const seen = [];
  for (let t = 0; t < s && world.status === 'running'; t += DT) {
    world.player.hp = world.player.maxHp;
    each(world);
    stepWorld(world, emptyInput(), DT);
    seen.push(...world.events.drain().map((e) => ({ ...e, t: world.time })));
  }
  return seen;
}
const of = (events, type) => events.filter((e) => e.type === type);
const stay = (x, y) => ({ player: p }) => Object.assign(p, { x, y, vx: 0, vy: 0 });
const { after: AFTER, run: RUN, climb: CLIMB } = SIGNAL.comes, ABOARD = AFTER + RUN + CLIMB;
const breakNests = (world) => { for (const e of [...world.enemies]) if (e.objective) killEnemy(world, e, 'player'); };

test('all the voices come from one house, from the start of the night on, and clearer the nearer one is', () => {
  const world = night(), { signal: s } = world, calls = run(world, SIGNAL.first + SIGNAL.every * 4);
  assert.deepEqual([...new Set(of(calls, 'signal').map((e) => e.voice))].sort(), [0, 1, 2]);
  for (const e of of(calls, 'signal')) assert.ok(e.x === s.x && e.y === s.y && e.clear < 0.5, 'from afar');
  assert.deepEqual([1, 2, 3].map((n) => of(calls, `signal${n}`).length), [1, 1, 1]);
  const near = run(world, SIGNAL.every * 1.1, stay(s.x, s.y));
  assert.ok(of(near, 'signal').every((e) => e.clear > 0.9) && of(near, 'signal').length > 0);
  assert.ok(s.state === 'calls' && s.progress === 0 && !of(near, 'signalNear').length, 'while a nest stands nobody can tell which house it is');
});

test('the house stands by itself on the floor of the canyon, open to whoever comes, and nothing takes it down', () => {
  for (const seed of [1, 2, 3, 5, 7, 11]) {
    const { map, signal: s } = night({ seed }), house = map.obstacles.find((o) => o.style === 'open');
    assert.ok(house.hp === Infinity && house.x === s.house.x && house.y === s.house.y, `seed ${seed}`);
    assert.equal(map.obstacles.filter((o) => o.style === 'open').length, 1);
    for (let k = 0; k < 8; k++) {
      const x = s.x + Math.cos((k * Math.PI) / 4) * s.r * 0.6, y = s.y + Math.sin((k * Math.PI) / 4) * s.r * 0.6;
      assert.ok(!overlapsObstacle(map, x, y, 20) && Math.abs(heightAt(map, x, y) - heightAt(map, s.house.x, s.house.y)) < 16, `seed ${seed}, before it at ${k}`);
    }
    assert.ok(Math.hypot(s.echo.x - s.house.x, s.echo.y - s.house.y) < Math.hypot(house.hw, house.hh), 'and Echo sits in it');
  }
});

test('with the last nest it gets quiet: whatever is left falls by itself, nothing new comes, and one voice calls on', () => {
  const world = night(), { signal: s } = world;
  run(world, 60);
  assert.ok(world.enemies.some((e) => !ENEMIES[e.type].static));
  breakNests(world);
  const { after, over } = SIGNAL.hush, first = run(world, over + 0.2);
  assert.equal(of(first, 'signalLeft').length, 1);
  assert.ok(after > 0 && s.state === 'open' && nestsLeft(world) === 0);
  assert.equal(world.enemies.filter((e) => !e.dead && !ENEMIES[e.type].static).length, 0);
  const later = run(world, 150);
  assert.equal(world.enemies.filter((e) => !e.dead && !ENEMIES[e.type].static).length, 0);
  assert.ok(of(later, 'signal').length > 10 && of(later, 'signal').every((e) => e.voice === SIGNAL.voices - 1), "the child's");
  assert.ok(world.status === 'running' && world.metAt === null && !world.dawn, 'and the night waits, with no clock');
});

test('the night is won once the house has been looked into, not with the last nest; who leaves the circle goes on where they were', () => {
  const world = night(), { signal: s } = world;
  breakNests(world);
  run(world, 1);
  const come = run(world, SIGNAL.hold / 2, stay(s.x, s.y)), half = s.progress;
  assert.equal(of(come, 'signalNear').length, 1);
  assert.ok(s.holding && half > 0.45 && half < 0.55);
  run(world, 5, stay(s.x + 600, s.y + 300));
  assert.ok(!s.holding && s.progress === half);
  const found = of(run(world, SIGNAL.hold / 2 + 0.2, stay(s.x, s.y)), 'signalFound');
  assert.equal(found.length, 1);
  assert.ok(s.state === 'found' && !world.dawn);
});

/** The canyon in the moment in which Echo is found. */
function found() {
  const world = night(), { signal: s } = world;
  breakNests(world);
  run(world, SIGNAL.hold + 1.2, stay(s.x, s.y));
  assert.equal(s.state, 'found');
  return world;
}

test('Echo has its say, then comes aboard by itself wherever the player has gone, once, and only then is the night done and the carrier on its way', () => {
  assert.ok(AFTER >= ECHO.says + ECHO.words, 'its say first');
  const world = found(), { signal: s } = world, before = run(world, s.foundAt + ABOARD - world.time - 0.1, stay(s.x + 900, s.y + 400));
  assert.ok(!of(before, 'signalAboard').length && s.state === 'found' && world.metAt === null && !world.dawn);
  const then = run(world, HORDE.rest + 1), [{ x, y }] = of(then, 'signalAboard');
  assert.equal(of(then, 'signalAboard').length, 1);
  assert.ok(Math.hypot(x - s.x, y - s.y) > 900 && s.state === 'aboard');
  assert.ok(world.dawn && world.metAt >= s.foundAt + ABOARD && !of(then, 'signal').length);
});

test('it stays with the player who loses the machine, before or after it has come aboard', () => {
  for (const wait of [0, ABOARD]) {
    const world = found(), { signal: s, player: p } = world;
    run(world, wait);
    Object.assign(p, { mode: 'mech', iframes: 0, hp: 1 });
    hurtPlayer(world, 1e6);
    assert.equal(p.mode, 'pilot');
    run(world, ABOARD);
    assert.ok(s.state === 'aboard' && world.metAt !== null, `${wait} s after`);
  }
});

test('its way: it sits, runs over to the player on the ground, and climbs; seen in the house or on the way until it climbs', async () => {
  const { echoAt } = await import('../src/render/props/echo.ts'), s = { foundAt: 100, house: { x: 0, y: 0 }, echo: { x: 10, y: 0, up: 14 } }, world = { signal: s, player: { x: 300, y: 40 } };
  const ground = (x) => x * 0.1, at = (t) => echoAt(world, ground, s.foundAt + t, {});
  assert.deepEqual([runOf({ foundAt: null }, 5), climbOf({ foundAt: null }, 5)], [0, 0]);
  assert.deepEqual([0, AFTER, AFTER + RUN, ABOARD].map((t) => [runOf(s, 100 + t), climbOf(s, 100 + t)].map((k) => +k.toFixed(6))), [[0, 0], [0, 0], [1, 0], [1, 1]]);
  const is = (t, [x, y, z]) => { const o = at(t); assert.ok(Math.hypot(o.x - x, o.y - y, o.z - z) < 1e-6, `${t} s: ${Object.values(o)}`); };
  is(AFTER, [10, 14, 0]);
  is(AFTER + RUN, [300, 30, 40]);
  for (let t = AFTER; t < AFTER + RUN; t += 0.02) { const { x, y } = at(t); assert.ok(y > ground(x) - 1e-9, `${t} s: above the ground`); }
});

test('no other night has it', () => {
  for (const id of Object.keys(MISSIONS)) if (+id !== NIGHT) assert.equal(createWorld(+id || id, { seed: 5 }).signal, null, id);
});

test('the view goes to who has been found and comes back by itself, before Echo is aboard', async () => {
  const { regardOf } = await import('../src/render/camera.ts'), { to, stay: rest, back } = ECHO.look, s = { state: 'found', foundAt: 100 };
  assert.ok(to + rest < AFTER + RUN && to + rest + back <= ABOARD);
  assert.deepEqual([regardOf(null, 5), regardOf({ state: 'open', foundAt: null }, 5), regardOf(s, 100), regardOf(s, 100 + to), regardOf(s, 100 + to + rest), regardOf(s, 100 + to + rest + back)], [0, 0, 0, 1, 1, 0]);
});
