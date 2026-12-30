// The plain around a plateau beyond the field (render/terrain/plain.ts, farwoods.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RENDER } from '../src/config/index.ts';
import { plainOf } from '../src/core/world/plateau.ts';
import { groundAt } from '../src/sim/terrain.ts';
import { createWorld } from '../src/sim/world.ts';
import { farHeightFn } from '../src/render/terrain/farland.ts';
import { woodsOf } from '../src/render/terrain/farwoods.ts';

const { map } = createWorld(1, { seed: 5 }), look = { B: RENDER.biomes[map.biome] }, land = farHeightFn(map.height, (x, y) => groundAt(map, x, y), look, map), floor = plainOf(map.plateau);

test('north of the town the plain rises in low hills that stay well under the town, the higher the farther', () => {
  const over = (d) => Array.from({ length: 60 }, (_, i) => land(map.plateau.x + (i - 30) * 200, -d) - floor);
  const near = over(1200), far = over(7000);
  assert.ok(Math.max(...near) < 200 && Math.max(...far) < 520, `${Math.max(...near)} ${Math.max(...far)}`);
  assert.ok(Math.max(...far) - Math.min(...far) > 200, 'no even shore on the horizon');
});

test('woods stand on it in patches, outside the field and never on the plateau', () => {
  const woods = woodsOf(map);
  assert.ok(woods.length > 600 && woods.length < 2600, `${woods.length}`);
  assert.ok(woods.every(([x, y, d]) => d > 0 && land(x, y) - floor < 560));
});
