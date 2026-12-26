// Worldgen: every night with a place of its own and every skirmish biome builds a valid map in time, deterministically, with clear anchors,
// catalog ids only, gentle slopes inside the arena and every cache and free nav cell reachable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMap, skirmishRecipe, skirmishArena } from '../src/sim/worldgen/index.js';
import { SKIRMISH_OPTIONS } from '../src/config/worldgen.js';
import { MISSIONS, NIGHT_RECIPES } from '../src/config/index.js';
import { MAP_RULES, NAV } from '../src/config/maps.js';
import { OBSTACLE_SHAPES, STYLES, DECOR_LIST, SURFACE, ROAD_KINDS, ZONE_KINDS, CACHE_KINDS, BIOMES, WEATHER, TIME_OF_DAY } from '../src/config/catalog.js';
import { createRng } from '../src/core/rng.js';
import { overlapsObstacle, reachable } from '../src/sim/terrain.js';

const BUDGET_MS = 1500; // of CPU time, so a busy machine does not count
const SLOPE = 0.35;

function cpuMs() {
  const { user, system } = process.cpuUsage();
  return (user + system) / 1000;
}

function night(id, seed = 7919) {
  const [w, h] = MISSIONS[id].arena, t0 = cpuMs();
  const map = buildMap(id, createRng(seed), { w, h }, MISSIONS[id]);
  return { map, ms: cpuMs() - t0 };
}

function skirmish(biome, seed = 11, { size = 'large', settlement = 'random' } = {}) {
  const rng = createRng(seed), recipe = skirmishRecipe({ biome, settlement, size, weather: 'random', time: 'random' }, rng);
  const [w, h] = skirmishArena(size), t0 = cpuMs();
  const map = buildMap(recipe, rng, { w, h }, {});
  return { map, ms: cpuMs() - t0 };
}

function checkMap(map, label) {
  assert.ok(BIOMES.includes(map.biome) && WEATHER.includes(map.weather.kind) && TIME_OF_DAY.includes(map.time), `${label} biome/weather/time`);
  assert.ok(typeof map.name === 'string' && map.name.length > 0, 'named');
  for (const o of map.obstacles) {
    assert.equal(OBSTACLE_SHAPES[o.kind], o.shape, `${label} obstacle kind ${o.kind}`);
    if (o.style !== undefined) assert.ok(STYLES[o.kind]?.includes(o.style), `${label} style ${o.kind}:${o.style}`);
    assert.ok(Number.isFinite(o.x + o.y + o.height + o.base) && (o.shape === 'circle' ? o.r > 0 : o.hw > 0 && o.hh > 0), `${label} geometry ${o.kind}`);
    assert.ok(o.hp > 0 && o.maxHp === o.hp, `${label} hp ${o.kind}`);
  }
  assert.equal(new Set(map.obstacles.map((o) => o.id)).size, map.obstacles.length, 'unique ids');
  for (const d of map.decor) {
    assert.ok(DECOR_LIST.includes(d.kind), `${label} decor ${d.kind}`);
    if (d.style !== undefined) assert.ok(STYLES[d.kind]?.includes(d.style), `${label} decor style ${d.kind}:${d.style}`);
  }
  for (const v of map.surface.data) assert.ok(v < SURFACE.length);
  for (const r of map.roads) assert.ok(ROAD_KINDS.includes(r.kind) && r.half > 0 && r.pts.length > 1, `${label} road`);
  for (const z of map.zones) assert.ok(ZONE_KINDS.includes(z.kind) && z.name, `${label} zone ${z.kind}`);
  for (const c of map.caches) assert.ok(CACHE_KINDS.includes(c.kind), `${label} cache ${c.kind}`);
  const g = map.height, { w, h } = map.arena;
  assert.ok(g.x0 <= -1400 && g.y0 <= -1400 && g.x0 + (g.cols - 1) * g.cell >= w + 1400 && g.y0 + (g.rows - 1) * g.cell >= h + 1400, 'grid covers the margin');
  // anchors and start area clear
  const a = map.anchors;
  const pts = [a.player, ...a.allies, ...Object.values(a.structures || {}), ...(a.nests || []), ...(a.bossSpawn ? [a.bossSpawn] : [])];
  for (const [x, y] of pts) assert.ok(!overlapsObstacle(map, x, y, 30), `${label} anchor ${x},${y} clear`);
  assert.ok(!overlapsObstacle(map, a.player[0], a.player[1], MAP_RULES.startClear - 10), `${label} start area clear`);
  // slopes inside the arena (bridge decks and their edges excepted)
  const near = (x, y) => map.bridges.some((b) => Math.hypot(x - b.x, y - b.y) < b.len / 2 + b.half + 40);
  let worst = 0;
  for (let r = 1; r < g.rows - 1; r++) {
    const y = g.y0 + r * g.cell;
    if (y < g.cell || y > h - g.cell) continue;
    for (let c = 1; c < g.cols - 1; c++) {
      const x = g.x0 + c * g.cell;
      if (x < g.cell || x > w - g.cell) continue;
      const i = r * g.cols + c, gx = (g.data[i + 1] - g.data[i - 1]) / (2 * g.cell), gy = (g.data[i + g.cols] - g.data[i - g.cols]) / (2 * g.cell);
      const s = Math.hypot(gx, gy);
      if (s > worst && !near(x, y)) worst = s;
    }
  }
  assert.ok(worst <= SLOPE, `${label} slope ${worst.toFixed(3)} <= ${SLOPE}`);
  // every free nav cell and every cache reachable
  const { mark, cols, grid } = reachable(map);
  assert.equal(grid.reduce((n, b, k) => n + (!b && !mark[k] ? 1 : 0), 0), 0, `${label} no sealed pockets`);
  for (const ch of map.caches) assert.ok(mark[Math.floor(ch.y / NAV.cell) * cols + Math.floor(ch.x / NAV.cell)], `${label} cache ${ch.id} reachable`);
}

