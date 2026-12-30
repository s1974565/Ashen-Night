import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { PROPS, RENDER } from '../src/config/index.js';
import { runNow } from '../src/core/tasks.js';
import { finalizeMap, damageObstacle, heightAt } from '../src/sim/terrain.js';
import { resolveLook } from '../src/render/look.js';
import { buildProps } from '../src/render/props/index.js';
import { TEXELS } from '../src/render/props/patterns.js';
import { createSlots } from '../src/render/props/slots.js';
import { scarsOf, shed } from '../src/render/props/wallscars.js';
import { createWorld } from '../src/sim/world.js';
import { makeSampleMap } from './fixtures/sample-map.js';
import { holdMaterials } from '../src/render/warmup.js';

const SLICE_MS = 25; // generous: the target is 2 ms on a fast desktop, but the test machine is shared
const DT = 1 / 60;

/** A mission world with everything the props follow: structures, a convoy that has not started, no wreck yet. */
function makeWorld() {
  const map = finalizeMap(makeSampleMap());
  const structure = (kind, x) => ({ kind, name: '', x, y: 1900, radius: 70, hp: 100, maxHp: 100, flash: 0 });
  return { map, mods: {}, mission: {}, structures: [structure('clinic', 1500), structure('generator', 1700)], convoy: { total: 2 }, trucks: [], trains: [], wreck: null };
}

function makeCtx(map, textures = null) {
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 2, 16000);
  camera.position.set(1500, 60, 1500);
  camera.updateMatrixWorld();
  return { THREE, camera, scene: new THREE.Scene(), renderer: { domElement: { height: 720 } }, textures, quality: { name: 'high', lights: 6 },
    materials: { textures: { softDot: new THREE.Texture() }, lampCone: new THREE.MeshBasicMaterial(), beam: new THREE.MeshBasicMaterial() },
    heightAt: (x, y) => heightAt(map, x, y) };
}

/** A fresh world with its props: { world, ctx, props }. */
function setup(textures) {
  const world = makeWorld(), ctx = makeCtx(world.map, textures);
  return { world, ctx, props: runNow(buildProps(ctx, world)) };
}

const digest = (a) => createHash('md5').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex');

/** One line per mesh: name, attributes, index and instance placement. */
function signature(group) {
  const out = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    const arrays = [...Object.values(o.geometry.attributes), o.geometry.index, o.instanceMatrix, o.instanceColor].filter(Boolean);
    out.push([o.name, o.count, ...arrays.map((a) => digest(a.array))].join(' '));
  });
  return out;
}

/** Everything the GPU has to know: geometries, materials and lights under `group`. */
function gpuObjects(group) {
  const set = new Set();
  group.traverse((o) => { for (const x of [o.geometry, o.material, o.customDepthMaterial, o.isLight && o]) if (x) set.add(x); });
  return set;
}

/** Destroy `n` tall obstacles as the sim does and play `frames` frames. */
function fight({ world, props }, n, frames) {
  const victims = world.map.obstacles.filter((o) => o.hp < Infinity && o.height > 40).slice(0, n);
  for (const o of victims) {
    damageObstacle(world.map, o, 1e9, { source: 'raw', x: o.x - 30, y: o.y - 10 });
    props.handleEvent({ type: 'collapse', id: o.id, kind: o.kind, x: o.x, y: o.y, topple: o.topple });
  }
  for (let i = 0; i < frames; i++) props.update(world, DT, i * DT);
  return victims.length;
}

const rubblePages = (group) => group.children.filter((o) => o.name === 'rubble');
const indices = (pages) => pages.reduce((n, o) => n + o.geometry.drawRange.count, 0);

test('the same map always gives the same props', () => {
  const a = signature(setup().props.group), b = signature(setup().props.group);
  assert.ok(a.length > 20);
  assert.deepEqual(a, b);
});

test('the build is cut into short steps with rising progress', () => {
  const best = [];
  for (let run = 0; run < 3; run++) {
    const world = makeWorld(), steps = buildProps(makeCtx(world.map), world);
    let last = 0;
    for (let i = 0; ; i++) {
      const t0 = performance.now(), { value, done } = steps.next();
      best[i] = Math.min(best[i] ?? Infinity, performance.now() - t0);
      if (done) break;
      if (typeof value !== 'number') continue;
      assert.ok(value >= last && value <= 1, `progress ${last} -> ${value}`);
      last = value;
    }
  }
  const longest = Math.max(...best);
  assert.ok(best.length > 200, `${best.length} steps`);
  assert.ok(longest < SLICE_MS, `longest step ${longest.toFixed(1)} ms`);
});

