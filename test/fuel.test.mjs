// What holds fuel: red as long as it can go off, still standing and glowing until it does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FAIRNESS, OBSTACLE_TUNING, PROPS } from '../src/config/index.ts';
import { createRng } from '../src/core/rng.ts';
import { runNow } from '../src/core/tasks.ts';
import { buildProps } from '../src/render/props/index.ts';
import { gasstation } from '../src/render/props/homes.ts';
import { tank, wagon, watertower } from '../src/render/props/industry.ts';
import { MODE, TEXELS } from '../src/render/props/patterns.ts';
import { truck } from '../src/render/props/vehicles.ts';
import { explode, hitObstacle, wreckObstacle } from '../src/sim/combat/explosions.ts';
import { finalizeMap, damageObstacle, heightAt } from '../src/sim/terrain.ts';
import { createWorld } from '../src/sim/world.ts';
import { makeSampleMap } from './fixtures/sample-map.js';

const isRed = (c) => c !== undefined && ((c >> 16) & 255) > 150 && ((c >> 8) & 255) < 90 && (c & 255) < 90;

/** The tints of the pieces a model is made of: {tint, size}, the largest first. */
function paintOf(model, seed = 1) {
  const rng = createRng(seed), out = [];
  const piece = (tint, x, y, z) => out.push({ tint, size: x * y * z });
  const b = {
    U: new Proxy({}, { get: (_, k) => k }), rand: () => rng.next(),
    ctx: {},
    add: (name, T, x, y, z, sx, sy, sz, o = {}) => piece(o.tint, sx, sy, sz),
    box: (name, x, y, z, sx, sy, sz, o = {}) => piece(o.tint, sx, sy, sz),
    cyl: (name, x, y, z, r, h, o = {}) => piece(o.tint, r * 2, h, r * 2),
    beam() {}, light() {}, halo() {}, blink() {}, lamp() {}, sub: (x, y, z, yaw, fn) => fn(),
  };
  model(b);
  return out.sort((p, q) => q.size - p.size);
}

test('what can go off is painted red, and a tank of water is not', () => {
  const k = { W: 50, D: 50, H: 90, rnd: createRng(1) };
  for (let seed = 1; seed < 9; seed++) {
    for (const style of [undefined, 'fuel', 'gas', 'water']) {
      const explodes = (OBSTACLE_TUNING.tank.styles[style] ?? {}).explode !== null;
      assert.equal(isRed(paintOf((b) => tank(b, { ...k, style }), seed).find((p) => p.tint)?.tint), explodes, `tank ${style}`);
    }
    assert.ok(!paintOf((b) => tank(b, { ...k, style: 'water' }), seed).some((p) => isRed(p.tint)));
    assert.ok(!paintOf((b) => watertower(b, { ...k, H: 220 }), seed).some((p) => isRed(p.tint)), 'a water tower');
    assert.ok(isRed(paintOf((b) => wagon(b, { W: 66, D: 14, H: 46, style: 'tanker' }), seed).find((p) => p.tint)?.tint), 'a tank wagon');
    assert.ok(paintOf((b) => gasstation(b, { W: 88, D: 60, H: 50 }), seed).filter((p) => isRed(p.tint)).length > 5, 'a gas station');
  }
});

test('a tank truck is red but for one that was left empty', () => {
  const look = (fuel) => truck.variant({ style: 'tanker', o: { fuel } });
  const red = (v) => paintOf((b) => truck.model(Object.assign(b, { U: b.U }), v)).some((p) => isRed(p.tint) && p.size > 5000);
  assert.ok(red(look(undefined)) && red(look('dregs')));
  assert.ok(!red(look('dry')));
  assert.equal(truck.variant({ style: 'military', o: {} }), 'military');
});

/** The sample map with its props, and the state the shader reads of an obstacle. */
function field() {
  const map = finalizeMap(makeSampleMap());
  const world = { map, mods: {}, mission: {}, structures: [], convoy: { total: 0 }, trucks: [], trains: [], wreck: null };
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 2, 16000);
  const ctx = { THREE, camera, scene: new THREE.Scene(), renderer: { domElement: { height: 720 } }, textures: null, quality: { name: 'high', lights: 6 },
    materials: { textures: { softDot: new THREE.Texture() }, lampCone: new THREE.MeshBasicMaterial(), beam: new THREE.MeshBasicMaterial() }, heightAt: (x, y) => heightAt(map, x, y) };
  const props = runNow(buildProps(ctx, world)), shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  let lit;
  props.group.traverse((o) => { if (o.material?.name === 'props') lit ??= o.material; });
  lit.onBeforeCompile(shader);
  const D = shader.uniforms.uPState.value.image.data;
  /** {start, mode, wait} of the object that stands at (x, y): the last one there. */
  const stateAt = (x, y) => {
    for (let i = Math.floor(D.length / (TEXELS * 4)) - 1; i > 0; i--) {
      const at = i * TEXELS * 4;
      if (Math.abs(D[at] - x) < 1 && Math.abs(D[at + 2] - y) < 1 && D[at + 5] !== MODE.appear && D[at + 3] > 0) return { start: D[at + 4], mode: D[at + 5], wait: D[at + 11] };
    }
    return null;
  };
  return { map, world, props, stateAt };
}

