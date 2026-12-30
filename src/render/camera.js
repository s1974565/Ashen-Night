import * as THREE from 'three';
import { ARK, ASHPALL, CONTROLS, ECHO, OPENING, PLATFORM, PROPS, RENDER, PLAYER, VISUALS } from '../config/index.js';
import { riderAt } from '../core/carrier.js';
import { clamp, approach, lerp, smoothstep, dist } from '../core/math.js';
import { valueNoise } from '../core/noise.js';
import { OPENING_TIME, TOUCH_TIME, dropAt, gazeAt, shipLeaves } from '../core/opening.js';
import { jumpLook } from '../core/ship.js';
import { echoAt } from './props/echo.js';

const MAX_PITCH = 1.5, LONG_AGO = 60;
const { front: FRONT } = ARK.shot, C = RENDER.camera, { guns: GUNS, slam: SLAM } = VISUALS.viewModel;

/** How far the view has gone to who sent the distress signal, once they are found: 0 (the player's own) to 1. */
export function regardOf(signal, now) {
  const { to, stay, back } = ECHO.look, t = signal && signal.foundAt !== null ? now - signal.foundAt : 0;
  return smoothstep(0, to, t) * (1 - smoothstep(to + stay, to + stay + back, t));
}

/**
 * First-person camera: eye height, head bob, dash FOV kick, jumps, recoil, trauma shake, eject jolt, the opening drop, the ride home, the view of a
 * new mech's drop and that of who sent the distress signal. */
