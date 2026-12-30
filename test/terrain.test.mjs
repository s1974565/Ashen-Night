import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, NAV, OBSTACLE_TUNING, SURFACE_TUNING, OBSTACLE_SHAPES, SURFACE } from '../src/config/index.js';
import { createRng } from '../src/core/rng.js';
import { overlapsObstacle, resolveObstacles, lineOfSight, finalizeMap, damageObstacle,
  damageObstacles, crushObstacles, shotBlocked, obstacleById, terrainSpeed, stepMaterial } from '../src/sim/terrain.js';
import { createNav } from '../src/sim/nav.js';
import { buildMap, skirmishArena, skirmishRecipe } from '../src/sim/worldgen/index.js';
import { makeSampleMap } from './fixtures/sample-map.js';

const make = (id) => {
  const [w, h] = MISSIONS[id].arena;
  return buildMap(id, createRng(id * 7919), { w, h }, MISSIONS[id]);
};

const NOBODY = { allies: [], sentries: [], structures: [], trucks: [], trains: [] };

test('collision pushes circles out and solid obstacles block sight', () => {
  const map = finalizeMap(makeSampleMap());
  for (const kind of ['tower', 'wreck']) {
    const o = map.obstacles.find((k) => k.kind === kind);
    const obj = { x: o.x + 3, y: o.y + 2 };
    assert.ok(resolveObstacles(map, obj, 26));
    assert.ok(!overlapsObstacle(map, obj.x, obj.y, 25), `${kind} pushed clear`);
    const reach = (o.r ?? o.hw) + 4;
    assert.equal(lineOfSight(map, o.x - reach, o.y, o.x + reach, o.y), false);
  }
  assert.equal(lineOfSight(map, ...map.anchors.player, map.anchors.player[0] + 100, map.anchors.player[1]), true);
});

test('nav leads a walker around obstacles to the player', () => {
  const map = make(3);
  const { w, h } = map.arena;
  const world = { arena: { w, h }, map, ...NOBODY, player: { x: map.anchors.player[0], y: map.anchors.player[1] } };
  const nav = createNav(world);
  const [nx, ny] = map.anchors.nests[0];
  const walker = { x: nx, y: ny };
  let steps = 0;
  for (; steps < 2000 && Math.hypot(walker.x - world.player.x, walker.y - world.player.y) > 30; steps++) {
    const [dx, dy] = nav.dir(walker.x, walker.y);
    walker.x += dx * 8;
    walker.y += dy * 8;
    resolveObstacles(map, walker, 9);
  }
  assert.ok(steps < 2000, `reached the player in ${steps} steps`);
  assert.ok(nav.dist(nx, ny) > Math.hypot(nx - world.player.x, ny - world.player.y), 'path bends around ridges');
});

test('the field follows the player within a second on the largest arena, a little work per step', () => {
  const [w, h] = skirmishArena('large'), map = buildMap(skirmishRecipe({ biome: 'ashplain', settlement: 'ruins', size: 'large' }, createRng(5)), createRng(5), { w, h });
  const [px, py] = map.anchors.player, world = { arena: { w, h }, map, ...NOBODY, player: { x: px, y: py } }, nav = createNav(world);
  const [fx, fy] = map.anchors.bases[0], before = nav.dist(fx, fy);
  [world.player.x, world.player.y] = map.anchors.bases[1];
  const steps = [];
  for (let k = 0; k < 60; k++) {
    nav.update(world, 1 / 60);
    steps.push(nav.dist(fx, fy));
  }
  assert.equal(steps[0], before, 'the old field serves on while the new one grows');
  const [bx, by] = map.anchors.bases[1];
  assert.ok(steps.at(-1) >= Math.hypot(bx - fx, by - fy) * 0.5 && steps.at(-1) !== before, 'then the new one takes over');
  const at = steps.findIndex((d) => d !== before);
  assert.ok(at > (NAV.interval * 60) + 1, `it took more than one step to grow (${at})`);
});

/** A bare 800x800 map: a wall line across y = 400 with a gap at the east end (walls fixed so the gap is the only way). */
function wallMap() {
  const obstacles = [];
  for (let i = 0; i < 8; i++) obstacles.push({ id: 100 + i, kind: 'wall', shape: 'box', x: 40 + i * 80, y: 400, rot: 0, hw: 40, hh: 10, height: 30, blocksShots: true });
  const map = { arena: { w: 800, h: 800 }, obstacles, anchors: { player: [400, 700] } };
  return finalizeMap(map, obstacles.map((o) => o.id));
}

test('tuning covers every obstacle kind and surface', () => {
  for (const k of Object.keys(OBSTACLE_SHAPES)) assert.ok(OBSTACLE_TUNING[k], k);
  for (const k of SURFACE) assert.ok(SURFACE_TUNING[k]?.step, k);
});

