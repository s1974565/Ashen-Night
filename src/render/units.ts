// Units: the swarm, their wrecks, allies, sentries, pods, the player's own mech below the cockpit and the first-person
// view model. One instanced draw per body and layer (wrecks share their unit's batch); legs, wings, heads, jaws, sacs, death
// folds, hit flash, stun and char are animated in the shader from per-vertex joints (models/kit.ts) and per-instance vec4s.
// buildUnits makes every model, material and batch before the battle; combat only fills instance buffers and moves parts.
import type { DrawnAlly } from './units/allies.ts';
import type { World, Enemy, GameEvent } from '../sim/types.ts';
import type { RenderContext, Position, QualityName, RenderQuality, RenderView, Ev, HeightAt } from './types.ts';
import type { Track, TrackStore } from './units/track.ts';
import type { BatchPair } from './units/batches.ts';
import type { UnitMaterials } from './units/materials.ts';
import type { Wreck } from './units/corpses.ts';
import { ENEMIES, VISUALS } from '../config/index.ts';
import { dist2 } from '../core/math.ts';
import { part } from '../core/tasks.ts';
import { inGround } from '../sim/enemies.ts';
import { createSight } from './sight.ts';
import { poseAlly } from './units/allies.ts';
import { createBases } from './units/bases.ts';
import { buildBatches } from './units/batches.ts';
import { createCorpses, throwOf } from './units/corpses.ts';
import { poseEnemy } from './units/enemies.ts';
import { createFootfalls } from './units/footfalls.ts';
import { createUnitMaterials } from './units/materials.ts';
import { createMech } from './units/mech.ts';
import { resetPose } from './units/pose.ts';
import { createScutes } from './units/scutes.ts';
import { createSupport } from './units/support.ts';
import { createEscorts } from './units/escorts.ts';
import { createCarriers } from './units/carriers.ts';
import { createPlatforms } from './units/platforms.ts';
import { createTrack } from './units/track.ts';
import { buildViewModel } from './units/viewmodel.ts';

type WreckLook = Omit<Wreck, 'key' | 'batch' | 'pose' | 'mh' | 'ground'>;
type PoseWriter<Unit> = (pose: Track['pose'], unit: Unit, track: Track, map: World['map'], heightAt: HeightAt, dt: number, time: number) => void;

export type UnitQuality = ReturnType<typeof qualityOf>;

export { eachPod } from './units/support.ts';

const CORPSE = VISUALS.corpses;

/** Unit budgets (VISUALS.quality) for ctx.quality: a name, or the renderer's {name, shadows, ...} object. */
export function qualityOf(ctx: { quality: RenderQuality | QualityName }) {
  const quality = ctx.quality;
  const base = VISUALS.quality[typeof quality === 'string' ? quality : quality?.name] || VISUALS.quality.medium;
  return typeof quality === 'object' && quality && 'shadows' in quality ? { ...base, shadows: quality.shadows } : base;
}

/** Rims brighten in rain, fog and snow so silhouettes keep reading at night. Returns sync(weather kind). */
function createWeatherRim(sets: UnitMaterials['ally'][]) {
  const weatherRim: Readonly<Partial<Record<string, number>>> = VISUALS.material.weatherRim;
  const rims = sets.map((set) => ({ now: set.shared.uRim.value, base: set.shared.uRim.value.clone() }));
  let current: string | null = null;
  return (kind: string) => {
    if (kind === current) return;
    current = kind;
    const gain = weatherRim[kind] ?? 1;
    for (const { now, base } of rims) now.copy(base).multiplyScalar(gain);
  };
}

/**
 * Step generator (core/tasks.ts) for the unit renderer: every model, material and batch any unit can need is in the scene
 * when it returns. ctx = {scene, camera, heightAt(x, y), quality, textures?}.
 */
