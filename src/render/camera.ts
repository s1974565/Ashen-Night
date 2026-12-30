import type { Vector } from '../core/curve.ts';
import type { World } from '../sim/types.ts';
import type { RenderContext, RenderView, RenderEvent } from './types.ts';
import type { Variant } from '../config/records.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { ARK, ASHPALL, CONTROLS, ECHO, OPENING, PLATFORM, PROPS, RENDER, PLAYER, VISUALS } from '../config/index.ts';
import { riderAt } from '../core/flight/carrier.ts';
import { clamp, approach, lerp, smoothstep, dist } from '../core/math.ts';
import { valueNoise } from '../core/noise.ts';
import { OPENING_TIME, TOUCH_TIME, dropAt, gazeAt, shipLeaves } from '../core/flight/opening.ts';
import { jumpLook } from '../core/flight/ship.ts';
import { echoAt } from './props/echo.ts';

export type CameraPose = { pos: readonly [number, number, number]; look: readonly [number, number, number] };

export type CameraRig = ReturnType<typeof createCameraRig>;

const LONG_AGO = 60;
const { front: FRONT } = ARK.shot, cameraLook = RENDER.camera, { guns: GUNS, slam: SLAM } = VISUALS.viewModel;

/** How far the view has gone to who sent the distress signal, once they are found: 0 (the player's own) to 1. */
export function regardOf(signal: World['signal'], now: number) {
  const { to, stay, back } = ECHO.look, time = signal && signal.foundAt !== null ? now - signal.foundAt : 0;
  return smoothstep(0, to, time) * (1 - smoothstep(to + stay, to + stay + back, time));
}

/**
 * First-person camera: eye height, head bob, dash FOV kick, jumps, recoil, trauma shake, eject jolt, the opening drop, the ride home, the view of a
 * new mech's drop and that of who sent the distress signal. */