test('a tank that is about to go off stands and heats until then', () => {
  const { map, world, props, stateAt } = field();
  const o = map.obstacles.find((q) => q.kind === 'tank' && q.explosive);
  assert.ok(o, 'the sample map has a fuel tank');
  props.update(world, 0.5);
  damageObstacle(map, o, 1e9, { source: 'raw', x: o.x - 30, y: o.y });
  assert.ok(o.blast.stands);
  props.handleEvent({ type: 'collapse', id: o.id, kind: o.kind, x: o.x, y: o.y });

  const s = stateAt(o.x, o.y), wait = Math.max(FAIRNESS.minTelegraph, o.blast.delay);
  assert.equal(s.mode, MODE.crumble);
  assert.ok(Math.abs(s.start - (0.5 + wait)) < 0.01 && Math.abs(s.wait - wait) < 0.01, `goes down with its blast, ${s.start}`);
});

test('the world says of a collapse whether it is still to be seen until its blast, and the blast comes when it goes down', () => {
  const world = createWorld(1, { seed: 5 });
  world.events.drain();
  const goes = (find) => {
    const o = world.map.obstacles.find(find);
    damageObstacle(world.map, o, 1e9, { source: 'raw', x: o.x, y: o.y });
    wreckObstacle(world, o, 'player');
    const evs = world.events.drain();
    return { o, collapse: evs.find((e) => e.type === 'collapse'), warn: evs.find((e) => e.type === 'tankWarn') };
  };
  const fuel = goes((o) => o.kind === 'tank' && o.explosive);
  assert.equal(fuel.collapse.stands, true);
  assert.equal(fuel.warn.t, Math.max(FAIRNESS.minTelegraph, fuel.o.blast.delay));
  assert.equal(goes((o) => o.kind === 'house').collapse.stands, false);
});

test('the glow of a tank stays under that of a fire', () => {
  const { hot, dull } = PROPS.collapse.cook;
  assert.ok(hot[0] <= 2 && hot[0] > hot[1] * 4 && hot[1] > hot[2]);
  assert.ok(dull.every((v, i) => v < hot[i]));
});

test('our machines leave alone what would go off, the player and the swarm do not', () => {
  const blastOf = (opts) => {
    const world = createWorld(1, { seed: 5 }), o = world.map.obstacles.find((q) => q.kind === 'tank' && q.explosive);
    explode(world, o.x + 50, o.y, 200, 5000, opts);
    return !!o.dead;
  };
  for (const opts of [{ owner: 'ally' }, { owner: 'sentry', source: 'rocket' }, { owner: 'wing' }, { friendly: true, source: 'fleet' }, { friendly: true, source: 'pod' }, { spareFuel: true, source: 'dropship' }]) {
    assert.equal(blastOf(opts), false, JSON.stringify(opts));
  }
  for (const opts of [{ owner: 'player' }, { own: true, friendly: true, source: 'barrage' }, { owner: 'env', source: 'bomber' }, { owner: 'env', friendly: true, source: 'chain' }]) {
    assert.equal(blastOf(opts), true, JSON.stringify(opts));
  }
  const world = createWorld(1, { seed: 5 }), o = world.map.obstacles.find((q) => q.kind === 'tank' && q.explosive);
  hitObstacle(world, o, 1e6, 'sentry', o.x, o.y);
  assert.ok(!o.dead);
  hitObstacle(world, o, 1e6, 'player', o.x, o.y);
  assert.ok(o.dead);
});

test('on the last night no tank of fuel is left, on the first there are some', () => {
  const tanks = (night, seed) => createWorld(night, { seed }).map.obstacles.filter((o) => o.kind === 'tank' && o.explosive).length;
  for (const seed of [1, 2, 3, 4]) assert.equal(tanks(7, seed), 0);
  assert.ok(tanks(1, 1) > 0);
});
