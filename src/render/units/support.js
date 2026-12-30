// Turrets (those of a fortress and what stands around a mounted one: mounts.js), supply stations, ejected mechs and pods still falling from the sky.
import * as THREE from 'three';
import { PLATFORM, STRIKES, VISUALS, WORKS } from '../../config/index.js';
import { TAU, approach, clamp, smoothstep } from '../../core/math.js';
import { bayOf } from '../../core/fleet.js';
import { flightTime, onWay, progress } from '../../core/ship.js';
import { bendOver } from '../../sim/landway.js';
import { STAGE, loadOf, turretsToCome } from '../props/worksite.js';
import { createMounts, harmOf } from './mounts.js';
import { newPose, resetPose } from './pose.js';

const { sentries: SENTRY, sentries: { town: TOWN }, pickups: PICKUP, pods: POD, station: STATION } = VISUALS;

/**
 * Calls fn(n, x, y, left, delay, big, key, id, by) for each drop pod on its way: pod n lands at (x, y) in `left` s, `delay` s after the call. A
 * strike of several pods lists them in beacon.pods as {x, y, after}: each comes down `after` s after the beacon's timer runs out. Without a
 * list one falls on the beacon. big: a mech that comes, which a platform carries (render/platforms.js), as a reinforcement does. by: the ship of the fleet it comes from, if not from the player's.
 */
export function eachPod({ beacons, respawn, arsenal }, fn) {
  for (const b of beacons) {
    const def = arsenal[b.id];
    if (!b.landed || !POD.dropKinds.includes(def.kind)) continue;
    if (b.pods) for (let n = 0; n < b.pods.length; n++) fn(n, b.pods[n].x, b.pods[n].y, b.timer + b.pods[n].after, def.delay, false, b.pods[n], b.id, b.brings?.ship);
    else fn(0, b.x, b.y, b.timer, def.delay, def.kind === 'mechdrop', b, b.id);
  }
  if (respawn) fn(0, respawn.x, respawn.y, respawn.t, respawn.total, true, respawn, 'mechdrop');
}

