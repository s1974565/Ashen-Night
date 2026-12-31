import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWithProgress } from './lib/checks.mjs';
import * as THREE from 'three';
import { VISUALS } from '../src/config/index.ts';
import { createWorld } from '../src/sim/world.ts';
import { heightAt } from '../src/sim/terrain.ts';
import { spawnEnemy } from '../src/sim/enemies.ts';
import { buildUnits } from '../src/render/units.ts';

const DT = 1 / 30, FAR = 1e5;

test('a full batch grows without losing units', () => {
  const world = createWorld(1, { seed: 3 });
  const camera = new THREE.OrthographicCamera(-FAR, FAR, FAR, -FAR, -FAR, FAR);
  const scene = new THREE.Scene();
  const ctx = { scene, camera, env: { seat: { falling: false } }, heightAt: (x, y) => heightAt(world.map, x, y), quality: 'low' };
  const units = buildWithProgress(buildUnits(ctx));
  world.enemies = [];
  const n = VISUALS.capacity.unit + 50;
  for (let i = 0; i < n; i++) spawnEnemy(world, 'beetle', 200 + (i % 40) * 20, 200 + Math.floor(i / 40) * 20);
  for (const ev of world.events.drain()) units.handleEvent(ev);
  camera.position.set(world.player.x, 40, world.player.y);
  units.sync(world, DT, 0, { yaw: 0 });
  let body;
  scene.traverse((o) => { if (!body && o.isInstancedMesh && o.count === n) body = o; });
  assert.ok(body);
  for (const i of [0, VISUALS.capacity.unit - 1, n - 1]) assert.ok(body.instanceMatrix.array[i * 16 + 15] === 1, `instance ${i}`);
});