for (const id of Object.keys(NIGHT_RECIPES)) {
  test(`night ${id} builds a valid, fair map in time`, () => {
    const { map, ms } = night(id);
    assert.ok(ms < BUDGET_MS, `built in ${ms.toFixed(0)} ms`);
    checkMap(map, `night ${id}`);
    assert.ok(map.obstacles.length > 150 && map.zones.length >= 3 && map.caches.length >= 1, 'a place with things in it');
  });
}

test('deterministic for a seed, different across seeds', () => {
  const sig = (m) => JSON.stringify([m.obstacles, m.decor.length, m.roads, m.zones, m.caches]) + m.height.data.reduce((s, v) => s + v, 0).toFixed(2);
  assert.equal(sig(night(2, 99).map), sig(night(2, 99).map));
  assert.notEqual(sig(night(2, 99).map), sig(night(2, 100).map));
});

test('the breach is a valid map whose hive grows arches over every gate and leaves the way through them open', () => {
  const { arena: [w, h], recipe } = MISSIONS.breach, map = buildMap(recipe, createRng(7), { w, h }, MISSIONS.breach);
  const WIDEST = 220, REACH = 600; // the widest machine; so far in front of the wall and behind it
  checkMap(map, 'breach');
  for (const [x, y] of map.anchors.lines.flatMap((l) => l.gates)) {
    const near = map.obstacles.filter((o) => Math.abs(o.y - y) < REACH && Math.abs(o.x - x) < 330);
    assert.ok(near.filter((o) => o.kind === 'rib').length >= 4, 'arches');
    for (const o of near) assert.ok(o.kind === 'scutes' || o.camp || Math.abs(o.y - y) < 150 || Math.abs(o.x - x) > WIDEST + o.r, `${o.kind} in the way at ${x}, ${y}`);
  }
});

for (const biome of SKIRMISH_OPTIONS.biome.filter((v) => v !== 'random')) {
  test(`skirmish ${biome} builds a valid, fair map in time`, () => {
    const { map, ms } = skirmish(biome);
    assert.ok(ms < BUDGET_MS, `built in ${ms.toFixed(0)} ms`);
    assert.equal(map.biome, biome);
    checkMap(map, biome);
  });
}

test('skirmish options and arenas', () => {
  for (const key of ['biome', 'settlement', 'size', 'weather', 'time']) assert.ok(SKIRMISH_OPTIONS[key].includes(key === 'size' ? 'large' : 'random'), key);
  assert.deepEqual(skirmishArena('small'), [3600, 3600]);
  assert.deepEqual(skirmishArena('large'), [6000, 6000]);
  const r = skirmishRecipe({ biome: 'random', settlement: 'random', size: 'small', weather: 'random', time: 'random' }, createRng(3));
  assert.ok(BIOMES.includes(r.biome) && r.sites.length >= 1);
});
