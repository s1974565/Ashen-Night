import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMap, skirmishRecipe, skirmishArena } from '../src/sim/worldgen/index.ts';
import { MISSIONS } from '../src/config/index.ts';
import { NAV } from '../src/config/world/maps.ts';
import { createRng } from '../src/core/rng.ts';
import { overlapsObstacle, reachable } from '../src/sim/terrain.ts';

function skirmish(biome, seed, { size, settlement = 'random', weather = 'random', time = 'random' }) {
  const rng = createRng(seed), recipe = skirmishRecipe({ biome, settlement, size, weather, time }, rng);
  const [w, h] = skirmishArena(size);
  return buildMap(recipe, rng, { w, h }, {});
}

function checkMap(map, label) {
  for (const o of map.obstacles) {
    assert.ok(Number.isFinite(o.x + o.y + o.height + o.base) && (o.shape === 'circle' ? o.r > 0 : o.hw > 0 && o.hh > 0), `${label} geometry ${o.kind}`);
  }
  assert.equal(new Set(map.obstacles.map((o) => o.id)).size, map.obstacles.length, 'unique ids');
  const a = map.anchors;
  const pts = [a.player, ...a.allies, ...Object.values(a.structures || {}), ...(a.nests || []), ...(a.bossSpawn ? [a.bossSpawn] : [])];
  for (const [x, y] of pts) assert.ok(!overlapsObstacle(map, x, y, 30), `${label} anchor ${x},${y} clear`);
  const { mark, cols, grid } = reachable(map);
  assert.equal(grid.reduce((n, b, k) => n + (!b && !mark[k] ? 1 : 0), 0), 0, `${label} no sealed pockets`);
  for (const ch of map.caches) assert.ok(mark[Math.floor(ch.y / NAV.cell) * cols + Math.floor(ch.x / NAV.cell)], `${label} cache ${ch.id} reachable`);
}

test('the breach leaves a clear route through each gate', () => {
  const { arena: [w, h], recipe } = MISSIONS.breach, map = buildMap(recipe, createRng(7), { w, h }, MISSIONS.breach);
  const WIDEST = 220, REACH = 600; // the widest machine; so far in front of the wall and behind it
  checkMap(map, 'breach');
  for (const [x, y] of map.anchors.lines.flatMap(line => line.gates)) {
    const near = map.obstacles.filter((o) => Math.abs(o.y - y) < REACH && Math.abs(o.x - x) < 330);
    for (const o of near) assert.ok(o.kind === 'scutes' || o.camp || Math.abs(o.y - y) < 150 || Math.abs(o.x - x) > WIDEST + o.r, `${o.kind} in the way at ${x}, ${y}`);
  }
});

test('a selected starting village keeps its own streets and the surrounding metropolis', () => {
  const map = skirmish('metro', 7, { size: 'small', settlement: 'village' });
  const [village, city] = map.zones;
  assert.equal(village.kind, 'village');
  assert.equal(city.kind, 'city');
  const local = item => Math.hypot(item.x - village.x, item.y - village.y) < village.r;
  assert.ok(map.obstacles.some(item => item.kind === 'house' && local(item)));
  assert.ok(map.obstacles.some(item => item.kind === 'highrise' && !local(item)));
  checkMap(map, 'metro village');
});

test('free play keeps the same battlefield across weather and time changes', () => {
  const make = options => skirmish('township', 7, { size: 'small', ...options });
  const original = make({});
  for (const [weather, time] of [['clear', 'night'], ['rain', 'predawn']]) {
    const map = make({ weather, time });
    assert.equal(map.weather.kind, weather);
    assert.equal(map.time, time);
    assert.equal(map.name, original.name);
    assert.deepEqual(map.roads, original.roads);
    assert.deepEqual(map.caches, original.caches);
    assert.deepEqual(map.obstacles, original.obstacles);
  }
});
