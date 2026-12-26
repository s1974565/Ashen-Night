// Units: the swarm, their wrecks, allies, sentries, pods, the player's shadow-only mech body and the first-person view
// model. One instanced draw per type and layer (wrecks share their type's batch); legs, wings, heads, jaws, sacs, death
// folds, hit flash, stun and char are animated in the shader from per-vertex joints (models/kit.js) and per-instance vec4s.
// buildUnits makes every model, material and batch before the battle; combat only fills instance buffers and moves parts.
import { ENEMIES, VISUALS } from '../config/index.js';
import { dist2 } from '../core/math.js';
import { part } from '../core/tasks.js';
import { createSight } from './sight.js';
import { poseAlly, poseMechShadow } from './units/allies.js';
import { createBases } from './units/bases.js';
import { buildBatches } from './units/batches.js';
import { createCorpses } from './units/corpses.js';
import { poseEnemy } from './units/enemies.js';
import { createFootfalls } from './units/footfalls.js';
import { createUnitMaterials } from './units/materials.js';
import { resetPose } from './units/pose.js';
import { createSupport } from './units/support.js';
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
  const { scene, camera, heightAt } = ctx;
  const Q = qualityOf(ctx);
  const mats = createUnitMaterials(ctx, Q);
  const batches = yield* part(buildBatches(scene, mats, Q), 0, 0.9);
  const view = yield* buildViewModel(camera, scene, mats.view, Q.tess);
  const syncRim = createWeatherRim([mats.enemy, mats.giant, mats.ally]);
  const enemyTrack = createTrack(), allyTrack = createTrack(), mechTrack = createTrack();
  const footfalls = createFootfalls(), corpses = createCorpses(Q.corpses, Q.corpseLife, footfalls.fell);
  const sight = createSight();
  const bases = createBases(batches.baseParts, corpses, heightAt, sight);
  const support = createSupport(batches, heightAt);
  const site = { map: null, heightAt };

  /** The batch of a [far, near] pair for a unit at (x, y): the smooth model near the camera, the cheap one beyond `near`. */
  const lod = (pair, x, y, near = Q.lodNear) => pair[dist2(x, y, camera.position.x, camera.position.z) < near ** 2 ? 1 : 0];

  function syncUnits(units, track, pairs, pose, dt, time) {
    for (const u of units) {
      if (u.dead) continue;
      const t = track.get(u.id, u.state);
      t.key = u.type;
      t.batch = lod(pairs[u.type], u.x, u.y, VISUALS.enemies[u.type]?.near);
      pose(resetPose(t.pose), u, t, site, dt, time);
      if (sight.sees(t.pose.x, t.pose.y, t.pose.z, t.batch.height + VISUALS.viewMargin)) t.batch.push(t.pose);
      if (VISUALS.giants[u.type]) footfalls.watch(u, t);
    }
  }

  function syncMechShadow(p, dt, viewState) {
    if (!batches.selfShadow || p.mode !== 'mech') return;
    const t = mechTrack.get(0, 'mech');
    t.batch = batches.selfShadow;
    poseMechShadow(resetPose(t.pose), p, t, site, dt, viewState?.yaw ?? p.aim ?? 0);
    t.batch.push(t.pose);
  }

  /** Leaves a wreck where a tracked unit was last drawn. look: VISUALS corpse entry. */
  function leaveWreck(t, look) {
    corpses.add({ key: t.key, batch: t.batch, pose: t.pose, mh: t.batch.height, ground: heightAt(t.pose.x, t.pose.z), ...look });
  }

  // an event without the id of a unit drawn last frame: the wreck takes the nearest one
  function onKill(ev) {
    const r = ev.radius || ENEMIES[ev.enemy].radius;
    const t = enemyTrack.peek(ev.id) || enemyTrack.nearest(ev.x, ev.y, (r * CORPSE.match.radiusMul + CORPSE.match.pad) ** 2, ev.enemy);
    if (t) leaveWreck(t, VISUALS.enemies[ev.enemy].corpse);
  }

  function onAllyDown(ev) {
    const t = allyTrack.peek(ev.id) || allyTrack.nearest(ev.x, ev.y, CORPSE.match.ally ** 2); // the queue overwrites `type`
    if (t) leaveWreck(t, { lifeScale: CORPSE.allyLife, ...VISUALS.allies[t.key].wreck });
  }

  return {
    /** What this frame's poses did to the ground (units/footfalls.js), for the camera and the effects. */
    felt: footfalls.events,
    /** Rebuilds every instance buffer from the world. */
    sync(world, dt, time, viewState) {
      site.map = world.map || null;
      mats.time.value = time % 1000;
      syncRim(site.map?.weather?.kind || 'clear');
      for (const b of batches.all) b.begin();
      sight.aim(camera);
      footfalls.begin();
      syncUnits(world.enemies, enemyTrack, batches.enemies, poseEnemy, dt, time);
      syncUnits(world.allies, allyTrack, batches.allies, poseAlly, dt, time);
      syncMechShadow(world.player, dt, viewState);
      bases.sync(world.bases, dt, time);
      corpses.sync(dt, time);
      support.syncSentries(world, dt, time);
      support.syncPods(world, dt, time);
      for (const b of batches.all) b.end();
      enemyTrack.tick(); allyTrack.tick(); mechTrack.tick();
      view.sync(world, dt, viewState);
    },
    handleEvent(ev) {
      if (ev.type === 'kill') onKill(ev);
      else if (ev.type === 'allyDown') onAllyDown(ev);
      else if (ev.type === 'pod') support.podLanded(ev);
      view.handleEvent(ev);
    },
    dispose() {
      for (const b of batches.all) b.dispose();
      view.dispose();
      for (const set of [mats.enemy, mats.giant, mats.ally, mats.view]) { set.body.dispose(); set.glow.dispose(); set.depth?.dispose(); }
      mats.shadow.body.dispose();
    },
  };
}
