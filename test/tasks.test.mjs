// Step generators (core/tasks.ts) and the builders of the simulation that are written as such.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from '../src/config/index.ts';
import { createRng } from '../src/core/rng.ts';
import { inBackground, runNow, runSliced, part } from '../src/core/tasks.ts';
import { buildMap, skirmishRecipe } from '../src/sim/worldgen/index.ts';
import { createWorld, buildWorld, buildMissionMap, missionMap, stepWorld, emptyInput } from '../src/sim/world.ts';

const spin = (ms) => { const until = performance.now() + ms; while (performance.now() < until); };

test('runNow returns the result and refuses promises', () => {
  assert.equal(runNow((function* () { yield; yield 0.5; return 7; })()), 7);
  assert.throws(() => runNow((function* () { yield Promise.resolve(); })()), /runSliced/);
});

test('runSliced reports progress, waits for promises and gives the page its turns', async () => {
  const seen = [];
  let turns = 0, waited = false;
  const timer = setInterval(() => turns++, 0);
  const result = await runSliced((function* () {
    for (let i = 1; i <= 10; i++) { spin(3); yield i / 10; }
    yield new Promise((r) => setTimeout(() => { waited = true; r(); }, 5));
    return waited;
  })(), { budget: 5, onProgress: (f) => seen.push(f) });
  clearInterval(timer);
  assert.equal(result, true);
  assert.deepEqual(seen, [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
  assert.ok(turns >= 2, `the page got ${turns} turns`);
});

test('runSliced stops when cancelled and closes the generator', async () => {
  let steps = 0, closed = false;
  const out = await runSliced((function* () { try { for (;;) { steps++; yield; } } finally { closed = true; } })(), { budget: 0, cancelled: () => steps >= 3 });
  assert.equal(out, undefined);
  assert.equal(steps, 3);
  assert.ok(closed);
});

test('an error inside a step reaches the caller', async () => {
  await assert.rejects(runSliced((function* () { yield; throw new Error('boom'); })()), /boom/);
});

test('inBackground works on its own, and join hurries it with progress reports', async () => {
  const seen = [];
  const job = inBackground((function* () { for (let i = 1; i <= 6; i++) { spin(2); yield i / 6; } return 'made'; })(), 1);
  assert.equal(await job.join({ budget: 1000, onProgress: (f) => seen.push(f) }), 'made');
  assert.equal(await job.done, 'made');
  assert.equal(seen.at(-1), 1);
  assert.equal(await inBackground((function* () { yield; return 'alone'; })(), 1).done, 'alone');
});

test('inBackground.stop ends the job early and resolves once it has let go', async () => {
  let steps = 0, closed = false;
  const job = inBackground((function* () { try { for (;;) { steps++; spin(2); yield; } } finally { closed = true; } })(), 1);
  await job.stop();
  const before = steps;
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(closed);
  assert.equal(steps, before);
  assert.equal(await job.done, undefined);
});

test('a failure in the background is quiet until somebody joins, and does not break stop', async () => {
  const job = inBackground((function* () { yield; throw new Error('broken'); })(), 1);
  await new Promise((r) => setTimeout(r, 10));
  await assert.rejects(job.join(), /broken/);
  await job.stop();
});

test('part maps the progress of an inner builder', () => {
  const inner = function* () { yield 0; yield; yield 1; return 'x'; };
  const steps = part(inner(), 0.5, 0.75);
  assert.deepEqual([steps.next().value, steps.next().value, steps.next().value], [0.5, undefined, 0.75]);
  assert.deepEqual(steps.next(), { value: 'x', done: true });
});

test('a world built in slices is the world built at once', async () => {
  const opts = { seed: 41 };
  const map = await runSliced(buildMissionMap(3, opts), { budget: 1 });
  const sliced = await runSliced(buildWorld(3, { ...opts, map }), { budget: 1 });
  const direct = createWorld(3, opts);
  assert.equal(JSON.stringify(sliced.map), JSON.stringify(direct.map));
  assert.equal(sliced.player.x, direct.player.x);
  assert.equal(sliced.enemies.length, direct.enemies.length);
});

/** Where everybody is after a few seconds of doing nothing. */
function outline(world, seconds = 12) {
  for (let i = 0; i < seconds * 60; i++) stepWorld(world, emptyInput(), 1 / 60);
  return JSON.stringify([world.player, world.enemies.map((e) => [e.type, e.x, e.y]), world.allies.map((a) => [a.x, a.y])]);
}

test('free play: a retry has the map its preview showed, and the same fight', () => {
  const skirmish = { biome: 'random', settlement: 'random', size: 'small', weather: 'random', time: 'random' };
  for (const seed of [1, 7, 482193]) {
    const map = missionMap('skirmish', { skirmish, seed }), first = createWorld('skirmish', { skirmish, seed, map }), retry = createWorld('skirmish', { skirmish, seed });
    for (const part of ['name', 'biome', 'weather', 'obstacles']) assert.deepEqual(retry.map[part], map[part], `seed ${seed}: ${part}`);
    assert.equal(outline(retry), outline(first), `seed ${seed}: the fight`);
  }
});

test('a share code keeps its map', () => { // the seed of a code is the seed of the map itself
  const rng = createRng(482193), recipe = skirmishRecipe({ biome: 'frost', size: 'small' }, rng);
  const old = buildMap(recipe, rng, { w: 3600, h: 3600 }, MISSIONS.skirmish);
  assert.deepEqual(missionMap('skirmish', { skirmish: { biome: 'frost', size: 'small' }, seed: 482193 }).obstacles, old.obstacles);
});

test('map building yields often, with rising progress', () => {
  const steps = buildMissionMap('skirmish', { skirmish: { biome: 'metro', settlement: 'random', size: 'medium', weather: 'rain', time: 'night' }, seed: 9 });
  let slices = 0, last = 0;
  for (let r = steps.next(); !r.done; r = steps.next()) {
    slices++;
    if (typeof r.value !== 'number') continue;
    assert.ok(r.value >= last && r.value <= 1, `progress ${last} -> ${r.value}`);
    last = r.value;
  }
  assert.ok(slices > 200, `${slices} slices`);
  assert.ok(last > 0.8);
});
