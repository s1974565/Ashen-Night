import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { World, GameEvent } from '../../sim/types.ts';
import type { LightCandidate, Emitter, Spinner } from './lights.ts';
import type { Shading } from './shader.ts';
// Props for one mission: every obstacle kind and style, decor, bridges, caches and rubble, built once into chunked
// merged meshes (one shared material, per-object slots for damage and collapse) plus culled InstancedMeshes for
// repeated small things; dynamic structures, the convoy's carriers and the mech wreck; light pool, halos, smoke and fire.
// Everything that can show up later in a fight (rubble, trucks, wreck, puffs, lights) is made here too, hidden or empty.
import { blackout } from '../../core/world/capital.ts';
import { PROPS } from '../../config/index.ts';
import { part } from '../../core/tasks.ts';
import { createPropShading } from './shader.ts';
import { buildTemplates } from './templates.ts';
import { createBuilder, meshesFrom } from './builder.ts';
import { createInstances } from './instances.ts';
import { applyEnvironment, syncEnvironment } from './environment.ts';
import { buildCaches, buildDecor, buildObstacles, slotsNeeded, standing } from './place.ts';
import { createSlots } from './slots.ts';
import { buildDrifts } from './drifts.ts';
import { buildDestruction } from './destruction.ts';
import { createCones, createHalos, createPuffs, createLightPool, burstSparks } from './lights.ts';
import { buildDynamic } from './structures.ts';
import { carrierSlots } from './convoy.ts';
import { damLight } from './damlight.ts';
import { gateSlots } from './gates.ts';
import { sealSlots } from './mouthseal.ts';
import { buildBridges, bridgeDecks } from './bridge.ts';
import { MODE } from './patterns.ts';

const props = PROPS;