test('finalizeMap keeps ids, sets hp from tuning and opens the sample map', () => {
  const map = finalizeMap(makeSampleMap());
  const ids = map.obstacles.map((o) => o.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(map.rev, 0);
  const rock = map.obstacles.find((o) => o.kind === 'rock'), car = map.obstacles.find((o) => o.kind === 'car');
  assert.equal(rock.hp, Infinity);
  assert.equal(car.maxHp, OBSTACLE_TUNING.car.hp);
  assert.ok(map.obstacles.find((o) => o.kind === 'highrise').maxHp > 6 * map.obstacles.find((o) => o.kind === 'house').maxHp);
});

test('destroying an obstacle frees collision and sight, keeps other ids and bumps rev', () => {
  const map = finalizeMap(makeSampleMap());
  const house = map.obstacles.find((o) => o.kind === 'house'), other = map.obstacles.find((o) => o.kind === 'church');
  const otherId = other.id, rubble = map.rubble.length;
  assert.equal(shotBlocked(map, house.x, house.y), house);
  assert.equal(lineOfSight(map, house.x - 200, house.y, house.x + 200, house.y), false);
  assert.equal(damageObstacle(map, rock(map), 1e9), false, 'indestructible ignores damage');
  assert.equal(damageObstacle(map, house, house.maxHp * 0.5, { source: 'raw' }), false);
  assert.equal(damageObstacle(map, house, house.maxHp, { source: 'raw' }), true);
  assert.equal(map.rev, 1);
  assert.equal(map.rubble.length, rubble + 1);
  assert.equal(shotBlocked(map, house.x, house.y), null);
  assert.equal(overlapsObstacle(map, house.x, house.y, 5), false);
  assert.equal(obstacleById(map, house.id), null);
  assert.equal(obstacleById(map, otherId), other);
  assert.equal(other.id, otherId);
  assert.ok(!map.obstacles.includes(house));
});

const rock = (map) => map.obstacles.find((o) => o.hp === Infinity);

test('blasts fall off with distance, chain explosives and topple tall things', () => {
  const map = finalizeMap(makeSampleMap());
  const car = map.obstacles.find((o) => o.kind === 'car'), tank = map.obstacles.find((o) => o.kind === 'tank' && o.style === 'fuel');
  const water = map.obstacles.find((o) => o.kind === 'tank' && o.style === 'water'), tree = map.obstacles.find((o) => o.kind === 'tree');
  assert.deepEqual(damageObstacles(map, -1300, -1300, 100, 1e6), [], 'nothing in range');
  assert.ok(!damageObstacles(map, car.x, car.y - car.hh - 90, 100, 40).includes(car), 'falloff spares a car at the blast edge');
  const [hit] = damageObstacles(map, car.x, car.y, 10, 60);
  assert.equal(hit, car, 'a rocket pops a car');
  assert.ok(car.blast.radius > 0 && car.blast.damage > 0 && car.blast.delay >= 0.7);
  for (const o of [tank, water, tree]) damageObstacle(map, o, 1e6, { source: 'raw', x: o.x - 10, y: o.y });
  assert.ok(tank.blast.radius > car.blast.radius);
  assert.equal(water.blast, undefined);
  assert.ok(Math.abs(tree.topple.dir) < 1e-9 && tree.topple.len > 0, 'falls away from the hit');
  const fence = map.obstacles.find((o) => o.kind === 'fence'), house = map.obstacles.find((o) => o.kind === 'house');
  assert.deepEqual(crushObstacles(map, fence.x, fence.y, 30, 1), [fence]);
  assert.deepEqual(crushObstacles(map, house.x, house.y, 30, 1), [], 'chargers bounce off houses');
  assert.ok(crushObstacles(map, house.x, house.y, 30, 2).includes(house), 'the colossus walks through them');
});

test('surface speeds and footstep materials follow the surface grid', () => {
  const map = finalizeMap(makeSampleMap());
  const { w, h } = map.arena;
  assert.equal(terrainSpeed(map, w * 0.78, h * 0.78), SURFACE_TUNING.water.speed, 'lake');
  assert.equal(terrainSpeed(map, w * 0.9, h * 0.5), SURFACE_TUNING.asphalt.speed, 'highway');
  assert.equal(stepMaterial(map, w * 0.2, h * 0.5), SURFACE_TUNING.bridge.step, 'bridge deck');
});

test('nav routes through the gap after a wall dies', () => {
  const map = wallMap();
  const world = { arena: map.arena, map, ...NOBODY, player: { x: 400, y: 700 } };
  const nav = createNav(world);
  const before = nav.dist(320, 100);
  assert.ok(before > 800, `detours through the east gap (${before})`);
  const wall = map.obstacles.find((o) => o.x === 360);
  damageObstacle(map, wall, 1e6, { source: 'raw' });
  nav.update(world, NAV.rebuildInterval);
  const after = nav.dist(320, 100);
  assert.ok(after < 700, `goes straight through the breach (${after})`);
  const [dx, dy] = nav.dir(360, 300);
  assert.ok(dy > 0.7 && Math.abs(dx) < 0.7, 'heads for the breach');
});
