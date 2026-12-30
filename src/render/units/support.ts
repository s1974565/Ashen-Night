// Turrets (those of a fortress and what stands around a mounted one: mounts.ts), supply stations, ejected mechs and pods still falling from the sky.
import type { Motion, Vector } from '../../core/curve.ts';
import type { RestingGun } from '../../sim/director.ts';
import type { World, Sentry, GameEvent } from '../../sim/types.ts';
import type { HeightAt, Ev } from '../types.ts';
import type { Batches } from './batches.ts';
import * as THREE from 'three';
import { PLATFORM, STRIKES, VISUALS, WORKS } from '../../config/index.ts';
import { TAU, approach, clamp, smoothstep } from '../../core/math.ts';
import { bayOf } from '../../core/flight/fleet.ts';
import { flightTime, onWay, progress } from '../../core/flight/ship.ts';
import { bendOver } from '../../sim/landway.ts';
import { STAGE, loadOf, turretsToCome } from '../props/worksite.ts';
import { createMounts, harmOf } from './mounts.ts';
import { newPose, resetPose } from './pose.ts';

type PodVisitor = (index: number, posX: number, posY: number, left: number, delay: number, big: boolean, key: object, id: string, by?: number) => void;

const { sentries: SENTRY, sentries: { town: TOWN }, pickups: PICKUP, pods: POD, station: STATION } = VISUALS;

/**
 * Calls fn(n, x, y, left, delay, big, key, id, by) for each drop pod on its way: pod n lands at (x, y) in `left` s, `delay` s after the call. A
 * strike of several pods lists them in beacon.pods as {x, y, after}: each comes down `after` s after the beacon's timer runs out. Without a
 * list one falls on the beacon. big: a mech that comes, which a platform carries (render/platforms.ts), as a reinforcement does. by: the ship of the fleet it comes from, if not from the player's.
 */
export function eachPod({ beacons, respawn, arsenal }: World, fn: PodVisitor) {
  for (const beacon of beacons) {
    const def = arsenal[beacon.id];
    if (!beacon.landed || !POD.dropKinds.includes(def.kind)) continue;
    if (beacon.pods) for (let index = 0; index < beacon.pods.length; index++) fn(
      index, beacon.pods[index].x, beacon.pods[index].y, beacon.timer + beacon.pods[index].after, def.delay,
      false, beacon.pods[index], beacon.id, beacon.brings?.ship
    );
    else fn(0, beacon.x, beacon.y, beacon.timer, def.delay, def.kind === 'mechdrop', beacon, beacon.id);
  }
  if (respawn) fn(0, respawn.x, respawn.y, respawn.t, respawn.total, true, respawn, 'mechdrop');
}

