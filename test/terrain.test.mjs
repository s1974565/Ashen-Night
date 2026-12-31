import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAV } from '../src/config/index.ts';
import { overlapsObstacle, resolveObstacles, lineOfSight, finalizeMap, damageObstacle,
  shotBlocked, obstacleById } from '../src/sim/terrain.ts';
import { createNav } from '../src/sim/nav.ts';
import { makeSampleMap } from './fixtures/sample-map.js';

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

/** A bare 800x800 map: a wall line across y = 400 with a gap at the east end (walls fixed so the gap is the only way). */
function wallMap() {
  const obstacles = [];
  for (let i = 0; i < 8; i++) obstacles.push({ id: 100 + i, kind: 'wall', shape: 'box', x: 40 + i * 80, y: 400, rot: 0, hw: 40, hh: 10, height: 30, blocksShots: true });
  const map = { arena: { w: 800, h: 800 }, obstacles, anchors: { player: [400, 700] } };
  return finalizeMap(map, obstacles.map((o) => o.id));
}

test('destroying an obstacle clears its collision and shot blocking without changing other ids', () => {
  const map = finalizeMap(makeSampleMap());
  const house = map.obstacles.find((o) => o.kind === 'house'), other = map.obstacles.find((o) => o.kind === 'church');
  const otherId = other.id;
  assert.equal(shotBlocked(map, house.x, house.y), house);
  assert.equal(lineOfSight(map, house.x - 200, house.y, house.x + 200, house.y), false);
  assert.equal(damageObstacle(map, rock(map), 1e9), false, 'indestructible ignores damage');
  assert.equal(damageObstacle(map, house, house.maxHp * 0.5, { source: 'raw' }), false);
  assert.equal(damageObstacle(map, house, house.maxHp, { source: 'raw' }), true);
  assert.equal(shotBlocked(map, house.x, house.y), null);
  assert.equal(overlapsObstacle(map, house.x, house.y, 5), false);
  assert.equal(obstacleById(map, house.id), null);
  assert.equal(obstacleById(map, otherId), other);
});

const rock = (map) => map.obstacles.find((o) => o.hp === Infinity);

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
});