export function createCameraRig(camera: Three.PerspectiveCamera, ctx: RenderContext) {
  const st = {
    eye: PLAYER.eye.mech, bob: 0, recoil: 0, push: 0, trauma: 0, hum: null as { hum: number; time: number; t: number } | null, fov: cameraLook.fov, dip: 0, kick: 0, land: 0,
    drop: 0, dropAngle: 0, dropX: 0, dropY: 0, dropFrom: null as { x: number; y: number } | null, respawn: null as World['respawn'], override: null as CameraPose | null, scene: null as CameraPose | null, calm: false,
    opening: null as World['opening'], openT: 0, extra: 0, landed: LONG_AGO, fronts: [] as { in: number; a: number }[], // the opening drop: its clock runs on between the simulation's steps
    released: 0, // s since the ship let go
  };
  const fall = dropAt(OPENING_TIME, {}), start = {}, rider = {} as Vector, { ship: { berth }, seat } = ctx.env;
  const base = new THREE.Vector3(), fp = new THREE.Vector3(), orbit = new THREE.Vector3(), look = new THREE.Vector3();
  const qFp = new THREE.Quaternion(), qOrbit = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const rotationMatrix = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
  const rig = { yaw: 0, pitch: 0 };
  let elapsed = 0;

  const noise = (gain: number) => (valueNoise(elapsed * cameraLook.shake.freq, gain * 17.3) - 0.5) * 2;

  /** How much of a shake gets through: less when the player wants it calm. */
  const steady = () => (st.calm ? cameraLook.shake.reduceScale : 1);

  const shock = (amount: number) => { st.trauma = Math.min(1, st.trauma + amount * (1 - st.trauma) ** 2); };

  /** Where the opening drop is by now, in `fall`, and the ship above it in `berth`; at rest when there is none. */
  function followOpening({ opening, map, player }: World, ground: number, dt: number) {
    if (opening && opening !== st.opening) {
      st.openT = opening.t;
      st.landed = -1; // not yet
    } else if (opening) {
      st.openT += dt;
      st.openT = Math.min(OPENING_TIME, st.openT + (opening.t - st.openT) * approach(OPENING.follow, dt));
    }
    st.opening = opening;
    if (opening) st.extra = opening.extra;
    dropAt(opening ? st.openT : OPENING_TIME, fall, st.extra);
    st.released = opening && st.openT < OPENING.hold - st.extra ? 0 : st.released + dt;
    shipLeaves(st.released, st.landed, berth);
    if (!opening) return;
    berth.x = player.x;
    berth.y = ground + st.eye + dropAt(OPENING.hold - st.extra, start, st.extra).height + OPENING.berth.gap;
    berth.z = player.y;
    berth.yaw = -opening.yaw; // its bow points where the player looks
  }

  /** The ship on its way from one of its places to another: it looks then as it does when it leaves the drop. */
  function followJump({ ship, time }: World) {
    berth.leaving = false;
    berth.glow = 0;
    if (ship?.leap && !berth.over) jumpLook(time - ship.leap.at, berth);
  }

  /** The end of the dam is seen from where all of it is seen. */
  function damEnds({ map }: World) {
    const { x: posX, y: posY } = map.obstacles.find((obstacle) => obstacle.kind === 'dam')!, { from, at } = PROPS.dam.burst.look, foot = ctx.heightAt(posX, posY);
    const place = ([beside, up, before]: readonly number[]): [number,number,number] => [posX + beside, foot + up, posY - before];
    return { pos: place(from), look: place(at) };
  }

  /** During the drop the seat looks where the gaze is; the head turns away from there as far as it ever does, all the way up and down. */
  function turnHead(pitch: number, gaze: number) {
    const { pitchMin, pitchMax } = CONTROLS, share = pitch / (pitch > 0 ? pitchMax : pitchMin);
    rig.pitch = lerp(gaze, pitch > 0 ? pitchMax : Math.min(pitchMin, gaze), clamp(share, 0, 1));
  }

  /** What the seat rides on (env.seat), and how far the eye leans out over it. */
  function sit(yaw: number) {
    const { reach, look: down, high } = OPENING.lean, out = reach * smoothstep(down[0], down[1], -rig.pitch) * smoothstep(high[0], high[1], fall.height);
    seat.falling = st.openT < TOUCH_TIME;
    seat.eye.copy(base);
    Object.assign(seat, { yaw, thrust: fall.thrust, height: fall.height, t: st.openT });
    base.x += Math.cos(rig.yaw) * out;
    base.z += Math.sin(rig.yaw) * out;
  }

  function addTrauma(type: string, ev: { type: string; amount?: number; x?: number; y?: number; big?: boolean; radius?: number; r?: number }, world: World) {
    const trauma = cameraLook.shake.events[type as keyof typeof cameraLook.shake.events] as {
      hum?: number; time?: number; global?: boolean; base: number; perFrac?: number; range?: number; big: number;
      perRadius: number; speed?: number
    };
    if (!trauma || !world) return;
    if (trauma.hum) { // the ground trembles for a while instead: it swells and dies away
      st.hum = { hum: trauma.hum, time: trauma.time!, t: 0 };
      return;
    }
    let angle;
    if (trauma.global) angle = trauma.base + (trauma.perFrac ? (trauma.perFrac * (ev.amount || 0)) / Math.max(1, world.player.maxHp) : 0);
    else {
      const distance = dist(ev.x ?? 0, ev.y ?? 0, world.player.x, world.player.y);
      const fall = Math.pow(clamp(1 - distance / (trauma.range ?? cameraLook.shake.range), 0, 1), 2);
      angle = ((ev.big ? trauma.big : trauma.base) + (ev.radius || ev.r || 0) * trauma.perRadius) * fall;
    }
    if (trauma.speed) st.fronts.push({ in: dist(ev.x!, ev.y!, world.player.x, world.player.y) / trauma.speed, a: angle });
    else shock(angle);
  }

  return Object.assign(rig, {
    reset(world: World) {
      const player = world.player;
      Object.assign(st, {
        eye: player.mode === 'pilot' ? PLAYER.eye.pilot : PLAYER.eye.mech, hum: null as { hum: number; time: number; t: number } | null,
        recoil: 0, push: 0, trauma: 0, dip: 0, kick: 0, land: 0, drop: 0, opening: null as World['opening'], landed: LONG_AGO, released: LONG_AGO, fronts: [] as { in: number; a: number }[], scene: null,
      });
    },
    override(pose: CameraPose | null) { st.override = pose; },

    handleEvent(ev: RenderEvent, world: World) {
      const recoilLook = cameraLook.recoil;
      switch (ev.type) {
        case 'shot': {
          const gun: Variant<typeof GUNS[keyof typeof GUNS]> = GUNS[ev.gun as keyof typeof GUNS], jolt = (gun?.jolt ?? 1) * steady();
          st.recoil = Math.min(recoilLook.max, st.recoil + recoilLook.shot[ev.mode as keyof typeof recoilLook.shot] * jolt);
          st.push += recoilLook.push.shot * jolt;
          if (gun?.thump) shock(gun.thump);
          break;
        }
        case 'rocketSalvo':
          st.recoil = Math.min(recoilLook.max, st.recoil + recoilLook.rocketSalvo);
          st.push += recoilLook.push.rocketSalvo;
          break;
        case 'explosion':
          if (ev.source === 'stomp') shock(SLAM);
          if (ev.source !== 'ark') break;
          st.fronts.push({ in: dist(ev.x!, ev.y!, world.player.x, world.player.y) / FRONT.speed, a: FRONT.shake }); // felt as the front arrives, not as it flashes
          return;
        case 'damBreaks':
          st.scene = damEnds(world);
          break;
        case 'eject':
          st.dip = cameraLook.eject.dropEye;
          st.kick = cameraLook.eject.pitchKick;
          break;
        case 'land':
          st.land = cameraLook.land.dip[ev.mode as keyof typeof cameraLook.land.dip] * ev.impact;
          shock(cameraLook.land.trauma[ev.mode as keyof typeof cameraLook.land.trauma] * ev.impact);
          break;
        case 'jump':
          if (!ev.boost) break;
          st.land = cameraLook.boost.dip[ev.mode as keyof typeof cameraLook.boost.dip];
          shock(cameraLook.boost.trauma[ev.mode as keyof typeof cameraLook.boost.trauma]);
          break;
        case 'dropLand':
          st.landed = 0;
          if (st.calm) return;
          break;
        case 'dropRelease':
          if (st.calm) return;
          break;
        default:
      }
      addTrauma(ev.type, ev, world);
    },

    update(world: World, view: RenderView, dt: number) {
      elapsed += dt;
      const player = world.player;
      const pilot = (world.lift?.mode ?? player.mode) === 'pilot';
      st.eye += ((pilot ? PLAYER.eye.pilot : PLAYER.eye.mech) - st.eye) * approach(cameraLook.eyeRate, dt);
      const ground = ctx.heightAt(player.x, player.y);
      st.calm = !!view.reduceShake;
      followOpening(world, ground, dt);
      followJump(world);

      // head bob from distance walked, scaled by speed
      const bob = pilot ? cameraLook.bob.pilot : cameraLook.bob.mech;
      const speed = Math.hypot(player.vx || 0, player.vy || 0);
      st.bob += ((player.air ? 0 : clamp(speed / bob.maxSpeed, 0, 1)) - st.bob) * approach(cameraLook.bob.ease, dt);
      const phase = ((player.walk || 0) / bob.stride) * Math.PI;
      const bobY = -Math.abs(Math.sin(phase)) * bob.amp * st.bob, sway = Math.sin(phase) * bob.sway * st.bob;

      // recoil, eject jolt, trauma
      st.recoil *= Math.exp(-cameraLook.recoil.recover * dt);
      st.push *= Math.exp(-cameraLook.recoil.recover * dt);
      st.dip *= Math.exp(-cameraLook.eject.recover * dt);
      st.land *= Math.exp(-cameraLook.land.recover * dt);
      st.kick *= Math.exp(-cameraLook.eject.kickRecover * dt);
      st.fronts = st.fronts.filter((front) => { front.in -= dt; if (front.in <= 0) shock(front.a); return front.in > 0; });
      st.trauma = Math.max(0, st.trauma - cameraLook.shake.decay * dt);
      if (st.hum) {
        st.hum.t += dt;
        const progress = st.hum.t / st.hum.time;
        if (progress < 1) st.trauma = Math.max(st.trauma, st.hum.hum * Math.sin(Math.PI * progress ** 0.7));
        else st.hum = null;
      }
      const jolt = st.trauma * st.trauma * steady(), shake = jolt + (view.reduceShake ? 0 : fall.thrust * OPENING.shake);
      const turn = seat.falling ? 0 : jolt * cameraLook.shake.maxAngle; // the drop only trembles
      if (st.landed >= 0) st.landed += dt;
      const since = Math.max(0, st.landed), knees = OPENING.sink * since * Math.exp(-since / OPENING.knees); // starts at the speed at which it sinks in

      base.set(player.x, ground + player.z + st.eye - st.dip - (st.land + knees) * steady(), player.y);
      rig.yaw = view.yaw;
      rig.pitch = view.pitch;
      if (world.opening) {
        base.y += fall.height + PLATFORM.deck;
        turnHead(view.pitch, gazeAt(st.openT, st.extra, world.map.pall ? ASHPALL.descent.look : undefined));
        sit(world.opening.yaw);
      } else seat.falling = false;
      const riding = !!world.lift?.from;
      if (riding) {
        riderAt(world.lift! as Parameters<typeof riderAt>[0], world.ship, rider);
        base.set(rider.x, rider.y + st.eye - st.dip, rider.z);
      }
      const cy = Math.cos(rig.yaw), sy = Math.sin(rig.yaw), cp = Math.cos(rig.pitch);
      fp.copy(base);
      fp.y += bobY;
      fp.x += -sy * sway - cy * cp * st.push;
      fp.z += cy * sway - sy * cp * st.push;
      fp.x += noise(1) * shake * cameraLook.shake.maxOffset;
      fp.y += noise(2) * shake * cameraLook.shake.maxOffset;
      fp.z += noise(3) * shake * cameraLook.shake.maxOffset;
      euler.set(rig.pitch + st.recoil + st.kick + noise(4) * turn,
        -rig.yaw - Math.PI / 2 + noise(5) * turn,
        Math.sin(phase) * bob.roll * st.bob + noise(6) * turn);
      qFp.setFromEuler(euler);

      // while a new mech falls: from behind its landing spot, with the ship it comes from above
      if (world.respawn) {
        const { x: posX, y: posY, t: left, total } = world.respawn;
        if (st.respawn !== world.respawn) Object.assign(st, { respawn: world.respawn, dropFrom: { x: world.ship.x, y: world.ship.z } }); // it may jump away meanwhile: the view does not go along
        Object.assign(st, { dropX: posX, dropY: posY, dropAngle: Math.atan2(posY - st.dropFrom!.y, posX - st.dropFrom!.x) + cameraLook.drop.spin * (total / 2 - left) });
      }
      st.drop += ((player.mode === 'dropping' && !world.opening && !riding ? 1 : 0) - st.drop) * approach(cameraLook.drop.blendRate, dt);
      const gain = smoothstep(0, 1, st.drop);
      if (gain > 0.001) {
        const dropLook = cameraLook.drop;
        orbit.set(st.dropX + Math.cos(st.dropAngle) * dropLook.distance, ctx.heightAt(st.dropX, st.dropY) + dropLook.height, st.dropY + Math.sin(st.dropAngle) * dropLook.distance);
        look.set(st.dropX, orbit.y + dropLook.rise, st.dropY);
        qOrbit.setFromRotationMatrix(rotationMatrix.lookAt(orbit, look, up));
        fp.lerp(orbit, gain);
        qFp.slerp(qOrbit, gain);
      }

      const found = regardOf(world.signal, world.time);
      if (found > 0) { // the view goes to who has been found, and back
        echoAt(world, ctx.heightAt, world.time, look).y += ECHO.span * 0.4;
        qFp.slerp(qOrbit.setFromRotationMatrix(rotationMatrix.lookAt(fp, look, up)), found);
      }

      const pose = st.override ?? st.scene;
      if (pose) {
        fp.set(...pose.pos);
        qFp.setFromRotationMatrix(rotationMatrix.lookAt(fp, look.set(...pose.look), up));
      }
      camera.position.copy(fp);
      camera.quaternion.copy(qFp);
      ctx.env.apart = !!st.scene;

      const fov = (view.fov || cameraLook.fov) + (player.dashT > 0 ? cameraLook.dashFov : 0) + (view.reduceShake ? 0 : fall.speed ** 2 * OPENING.fov);
      st.fov += (fov - st.fov) * approach(cameraLook.fovRate, dt);
      const close = found > 0 ? (Math.atan2(ECHO.look.high / 2, fp.distanceTo(look)) * 360) / Math.PI : 0, seen = found > 0 ? st.fov * (close / st.fov) ** found ** 3 : st.fov; // it narrows once the view is all but there
      const far = Math.max(ctx.env.far ?? camera.far, fall.height > 0 ? fall.height * OPENING.sight[0] + OPENING.sight[1] : 0); // from high up it sees the ground on every quality
      if (Math.abs(camera.fov - seen) > 0.01 || camera.far !== far) {
        camera.fov = seen;
        camera.far = far;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
    },

    aimPoint() {
      const aimLook = cameraLook.aim;
      const cp = Math.cos(rig.pitch), dx = Math.cos(rig.yaw) * cp, dy = Math.sin(rig.pitch), dz = Math.sin(rig.yaw) * cp;
      const below = (distance: number) => base.y + dy * distance <= ctx.heightAt(base.x + dx * distance, base.z + dz * distance);
      let prev = 0;
      for (let step = aimLook.step; step <= aimLook.maxDist; step += aimLook.step) {
        if (!below(step)) { prev = step; continue; }
        let lo = prev, hi = step;
        for (let index = 0; index < aimLook.refine; index++) {
          const mid = (lo + hi) / 2;
          if (below(mid)) hi = mid; else lo = mid;
        }
        return { x: base.x + dx * hi, y: base.z + dz * hi };
      }
      return null;
    },
  });
}
