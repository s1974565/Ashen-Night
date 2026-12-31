import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RENDER } from '../src/config/index.ts';
import { createLights } from '../src/render/lights.ts';

test('switching off shadows releases the map and shadows can be enabled again', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const lights = createLights(scene, camera);
  const { key } = lights;
  const quality = { ...RENDER.quality.high, shadows: true };
  lights.applyQuality(quality);
  let released = false;
  key.shadow.map = { dispose() { released = true; } };
  lights.applyQuality({ ...quality, shadows: false });
  assert.ok(released);
  assert.equal(key.shadow.map, null);
  assert.equal(key.castShadow, false);
  lights.applyQuality(quality);
  assert.equal(key.castShadow, true);
});
