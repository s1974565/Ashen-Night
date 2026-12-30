// Units: the swarm, their wrecks, allies, sentries, pods, the player's own mech below the cockpit and the first-person
// view model. One instanced draw per body and layer (wrecks share their unit's batch); legs, wings, heads, jaws, sacs, death
// folds, hit flash, stun and char are animated in the shader from per-vertex joints (models/kit.js) and per-instance vec4s.
// buildUnits makes every model, material and batch before the battle; combat only fills instance buffers and moves parts.
import { ENEMIES, VISUALS } from '../config/index.js';
import { dist2 } from '../core/math.js';
import { part } from '../core/tasks.js';
import { inGround } from '../sim/enemies.js';
import { createSight } from './sight.js';
import { poseAlly } from './units/allies.js';
import { createBases } from './units/bases.js';
import { buildBatches } from './units/batches.js';
import { createCorpses, throwOf } from './units/corpses.js';
import { poseEnemy } from './units/enemies.js';
import { createFootfalls } from './units/footfalls.js';
import { createUnitMaterials } from './units/materials.js';
import { createMech } from './units/mech.js';
import { resetPose } from './units/pose.js';
import { createScutes } from './units/scutes.js';
import { createSupport } from './units/support.js';
import { createEscorts } from './units/escorts.js';
import { createCarriers } from './units/carriers.js';
import { createPlatforms } from './units/platforms.js';
import { createTrack } from './units/track.js';
import { buildViewModel } from './units/viewmodel.js';

export { eachPod } from './units/support.js';

const CORPSE = VISUALS.corpses;

/** Unit budgets (VISUALS.quality) for ctx.quality: a name, or the renderer's {name, shadows, ...} object. */
export function qualityOf(ctx) {
  const q = ctx.quality;
  const base = VISUALS.quality[typeof q === 'string' ? q : q?.name] || VISUALS.quality.medium;
  return typeof q === 'object' && q && 'shadows' in q ? { ...base, shadows: q.shadows } : base;
}

/** Rims brighten in rain, fog and snow so silhouettes keep reading at night. Returns sync(weather kind). */
function createWeatherRim(sets) {
  const rims = sets.map((set) => ({ now: set.shared.uRim.value, base: set.shared.uRim.value.clone() }));
  let current = null;
  return (kind) => {
    if (kind === current) return;
    current = kind;
    const k = VISUALS.material.weatherRim[kind] ?? 1;
    for (const { now, base } of rims) now.copy(base).multiplyScalar(k);
  };
}

/**
 * Step generator (core/tasks.js) for the unit renderer: every model, material and batch any unit can need is in the scene
 * when it returns. ctx = {scene, camera, heightAt(x, y), quality, textures?}.
 */