/** Step generator: every static and dynamic prop for one mission -> { group, update(world, dt, time), handleEvent(ev), stats(), dispose() }. */
export function* buildProps(ctx: RenderContext, world: World) {
  const { THREE } = ctx;
  const map = world.map;
  const group = new THREE.Group();
  group.name = 'props';
  const quality = props.quality[ctx.quality?.name] ?? props.quality.high;
  const tex = ctx.textures?.propArrays?.() ?? null, place = ctx.env?.look?.B;
  // every obstacle may leave a rubble pile, which takes a slot of its own
  const capacity = slotsNeeded(map) + standing(map).length + (map.rubble?.length ?? 0) + (world.structures?.length ?? 0)
    + gateSlots(map, [...world.structures ?? [], ...world.barriers ?? []]) + sealSlots(world) + carrierSlots(world) + props.slots.spare;
  const shading = createPropShading(
    THREE, capacity,
    { low: !quality.bump, interior: quality.interior, tex, ...(place?.overgrown && map.growth && { grown: place.overgrown, growth: map.growth }) }
  );
  const slots = createSlots(shading);
  const drift = applyEnvironment(shading, map, place?.settled);
  if (place?.dark) shading.uniforms.uPLit.value = 0; // nobody is at home
  const baseCover = shading.uniforms.uPCover.value.clone();
  const chunkOf = (posX: number, posY: number) => `${Math.floor(posX / props.tile)},${Math.floor(posY / props.tile)}`;
  const wideOf = (chunk: string) => chunk.split(',').map((across) => Math.floor(Number(across) / props.wideTiles)).join(',');
  yield* buildTemplates(THREE);

  const builder = createBuilder(ctx, props.bucketRoom, wideOf);
  const inst = createInstances(ctx, shading, quality.lod);
  const decks = bridgeDecks(ctx, map);
  const site = { ctx, b: builder, inst, slots, map, decks, chunkOf };
  const records = yield* part(buildObstacles(site), 0.1, 0.65);
  yield* part(buildDecor(site), 0.65, 0.75);
  if (place?.settled) buildDrifts(site, records, place.settled);
  yield* buildBridges(builder, ctx, decks, chunkOf);
  const caches = yield* buildCaches(site);
  const merged = meshesFrom(ctx, shading, yield* builder.buildGeometries());
  const cones = createCones(builder.out.cones, merged);
  for (const mesh of merged) group.add(mesh);
  yield 0.85;
  yield* inst.buildMeshes(group);
  const spinners = yield* buildSpinners(ctx, shading, builder.out.spinners, group);
  yield 0.9;

  const halos = createHalos(ctx, builder.out.halos, shading, 'halos');
  const blinkHalos = createHalos(ctx, builder.out.blinks, shading, 'blinkHalos');
  group.add(halos, blinkHalos);
  yield;
  const smoke = createPuffs(ctx, props.smoke, false, drift);
  const steam = builder.out.steams.length ? createPuffs(ctx, props.steam, false, drift) : null;
  const fire = createPuffs(ctx, props.fire, true, drift);
  const sparks = createPuffs(ctx, props.spark, true, drift);
  group.add(smoke.points, fire.points, sparks.points);
  if (steam) group.add(steam.points);
  yield;
  const sparkSources = builder.out.sparks.map((source) => ({ ...source, spread: 2, next: Math.random() * props.spark.every }));
  let time = 0;
  const alive = (source: { pid?: number }) => !source.pid || !slots.gone(source.pid, time);
  const lights = createLightPool(ctx, ctx.quality?.lights ?? 4, alive);
  group.add(lights.group);
  const destruction = yield* buildDestruction(ctx, map, shading, slots, records, group, chunkOf);
  const dynamic = yield* buildDynamic(ctx, world, group, shading, slots);
  const falls = damLight(ctx, map);
  if (falls) group.add(falls.mesh);
  const dynLights: LightCandidate[] = [];

  /** Give each emitter's share of this frame to the smoke and fire pools; static ones only near the camera and while they stand. */
  function feed(list: Emitter[], dt: number, staticOnly = false) {
    for (const emitter of list) {
      if (staticOnly && (!smoke.near(emitter.x, emitter.z, props.damage.range) || (emitter.pid && slots.gone(emitter.pid, time)))) continue;
      emitter.smokeAcc = (emitter.smokeAcc || 0) + emitter.smoke * props.smoke.rate * dt;
      emitter.fireAcc = (emitter.fireAcc || 0) + (emitter.fire || 0) * props.fire.rate * dt;
      for (; emitter.smokeAcc >= 1; emitter.smokeAcc--) smoke.emit(emitter.x, emitter.y + emitter.h, emitter.z, emitter.spread);
      for (; emitter.fireAcc >= 1; emitter.fireAcc--) fire.emit(emitter.x, emitter.y + emitter.h * 0.6, emitter.z, emitter.spread * 0.7);
      if (emitter.smoke && emitter.next === undefined && !staticOnly) emitter.next = Math.random() * props.spark.every;
    }
  }
  /** The cooling towers steam until the station is lost: then no more comes, and what hangs there drifts off. */
  function steamOff(pool: ReturnType<typeof createPuffs>, inputWorld: World, dt: number) {
    for (const emitter of blackout(inputWorld) ? [] : builder.out.steams) {
      emitter.acc = (emitter.acc ?? Math.random()) + emitter.rate * props.steam.rate * dt;
      for (; emitter.acc >= 1; emitter.acc--) pool.emit(emitter.x, emitter.y, emitter.z, emitter.spread);
    }
    pool.update(dt);
  }
  let steaming = false;
  return {
    group,
    /** Animate shading time, destruction, culling, blinkers, structures, carriers, wreck, plumes and the light pool. */
    update(inputWorld: World, dt: number) {
      time += dt;
      const cam = ctx.camera.position;
      shading.uniforms.uPTime.value = time;
      falls?.update(time, dt);
      if (ctx.env) syncEnvironment(shading, ctx.env, drift, baseCover);
      destruction.update(time, dt, cam);
      inst.update(ctx.camera, dt);
      cones?.(alive);
      const on = (time % props.blink.period) / props.blink.period < props.blink.on;
      blinkHalos.material.uniforms.gain.value = on ? 1 : 0;
      halos.material.setScale();
      blinkHalos.material.setScale();
      for (const spinner of spinners) spinner.mesh.rotation.x += spinner.speed * dt;
      for (const cache of caches) {
        if (cache.gone || !cache.c.taken) continue;
        cache.gone = true;
        slots.collapse(cache.slot, MODE.crumble, time, 0, props.cache.sink, 0);
      }
      const emitters = dynamic.update(inputWorld, dt, time);
      feed(destruction.emitters, dt);
      feed(emitters, dt);
      feed(builder.out.smokes, dt, true);
      burstSparks(sparkSources, dt, sparks);
      burstSparks(emitters, dt, sparks);
      smoke.update(dt);
      if (steam) {
        if (!steaming) {
          // Steam has already been rising when the night begins.
          for (let age = 0; age < props.steam.life; age += 0.5) steamOff(steam, inputWorld, 0.5);
          steaming = true;
        }
        steamOff(steam, inputWorld, dt);
      }
      fire.update(dt);
      sparks.update(dt);
      dynLights.length = 0;
      for (const light of destruction.lights) dynLights.push(light);
      for (const light of dynamic.lights) dynLights.push(light);
      lights.update(builder.out.lights, dynLights, cam, dt, time);
      slots.flush();
    },
    /** World events: collapse / obstacleHit / plateFalls / campUp drive destruction, barrierTouch a ripple in a gate (renderer3d forwards every event). */
    handleEvent(ev: GameEvent) {
      if (ev.type === 'damBreaks') falls?.breaks();
      if (ev.type === 'collapse' || ev.type === 'obstacleHit' || ev.type === 'plateFalls' || ev.type === 'campUp') destruction.handleEvent(ev);
    },
    lamps: builder.out.lights,
    /** Texture layers, object slots and instance counts. */
    stats: () => ({ texLayers: tex?.layers ?? 0, slots: slots.count, ...inst.stats() }),
    dispose() {
      group.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Line) object.geometry.dispose();
        if (object instanceof THREE.InstancedMesh) object.dispose();
        if (object instanceof THREE.Points) {
          if (Array.isArray(object.material)) for (const material of object.material) material.dispose();
          else object.material.dispose();
        }
      });
      shading.dispose();
    },
  };
}

/** Rotors: each spinner becomes its own small mesh turning about its local X axis. */
function* buildSpinners(ctx: RenderContext, shading: Shading, list: Spinner[], group: Three.Group) {
  const spinners = [];
  for (const sp of list) {
    const rb = createBuilder(ctx);
    rb.begin(0, 0, 0, 0, { pid: sp.pid, chunk: 'spin', cast: true });
    sp.fn(rb);
    const holder = new ctx.THREE.Group(), mesh = new ctx.THREE.Group();
    holder.position.set(sp.x, sp.y, sp.z);
    holder.rotation.y = sp.yaw;
    for (const localMesh of meshesFrom(ctx, shading, yield* rb.buildGeometries())) { localMesh.matrixAutoUpdate = true; mesh.add(localMesh); }
    holder.add(mesh);
    group.add(holder);
    spinners.push({ mesh, speed: sp.speed });
  }
  return spinners;
}
