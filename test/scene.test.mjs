import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWithProgress } from './lib/checks.mjs';
import * as THREE from 'three';
import { RENDER } from '../src/config/index.ts';
import { missionMap } from '../src/sim/world.ts';
import { heightAt } from '../src/sim/terrain.ts';
import { buildTerrain } from '../src/render/terrain3d.ts';
import { resolveLook } from '../src/render/look.ts';
import { groundEnv, stubMaterials } from './fixtures/ground-stubs.js';

const RAINY_CITY = missionMap('skirmish', { seed: 3, skirmish: { biome: 'metro', size: 'small', weather: 'rain', time: 'night' } });
const ARENA = { w: 2400, h: 2400 };

test('dispose frees the geometry of a map and keeps the shared materials linked', () => {
  const materials = stubMaterials(THREE);
  const ctx = { THREE, materials, quality: { name: 'medium', ...RENDER.quality.medium }, heightAt: (x, y) => heightAt(RAINY_CITY, x, y), renderer: { getPixelRatio: () => 1 } };
  const terrain = buildWithProgress(buildTerrain(ctx, RAINY_CITY, ARENA, resolveLook(RAINY_CITY), groundEnv(THREE)));
  const geometries = new Set(), freed = new Set();
  let materialsFreed = 0;
  terrain.group.traverse((o) => {
    if (o.geometry) geometries.add(o.geometry);
  });
  for (const g of geometries) g.addEventListener('dispose', () => freed.add(g));
  for (const m of materials.kept.values()) m.addEventListener('dispose', () => materialsFreed++);
  terrain.dispose();
  assert.equal(freed.size, geometries.size);
  assert.equal(materialsFreed, 0);
});