export function* buildUnits(ctx) {
  const { scene, camera, heightAt, env: { seat } } = ctx;
  const Q = qualityOf(ctx);
  const mats = createUnitMaterials(ctx, Q);
  const batches = yield* part(buildBatches(scene, mats, Q), 0, 0.9);
  const view = yield* buildViewModel(camera, scene, mats.view, Q.tess, seat);
  const syncRim = createWeatherRim([mats.enemy, mats.giant, mats.ally, mats.gun]);
  const enemyTrack = createTrack(), allyTrack = createTrack();
  const mech = createMech(batches, camera, heightAt, seat);
  const footfalls = createFootfalls(), corpses = createCorpses(Q.corpses, Q.corpseLife, footfalls.fell, footfalls.crumbles);
  const sight = createSight();
  const bases = createBases(batches.baseParts, corpses, heightAt, sight);
  const scutes = createScutes(batches.scute, corpses, heightAt, sight);
  const support = createSupport(batches, heightAt), escorts = createEscorts(batches.wing), carriers = createCarriers(batches), platforms = createPlatforms(batches, seat, heightAt);
  const site = { map: null, heightAt, up: 0 };
  let battle = null; // the world as it was drawn last

  /** The batch of a [far, near] pair for a unit at (x, y): the smooth model near the camera, the cheap one beyond `near`. */
  const lod = (pair, x, y, near = Q.lodNear) => pair[dist2(x, y, camera.position.x, camera.position.z) < near ** 2 ? 1 : 0];

  /** The pair of the body a machine of the swarm has: its id picks one, so a crowd is mixed and each keeps its own. */
  const bodyOf = (e) => { const bodies = batches.enemies[e.type]; return bodies[e.id % bodies.length]; };
  const allyPair = (a) => batches.allies[a.type];

  /** Is the player's eye in this machine of the swarm? */
  const inFace = (type, { x, y, z }) => !!ENEMIES[type] && sight.inFace(x, y, z, ENEMIES[type].radius, ENEMIES[type].height);

  function syncUnits(units, track, pairOf, pose, dt, time) {
    for (const u of units) {
      if (u.dead) continue;
      const t = track.get(u.id, u.state);
      t.key = u.type;
      t.batch = lod(pairOf(u), u.x, u.y, VISUALS.enemies[u.type]?.near);
      pose(resetPose(t.pose), u, t, site, dt, time);
      if (sight.seesBody(t.pose, t.pose.sy * t.batch.height) && !inFace(u.type, t.pose)) t.batch.push(t.pose);
      if (VISUALS.giants[u.type]) footfalls.watch(u, t);
    }
  }

  /** Leaves a wreck where a tracked unit was last drawn, or where the knock (kx, ky) throws it. look: VISUALS corpse entry. */
  function leaveWreck(t, look, kx = 0, ky = 0) {
    const { x, z } = t.pose, thrown = throwOf(kx, ky), landing = heightAt(x + thrown.dx, z + thrown.dz);
    corpses.add({ key: t.key, batch: t.batch, pose: t.pose, mh: t.batch.height, ground: heightAt(x, z), thrown, landing, ...look });
  }

  // an event without the id of a unit drawn last frame: the wreck takes the nearest one
  function onKill(ev) {
    const r = ev.radius || ENEMIES[ev.enemy].radius;
    const t = enemyTrack.peek(ev.id) || enemyTrack.nearest(ev.x, ev.y, (r * CORPSE.match.radiusMul + CORPSE.match.pad) ** 2, ev.enemy);
    if (t) leaveWreck(t, { ...VISUALS.enemies[ev.enemy].corpse, id: ev.id, stays: ev.stays }, ev.kx, ev.ky);
  }

  function onAllyDown(ev) {
    const t = allyTrack.peek(ev.id) || allyTrack.nearest(ev.x, ev.y, CORPSE.match.ally ** 2); // the queue overwrites `type`
    if (t) leaveWreck(t, { lifeScale: CORPSE.allyLife, ...VISUALS.allies[t.key].wreck });
  }

  return {
    /** What this frame's poses did to the ground (units/footfalls.js), for the camera and the effects. */
    felt: footfalls.events,
    muzzleAt: view.muzzleAt,
    /** Rebuilds every instance buffer from the world. */
    sync(world, dt, time, viewState) {
      site.map = world.map || null;
      battle = world;
      mats.time.value = time % 1000;
      syncRim(site.map?.weather?.kind || 'clear');
      for (const b of batches.all) b.begin();
      sight.aim(camera);
      footfalls.begin();
      syncUnits(world.enemies, enemyTrack, bodyOf, poseEnemy, dt, time);
      syncUnits(inGround(world), enemyTrack, bodyOf, poseEnemy, dt, time);
      syncUnits(world.allies, allyTrack, allyPair, poseAlly, dt, time);
      for (const c of world.carriers) if (c.ramp > 0) syncUnits(c.riders.map((r) => r.a), allyTrack, allyPair, poseAlly, dt, time);
      for (const pos of world.positions ?? []) syncUnits(pos.crew.filter((c) => !c.awake), allyTrack, allyPair, poseAlly, dt, time);
      mech.sync(world, dt, viewState?.yaw ?? world.player.aim ?? 0);
      bases.sync(world.bases, dt, time);
      scutes.sync(world, dt);
      corpses.sync(dt, time, !!world.dawn, sight.sees, inFace);
      support.syncSentries(world, dt, time);
      support.syncPods(world, dt, time);
      escorts.sync(world, time, dt);
      carriers.sync(world);
      platforms.sync(world);
      for (const b of batches.all) b.end();
      enemyTrack.tick(); allyTrack.tick();
      view.sync(world, dt, viewState, ctx.env.apart);
    },
    handleEvent(ev) {
      if (ev.type === 'kill') onKill(ev);
      else if (ev.type === 'wreckGoes') corpses.go(ev.id, ev.t);
      else if (ev.type === 'allyDown') onAllyDown(ev);
      else if (ev.type === 'pod') support.podLanded(ev);
      else if (battle) support.mountEvent(battle, ev);
      view.handleEvent(ev);
    },
    dispose() {
      for (const b of batches.all) b.dispose();
      view.dispose();
      for (const set of [mats.enemy, mats.giant, mats.ally, mats.gun, mats.view, mats.own]) { set.body.dispose(); set.glow.dispose(); set.depth?.dispose(); }
      mats.shadow.body.dispose();
    },
  };
}
