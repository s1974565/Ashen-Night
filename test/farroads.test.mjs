// Roads beyond the battlefield (render/terrain/farroads.ts): each goes on where its ribbon ends, and what leads to the capital arrives there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAPITAL, RENDER } from '../src/config/index.ts';
import { capitalAt } from '../src/core/world/capital.ts';
import { offRoads, ribbonLeft, roadsOut, swayAt } from '../src/render/terrain/farroads.ts';
import { createWorld } from '../src/sim/world.ts';

const at = (r, u) => [r.x + r.ax * u - r.ay * swayAt(r, u), r.y + r.ay * u + r.ax * swayAt(r, u)];

test('every road and railway that leaves a field goes on from the end of its ribbon, in its direction', () => {
  for (const id of [1, 2, 5, 7]) {
    const { map } = createWorld(id, { seed: 5 }), { w, h } = map.arena, roads = roadsOut(map), under = RENDER.terrain.far.roads.under;
    const ends = map.roads.flatMap(({ pts }) => [pts[0], pts.at(-1)]).filter(([x, y]) => x < 0 || y < 0 || x > w || y > h);
    assert.ok(ends.length > 0 && ends.length <= RENDER.terrain.far.roads.most, `night ${id} has ${ends.length}`);
    for (const [x, y] of ends) assert.ok(offRoads(roads, x, y) < 12, `night ${id}: ${offRoads(roads, x, y).toFixed(1)} beside the end at ${Math.round(x)}, ${Math.round(y)}`);
    for (const road of map.roads) for (const [x, y] of road.pts) {
      const left = ribbonLeft(road, map.arena, x, y);
      if (x > 0 && y > 0 && x < w && y < h) assert.ok(left >= 1, 'the ribbon is whole on the field');
    }
    assert.ok(roads.every((r) => Math.hypot(at(r, under)[0] - r.x, at(r, under)[1] - r.y) > under * 0.9));
  }
});

test('one road or railway leads from the field to the gate of the capital, and only roads are lit', () => {
  for (const id of [1, 2, 5, 7]) {
    const { map } = createWorld(id, { seed: 5 }), home = roadsOut(map).filter((r) => r.length < 1e6), [x, y] = capitalAt(map);
    assert.ok(home.length > 0, `night ${id}`);
    for (const r of home) {
      const [ex, ey] = at(r, r.length);
      assert.ok(Math.abs(Math.hypot(ex - x, ey - y) - CAPITAL.radius * 10) < 700, `night ${id}: it ends at the wall`);
      assert.equal(r.lit, r.kind === 'rail' ? 0 : 1);
    }
  }
});

test('no road leads to the open-pit mine any more: none in the field, none beyond it', () => {
  for (const id of [6, 'breach']) {
    const { map } = createWorld(id, { seed: 5 });
    assert.equal(map.roads.length, 0, `${id}`);
    assert.equal(roadsOut(map).length, 0, `${id}`);
  }
});