/** Draws what stands on the player's side without walking. */
export function createSupport(batches, heightAt) {
  const pose = newPose();
  const green = new THREE.Color(STATION.tint), blue = new THREE.Color(VISUALS.team.allyGlow);
  const husks = []; // {x, y, age} of landed troop pods
  const way = {}, bay = {}; // scratch: where a falling pod is, and where it left a ship of the fleet
  let ship = null, map = null, battle = null;
  const guns = new WeakMap(); // sentry -> {angle, speed, heat} of its barrels
  const raised = new WeakMap(); // sentry -> how far its gun is up (radians)

  const mounts = createMounts(batches, heightAt, tiltOf);

  function place(x, y, z, scale) {
    pose.sx = pose.sy = pose.sz = scale;
    pose.x = x; pose.y = y; pose.z = z;
  }

  /** Eases the barrels' speed toward the sim's spin and turns them; steel heats while it fires and cools slowly. */
  function turnBarrels(s, dt) {
    let g = guns.get(s);
    if (!g) guns.set(s, (g = { angle: 0, speed: 0, heat: 0 }));
    g.speed += ((s.spin || 0) * SENTRY.spin - g.speed) * approach(SENTRY.ease, dt);
    g.angle = (g.angle + g.speed * dt) % TAU;
    g.heat = clamp(g.heat + (s.firing ? SENTRY.heat.up : -SENTRY.heat.down) * dt, 0, 1);
    return g;
  }

  /** How far a gun is raised by now, on its way to where it aims. */
  function tiltOf(s, dt) {
    if (s.kind === 'siege') return s.pitch; // it rises no faster than it swings, and stays as it is after a shot (sim/siegeguns.js)
    const was = raised.get(s) ?? 0, now = was + ((s.target ? s.pitch || 0 : 0) - was) * approach(SENTRY.raise, dt);
    raised.set(s, now);
    return now;
  }

  /** A town's gun, or the same one on a carrier's roof (s.mount), where its foot is part of the carrier: it jerks back while it fires. */
  function pushTownGun(s, dt) {
    const ground = heightAt(s.x, s.y) + s.up;
    resetPose(pose);
    place(s.x, ground, s.y, TOWN.scale);
    pose.yaw = -(s.aim || 0);
    if (!s.mount) batches.townGun.base.push(pose);
    const kick = s.firing ? Math.random() * TOWN.kick : 0;
    pose.x -= Math.cos(s.aim) * kick;
    pose.z -= Math.sin(s.aim) * kick;
    pose.y = ground + (s.mount ? s.def.height : TOWN.axis * TOWN.scale);
    pose.pitch = s.empty ? SENTRY.droop : tiltOf(s, dt);
    pose.glow = s.empty ? 0 : SENTRY.glow;
    batches.townGun.head.push(pose);
  }

  function syncSentries(world, dt, time) {
    if (world.works) syncComing(world, time);
    if (world.positions) syncAsleep(world, dt);
    for (const s of world.sentries) {
      if (s.kind === 'light') { pushTownGun(s, dt); continue; }
      if (s.empty) { pushDark(s); continue; }
      if (s.town) mounts.pushAround(s, dt);
      if (s.kind === 'siege' || s.kind === 'turret') { mounts.pushCannon(s, dt); continue; }
      const blink = s.ammo < s.maxAmmo * SENTRY.lowAmmo && Math.sin(time * SENTRY.blinkRate * TAU) < 0;
      const { kind } = s, scale = SENTRY.scale[kind], ground = heightAt(s.x, s.y) + s.up;
      resetPose(pose);
      place(s.x, ground, s.y, scale);
      pose.yaw = 0;
      pose.char = s.town ? harmOf(s) * SENTRY.hurt.char : 0;
      pose.glow = blink ? SENTRY.blinkGlow : SENTRY.glow;
      batches.sentryBase.push(pose);
      pose.yaw = -(s.aim || 0);
      if (s.firing) { pose.x += (Math.random() - 0.5) * SENTRY.jolt; pose.z += (Math.random() - 0.5) * SENTRY.jolt; }
      pose.tilt = tiltOf(s, dt);
      batches.sentryHeads[kind].push(pose);
      if (kind === 'rocket') continue;
      const g = turnBarrels(s, dt);
      pose.y = ground + SENTRY.axis * scale;
      pose.pitch = pose.tilt;
      pose.roll = g.angle;
      pose.glow = g.heat ** 2 * SENTRY.heat.glow;
      batches.sentryBarrels.push(pose);
    }
    mounts.sync(dt);
  }

  /** A turret without power or rounds: its barrels hang. */
  function pushDark({ x, y, up, aim, kind: of }) {
    const kind = of === 'rocket' ? of : 'gun', scale = SENTRY.scale[kind], ground = heightAt(x, y) + up;
    resetPose(pose);
    place(x, ground, y, scale);
    pose.yaw = pose.glow = 0;
    batches.sentryBase.push(pose);
    pose.yaw = -aim;
    pose.tilt = SENTRY.droop;
    batches.sentryHeads[kind].push(pose);
    if (kind === 'rocket') return;
    pose.y = ground + SENTRY.axis * scale;
    pose.pitch = SENTRY.droop;
    batches.sentryBarrels.push(pose);
  }

  /** The guns of the old positions that nobody has woken yet (sim/director/positions.js). */
  function syncAsleep({ positions }, dt) {
    for (const { guns: list } of positions) for (const g of list) {
      if (g.awake) continue;
      if (g.kind === 'light') pushTownGun({ ...g, empty: true }, dt);
      else pushDark(g);
    }
  }

  /** Turrets that are being set up at the power complex: the stand on its bed, the head on the hook of a crane. */
  function syncComing({ works }, time) {
    let i = 0;
    for (const { job, done } of turretsToCome(works)) {
      const { up, turn, sway } = loadOf(done, time, i++), ground = heightAt(job.x, job.y) + WORKS.pit.up, scale = SENTRY.scale.gun;
      resetPose(pose);
      place(job.x, ground, job.y, scale);
      pose.glow = 0;
      if (done > STAGE.bed) batches.sentryBase.push(pose);
      place(job.x + sway, ground + up, job.y, scale);
      pose.yaw = turn - job.aim;
      batches.sentryHeads.gun.push(pose);
      pose.y += SENTRY.axis * scale;
      batches.sentryBarrels.push(pose);
    }
  }

  /** The supply pod folds its petals down once it stands, then its beacon burns until it blinks out. */
  function pushStation(k, time) {
    const { open, openTime, warn, warnRate, dim, scale, glow } = STATION;
    const age = (k.maxLife ?? k.life) - k.life;
    place(k.x, heightAt(k.x, k.y), k.y, scale);
    pose.yaw = 0;
    pose.tint = green;
    pose.atk = open * smoothstep(0, openTime, age);
    pose.glow = glow * (k.life < warn && Math.sin(time * warnRate * TAU) < 0 ? dim
      : PICKUP.pulse[0] + PICKUP.pulse[1] * Math.sin(time * PICKUP.pulseRate * TAU));
    batches.pod.push(pose);
    batches.station.push(pose);
    pose.atk = 0;
  }

  /** Troop pods stay where they landed for a while, open and going dark, then sink into the ground. */
  function syncHusks(dt) {
    const H = POD.husk;
    let kept = 0;
    for (const h of husks) {
      h.age += dt;
      if (h.age >= H.life) continue;
      husks[kept++] = h;
      place(h.x, heightAt(h.x, h.y) - H.depth * smoothstep(H.life - H.sink, H.life, h.age), h.y, POD.scale);
      pose.atk = H.open * smoothstep(0, H.openTime, h.age);
      pose.glow = POD.glow * (1 - smoothstep(0, H.dark, h.age));
      pose.tint = blue;
      batches.pod.push(pose);
    }
    husks.length = kept;
    pose.atk = 0;
  }

  /** A pod on its way from the ship, heat shield first; it rights itself just before it lands. */
  function pushFalling(n, x, y, left, delay, big, key, id, by) {
    if (big) return; // a machine on its platform: units/platforms.js
    const u = progress('pod', left, flightTime('pod', delay)), ground = heightAt(x, y);
    if (u < 0) return;
    const { bays } = ship.ports, from = by ? bayOf(battle, by, n, bay) : ship;
    onWay('pod', by ? bay : bays[n % bays.length], x, ground, y, u, way, bendOver(map, 'pod', from, x, y));
    place(way.x, way.y, way.z, POD.scale);
    pose.yaw = Math.atan2(-way.dz, way.dx);
    pose.pitch = Math.atan2(Math.hypot(way.dx, way.dz), -way.dy) * smoothstep(0, POD.upright, way.y - ground);
    pose.glow = POD.glow;
    pose.tint = blue;
    batches.pod.push(pose);
  }

  function syncPods(world, dt, time) {
    const walker = batches.allies.walker[1];
    resetPose(pose);
    for (const k of world.pickups) {
      if (k.kind !== 'mech') { pushStation(k, time); continue; }
      place(k.x, heightAt(k.x, k.y) + PLATFORM.deck, k.y, PICKUP.mechHeight / walker.height);
      pose.yaw = -Math.PI / 2;
      pose.tint = null;
      pose.glow = PICKUP.glow * (PICKUP.pulse[0] + PICKUP.pulse[1] * Math.sin(time * PICKUP.pulseRate * TAU));
      walker.push(pose);
    }
    pose.yaw = 0;
    syncHusks(dt);
    ({ ship, map } = world);
    battle = world;
    eachPod(world, pushFalling);
  }

  return {
    syncSentries, syncPods,
    /** What became of a mounted gun or of its plates. */
    mountEvent: (world, ev) => mounts.handlers[ev.type]?.(world, ev),
    /** A pod touched down ('pod' event); one that brought troops stays there open. */
    podLanded(ev) {
      if (STRIKES[ev.id]?.kind !== 'squad') return;
      if (husks.length >= POD.husk.max) husks.shift();
      husks.push({ x: ev.x, y: ev.y, age: 0 });
    },
  };
}
