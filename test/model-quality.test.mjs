import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { runNow } from '../src/core/tasks.ts';
import { mergeParts } from '../src/models/kit.ts';

test('mixed indexed and flat parts keep the same face order, normals and seams', () => {
  const parts = [new THREE.BoxGeometry(), new THREE.OctahedronGeometry(), new THREE.CylinderGeometry()];
  const merged = runNow(mergeParts(parts));
  const flat = runNow(mergeParts(parts.map(part => part.index ? part.toNonIndexed() : part)));
  assert.deepEqual(merged.toNonIndexed().attributes, flat.attributes);
});
