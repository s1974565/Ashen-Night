// Data structures of src/core.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createLights } from '../src/render/effects/lightpool.ts';
import { createProjection } from '../src/render/projection.ts';
import { createGroundRings } from '../src/ui/hud/extraction.ts';
import { LOADOUT_SLOTS, STRIKES } from '../src/config/index.ts';
import { STARTING_STRIKES, fillSlots, kitFor, newCampaign, picksLeft, sellAll, slotsOn, takeAlong, takenTo, unlockStrike } from '../src/core/campaign/progress.ts';
import { MinHeap } from '../src/core/heap.ts';
import { createRng } from '../src/core/rng.ts';
import { SpatialGrid } from '../src/core/spatial.ts';
import { load, store } from '../src/core/storage.ts';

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

test('the last night has a slot more, filled with what the player owns, and the four of the nights before stay as they were', () => {
  const campaign = newCampaign('normal'), four = [...campaign.loadout];
  unlockStrike(campaign, 'sunlance');
  assert.deepEqual([1, 6, 'skirmish'].map((id) => slotsOn(id)), Array(3).fill(LOADOUT_SLOTS));
  fillSlots(campaign, 6);
  assert.deepEqual(campaign.loadout, four, 'nothing is filled where there are four');
  fillSlots(campaign, 7);
  const taken = takenTo(7, campaign);
  assert.equal(taken.length, 5);
  assert.equal(new Set(taken.map((id) => STRIKES[id].job)).size, 4, 'one for every job');
  assert.ok(taken.includes('sunlance') && !taken.includes('squad') && new Set(taken).size === 5);
  assert.deepEqual([kitFor(campaign, 7).loadout, kitFor(campaign, 6).loadout, kitFor(campaign, 'skirmish').loadout], [taken, four, four]);
  fillSlots(campaign, 7);
  assert.deepEqual(takenTo(7, campaign), taken, 'however often it is begun');
});

test('on the last night one is changed for another, one that is bought goes along where a slot is free, and who owns less is offered what there is', () => {
  const campaign = newCampaign('normal'), four = [...campaign.loadout];
  fillSlots(campaign, 7);
  assert.deepEqual(new Set(takenTo(7, campaign)), new Set(STARTING_STRIKES.filter((id) => id !== 'squad')), 'all there is');
  assert.ok(takenTo(7, campaign).length < 5);
  for (const id of ['railgun', 'wing', 'emp']) unlockStrike(campaign, id, 7);
  assert.equal(takenTo(7, campaign).length, 5);
  assert.ok(takenTo(7, campaign).includes('railgun') && !campaign.loadout.includes('emp'));
  takeAlong(campaign, 7, [...takenTo(7, campaign).filter((id) => id !== 'railgun'), 'emp']);
  assert.ok(takenTo(7, campaign).includes('emp') && !takenTo(7, campaign).includes('railgun'));
  assert.deepEqual(takenTo(6, campaign), four);
  sellAll(campaign);
  fillSlots(campaign, 7);
  assert.equal(takenTo(7, campaign).length, 4);
});

test('every slot is to be filled before a drop, as far as there is something to fill it with', () => {
  const campaign = newCampaign('normal'), four = [...campaign.loadout], left = (id) => picksLeft(id, campaign);
  assert.equal(left(2), 0, 'the first pick is a full one');
  takeAlong(campaign, 2, four.slice(0, 2));
  assert.deepEqual([left(2), left('skirmish')], [2, 2]);
  takeAlong(campaign, 2, four);
  fillSlots(campaign, 7);
  assert.ok(takenTo(7, campaign).length < 5 && left(7) === 0, 'nobody is locked out for owning less than the last night has slots');
  for (const id of ['railgun', 'wing', 'emp']) unlockStrike(campaign, id, 7);
  assert.equal(left(7), 0);
  takeAlong(campaign, 7, takenTo(7, campaign).slice(1));
  assert.equal(left(7), 1);
  assert.equal(picksLeft(2, { ...campaign, unlocked: ['strafe'], loadout: [] }), 1);
});

test('storage that is missing or broken reads as nothing and never throws', () => {
  const before = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => '{broken', setItem() { throw new Error('full'); } } });
  assert.equal(load('x'), null);
  store('x', 1);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: before });
});

test('of a ring on the ground no more is drawn than the screen holds, however near it runs past the eye', () => {
  const long = [];
  globalThis.document ??= {};
  const make = document.createElementNS;
  document.createElementNS = () => ({ style: {}, setAttribute(k, d) { if (k === 'd') long.push([...d.matchAll(/([ML])(\S+) ([^ML]+)/g)].map(([, pen, x, y]) => [pen, +x, +y])); }, append() {} });
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 9000), project = createProjection({ camera, heightAt: () => 0 }, { w: 1600, h: 900 }), rings = createGroundRings({ append() {} });
  for (let i = 0; i < 900; i++) {
    camera.position.set(20, 62, 0);
    camera.rotation.set(0.5 * Math.sin(i / 50), i * 0.017, 0, 'YXZ');
    camera.updateMatrixWorld();
    rings.update({ player: { x: 20, y: 0 } }, [{ kind: 'lift', x: 0, y: 0, r: 85 }], project);
  }
  document.createElementNS = make;
  assert.ok(long.some((d) => d.length > 10));
  for (const d of long) assert.ok(d.reduce((sum, [pen, x, y], i) => sum + (pen === 'L' ? Math.hypot(x - d[i - 1][1], y - d[i - 1][2]) : 0), 0) < 6000);
});

test('lights that burn on keep their places: they do not take each other’s in turn when there are more of them than places', () => {
  const scene = new THREE.Scene(), lights = createLights(scene, 3, new THREE.Vector3()), at = () => scene.children.map((l) => l.position.x).join();
  const shine = () => { for (let i = 0; i < 6; i++) lights.pulse(100 + i * 50, 0, 0, '#fff', 0.5, 400, 0.15, `k${i}`); lights.update(1 / 60); };
  shine();
  const first = at();
  for (let i = 0; i < 60; i++) { shine(); assert.equal(at(), first); }
  lights.pulse(10, 0, 0, '#fff', 3, 400, 0.3);
  assert.notEqual(at(), first, 'a blast still finds one');
});
