// Props for one mission: every obstacle kind and style, decor, bridges, caches and rubble, built once into chunked
// merged meshes (one shared material, per-object slots for damage and collapse) plus culled InstancedMeshes for
// repeated small things; dynamic structures, convoy trucks and the mech wreck; light pool, halos, smoke and fire.
// Everything that can show up later in a fight (rubble, trucks, wreck, puffs, lights) is made here too, hidden or empty.
import { PROPS } from '../../config/index.js';
import { part } from '../../core/tasks.js';
import { createPropShading } from './shader.js';
import { createTextureArrays } from './texarray.js';
import { buildTemplates } from './templates.js';
import { createBuilder, meshesFrom } from './builder.js';
import { createInstances } from './instances.js';
import { applyEnvironment, syncEnvironment } from './environment.js';
import { buildCaches, buildDecor, buildObstacles, slotsNeeded, standing } from './place.js';
import { createSlots } from './slots.js';
import { buildDestruction } from './destruction.js';
import { createHalos, createPuffs, createLightPool, burstSparks } from './lights.js';
import { buildDynamic } from './structures.js';
import { gateSlots } from './gates.js';
import { buildBridges, bridgeDecks } from './bridge.js';
import { MODE } from './patterns.js';

const P = PROPS;

/** Step generator: every static and dynamic prop for one mission -> { group, update(world, dt, time), handleEvent(ev), stats(), dispose() }. */
export function* buildProps(ctx, world) {
  const { THREE } = ctx;
  const map = world.map;
  const group = new THREE.Group();
  group.name = 'props';
  const Q = P.quality[ctx.quality?.name] ?? P.quality.high;
  const tex = createTextureArrays(ctx);
  // every obstacle may leave a rubble pile, which takes a slot of its own
  const capacity = slotsNeeded(map) + standing(map).length + (map.rubble?.length ?? 0) + (world.structures?.length ?? 0)
    + gateSlots(map, [...world.structures ?? [], ...world.barriers ?? []]) + (world.convoy?.total ?? 0) + P.slots.spare;
  const shading = createPropShading(THREE, capacity, { low: !Q.bump, interior: Q.interior, tex });
  const slots = createSlots(shading);
  const drift = applyEnvironment(shading, map);
  const baseCover = shading.uniforms.uPCover.value.clone();
  const chunkOf = (x, y) => `${Math.floor(x / P.tile)},${Math.floor(y / P.tile)}`;
  const wideOf = (chunk) => chunk.split(',').map((v) => Math.floor(v / P.wideTiles)).join(',');
  yield* buildTemplates(THREE);

  const b = createBuilder(ctx, P.bucketRoom, wideOf);
  const inst = createInstances(ctx, shading, Q.lod);
  const decks = bridgeDecks(ctx, map);
  const site = { ctx, b, inst, slots, map, decks, chunkOf };
  const records = yield* part(buildObstacles(site), 0.1, 0.65);
  yield* part(buildDecor(site), 0.65, 0.75);
  yield* buildBridges(b, ctx, decks, chunkOf);
  const caches = yield* buildCaches(site);
  for (const m of meshesFrom(ctx, shading, yield* b.buildGeometries())) group.add(m);
  yield 0.85;
  yield* inst.buildMeshes(group);
  const spinners = yield* buildSpinners(ctx, shading, b.out.spinners, group);
  yield 0.9;

  const halos = createHalos(ctx, b.out.halos, shading, 'halos');
  const blinkHalos = createHalos(ctx, b.out.blinks, shading, 'blinkHalos');
  group.add(halos, blinkHalos);
  yield;
  const smoke = createPuffs(ctx, P.smoke, false, drift);
  const fire = createPuffs(ctx, P.fire, true, drift);
  const sparks = createPuffs(ctx, P.spark, true, drift);
  group.add(smoke.points, fire.points, sparks.points);
  yield;
  const sparkSources = b.out.sparks.map((v) => ({ ...v, spread: 2, next: Math.random() * P.spark.every }));
  let time = 0;
  const alive = (c) => !c.pid || !slots.gone(c.pid, time);
  const lights = createLightPool(ctx, ctx.quality?.lights ?? 4, alive);
  group.add(lights.group);
  const destruction = yield* buildDestruction(ctx, map, shading, slots, records, group, chunkOf);
  const dynamic = yield* buildDynamic(ctx, world, group, shading, slots);
  const dynLights = [];

  /** Give each emitter's share of this frame to the smoke and fire pools; static ones only near the camera and while they stand. */
  function feed(list, dt, staticOnly = false) {
    for (const e of list) {
      if (staticOnly && (!smoke.near(e.x, e.z, P.damage.range) || (e.pid && slots.gone(e.pid, time)))) continue;
      e.smokeAcc = (e.smokeAcc || 0) + e.smoke * P.smoke.rate * dt;
      e.fireAcc = (e.fireAcc || 0) + (e.fire || 0) * P.fire.rate * dt;
      for (; e.smokeAcc >= 1; e.smokeAcc--) smoke.emit(e.x, e.y + e.h, e.z, e.spread);
      for (; e.fireAcc >= 1; e.fireAcc--) fire.emit(e.x, e.y + e.h * 0.6, e.z, e.spread * 0.7);
      if (e.smoke && e.next === undefined && !staticOnly) e.next = Math.random() * P.spark.every;
    }
  }
  return {
    group,
    /** Animate shading time, destruction, culling, blinkers, structures, trucks, wreck, plumes and the light pool. */
    update(w, dt) {
      time += dt;
      const cam = ctx.camera.position;
      shading.uniforms.uPTime.value = time;
      if (ctx.env) syncEnvironment(shading, ctx.env, drift, baseCover);
      destruction.update(time, dt, cam);
      inst.update(ctx.camera, dt);
      const on = (time % P.blink.period) / P.blink.period < P.blink.on;
      blinkHalos.material.uniforms.gain.value = on ? 1 : 0;
      halos.material.setScale();
      blinkHalos.material.setScale();
      for (const s of spinners) s.mesh.rotation.x += s.speed * dt;
      for (const c of caches) if (!c.gone && c.c.taken) { c.gone = true; slots.collapse(c.slot, MODE.crumble, time, 0, P.cache.sink, 0); }
      const emitters = dynamic.update(w, dt, time);
      feed(destruction.emitters, dt);
      feed(emitters, dt);
      feed(b.out.smokes, dt, true);
      burstSparks(sparkSources, dt, sparks);
      burstSparks(emitters, dt, sparks);
      smoke.update(dt);
      fire.update(dt);
      sparks.update(dt);
      dynLights.length = 0;
      for (const l of destruction.lights) dynLights.push(l);
      for (const l of dynamic.lights) dynLights.push(l);
      lights.update(b.out.lights, dynLights, cam, dt, time);
      slots.flush();
    },
    /** World events: collapse / obstacleHit / campUp drive destruction, barrierTouch a ripple in a gate (renderer3d forwards every event). */
    handleEvent(ev) {
      if (ev.type === 'barrierTouch') dynamic.touch(ev);
      if (ev.type === 'collapse' || ev.type === 'obstacleHit' || ev.type === 'campUp') destruction.handleEvent(ev);
    },
    /** Texture layers, object slots and instance counts. */
    stats: () => ({ texLayers: tex?.layers ?? 0, slots: slots.count, ...inst.stats() }),
    dispose() {
      group.traverse((o) => {
        o.geometry?.dispose();
        if (o.isInstancedMesh) o.dispose();
        if (o.isPoints) o.material.dispose();
      });
      shading.dispose();
    },
  };
}

/** Rotors: each spinner becomes its own small mesh turning about its local X axis. */
function* buildSpinners(ctx, shading, list, group) {
  const spinners = [];
  for (const sp of list) {
    const rb = createBuilder(ctx);
    rb.begin(0, 0, 0, 0, { pid: sp.pid, chunk: 'spin', cast: true });
    sp.fn(rb);
    const holder = new ctx.THREE.Group(), mesh = new ctx.THREE.Group();
    holder.position.set(sp.x, sp.y, sp.z);
    holder.rotation.y = sp.yaw;
    for (const m of meshesFrom(ctx, shading, yield* rb.buildGeometries())) { m.matrixAutoUpdate = true; mesh.add(m); }
    holder.add(mesh);
    group.add(holder);
    spinners.push({ mesh, speed: sp.speed });
  }
  return spinners;
}
