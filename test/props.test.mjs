import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWithProgress } from './lib/checks.mjs';
import * as THREE from 'three';
import { PROPS } from '../src/config/index.ts';
import { finalizeMap, heightAt } from '../src/sim/terrain.ts';
import { buildProps } from '../src/render/props/index.ts';
import { makeSampleMap } from './fixtures/sample-map.js';
import { holdMaterials } from '../src/render/warmup.ts';

/** A mission world with everything the props follow: structures, a convoy that has not started, no wreck yet. */
function makeWorld() {
  const map = finalizeMap(makeSampleMap());
  const structure = (kind, x) => ({ kind, name: '', x, y: 1900, radius: 70, hp: 100, maxHp: 100, flash: 0 });
  return { map, mods: {}, mission: {}, structures: [structure('clinic', 1500), structure('generator', 1700)], convoy: { total: 2 }, trucks: [], trains: [], wreck: null };
}

function makeCtx(map, textures) {
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 2, 16000);
  camera.position.set(1500, 60, 1500);
  camera.updateMatrixWorld();
  return { THREE, camera, scene: new THREE.Scene(), renderer: { domElement: { height: 720 } }, textures, quality: { name: 'high', lights: 6 },
    materials: { textures: { softDot: new THREE.Texture() }, lampCone: new THREE.MeshBasicMaterial(), beam: new THREE.MeshBasicMaterial() },
    heightAt: (x, y) => heightAt(map, x, y) };
}

test('dispose frees the map, its materials too, and spares the shared textures', () => {
  const shared = [new THREE.DataArrayTexture(), new THREE.DataArrayTexture()], freed = new Set();
  const watch = (x) => { x.addEventListener('dispose', () => freed.add(x)); return x; };
  shared.forEach(watch);
  const library = { propArrays: () => ({ albedo: shared[0], surface: shared[1], layers: 2, scale: PROPS.textures.layers.map(() => 0.01) }) };
  const world = makeWorld(), ctx = makeCtx(world.map, library);
  const props = buildWithProgress(buildProps(ctx, world));
  const buffers = [], materials = new Set();
  props.group.traverse((o) => {
    if (o.geometry) buffers.push(watch(o.geometry));
    if (o.isInstancedMesh) buffers.push(watch(o));
    if (o.material && !Object.values(ctx.materials).includes(o.material)) materials.add(watch(o.material));
  });
  props.dispose();
  assert.ok(buffers.every((x) => freed.has(x)), 'geometries and instance buffers');
  assert.ok([...materials].every((m) => freed.has(m)), 'materials');
  assert.ok(shared.every((t) => !freed.has(t)), 'library textures stay');
});

test('holdMaterials keeps the materials of a finished map until the next one is warmed up', () => {
  const root = new THREE.Group(), mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  let freed = 0;
  root.add(mesh);
  mesh.material.addEventListener('dispose', () => freed++);
  const free = holdMaterials(root, () => mesh.material.dispose());
  assert.equal(freed, 0, 'held');
  free();
  assert.equal(freed, 1, 'freed once');
});
