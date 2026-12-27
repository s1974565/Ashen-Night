// Units and effects without a GPU: building comes in short slices, and a whole battle creates nothing new to compile.
import { shipLeaves } from '../src/core/opening.js';
import { restingGuns } from '../src/render/effects/gundeck.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ENEMIES, ALLIES, STRIKES, LOADING, VISUALS } from '../src/config/index.js';
import { createWorld, stepWorld, emptyInput } from '../src/sim/world.js';
import { heightAt } from '../src/sim/terrain.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { spawnAlly } from '../src/sim/allies.js';
import { launchStrike } from '../src/sim/calls.js';
import { explode, hurtPlayer, hitObstacle } from '../src/sim/combat.js';
import { buildUnits } from '../src/render/units.js';
import { buildEffects } from '../src/render/effects/index.js';

const DT = 1 / 30, FAR = 1e5;

/** Builds units and effects for a world; `slices` gets the ms of every step. */
function stage(world, quality) {
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-FAR, FAR, FAR, -FAR, -FAR, FAR); // sees everything
  const renderer = { getDrawingBufferSize: (v) => v.set(1280, 720) };
  const ctx = { scene, camera, renderer, env: { ship: { guns: restingGuns(), fire: 0, charge: 0, drawn: { value: { x: 1, y: 1 } }, berth: shipLeaves(0, Infinity, {}) } }, heightAt: (x, y) => heightAt(world.map, x, y), quality: { name: quality, shadows: true } };
  const slices = [], progress = [];
  const run = (steps) => {
    for (;;) {
      const t0 = performance.now(), { value, done } = steps.next();
      slices.push(performance.now() - t0);
      if (done) return value;
      if (typeof value === 'number') progress.push(value);
    }
  };
  const units = run(buildUnits(ctx)), unitProgress = progress.splice(0), effects = run(buildEffects({ ...ctx, muzzleAt: units.muzzleAt }));
  return { scene, camera, units, effects, slices, progress: [unitProgress, progress] };
}

/** One frame: the events and the synced state, as the renderer does it. */
function frame(s, world, time) {
  for (const ev of world.events.drain()) { s.units.handleEvent(ev); s.effects.handleEvent(ev); }
  s.camera.position.set(world.player.x, 40, world.player.y);
  s.units.sync(world, DT, time, { yaw: 0 });
  s.effects.sync(world, DT, time);
}

/** Everything whose appearance or change would make three compile a program or upload a model. */
function gpuInventory(scene) {
  const seen = new Set();
  scene.traverse((o) => {
    seen.add(o.uuid);
    if (o.isLight) seen.add(`light ${o.uuid} ${o.visible}`);
    if (o.isInstancedMesh) seen.add(`instances ${o.uuid} ${o.instanceMatrix.count} ${!!o.instanceColor}`);
    if (o.geometry) seen.add(`geometry ${o.geometry.uuid} ${Object.keys(o.geometry.attributes)}`);
    for (const m of [o.material, o.customDepthMaterial]) if (m) seen.add(`material ${m.uuid} v${m.version} ${JSON.stringify(m.defines)}`);
  });
  return [...seen].sort();
}

test('units and effects build in short slices with rising progress', () => {
  const world = createWorld(1, { seed: 3 });
  let best = null, longest = Infinity;
  for (let i = 0; i < 8 && !(longest < LOADING.budget); i++) { // the best of a few runs: other work on the machine must not fail the test
    const { slices, progress } = stage(world, 'high');
    best = best ? best.map((ms, k) => Math.min(ms, slices[k])) : slices;
    for (const p of progress) assert.ok(p.length > 1 && p.every((v, k) => v <= 1 && v >= (p[k - 1] ?? 0)));
    longest = Math.max(...best);
  }
  assert.ok(longest < LOADING.budget, `longest slice ${longest.toFixed(1)} ms`);
});

