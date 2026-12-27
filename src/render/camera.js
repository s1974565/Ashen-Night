import * as THREE from 'three';
import { OPENING, RENDER, PLAYER, VISUALS } from '../config/index.js';
import { clamp, approach, smoothstep, dist } from '../core/math.js';
import { valueNoise } from '../core/noise.js';
import { OPENING_TIME, dropAt, dropHeight, shipLeaves } from '../core/opening.js';

const MAX_PITCH = 1.5, LONG_AGO = 60;
const C = RENDER.camera, { guns: GUNS, slam: SLAM } = VISUALS.viewModel;

/**
 * First-person camera: eye height, head bob, dash FOV kick, jumps, recoil, trauma shake, eject jolt, the opening drop and the view of a
 * new mech's drop. */
export function createCameraRig(camera, ctx) {
  const st = {
    eye: PLAYER.eye.mech, bob: 0, recoil: 0, push: 0, trauma: 0, fov: C.fov, dip: 0, kick: 0, land: 0,
    drop: 0, dropAngle: 0, dropX: 0, dropY: 0, override: null, calm: false,
    opening: null, openT: 0, height: 0, landed: LONG_AGO, // the opening drop: its clock runs on between the simulation's steps
    released: 0, // s since the ship let go; it does not hurry when the drop does
  };
  const fall = dropAt(OPENING_TIME, OPENING.height.least, {}), { berth } = ctx.env.ship;
  const base = new THREE.Vector3(), fp = new THREE.Vector3(), orbit = new THREE.Vector3(), look = new THREE.Vector3();
  const qFp = new THREE.Quaternion(), qOrbit = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
  const rig = { yaw: 0, pitch: 0 };
  let t = 0;

  const noise = (k) => (valueNoise(t * C.shake.freq, k * 17.3) - 0.5) * 2;

  /** How much of a shake gets through: less when the player wants it calm. */
  const steady = () => (st.calm ? C.shake.reduceScale : 1);

  const shock = (a) => { st.trauma = Math.min(1, st.trauma + a * (1 - st.trauma) ** 2); };

  /** Where the opening drop is by now, in `fall`, and the ship above it in `berth`; at rest when there is none. */
  function followOpening({ opening, player: p }, ground, dt) {
    if (opening && opening !== st.opening) {
      st.openT = opening.t;
      st.height = dropHeight(ctx.env.look.fogDensity) * (st.calm ? OPENING.height.calm : 1);
    } else if (opening) {
      st.openT += dt * opening.rate;
      st.openT = Math.min(OPENING_TIME, st.openT + (opening.t - st.openT) * approach(OPENING.follow, dt));
    }
    st.opening = opening;
    dropAt(opening ? st.openT : OPENING_TIME, st.height || OPENING.height.least, fall);
    st.released = opening && st.openT < OPENING.hold ? 0 : st.released + dt;
    shipLeaves(st.released, opening ? -1 : st.landed, berth);
    if (!opening) return;
    const back = OPENING.behind.share * st.height;
    berth.x = p.x - Math.cos(opening.yaw) * back;
    berth.y = ground + st.eye + st.height + OPENING.berth.gap;
    berth.z = p.y - Math.sin(opening.yaw) * back;
    berth.yaw = -opening.yaw; // its bow points where the player looks
  }

  function addTrauma(type, ev, world) {
    const S = C.shake.events[type];
    if (!S || !world) return;
    let a;
    if (S.global) a = S.base + (S.perFrac ? (S.perFrac * (ev.amount || 0)) / Math.max(1, world.player.maxHp) : 0);
    else {
      const d = dist(ev.x ?? 0, ev.y ?? 0, world.player.x, world.player.y);
      const fall = Math.pow(clamp(1 - d / (S.range ?? C.shake.range), 0, 1), 2);
      a = ((ev.big ? S.big : S.base) + (ev.radius || ev.r || 0) * S.perRadius) * fall;
    }
    shock(a);
  }

  return Object.assign(rig, {
    reset(world) {
      const p = world.player;
      Object.assign(st, {
        eye: p.mode === 'pilot' ? PLAYER.eye.pilot : PLAYER.eye.mech,
        recoil: 0, push: 0, trauma: 0, dip: 0, kick: 0, land: 0, drop: 0, opening: null, landed: LONG_AGO,
      });
    },
    override(pose) { st.override = pose; },

    handleEvent(ev, world) {
      const R = C.recoil;
      switch (ev.type) {
        case 'shot': {
          const gun = GUNS[ev.gun], jolt = (gun?.jolt ?? 1) * steady();
          st.recoil = Math.min(R.max, st.recoil + R.shot[ev.mode] * jolt);
          st.push += R.push.shot * jolt;
          if (gun?.thump) shock(gun.thump);
          break;
        }
        case 'rocketSalvo':
          st.recoil = Math.min(R.max, st.recoil + R.rocketSalvo);
          st.push += R.push.rocketSalvo;
          break;
        case 'explosion':
          if (ev.source === 'stomp') shock(SLAM);
          break;
        case 'eject':
          st.dip = C.eject.dropEye;
          st.kick = C.eject.pitchKick;
          break;
        case 'land':
          st.land = C.land.dip[ev.mode] * ev.impact;
          shock(C.land.trauma[ev.mode] * ev.impact);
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
      if (ev.type !== 'lightning' || ev.phase === 'strike') addTrauma(ev.type, ev, world);
    },

    update(world, view, dt) {
      t += dt;
      const p = world.player;
      const pilot = p.mode === 'pilot';
      st.eye += ((pilot ? PLAYER.eye.pilot : PLAYER.eye.mech) - st.eye) * approach(C.eyeRate, dt);
      const ground = ctx.heightAt(p.x, p.y);
      st.calm = view.reduceShake;
      followOpening(world, ground, dt);

      // head bob from distance walked, scaled by speed
      const B = pilot ? C.bob.pilot : C.bob.mech;
      const speed = Math.hypot(p.vx || 0, p.vy || 0);
      st.bob += ((p.air ? 0 : clamp(speed / B.maxSpeed, 0, 1)) - st.bob) * approach(C.bob.ease, dt);
      const phase = ((p.walk || 0) / B.stride) * Math.PI;
      const bobY = -Math.abs(Math.sin(phase)) * B.amp * st.bob, sway = Math.sin(phase) * B.sway * st.bob;

      // recoil, eject jolt, trauma
      st.recoil *= Math.exp(-C.recoil.recover * dt);
      st.push *= Math.exp(-C.recoil.recover * dt);
      st.dip *= Math.exp(-C.eject.recover * dt);
      st.land *= Math.exp(-C.land.recover * dt);
      st.kick *= Math.exp(-C.eject.kickRecover * dt);
      st.trauma = Math.max(0, st.trauma - C.shake.decay * dt);
      const rumble = view.reduceShake ? 0 : fall.speed ** 2 * OPENING.shake.fall + fall.thrust * OPENING.shake.brake;
      const shake = st.trauma * st.trauma * steady() + rumble;
      st.landed += dt;
      const knees = OPENING.touch * st.landed * Math.exp(-st.landed / OPENING.knees); // starts at the speed of the fall

      rig.yaw = view.yaw;
      rig.pitch = world.opening ? clamp(view.pitch + fall.tilt, -MAX_PITCH, MAX_PITCH) : view.pitch;
      const cy = Math.cos(rig.yaw), sy = Math.sin(rig.yaw), cp = Math.cos(rig.pitch);
      base.set(p.x, ground + p.z + st.eye - st.dip - (st.land + knees) * steady(), p.y);
      if (world.opening) {
        base.x -= Math.cos(world.opening.yaw) * fall.behind;
        base.y += fall.height;
        base.z -= Math.sin(world.opening.yaw) * fall.behind;
      }
      fp.copy(base);
      fp.y += bobY;
      fp.x += -sy * sway - cy * cp * st.push;
      fp.z += cy * sway - sy * cp * st.push;
      fp.x += noise(1) * shake * C.shake.maxOffset;
      fp.y += noise(2) * shake * C.shake.maxOffset;
      fp.z += noise(3) * shake * C.shake.maxOffset;
      euler.set(rig.pitch + st.recoil + st.kick + noise(4) * shake * C.shake.maxAngle,
        -rig.yaw - Math.PI / 2 + noise(5) * shake * C.shake.maxAngle,
        Math.sin(phase) * B.roll * st.bob + noise(6) * shake * C.shake.maxAngle);
      qFp.setFromEuler(euler);

      // while a new mech falls: from behind its landing spot, with the ship it comes from above
      if (world.respawn) {
        const { x, y, t: left, total } = world.respawn, { ship } = world;
        Object.assign(st, { dropX: x, dropY: y, dropAngle: Math.atan2(y - ship.z, x - ship.x) + C.drop.spin * (total / 2 - left) });
      }
      st.drop += ((p.mode === 'dropping' && !world.opening ? 1 : 0) - st.drop) * approach(C.drop.blendRate, dt);
      const k = smoothstep(0, 1, st.drop);
      if (k > 0.001) {
        const D = C.drop;
        orbit.set(st.dropX + Math.cos(st.dropAngle) * D.distance, ctx.heightAt(st.dropX, st.dropY) + D.height, st.dropY + Math.sin(st.dropAngle) * D.distance);
        look.set(st.dropX, orbit.y + D.rise, st.dropY);
        qOrbit.setFromRotationMatrix(m.lookAt(orbit, look, up));
        fp.lerp(orbit, k);
        qFp.slerp(qOrbit, k);
      }

      if (st.override) {
        fp.set(...st.override.pos);
        qFp.setFromRotationMatrix(m.lookAt(fp, look.set(...st.override.look), up));
      }
      camera.position.copy(fp);
      camera.quaternion.copy(qFp);

      const fov = (view.fov || C.fov) + (p.dashT > 0 ? C.dashFov : 0) + (view.reduceShake ? 0 : fall.speed ** 2 * OPENING.fov);
      st.fov += (fov - st.fov) * approach(C.fovRate, dt);
      if (Math.abs(camera.fov - st.fov) > 0.01) {
        camera.fov = st.fov;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
    },

    aimPoint() {
      const A = C.aim;
      const cp = Math.cos(rig.pitch), dx = Math.cos(rig.yaw) * cp, dy = Math.sin(rig.pitch), dz = Math.sin(rig.yaw) * cp;
      const below = (s) => base.y + dy * s <= ctx.heightAt(base.x + dx * s, base.z + dz * s);
      let prev = 0;
      for (let s = A.step; s <= A.maxDist; s += A.step) {
        if (!below(s)) { prev = s; continue; }
        let lo = prev, hi = s;
        for (let i = 0; i < A.refine; i++) {
          const mid = (lo + hi) / 2;
          if (below(mid)) hi = mid; else lo = mid;
        }
        return { x: base.x + dx * hi, y: base.z + dz * hi };
      }
      return null;
    },
  });
}

