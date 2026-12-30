// Obstacle and terrain queries, blasts and nav patches on a large sample map with about 1500 obstacles.
import { makeSampleMap } from '../fixtures/sample-map.js';
import { finalizeMap, damageObstacles, resolveObstacles, lineOfSight, shotBlocked, terrainSpeed } from '../../src/sim/terrain.ts';
import { createNav } from '../../src/sim/nav.ts';
import { NAV } from '../../src/config/index.ts';
import { createRng } from '../../src/core/rng.ts';
import { perCall } from '../lib/timing.mjs';

const KINDS = [['house', 'box', 50, 38, 70], ['car', 'box', 22, 11, 16], ['tree', 'circle', 14, 0, 180], ['tank', 'circle', 40, 0, 80], ['wall', 'box', 40, 8, 30]];
function bigMap() {
  const map = makeSampleMap({ w: 3600, h: 3600 });
  const rng = createRng(3);
  let id = 10000;
  for (let gy = 0; map.obstacles.length < 1500 && gy < 40; gy++) {
    for (let gx = 0; gx < 40 && map.obstacles.length < 1500; gx++) {
      const x = 200 + gx * 82 + rng.range(-8, 8), y = 1900 + gy * 42;
      if (y > 3500) continue;
      const [kind, shape, a, b, height] = KINDS[(gx * 7 + gy * 3) % KINDS.length];
      const o = { id: id++, kind, shape, x, y, rot: rng.range(-0.2, 0.2), height, blocksShots: true, style: kind === 'tank' ? 'fuel' : undefined };
      if (shape === 'circle') o.r = a; else { o.hw = a; o.hh = b; }
      map.obstacles.push(o);
    }
  }
  return map;
}

export default function run() {
  const map = bigMap();
  console.log('obstacles', map.obstacles.length);
  perCall('finalizeMap (index + pocket repair)', 1, () => finalizeMap(map));
  console.log('after repair', map.obstacles.length);
  const obj = { x: 0, y: 0 };
  perCall('resolveObstacles r=26 (per call)', 200000, (i) => { obj.x = (i * 37) % 3600; obj.y = (i * 53) % 3600; resolveObstacles(map, obj, 26); });
  perCall('resolveObstacles r=110 colossus (per call)', 50000, (i) => { obj.x = (i * 37) % 3600; obj.y = (i * 53) % 3600; resolveObstacles(map, obj, 110); });
  perCall('shotBlocked (per call)', 200000, (i) => shotBlocked(map, (i * 37) % 3600, (i * 53) % 3600));
  perCall('lineOfSight 600 units (per call)', 50000, (i) => lineOfSight(map, (i * 37) % 3000, 2000 + (i % 1000), (i * 37) % 3000 + 600, 2200));
  perCall('terrainSpeed (per call)', 200000, (i) => terrainSpeed(map, (i * 37) % 3600, (i * 53) % 3600));
  const world = { arena: map.arena, map, player: { x: 1800, y: 1700 }, allies: [], sentries: [], structures: [], trucks: [], trains: [] };
  perCall('createNav (raster + Dijkstra)', 1, () => { world.nav = createNav(world); });
  perCall('nav.update full recompute', 20, () => world.nav.update(world, NAV.interval));
  perCall('damageObstacles r=160 dmg=520 (bomb, city)', 200, (i) => damageObstacles(map, 300 + (i * 61) % 3000, 1950 + (i * 29) % 1500, 160, 520));
  console.log('destroyed so far', map.rubble.length - 1, 'rev', map.rev);
  perCall('damageObstacles r=60 dmg=0 (query only)', 20000, (i) => damageObstacles(map, (i * 37) % 3600, (i * 53) % 3600, 60, 0));
  let k = 0;
  perCall('nav patch after 1 destruction + recompute', 20, () => {
    const before = map.rev;
    for (let i = 0; i < 40 && map.rev === before; i++, k++) damageObstacles(map, 200 + (k * 97) % 3200, 1900 + (k * 31) % 1600, 120, 5000);
    world.nav.update(world, NAV.rebuildInterval);
  });
}