for (const quality of ['low', 'high']) {
  test(`a battle with every unit and strike creates nothing new (${quality})`, () => {
    const world = createWorld('skirmish', { seed: 5 });
    const s = stage(world, quality);
    const before = gpuInventory(s.scene);
    const p = world.player, around = (i, r) => [p.x + Math.cos(i * 2.4) * r, p.y + Math.sin(i * 2.4) * r];
    const enemies = Object.keys(ENEMIES), allies = Object.keys(ALLIES), strikes = Object.keys(STRIKES);
    const modes = new Set();
    for (let f = 0; f < 800; f++) {
      if (f % 8 === 0) spawnEnemy(world, enemies[(f / 8) % enemies.length], ...around(f, 150 + (f % 700)));
      if (f % 60 === 0) spawnAlly(world, allies[(f / 60) % allies.length], ...around(f, 60));
      if (f % 40 === 0) launchStrike(world, strikes[(f / 40) % strikes.length], ...around(f, 260));
      if (f % 40 === 0) explode(world, ...around(f, 350), 100, 800, { friendly: true });
      if (f === 100) for (const o of world.map.obstacles.slice(0, 40)) hitObstacle(world, o, 1e6, 'strike', o.x, o.y);
      if (f === 300 || f === 500) { world.reinforce = 1; p.iframes = 0; p.hp = 1; hurtPlayer(world, 1e6); } // lose the mech, then the pilot
      else if (p.hp > 0) p.hp = p.maxHp;
      const input = emptyInput();
      Object.assign(input, { ax: p.x + 100, ay: p.y, fire: f % 40 < 30, alt: f % 200 === 0, mx: Math.cos(f / 60), my: Math.sin(f / 60) });
      stepWorld(world, input, DT);
      frame(s, world, f * DT);
      modes.add(p.mode);
    }
    assert.deepEqual([...modes].sort(), ['dropping', 'mech', 'pilot']);
    assert.deepEqual(gpuInventory(s.scene), before);
  });
}

test('a full batch grows in place: same meshes, no unit lost', () => {
  const world = createWorld(1, { seed: 3 });
  const s = stage(world, 'low');
  world.enemies = [];
  const n = VISUALS.capacity.unit + 50;
  for (let i = 0; i < n; i++) spawnEnemy(world, 'beetle', 200 + (i % 40) * 20, 200 + Math.floor(i / 40) * 20);
  const objects = (scene) => { const all = []; scene.traverse((o) => all.push(o)); return all; };
  const before = objects(s.scene);
  frame(s, world, 0);
  assert.deepEqual(objects(s.scene), before);
  const body = before.find((o) => o.isInstancedMesh && o.count === n);
  for (const i of [0, VISUALS.capacity.unit - 1, n - 1]) assert.ok(body.instanceMatrix.array[i * 16 + 15] === 1, `instance ${i}`);
});

test('the feet of a giant are felt where and when they land, and its wreck once', () => {
  const world = createWorld(1, { seed: 3 });
  const s = stage(world, 'low'), speed = 62, felt = [];
  world.enemies = [];
  const e = Object.assign(spawnEnemy(world, 'massif', 600, 1200), { facing: 0, vx: speed, vy: 0, state: 'move' });
  const { scale, legAmp } = VISUALS.enemies.massif, sweep = legAmp * ENEMIES.massif.radius * scale;
  const start = e.x, seconds = 24;
  const step = (f) => { frame(s, world, f * DT); felt.push(...s.units.felt.map((ev) => ({ ...ev, at: f * DT }))); };
  let f = 0;
  for (; f < seconds / DT; f++) { e.x += speed * DT; step(f); }
  const steps = felt.length / 3, walked = (e.x - start) / (2 * sweep);
  assert.ok(Math.abs(steps - walked) <= 1.5, `${steps} landings of three feet on ${walked.toFixed(1)} strides`);
  for (const ev of felt) assert.ok(ev.type === 'footfall' && Math.abs(ev.y - e.y) < ENEMIES.massif.radius * 1.2);
  felt.length = 0;
  e.dead = true;
  world.enemies = [];
  world.events.emit('kill', { x: e.x, y: e.y, enemy: 'massif', id: e.id, radius: ENEMIES.massif.radius });
  for (const end = f + 12 / DT; f < end; f++) step(f);
  assert.deepEqual(felt.map((ev) => ev.type), ['giantDown']);
  assert.ok(Math.abs(felt[0].at - seconds - VISUALS.enemies.massif.corpse.collapse) < 0.2);
});

test('a base stands while its core lives, then comes down for good, and creates nothing new', () => {
  const world = createWorld(1, { seed: 3 });
  const s = stage(world, 'high');
  const before = gpuInventory(s.scene), drawn = () => { let n = 0; s.scene.traverse((o) => { if (o.isInstancedMesh && o.geometry.attributes.aLeg) n += o.count; }); return n; };
  world.enemies = []; world.allies = []; world.bases = [];
  frame(s, world, 0);
  const without = drawn(), base = { id: 1, name: '', x: 900, y: 900, r: 260, core: null, state: 'active', raidT: 0 };
  world.bases = [base];
  frame(s, world, DT);
  const standing = drawn() - without;
  assert.ok(standing > 20, `${standing} pieces`);
  base.state = 'quiet';
  frame(s, world, 2 * DT);
  assert.equal(drawn() - without, standing);
  base.state = 'done';
  for (let f = 3; f < 60 / DT; f++) frame(s, world, f * DT);
  assert.equal(drawn(), without);
  assert.deepEqual(gpuInventory(s.scene), before);
});