export function* buildUnits(ctx: RenderContext) {
  const { scene, camera, heightAt, env: { seat } } = ctx;
  const quality = qualityOf(ctx);
  const mats = createUnitMaterials(ctx, quality);
  const batches = yield* part(buildBatches(scene, mats, quality), 0, 0.9);
  const view = yield* buildViewModel(camera, scene, mats.view, quality.tess, seat);
  const syncRim = createWeatherRim([mats.enemy, mats.giant, mats.ally, mats.gun]);
  const enemyTrack = createTrack(), allyTrack = createTrack();
  const mech = createMech(batches, camera, heightAt, seat);
  const footfalls = createFootfalls(), corpses = createCorpses(quality.corpses, quality.corpseLife, footfalls.fell, footfalls.crumbles);
  const sight = createSight();
  const bases = createBases(batches.baseParts, corpses, heightAt, sight);
  const scutes = createScutes(batches.scute, corpses, heightAt, sight);
  const support = createSupport(batches, heightAt), escorts = createEscorts(batches.wing), carriers = createCarriers(batches), platforms = createPlatforms(batches, seat, heightAt);
  let battle: World | null = null; // the world as it was drawn last

  /** The batch of a [far, near] pair for a unit at (x, y): the smooth model near the camera, the cheap one beyond `near`. */
  const lod = (pair: BatchPair, posX: number, posY: number, near = quality.lodNear) => pair[dist2(posX, posY, camera.position.x, camera.position.z) < near ** 2 ? 1 : 0];

  /** The pair of the body a machine of the swarm has: its id picks one, so a crowd is mixed and each keeps its own. */
  const bodyOf = (enemy: Enemy) => { const bodies = batches.enemies[enemy.type]; return bodies[enemy.id % bodies.length]; };
  const allyPair = (ally: DrawnAlly) => batches.allies[ally.type];

  /** Is the player's eye in this machine of the swarm? */
  const inFace = (type: string, { x: posX, y: posY, z: posZ }: Position) => !!ENEMIES[type] && sight.inFace(posX, posY, posZ, ENEMIES[type].radius, ENEMIES[type].height);

  function syncUnit<Unit extends Enemy | DrawnAlly>(
    machine: Unit, track: TrackStore, pairOf: (unit: Unit) => BatchPair, pose: PoseWriter<Unit>,
    map: World['map'], dt: number, time: number
  ) {
    if (machine.dead) return;
    const batch = lod(pairOf(machine), machine.x, machine.y, VISUALS.enemies[machine.type]?.near);
    const motion = track.get(machine.id, machine.state, machine.type, batch);
    pose(resetPose(motion.pose), machine, motion, map, heightAt, dt, time);
    if (sight.seesBody(motion.pose, motion.pose.sy * motion.batch.height) && !inFace(machine.type, motion.pose)) motion.batch.push(motion.pose);
    if (VISUALS.giants[machine.type]) footfalls.watch(machine, motion);
  }

  /** Leaves a wreck where a tracked unit was last drawn, or where the knock (kx, ky) throws it. look: VISUALS corpse entry. */
  function leaveWreck(track: Track, look: WreckLook, kx = 0, ky = 0) {
    const { x: posX, z: posZ } = track.pose, thrown = throwOf(kx, ky), landing = heightAt(posX + thrown.dx, posZ + thrown.dz);
    corpses.add({ key: track.key, batch: track.batch, pose: track.pose, mh: track.batch.height, ground: heightAt(posX, posZ), thrown, landing, ...look });
  }

  // an event without the id of a unit drawn last frame: the wreck takes the nearest one
  function onKill(ev: Ev<'kill'>) {
    const radius = ev.radius || ENEMIES[ev.enemy].radius;
    const track = enemyTrack.peek(ev.id) || enemyTrack.nearest(ev.x, ev.y, (radius * CORPSE.match.radiusMul + CORPSE.match.pad) ** 2, ev.enemy);
    if (track) leaveWreck(track, { ...VISUALS.enemies[ev.enemy].corpse, id: ev.id, stays: ev.stays }, ev.kx, ev.ky);
  }

  function onAllyDown(ev: Ev<'allyDown'>) {
    const track = allyTrack.peek(ev.id) || allyTrack.nearest(ev.x, ev.y, CORPSE.match.ally ** 2); // the queue overwrites `type`
    if (track) leaveWreck(track, { lifeScale: CORPSE.allyLife, ...VISUALS.allies[track.key].wreck });
  }

  return {
    /** What this frame's poses did to the ground (units/footfalls.ts), for the camera and the effects. */
    felt: footfalls.events,
    muzzleAt: view.muzzleAt,
    /** Rebuilds every instance buffer from the world. */
    sync(world: World, dt: number, time: number, viewState: RenderView) {
      battle = world;
      mats.time.value = time % 1000;
      syncRim(world.map?.weather?.kind || 'clear');
      for (const batch of batches.all) batch.begin();
      sight.aim(camera);
      footfalls.begin();
      for (const enemy of world.enemies) syncUnit(enemy, enemyTrack, bodyOf, poseEnemy, world.map, dt, time);
      for (const enemy of inGround(world)) syncUnit(enemy, enemyTrack, bodyOf, poseEnemy, world.map, dt, time);
      for (const ally of world.allies) syncUnit(ally, allyTrack, allyPair, poseAlly, world.map, dt, time);
      if (world.convoy?.exit) {
        for (const ally of world.convoy.exit.through) syncUnit(ally, allyTrack, allyPair, poseAlly, world.map, dt, time);
      }
      for (const carrier of world.carriers) {
        if (!carrier.riders || (carrier.ramp ?? 0) <= 0) continue;
        for (const rider of carrier.riders) syncUnit(rider.a, allyTrack, allyPair, poseAlly, world.map, dt, time);
      }
      for (const position of world.positions ?? []) {
        for (const member of position.crew) if (!member.awake) syncUnit(member, allyTrack, allyPair, poseAlly, world.map, dt, time);
      }
      for (const side of world.sides) if (side.crew) {
        for (const member of side.crew) if (!member.awake) syncUnit(member, allyTrack, allyPair, poseAlly, world.map, dt, time);
      }
      mech.sync(world, dt, viewState?.yaw ?? world.player.aim ?? 0);
      bases.sync(world.bases, dt, time);
      scutes.sync(world, dt);
      corpses.sync(dt, time, !!world.dawn, sight.sees, inFace);
      support.syncSentries(world, dt, time);
      support.syncPods(world, dt, time);
      escorts.sync(world, time, dt);
      carriers.sync(world);
      platforms.sync(world);
      for (const batch of batches.all) batch.end();
      enemyTrack.tick(); allyTrack.tick();
      view.sync(world, dt, viewState, ctx.env.apart);
    },
    handleEvent(ev: GameEvent) {
      if (ev.type === 'kill') onKill(ev);
      else if (ev.type === 'wreckGoes') corpses.go(ev.id, ev.t);
      else if (ev.type === 'allyDown') onAllyDown(ev);
      else if (ev.type === 'pod') support.podLanded(ev);
      else if (battle) support.mountEvent(battle, ev);
      view.handleEvent(ev);
    },
    dispose() {
      for (const batch of batches.all) batch.dispose();
      view.dispose();
      for (const set of [mats.enemy, mats.giant, mats.ally, mats.gun, mats.view, mats.own]) { set.body.dispose(); set.glow.dispose(); set.depth?.dispose(); }
      mats.shadow?.body.dispose();
    },
  };
}
