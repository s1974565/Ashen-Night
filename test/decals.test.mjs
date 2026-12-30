// The stains on the ground (render/effects/decals.ts): how they lie on it, and that none hangs in the air.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FX } from '../src/config/index.ts';
import { createDecals, layOn } from '../src/render/effects/decals.ts';

test('a stain lies on the slope under it, is smaller beside an edge, and finds no hold on a brow too narrow for it', () => {
  const [y, sx, sz, r] = layOn((x, z) => 10 + x * 0.3 - z * 0.1, 50, 0, 80);
  assert.ok(Math.abs(y - 25) < 1e-6 && Math.abs(sx - 0.3) < 1e-6 && Math.abs(sz + 0.1) < 1e-6 && r === 80);
  const edge = (x) => (x > 30 ? -170 : 0), small = layOn(edge, 0, 0, 80);
  assert.ok(small[3] <= 30 && small[3] > FX.decal.bend.least, `${small}`);
  assert.equal(layOn((x) => (Math.abs(x) > 3 ? -170 : 0), 0, 0, 80), null);
});

test('where the ground gives way the stains on it are gone, the others stay', () => {
  let gone = false;
  const scene = new THREE.Scene(), decals = createDecals(scene, 8, {}, (x) => (gone && x > 0 ? -100 : 0));
  decals.add(100, 0, 40, 0, 0);
  decals.add(-100, 0, 40, 0, 0);
  const at = (i) => scene.children[0].geometry.getAttribute('aD0').getW(i);
  gone = true;
  decals.regrade({ x0: -200, y0: -200, x1: 200, y1: 200 });
  assert.deepEqual([at(0), at(1)], [0, 40]);
  decals.dispose();
});