export function createCameraRig(camera, ctx) {
  const st = {
    eye: PLAYER.eye.mech, bob: 0, recoil: 0, push: 0, trauma: 0, hum: null, fov: C.fov, dip: 0, kick: 0, land: 0,
    drop: 0, dropAngle: 0, dropX: 0, dropY: 0, dropFrom: null, respawn: null, override: null, scene: null, calm: false,
    opening: null, openT: 0, extra: 0, landed: LONG_AGO, fronts: [], // the opening drop: its clock runs on between the simulation's steps
    released: 0, // s since the ship let go
  };
  const fall = dropAt(OPENING_TIME, {}), start = {}, rider = {}, { ship: { berth }, seat } = ctx.env;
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
  function followOpening({ opening, map, player: p }, ground, dt) {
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
    berth.x = p.x;
    berth.y = ground + st.eye + dropAt(OPENING.hold - st.extra, start, st.extra).height + OPENING.berth.gap;
    berth.z = p.y;
    berth.yaw = -opening.yaw; // its bow points where the player looks
  }

  /** The ship on its way from one of its places to another: it looks then as it does when it leaves the drop. */
  function followJump({ ship, time }) {
    berth.leaving = false;
    berth.glow = 0;
    if (ship?.leap && !berth.over) jumpLook(time - ship.leap.at, berth);
  }

  /** The end of the dam is seen from where all of it is seen. */
  function damEnds({ map }) {
    const { x, y } = map.obstacles.find((o) => o.kind === 'dam'), { from, at } = PROPS.dam.burst.look, foot = ctx.heightAt(x, y);
    const place = ([beside, up, before]) => [x + beside, foot + up, y - before];
    return { pos: place(from), look: place(at) };
  }

  /** During the drop the seat looks where the gaze is; the head turns away from there as far as it ever does, all the way up and down. */
  function turnHead(pitch, gaze) {
    const { pitchMin, pitchMax } = CONTROLS, share = pitch / (pitch > 0 ? pitchMax : pitchMin);
    rig.pitch = lerp(gaze, pitch > 0 ? pitchMax : Math.min(pitchMin, gaze), clamp(share, 0, 1));
  }

  /** What the seat rides on (env.seat), and how far the eye leans out over it. */
  function sit(yaw) {
    const { reach, look: down, high } = OPENING.lean, out = reach * smoothstep(...down, -rig.pitch) * smoothstep(...high, fall.height);
    seat.falling = st.openT < TOUCH_TIME;
    seat.eye.copy(base);
    Object.assign(seat, { yaw, thrust: fall.thrust, height: fall.height, t: st.openT });
    base.x += Math.cos(rig.yaw) * out;
    base.z += Math.sin(rig.yaw) * out;
  }

  function addTrauma(type, ev, world) {
    const S = C.shake.events[type];
    if (!S || !world) return;
    if (S.hum) { // the ground trembles for a while instead: it swells and dies away
      st.hum = { ...S, t: 0 };
      return;
    }
    let a;
    if (S.global) a = S.base + (S.perFrac ? (S.perFrac * (ev.amount || 0)) / Math.max(1, world.player.maxHp) : 0);
    else {
      const d = dist(ev.x ?? 0, ev.y ?? 0, world.player.x, world.player.y);
      const fall = Math.pow(clamp(1 - d / (S.range ?? C.shake.range), 0, 1), 2);
      a = ((ev.big ? S.big : S.base) + (ev.radius || ev.r || 0) * S.perRadius) * fall;
    }
    if (S.speed) st.fronts.push({ in: dist(ev.x, ev.y, world.player.x, world.player.y) / S.speed, a });
    else shock(a);
  }

  return Object.assign(rig, {
    reset(world) {
      const p = world.player;
      Object.assign(st, {
        eye: p.mode === 'pilot' ? PLAYER.eye.pilot : PLAYER.eye.mech, hum: null,
        recoil: 0, push: 0, trauma: 0, dip: 0, kick: 0, land: 0, drop: 0, opening: null, landed: LONG_AGO, released: LONG_AGO, fronts: [], scene: null,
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
          if (ev.source !== 'ark') break;
          st.fronts.push({ in: dist(ev.x, ev.y, world.player.x, world.player.y) / FRONT.speed, a: FRONT.shake }); // felt as the front arrives, not as it flashes
          return;
        case 'damBreaks':
          st.scene = damEnds(world);
          break;
        case 'eject':
          st.dip = C.eject.dropEye;
          st.kick = C.eject.pitchKick;
          break;
        case 'land':
          st.land = C.land.dip[ev.mode] * ev.impact;
          shock(C.land.trauma[ev.mode] * ev.impact);
          break;
        case 'jump':
          if (!ev.boost) break;
          st.land = C.boost.dip[ev.mode];
          shock(C.boost.trauma[ev.mode]);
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

    update(world, view, dt) {
      t += dt;
      const p = world.player;
      const pilot = (world.lift?.mode ?? p.mode) === 'pilot';
      st.eye += ((pilot ? PLAYER.eye.pilot : PLAYER.eye.mech) - st.eye) * approach(C.eyeRate, dt);
      const ground = ctx.heightAt(p.x, p.y);
      st.calm = view.reduceShake;
      followOpening(world, ground, dt);
      followJump(world);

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
      st.fronts = st.fronts.filter((f) => { f.in -= dt; if (f.in <= 0) shock(f.a); return f.in > 0; });
      st.trauma = Math.max(0, st.trauma - C.shake.decay * dt);
      if (st.hum) {
        st.hum.t += dt;
        const u = st.hum.t / st.hum.time;
        if (u < 1) st.trauma = Math.max(st.trauma, st.hum.hum * Math.sin(Math.PI * u ** 0.7));
        else st.hum = null;
      }
      const jolt = st.trauma * st.trauma * steady(), shake = jolt + (view.reduceShake ? 0 : fall.thrust * OPENING.shake);
      const turn = seat.falling ? 0 : jolt * C.shake.maxAngle; // the drop only trembles
      if (st.landed >= 0) st.landed += dt;
      const since = Math.max(0, st.landed), knees = OPENING.sink * since * Math.exp(-since / OPENING.knees); // starts at the speed at which it sinks in

      base.set(p.x, ground + p.z + st.eye - st.dip - (st.land + knees) * steady(), p.y);
      rig.yaw = view.yaw;
      rig.pitch = view.pitch;
      if (world.opening) {
        base.y += fall.height + PLATFORM.deck;
        turnHead(view.pitch, gazeAt(st.openT, st.extra, world.map.pall ? ASHPALL.descent.look : undefined));
        sit(world.opening.yaw);
      } else seat.falling = false;
      const riding = !!world.lift?.from;
      if (riding) {
        riderAt(world.lift, world.ship, rider);
        base.set(rider.x, rider.y + st.eye - st.dip, rider.z);
      }
      const cy = Math.cos(rig.yaw), sy = Math.sin(rig.yaw), cp = Math.cos(rig.pitch);
      fp.copy(base);
      fp.y += bobY;
      fp.x += -sy * sway - cy * cp * st.push;
      fp.z += cy * sway - sy * cp * st.push;
      fp.x += noise(1) * shake * C.shake.maxOffset;
      fp.y += noise(2) * shake * C.shake.maxOffset;
      fp.z += noise(3) * shake * C.shake.maxOffset;
      euler.set(rig.pitch + st.recoil + st.kick + noise(4) * turn,
        -rig.yaw - Math.PI / 2 + noise(5) * turn,
        Math.sin(phase) * B.roll * st.bob + noise(6) * turn);
      qFp.setFromEuler(euler);

      // while a new mech falls: from behind its landing spot, with the ship it comes from above
      if (world.respawn) {
        const { x, y, t: left, total } = world.respawn;
        if (st.respawn !== world.respawn) Object.assign(st, { respawn: world.respawn, dropFrom: { x: world.ship.x, y: world.ship.z } }); // it may jump away meanwhile: the view does not go along
        Object.assign(st, { dropX: x, dropY: y, dropAngle: Math.atan2(y - st.dropFrom.y, x - st.dropFrom.x) + C.drop.spin * (total / 2 - left) });
      }
      st.drop += ((p.mode === 'dropping' && !world.opening && !riding ? 1 : 0) - st.drop) * approach(C.drop.blendRate, dt);
      const k = smoothstep(0, 1, st.drop);
      if (k > 0.001) {
        const D = C.drop;
        orbit.set(st.dropX + Math.cos(st.dropAngle) * D.distance, ctx.heightAt(st.dropX, st.dropY) + D.height, st.dropY + Math.sin(st.dropAngle) * D.distance);
        look.set(st.dropX, orbit.y + D.rise, st.dropY);
        qOrbit.setFromRotationMatrix(m.lookAt(orbit, look, up));
        fp.lerp(orbit, k);
        qFp.slerp(qOrbit, k);
      }

      const found = regardOf(world.signal, world.time);
      if (found > 0) { // the view goes to who has been found, and back
        echoAt(world, ctx.heightAt, world.time, look).y += ECHO.span * 0.4;
        qFp.slerp(qOrbit.setFromRotationMatrix(m.lookAt(fp, look, up)), found);
      }

      const pose = st.override ?? st.scene;
      if (pose) {
        fp.set(...pose.pos);
        qFp.setFromRotationMatrix(m.lookAt(fp, look.set(...pose.look), up));
      }
      camera.position.copy(fp);
      camera.quaternion.copy(qFp);
      ctx.env.apart = !!st.scene;

      const fov = (view.fov || C.fov) + (p.dashT > 0 ? C.dashFov : 0) + (view.reduceShake ? 0 : fall.speed ** 2 * OPENING.fov);
      st.fov += (fov - st.fov) * approach(C.fovRate, dt);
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