test('a fight brings no new geometry, material or light', () => {
  const s = setup(), { world, props } = s;
  const before = gpuObjects(props.group), lying = indices(rubblePages(props.group));
  assert.ok(fight(s, 12, 30) >= 8);
  world.trucks.push({ x: 1600, y: 1500, radius: 30, hp: 800, maxHp: 800, state: 'driving', heading: 0.4, v: 60, flash: 0, n: 0 });
  world.wreck = { x: 1400, y: 1700, t: 1 };
  world.structures[0].hp = 0;
  fight(s, 0, 60);
  assert.ok(indices(rubblePages(props.group)) > lying, 'new rubble was modelled');
  const added = [...gpuObjects(props.group)].filter((x) => !before.has(x));
  assert.deepEqual(added.map((x) => x.type), []);
});

test('rubble is ready before it rises and its bounds hold every vertex', () => {
  const s = setup();
  fight(s, 40, PROPS.collapse.rubble.spread + 30);
  const p = new THREE.Vector3();
  for (const { visible, geometry: g } of rubblePages(s.props.group)) {
    assert.equal(visible, g.drawRange.count > 0);
    for (let i = 0; i < g.drawRange.count; i++) {
      p.fromBufferAttribute(g.attributes.position, g.index.getX(i));
      assert.ok(g.boundingSphere.distanceToPoint(p) < 0.01);
    }
  }
});

test('dispose frees the map, its materials too, and spares the shared textures', () => {
  const shared = [new THREE.DataArrayTexture(), new THREE.DataArrayTexture()], freed = new Set();
  const watch = (x) => { x.addEventListener('dispose', () => freed.add(x)); return x; };
  shared.forEach(watch);
  const library = { propArrays: () => ({ albedo: shared[0], surface: shared[1], layers: 2, scale: PROPS.textures.layers.map(() => 0.01) }) };
  const { ctx, props } = setup(library);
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

test('gates share one mesh of gauges, and break without anything new', () => {
  const world = createWorld('defence', { seed: 1 }), gates = world.structures.filter((s) => s.half);
  const ctx = makeCtx(world.map);
  ctx.materials.keep = (name, make) => make();
  const props = runNow(buildProps(ctx, world)), frames = (n) => { for (let i = 0; i < n; i++) props.update(world, DT); };
  const gauges = [];
  props.group.traverse((o) => { if (o.name === 'gateGauges') gauges.push(o); });
  assert.equal(gauges.length, 1);
  const { uState } = gauges[0].material.uniforms, before = gpuObjects(props.group);
  frames(60);
  assert.ok(uState.value[0].y > uState.value[2].y, 'a gate that waits for its line is dimmer');
  gates[0].hp = 0;
  frames(60);
  assert.ok(uState.value[0].z > PROPS.gate.fall.gauge && uState.value[1].z === 0);
  assert.deepEqual([...gpuObjects(props.group)].filter((x) => !before.has(x)), []);
});

test('where ash has settled, banks of it lie against what stands and go with it; no other land has any', () => {
  const { world, props } = setup(), plain = signature(props.group);
  props.dispose();
  const again = makeCtx(world.map);
  again.env = { look: { B: { settled: { amount: 0.5, color: 0x776a5d } } } };
  const ash = runNow(buildProps(again, world)), verts = (g) => { let n = 0; g.traverse((o) => { if (o.isMesh) n += o.geometry.attributes.position.count; }); return n; };
  const bare = runNow(buildProps(makeCtx(world.map), world));
  assert.deepEqual(signature(bare.group), plain);
  assert.ok(verts(ash.group) > verts(bare.group));
  bare.dispose();
  ash.dispose();
});

test('the ash of a place is one switch: it lies as thick as the place says, whatever the weather', () => {
  const look = (place, kind) => resolveLook({ time: 'night', biome: 'badlands', place, weather: { kind, intensity: 0.7 } });
  const { settled } = RENDER.places.ashvalley;
  assert.equal(look('ashvalley', 'ash').snow, settled.amount);
  assert.equal(look('ashvalley', 'clear').snow, settled.amount);
  assert.equal(look(undefined, 'ash').snow, 0);
});

test('a wall shows what has come off it, also in a scene that is made again in the middle of the fight', () => {
  const data = new Float32Array(4 * TEXELS * 40), slots = createSlots({ data, texture: { addUpdateRange() {} }, capacity: 40 });
  const wall = { x: 0, y: 0, scars: [0.6, 0.1, 0], off: [3, 0, 0] }, thirds = scarsOf(slots, wall, 0, 100), gone = () => thirds.map(({ parts }) => parts.filter((s) => slots.gone(s, 10)).length);
  assert.deepEqual(gone(), [3, 0, 0]);
  for (const t of thirds) t.foot = [0, 0, 0];
  shed({ thirds, down: false }, slots, { third: 1, part: 0, aim: 0 }, 5);
  shed({ thirds, down: false }, slots, { third: 0, part: 3, aim: 0 }, 5);
  assert.deepEqual(gone(), [4, 1, 0]);
  assert.ok(thirds.every(({ body }) => !slots.gone(body, 10)));
});
