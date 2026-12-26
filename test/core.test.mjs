// Data structures of src/core.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTING_STRIKES, newCampaign, unlockStrike } from '../src/core/campaign.js';
import { MinHeap } from '../src/core/heap.js';
import { createRng } from '../src/core/rng.js';
import { SpatialGrid } from '../src/core/spatial.js';
import { load, store } from '../src/core/storage.js';

test('MinHeap hands out its values by rising key, also after clear', () => {
  const heap = new MinHeap(), rng = createRng(5);
  for (let round = 0; round < 2; round++) {
    const keys = Array.from({ length: 300 }, () => rng.int(0, 90));
    heap.clear();
    keys.forEach((key, i) => heap.push(key, i));
    const out = [];
    while (heap.size) out.push(keys[heap.pop()]);
    assert.deepEqual(out, keys.sort((a, b) => a - b));
    assert.equal(heap.min, Infinity);
  }
});

test('SpatialGrid finds what was inserted since the last clear, and nothing older', () => {
  const grid = new SpatialGrid(1000, 1000, 50), near = (x, y, r) => { const out = []; grid.query(x, y, r, (o) => out.push(o.id)); return out; };
  grid.insert({ id: 'a', x: 100, y: 100 });
  grid.insert({ id: 'outside', x: -400, y: 100 });
  assert.deepEqual(near(110, 110, 20), ['a']);
  assert.deepEqual(near(0, 100, 20), ['outside']);
  grid.clear();
  grid.insert({ id: 'b', x: 700, y: 700 });
  assert.deepEqual(near(500, 500, 800), ['b']);
});

test('unlocking fills a free loadout slot, once', () => {
  const campaign = newCampaign('normal');
  campaign.loadout.length = 2;
  assert.ok(unlockStrike(campaign, 'railgun'));
  assert.deepEqual(campaign.loadout.at(-1), 'railgun');
  assert.ok(!unlockStrike(campaign, 'railgun'));
  assert.ok(!unlockStrike(campaign, 'nothing'));
  assert.ok(!STARTING_STRIKES.includes('railgun'), 'the shared list is untouched');
  assert.equal(newCampaign('normal').unlocked.length, STARTING_STRIKES.length);
});

test('storage that is missing or broken reads as nothing and never throws', () => {
  const before = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => '{broken', setItem() { throw new Error('full'); } } });
  assert.equal(load('x'), null);
  store('x', 1);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: before });
});
