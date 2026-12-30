import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FX, RENDER } from '../src/config/index.ts';
import { createLights } from '../src/render/lights.ts';
import { createLights as createEffectLights } from '../src/render/effects/lightpool.ts';
import { createLightPool } from '../src/render/props/lights.ts';
import { createPost } from '../src/render/post.ts';
import { warmUp } from '../src/render/warmup.ts';
import { createSparks } from '../src/render/effects/particles.ts';

test('low keeps one prop and one keyed effect light, shared with smoke', () => {
  const scene = new THREE.Scene();
  const props = createLightPool({ THREE }, RENDER.quality.low.lights, () => true);
  const effects = createEffectLights(scene, FX.quality.low.lights, new THREE.Vector3());
  const [light] = scene.children;
  assert.equal(props.group.children.length, 1);
  assert.equal(scene.children.length, 1);
  assert.equal(effects.uniforms.uFxLP.value.length, 1);
  const pulse = (x, level, key) => effects.pulse(x, 0, 0, 0xffffff, level, 10, 1, key);
  pulse(1, 1, 'fire');
  pulse(100, 2, 'blast');
  assert.equal(light.position.x, 1);
  pulse(3, 0.5, 'fire');
  effects.update(0.5);
  assert.equal(light.position.x, 3);
  assert.equal(light.intensity, 1.25);
  assert.equal(effects.uniforms.uFxLC.value[0].r, 0.125);
  pulse(2, 2, 'blast');
  assert.equal(light.position.x, 2);
  effects.update(1);
  assert.equal(light.intensity, 0);
  effects.dispose();
  assert.equal(scene.children.length, 0);
});

test('switching off shadows releases the map and keeps the directional light and flood beam', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const lights = createLights(scene, camera);
  const { key } = lights;
  const world = { player: { x: 30, y: 20, z: 2, mode: 'mech' }, map: { pall: true } };
  const flash = { light: 0 };
  lights.applyQuality(RENDER.quality.high);
  lights.update(world, { yaw: 0 }, { heightAt: () => 0 }, flash, null);
  const direction = key.position.clone().sub(key.target.position).normalize();
  let released = false;
  key.shadow.map = { dispose() { released = true; } };
  lights.applyQuality({ ...RENDER.quality.low, shadowSize: 0 });
  lights.update(world, { yaw: 1 }, { heightAt: () => assert.fail('unused shadow ground') }, flash, null);
  assert.ok(released);
  assert.equal(key.shadow.map, null);
  assert.equal(key.castShadow, false);
  assert.ok(key.position.clone().sub(key.target.position).normalize().distanceTo(direction) < 1e-12);
  assert.ok(lights.beam.range > 0);
  lights.applyQuality(RENDER.quality.high);
  assert.equal(key.castShadow, true);
  assert.equal(key.shadow.mapSize.x, RENDER.quality.high.shadowSize);
});

test('only enabled passes resize, and all linked materials are freed', (context) => {
  const resize = context.mock.method(UnrealBloomPass.prototype, 'setSize');
  const renderer = { getPixelRatio: () => 1 };
  for (const name of ['low', 'medium', 'high']) {
    const quality = RENDER.quality[name];
    const post = createPost(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), quality);
    const linked = new Set();
    const gpu = {
      *linkAll(meshes) {
        for (const { material } of meshes) {
          linked.add(material);
          material.addEventListener('dispose', () => linked.delete(material));
        }
      },
    };
    Array.from(post.link(gpu));
    post.setSize(1280, 720, 1);
    assert.equal(resize.mock.callCount() > 0, quality.bloom);
    assert.equal(!!post.sceneTarget.depthTexture, !!quality.ao);
    assert.ok(linked.size >= 3);
    post.dispose();
    assert.equal(linked.size, 0);
    resize.mock.resetCalls();
  }
});

test('an empty spark pool warms up once without shadows and stays hidden until used', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const sparks = createSparks(scene, 4, {});
  const [mesh] = scene.children;
  const renderer = {
    shadowMap: { enabled: false, autoUpdate: true },
    getRenderTarget: () => null,
    setRenderTarget() {},
    render() {
      assert.ok(mesh.visible);
      assert.ok(mesh.layers.test(camera.layers));
      assert.equal(mesh.geometry.instanceCount, 1);
    },
  };
  const gpu = { atOnce: 1, link: () => function* () {}, *linkAll() {}, fence() {} };
  sparks.update(0);
  Array.from(warmUp({ renderer, gpu, scene, camera }));
  assert.equal(mesh.visible, false);
  assert.equal(mesh.geometry.instanceCount, 0);
  sparks.emit(0, 1, 0, 0, 1, 0, 1, 1, 1, 1, 1, 1, 0, 0, 1, 0, 0, 0, 0);
  sparks.update(0.1);
  assert.ok(mesh.visible);
  assert.equal(mesh.geometry.instanceCount, 1);
  sparks.update(10);
  assert.equal(mesh.visible, false);
  sparks.dispose();
  assert.equal(scene.children.length, 0);
});
