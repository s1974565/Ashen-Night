// What the eye sees of bodies right at it (render/sight.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from 'three';
import { ENEMIES } from '../src/config/index.ts';
import { createSight } from '../src/render/sight.ts';

test('a small machine at the eyes is in the face, one before the guns, one at the feet and a giant are not', () => {
  const sight = createSight(), camera = new PerspectiveCamera(), { radius, height } = ENEMIES.flyer;
  camera.position.set(100, 44, 200);
  camera.updateMatrixWorld();
  sight.aim(camera);
  assert.ok(sight.inFace(110, 38, 205, radius, height));
  assert.ok(!sight.inFace(170, 38, 200, radius, height));
  assert.ok(!sight.inFace(105, 0, 200, ENEMIES.mite.radius, ENEMIES.mite.height));
  assert.ok(!sight.inFace(105, 0, 200, ENEMIES.colossus.radius, ENEMIES.colossus.height));
});
