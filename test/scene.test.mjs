// The ground builder (render/terrain3d.js) as a step generator, without WebGL: same map, same scene; short slices; what is
// disposed with a map and what is kept for the next one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { RENDER } from '../src/config/index.js';
import { runNow } from '../src/core/tasks.js';
import { missionMap } from '../src/sim/world.js';
import { heightAt } from '../src/sim/terrain.js';
import { buildTerrain } from '../src/render/terrain3d.js';
import { resolveLook } from '../src/render/look.js';
import { groundEnv, stubMaterials } from './fixtures/ground-stubs.js';

const RAINY_CITY = missionMap('skirmish', { seed: 3, skirmish: { biome: 'metro', size: 'small', weather: 'rain', time: 'night' } });
const FROZEN_TOWN = missionMap('skirmish', { seed: 5, skirmish: { biome: 'frost', size: 'small', weather: 'snow', time: 'predawn' } });
const ARENA = { w: 2400, h: 2400 };

/** The steps that build a map's ground; `materials` can be shared by several builds, as in the game. */
function steps(map, materials = stubMaterials(THREE)) {
  const ctx = { THREE, materials, quality: { name: 'medium', ...RENDER.quality.medium }, heightAt: (x, y) => heightAt(map, x, y), renderer: { getPixelRatio: () => 1 } };
  return buildTerrain(ctx, map, ARENA, resolveLook(map), groundEnv(THREE));
}

/** One hash over every vertex, index and instance buffer of a built ground. */
function fingerprint({ group }) {
  const hash = createHash('md5');
  const add = (attr) => attr && hash.update(new Uint8Array(attr.array.buffer, attr.array.byteOffset, attr.array.byteLength));
  group.traverse((o) => {
    hash.update(`${o.type} ${o.name} ${o.position.toArray()}`);
    if (!o.geometry) return;
    for (const attr of Object.values(o.geometry.attributes)) add(attr);
    for (const attr of [o.geometry.index, o.instanceMatrix, o.instanceColor]) add(attr);
  });
  return hash.digest('hex');
}

const instances = (terrain) => {
  const found = [];
  terrain.group.traverse((o) => { if (o.isInstancedMesh && o.name.startsWith('clutter-')) found.push(o); });
  return found;
};

test('the same map builds the same ground, also after another map used the shared materials', () => {
  const materials = stubMaterials(THREE);
  const first = runNow(steps(RAINY_CITY, materials));
  const print = fingerprint(first);
  first.dispose();
  const other = runNow(steps(FROZEN_TOWN, materials));
  assert.notEqual(fingerprint(other), print);
  other.dispose();
  const again = runNow(steps(RAINY_CITY, materials));
  assert.equal(fingerprint(again), print);
  again.dispose();
});

test('the build runs in short slices with rising progress', () => {
  const slices = [];
  for (let run = 0; run < 4; run++) { // the best of a few runs: garbage collection and busy machines are not the builder's
    const build = steps(RAINY_CITY);
    let progress = 0;
    for (let i = 0; ; i++) {
      const t = performance.now(), { value, done } = build.next();
      slices[i] = Math.min(slices[i] ?? Infinity, performance.now() - t);
      if (done) { value.dispose(); break; }
      if (typeof value !== 'number') continue;
      assert.ok(value >= progress - 1e-9 && value <= 1, `progress went from ${progress} to ${value}`);
      progress = value;
    }
    assert.ok(progress > 0.9, `progress ended at ${progress}`);
  }
  assert.ok(slices.length > 200, `only ${slices.length} slices`);
  assert.ok(Math.max(...slices) < 10, `longest slice ${Math.max(...slices).toFixed(1)} ms`);
});

test('dispose frees the geometry of a map and keeps the shared materials linked', () => {
  const materials = stubMaterials(THREE);
  const terrain = runNow(steps(RAINY_CITY, materials));
  const geometries = new Set(), freed = new Set(), used = new Set();
  let materialsFreed = 0;
  terrain.group.traverse((o) => {
    if (o.geometry) geometries.add(o.geometry);
    if (o.material) used.add(o.material);
  });
  for (const g of geometries) g.addEventListener('dispose', () => freed.add(g));
  for (const m of materials.kept.values()) m.addEventListener('dispose', () => materialsFreed++);
  for (const m of used) assert.ok([...materials.kept.values()].includes(m), `${m.type} is not kept from map to map`);
  terrain.dispose();
  assert.equal(freed.size, geometries.size);
  assert.equal(materialsFreed, 0);
});

test('clutter grows a few cells per frame while walking and ends up where a jump would put it', () => {
  const walked = runNow(steps(RAINY_CITY)), jumped = runNow(steps(RAINY_CITY));
  const [x, y] = RAINY_CITY.anchors.player, cam = new THREE.Vector3(x, 60, y);
  const perCell = instances(walked).map((mesh) => mesh.count / Math.ceil((RENDER.terrain.clutter.radius * 2) / RENDER.terrain.clutter.cell) ** 2);
  for (let i = 0; i < 90; i++) {
    if (i < 60) cam.x += 13; // a dash at 60 frames a second
    walked.update(i / 60, cam);
    instances(walked).forEach((mesh, k) => {
      const cells = mesh.instanceMatrix.updateRanges.reduce((n, r) => n + r.count, 0) / 16 / perCell[k];
      assert.ok(cells <= RENDER.terrain.clutter.refill, `${mesh.name} uploads ${cells} cells in one frame`);
      mesh.instanceMatrix.clearUpdateRanges(); // as the renderer does after an upload
    });
  }
  cam.x += 1e5;
  jumped.update(0, cam);
  cam.x -= 1e5;
  jumped.update(0, cam);
  instances(walked).forEach((mesh, k) => assert.deepEqual(mesh.instanceMatrix.array, instances(jumped)[k].instanceMatrix.array));
  walked.dispose();
  jumped.dispose();
});
