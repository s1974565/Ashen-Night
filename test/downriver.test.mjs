// The land around the dam's valley and the river that runs out of it (render/terrain/downriver.ts, render/water/distant.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { RENDER } from '../src/config/index.ts';
import { crests } from '../src/core/noise.ts';
import { groundAt } from '../src/sim/terrain.ts';
import { createWorld } from '../src/sim/world.ts';
import { courseOf, downriverHeightFn, lowOf } from '../src/render/terrain/downriver.ts';
import { gridBounds } from '../src/core/world/valley.ts';
import { distant } from '../src/render/water/distant.ts';

const { map } = createWorld(4, { seed: 5 }), at = (x, y) => groundAt(map, x, y), land = downriverHeightFn(map.height, at, map);
const { x0, y0, x1, y1 } = gridBounds(map.height), far = distant(map).find((b) => !b.still).pts.toReversed(), near = map.water[0];
const way = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);

test('the river leaves the field at its own height, width and direction, and never rises on its way out', () => {
  assert.deepEqual(far[0].slice(0, 3), near.pts[0]);
  assert.ok(Math.abs(far[0][3] - near.level) < 0.01);
  assert.ok(Math.abs(way(far[0], far[1]) - way(near.pts[1], near.pts[0])) < 0.06);
  for (let i = 1; i < far.length; i++) assert.ok(far[i][3] < far[i - 1][3], `${far[i]}`);
  assert.ok(far.at(-1)[1] < y0 - RENDER.terrain.far.reach, 'as far as the land');
});

test('it goes to the horizon in a few long bends', () => {
  const course = courseOf(map), turns = course.slice(2).map((c, i) => Math.sign((course[i + 1][0] - course[i][0]) * (c[1] - course[i + 1][1]) - (course[i + 1][1] - course[i][1]) * (c[0] - course[i + 1][0])));
  assert.ok(turns.filter((s, i) => i && s && s !== turns[i - 1]).length <= 3, turns.join());
});

test('the land goes on from the border without a step and falls away from it, the river in its lowest line', () => {
  for (let x = x0; x <= x1; x += 100) assert.ok(Math.abs(land(x, y0 - 1) - at(x, y0)) < 40, `${x}`);
  for (let y = y0; y <= y1; y += 100) for (const x of [x0, x1]) assert.ok(Math.abs(land(x + Math.sign(x - 1), y) - at(x, y)) < 40, `${x}, ${y}`);
  for (const [x, y, half, level] of far) {
    if (y0 - y < 200 || y0 - y > RENDER.terrain.far.reach) continue;
    assert.ok(land(x, y) < level, `its bed at ${y}`);
    for (const side of [-1, 1]) assert.ok(land(x + side * (half + 400), y) > land(x, y), `${side} at ${y}`);
  }
  for (let x = x0; x <= x1; x += 200) assert.ok(land(x, y0 - 5000) < 0 && Math.abs(land(x, y0 - 7600) - lowOf(map)) < 60, `${x}`);
});

test('the mountains go on beyond the field on both sides of the valley, and are gone where the drawn land ends', () => {
  const mean = (d, sides) => { let sum = 0, n = 0; for (const s of sides) for (let y = y0; y <= y0 + 5000; y += 250, n++) sum += land(s < 0 ? x0 - d : x1 + d, y); return sum / n; };
  for (const side of [-1, 1]) for (const d of [600, 1500, 2500]) assert.ok(mean(d, [side]) > 700, `${side} at ${d}: ${mean(d, [side])}`);
  assert.ok(mean(7600, [-1, 1]) < 60, `${mean(7600, [-1, 1])}`);
});

test('crests lie between 0 and 1 and are the same every time', () => {
  for (let i = 0; i < 400; i++) { const h = crests(i * 0.37, i * -0.21, 45, 5); assert.ok(h >= 0 && h <= 1, `${h}`); assert.equal(h, crests(i * 0.37, i * -0.21, 45, 5)); }
});
