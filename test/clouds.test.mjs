// Where the clouds of a night stand (render/sky/cloudfield.js) and the pictures of their puffs (render/sky/cloudbake.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { RENDER } from '../src/config/index.js';
import { puffPictures } from '../src/render/sky/cloudbake.js';
import { PUFF, carried, cloudField } from '../src/render/sky/cloudfield.js';

const { field: F, puffs: P } = RENDER.sky.deck, SUN = { x: 0.6, y: 0.5, z: 0.62 };
const rows = ({ puffs }) => Array.from({ length: puffs.length / PUFF }, (_, i) => [...puffs.subarray(i * PUFF, (i + 1) * PUFF)]);

test('a night has the same clouds every time, more of them under a closed sky, and never more than are drawn', () => {
  const open = cloudField(5, 0.4, SUN, [1, 0]), closed = cloudField(5, 1, SUN, [1, 0]);
  assert.deepEqual(open, cloudField(5, 0.4, SUN, [1, 0]));
  const [some, many] = [open, closed].map(({ puffs }) => puffs.length / PUFF);
  assert.ok(some > 500 && some < many, `${some} and ${many} puffs`);
  assert.ok(many <= P.most, `${many} puffs`);
});

test('every puff has a share of the sun, and those deep in a cloud have less of it', () => {
  const all = rows(cloudField(7, 0.5, SUN, [0, 1])), light = all.map((p) => p[4]);
  assert.ok(all.every((p) => p.every(Number.isFinite) && p[3] > 0 && p[4] > 0 && p[4] <= 1 && p[5] >= 0 && p[5] <= 1));
  assert.ok(Math.min(...light) < 0.35 && Math.max(...light) > 0.9);
});

test('under a closed cover the drop goes through one of them, elsewhere nothing puts one in its way', () => {
  const met = (closed) => [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => rows(cloudField(seed, closed ? 0.95 : 0.46, SUN, [1, 0], closed)).some(([x, , z, r]) => Math.hypot(x, z) < r));
  assert.ok(met(true).every(Boolean));
  assert.ok(met(false).includes(false));
});

test('the pictures of a puff are solid in the middle, clear at the border, and lit from each side on that side', () => {
  const steps = puffPictures();
  let step = steps.next();
  while (!step.done) step = steps.next();
  const { sides, others, size } = step.value, n = size / 2, at = (x, y) => (y * size + x) * 4;
  assert.equal(sides[at(0, 0) + 3], 0);
  assert.ok(sides[at(n >> 1, n >> 1) + 3] > 150);
  let right = 0, left = 0;
  for (let y = 0; y < n; y++) for (let x = Math.floor(n * 0.62); x < n; x++) if (sides[at(x, y) + 3] > 60) { right += sides[at(x, y)]; left += others[at(x, y)]; }
  assert.ok(right > left * 1.2, 'its right half has more light from the right');
});

test('the wind never empties the sky: what it carries out of the field on one side comes back whole on the other, unseen there', () => {
  const { puffs, clouds } = cloudField(3, 0.5, SUN, [1, 0]), wind = [0.6, 0.8], over = (list) => list.filter(({ x, z }) => Math.hypot(x, z) < F.reach / 2).length, first = over(clouds);
  assert.equal(clouds.at(-1).end * PUFF, puffs.length);
  assert.ok(clouds.every((c) => Math.abs(carried(c, wind, 0).by) < 1e-6));
  for (const gone of [20000, 90000, 500000]) {
    const now = clouds.map((c) => { const { by, shown } = carried(c, wind, gone); return { x: c.x + wind[0] * by, z: c.z + wind[1] * by, shown }; });
    assert.ok(now.every(({ x, z }) => Math.hypot(x, z) < F.reach + 1), `${gone}: none is gone`);
    assert.ok(over(now) > first * 0.6, `${gone}: ${over(now)} of ${first} over the middle`);
  }
  for (const c of clouds) {
    const beside = c.z * wind[0] - c.x * wind[1], half = Math.sqrt(F.reach ** 2 - beside ** 2), left = half - c.x * wind[0] - c.z * wind[1];
    for (const gone of [left - 1, left + 1]) assert.ok(carried(c, wind, gone).shown < 0.01, 'it does not vanish before one\'s eyes');
  }
});