/** Draws what stands on the player's side without walking. */
export function createSupport(batches: Batches, heightAt: HeightAt) {
  const pose = newPose();
  const green = new THREE.Color(STATION.tint), blue = new THREE.Color(VISUALS.team.allyGlow);
  const husks: { x: number; y: number; age: number }[] = []; // {x, y, age} of landed troop pods
  const way = {} as Motion, bay = {} as Vector; // scratch: where a falling pod is, and where it left a ship of the fleet
  let ship: World['ship'], map: World['map'], battle: World;
  const guns = new WeakMap<Sentry, { angle: number; speed: number; heat: number }>(); // sentry -> {angle, speed, heat} of its barrels
  const raised = new WeakMap<Sentry, number>(); // sentry -> how far its gun is up (radians)

  const mounts = createMounts(batches, heightAt, tiltOf);

  function place(posX: number, posY: number, posZ: number, scale: number) {
    pose.sx = pose.sy = pose.sz = scale;
    pose.x = posX; pose.y = posY; pose.z = posZ;
  }

  /** Eases the barrels' speed toward the sim's spin and turns them; steel heats while it fires and cools slowly. */
  function turnBarrels(sentry: Sentry, dt: number) {
    let barrels = guns.get(sentry);
    if (!barrels) guns.set(sentry, (barrels = { angle: 0, speed: 0, heat: 0 }));
    barrels.speed += ((sentry.spin || 0) * SENTRY.spin - barrels.speed) * approach(SENTRY.ease, dt);
    barrels.angle = (barrels.angle + barrels.speed * dt) % TAU;
    barrels.heat = clamp(barrels.heat + (sentry.firing ? SENTRY.heat.up : -SENTRY.heat.down) * dt, 0, 1);
    return barrels;
  }

  /** How far a gun is raised by now, on its way to where it aims. */
  function tiltOf(sentry: Sentry, dt: number) {
    if (sentry.kind === 'siege') return sentry.pitch!; // it rises no faster than it swings, and stays as it is after a shot (sim/siegeguns.ts)
    const was = raised.get(sentry) ?? 0, now = was + ((sentry.target ? sentry.pitch || 0 : 0) - was) * approach(SENTRY.raise, dt);
    raised.set(sentry, now);
    return now;
  }

  /** A town's gun, or the same one on a carrier's roof (s.mount), where its foot is part of the carrier: it jerks back while it fires. */
  function pushTownGun(sentry: Sentry | (RestingGun & { empty: true; mount?: never; firing?: never; def?: never }), dt: number) {
    const ground = heightAt(sentry.x, sentry.y) + sentry.up!;
    resetPose(pose);
    place(sentry.x, ground, sentry.y, TOWN.scale);
    pose.yaw = -(sentry.aim || 0);
    if (!sentry.mount) batches.townGun.base.push(pose);
    const kick = sentry.firing ? Math.random() * TOWN.kick : 0;
    pose.x -= Math.cos(sentry.aim) * kick;
    pose.z -= Math.sin(sentry.aim) * kick;
    pose.y = ground + (sentry.mount ? sentry.def!.height! : TOWN.axis * TOWN.scale);
    pose.pitch = sentry.empty ? SENTRY.droop : tiltOf(sentry as Sentry, dt);
    pose.glow = sentry.empty ? 0 : SENTRY.glow;
    batches.townGun.head.push(pose);
  }

  function syncSentries(world: World, dt: number, time: number) {
    if (world.works) syncComing(world, time);
    if (world.positions) syncAsleep(world, dt);
    for (const sentry of world.sentries) {
      if (sentry.kind === 'light') { pushTownGun(sentry, dt); continue; }
      if (sentry.empty) { pushDark(sentry); continue; }
      if (sentry.town) mounts.pushAround(sentry, dt);
      if (sentry.kind === 'siege' || sentry.kind === 'turret') { mounts.pushCannon(sentry, dt); continue; }
      const blink = sentry.ammo < sentry.maxAmmo * SENTRY.lowAmmo && Math.sin(time * SENTRY.blinkRate * TAU) < 0;
      const { kind } = sentry, scale = SENTRY.scale[kind as keyof typeof SENTRY.scale], ground = heightAt(sentry.x, sentry.y) + sentry.up!;
      resetPose(pose);
      place(sentry.x, ground, sentry.y, scale);
      pose.yaw = 0;
      pose.char = sentry.town ? harmOf(sentry) * SENTRY.hurt.char : 0;
      pose.glow = blink ? SENTRY.blinkGlow : SENTRY.glow;
      batches.sentryBase.push(pose);
      pose.yaw = -(sentry.aim || 0);
      if (sentry.firing) { pose.x += (Math.random() - 0.5) * SENTRY.jolt; pose.z += (Math.random() - 0.5) * SENTRY.jolt; }
      pose.tilt = tiltOf(sentry as Sentry, dt);
      batches.sentryHeads[kind].push(pose);
      if (kind === 'rocket') continue;
      const barrels = turnBarrels(sentry, dt);
      pose.y = ground + SENTRY.axis * scale;
      pose.pitch = pose.tilt;
      pose.roll = barrels.angle;
      pose.glow = barrels.heat ** 2 * SENTRY.heat.glow;
      batches.sentryBarrels.push(pose);
    }
    mounts.sync(dt);
  }

  /** A turret without power or rounds: its barrels hang. */
  function pushDark({ x: posX, y: posY, up, aim, kind: of }: Pick<Sentry, 'x' | 'y' | 'aim' | 'kind'> & { up?: number }) {
    const kind = of === 'rocket' ? of : 'gun', scale = SENTRY.scale[kind], ground = heightAt(posX, posY) + up!;
    resetPose(pose);
    place(posX, ground, posY, scale);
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

  /** The guns of the old positions that nobody has woken yet (sim/director/positions.ts). */
  function syncAsleep({ positions }: World, dt: number) {
    for (const { guns: list } of positions!) for (const gun of list) {
      if (gun.awake) continue;
      if (gun.kind === 'light') pushTownGun({ ...gun, empty: true }, dt);
      else pushDark(gun);
    }
  }

  /** Turrets that are being set up at the power complex: the stand on its bed, the head on the hook of a crane. */
  function syncComing({ works }: World, time: number) {
    let index = 0;
    for (const { job, done } of turretsToCome(works!)) {
      const { up, turn, sway } = loadOf(done, time, index++), ground = heightAt(job.x, job.y) + WORKS.pit.up, scale = SENTRY.scale.gun;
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
  function pushStation(pickup: World['pickups'][number], time: number) {
    const { open, openTime, warn, warnRate, dim, scale, glow } = STATION;
    const age = (pickup.maxLife ?? pickup.life) - pickup.life;
    place(pickup.x, heightAt(pickup.x, pickup.y), pickup.y, scale);
    pose.yaw = 0;
    pose.tint = green;
    pose.atk = open * smoothstep(0, openTime, age);
    pose.glow = glow * (pickup.life < warn && Math.sin(time * warnRate * TAU) < 0 ? dim
      : PICKUP.pulse[0] + PICKUP.pulse[1] * Math.sin(time * PICKUP.pulseRate * TAU));
    batches.pod.push(pose);
    batches.station.push(pose);
    pose.atk = 0;
  }

  /** Troop pods stay where they landed for a while, open and going dark, then sink into the ground. */
  function syncHusks(dt: number) {
    const huskLook = POD.husk;
    let kept = 0;
    for (const husk of husks) {
      husk.age += dt;
      if (husk.age >= huskLook.life) continue;
      husks[kept++] = husk;
      place(husk.x, heightAt(husk.x, husk.y) - huskLook.depth * smoothstep(huskLook.life - huskLook.sink, huskLook.life, husk.age), husk.y, POD.scale);
      pose.atk = huskLook.open * smoothstep(0, huskLook.openTime, husk.age);
      pose.glow = POD.glow * (1 - smoothstep(0, huskLook.dark, husk.age));
      pose.tint = blue;
      batches.pod.push(pose);
    }
    husks.length = kept;
    pose.atk = 0;
  }

  /** A pod on its way from the ship, heat shield first; it rights itself just before it lands. */
  function pushFalling(count: number, posX: number, posY: number, left: number, delay: number, big: boolean, key: object, id: string, by?: number) {
    if (big) return; // a machine on its platform: units/platforms.ts
    const fraction = progress('pod', left, flightTime('pod', delay)), ground = heightAt(posX, posY);
    if (fraction < 0) return;
    const { bays } = ship.ports, from = by ? bayOf(battle as Parameters<typeof bayOf>[0], by, count, bay) : ship;
    onWay('pod', by ? bay : bays[count % bays.length], posX, ground, posY, fraction, way, bendOver(map, 'pod', from, posX, posY));
    place(way.x, way.y, way.z, POD.scale);
    pose.yaw = Math.atan2(-way.dz, way.dx);
    pose.pitch = Math.atan2(Math.hypot(way.dx, way.dz), -way.dy) * smoothstep(0, POD.upright, way.y - ground);
    pose.glow = POD.glow;
    pose.tint = blue;
    batches.pod.push(pose);
  }

  function syncPods(world: World, dt: number, time: number) {
    const walker = batches.allies.walker[1];
    resetPose(pose);
    for (const pickup of world.pickups) {
      if (pickup.kind !== 'mech') { pushStation(pickup, time); continue; }
      place(pickup.x, heightAt(pickup.x, pickup.y) + PLATFORM.deck, pickup.y, PICKUP.mechHeight / walker.height);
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
    mountEvent: (world: World, ev: GameEvent) => {
      if (ev.type === 'gunPlate') mounts.handlers.gunPlate(world, ev);
      else if (ev.type === 'sentryEnd') mounts.handlers.sentryEnd(world, ev);
    },
    /** A pod touched down ('pod' event); one that brought troops stays there open. */
    podLanded(ev: Ev<'pod'>) {
      if (STRIKES[ev.id]?.kind !== 'squad') return;
      if (husks.length >= POD.husk.max) husks.shift();
      husks.push({ x: ev.x, y: ev.y, age: 0 });
    },
  };
}
