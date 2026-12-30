// What moves among the props of a map and is drawn with halos and lights of its own: the buses of the first night, people on foot.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { runNow } from '../src/core/tasks.ts';
import { createWorld } from '../src/sim/world.ts';
import { heightAt } from '../src/sim/terrain.ts';
import { crowdOf, plainFigure, showCrowd } from '../src/render/props/figure.ts';
import { createPropShading } from '../src/render/props/shader.ts';
import { createSlots } from '../src/render/props/slots.ts';
import { buildDynamic } from '../src/render/props/structures.ts';
import { buildTemplates } from '../src/render/props/templates.ts';

const HEIGHT = 1080, FOV = 80;

/** Materials kept by name, as render/materials.ts does. */
function keeper() {
  const kept = new Map();
  return (name, make) => kept.get(name) ?? kept.set(name, make()).get(name);
}

function makeCtx(map) {
  return { THREE, camera: new THREE.PerspectiveCamera(FOV, 16 / 9, 2, 16000), renderer: { domElement: { height: HEIGHT } }, quality: { name: 'high' }, heightAt: (x, y) => heightAt(map, x, y),
    materials: { keep: keeper(), textures: { softDot: new THREE.Texture() }, lampCone: new THREE.MeshBasicMaterial(), beam: new THREE.MeshBasicMaterial() } };
}

test('each bus on the road has a light of its own before it, and halos keep their size in the world at any resolution', () => {
  const { map, evacuation, player } = createWorld(1, { seed: 3 }), ctx = makeCtx(map), group = new THREE.Group(), shading = createPropShading(THREE, 64, {});
  runNow(buildTemplates(THREE));
  const world = { map, player, evacuation, time: 60, trains: [], structures: [], trucks: [] };
  const dynamic = runNow(buildDynamic(ctx, world, group, shading, createSlots(shading)));
  evacuation.buses.forEach((bus, i) => { bus.state = i < 2 ? 'drive' : 'stand'; });
  dynamic.update(world, 1 / 60, 1);
  const [a, b] = dynamic.lights;
  assert.equal(dynamic.lights.length, 2);
  assert.ok(a !== b && Math.hypot(a.x - b.x, a.z - b.z) > 60);
  const halos = [];
  group.traverse((o) => { if (o.isPoints) halos.push(o.material.uniforms.scale.value); });
  assert.ok(halos.length > 0);
  for (const scale of halos) assert.ok(Math.abs(scale - HEIGHT / (2 * Math.tan((FOV * Math.PI) / 360))) < 1e-6);
});

test('of a crowd nobody shows until somebody is written into it', () => {
  const parent = new THREE.Group(), crowd = crowdOf({ THREE, materials: { keep: keeper() } }, parent, plainFigure(THREE), 40);
  assert.deepEqual([parent.children.length, crowd.mesh.visible, crowd.mesh.count], [1, false, 0]);
  crowd.n = 3;
  showCrowd(crowd);
  assert.deepEqual([crowd.mesh.visible, crowd.mesh.count], [true, 3]);
});
