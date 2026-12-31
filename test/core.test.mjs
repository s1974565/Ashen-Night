import test from 'node:test';
import assert from 'node:assert/strict';
import { fillSlots, kitFor, newCampaign, picksLeft, slotsOn, takenTo, unlockStrike } from '../src/core/campaign/progress.ts';
import { SpatialGrid } from '../src/core/spatial.ts';
import { load, store } from '../src/core/storage.ts';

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

test('filling the last night’s slots preserves earlier loadouts', () => {
  const campaign = newCampaign('normal'), prior = [...campaign.loadout];
  assert.ok(unlockStrike(campaign, 'resupply'));
  unlockStrike(campaign, 'sunlance');
  fillSlots(campaign, 7);
  const taken = takenTo(7, campaign);
  assert.ok(taken.includes('sunlance') && !taken.includes('squad'));
  assert.deepEqual([kitFor(campaign, 7).loadout, kitFor(campaign, 6).loadout, kitFor(campaign, 'skirmish').loadout], [taken, prior, prior]);
  fillSlots(campaign, 7);
  assert.deepEqual(takenTo(7, campaign), taken, 'however often it is begun');
});

test('the player can start the last night with fewer strikes than slots', () => {
  const campaign = newCampaign('normal');
  fillSlots(campaign, 7);
  assert.ok(takenTo(7, campaign).length < slotsOn(7) && picksLeft(7, campaign) === 0, 'nobody is locked out for owning less than the last night has slots');
});

test('broken or full storage does not throw', () => {
  const before = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => '{broken', setItem() { throw new Error('full'); } } });
  assert.equal(load('x'), null);
  store('x', 1);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: before });
});
