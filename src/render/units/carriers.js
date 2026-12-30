// The carriers (sim/carriers.js) with what hangs under them, the ramps of those with a hold, and the cables of the one that takes the player home (world.lift).
import * as THREE from 'three';
import { ALLIES, FERRY, VISUALS } from '../../config/index.js';
import { carrierAt, grippedAt, loaded, rampAt, riderAt } from '../../core/carrier.js';
import { smoothstep } from '../../core/math.js';
import { newPose, resetPose } from './pose.js';

const V = VISUALS.carrier, W = V.winch;
const at = {}, rider = {}, hung = {};
const HINGE = new THREE.Vector3(FERRY.ramp.hinge, FERRY.ramp.floor, 0), AXIS = new THREE.Vector3(0, 0, 1);
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _e = new THREE.Euler();

/** batches: carrier, holdship, ramp, cable, hook, and allies by type as [far, near] pairs. */
export function createCarriers({ carrier, holdship, ramp, cable, hook, allies }) {
  const pose = newPose();

  function draw(c, ship) {
    resetPose(pose);
    carrierAt(c, ship, at);
    pose.x = at.x; pose.y = at.y; pose.z = at.z;
    pose.yaw = -at.yaw;
    pose.pitch = at.pitch;
    pose.roll = at.roll;
    pose.sx = pose.sy = pose.sz = V.scale;
    pose.glow = V.glow;
    (c.job === 'hold' ? holdship : carrier).push(pose);
    if (c.job === 'hold') return drawRamp(c);
    if (!loaded(c)) return;
    if (c.job === 'grip') hang(grippedAt(c, ship, hung));
    const load = allies[c.type][1];
    pose.sx = pose.sy = pose.sz = ALLIES[c.type].height / load.height;
    pose.glow = VISUALS.allies[c.type].glow;
    load.push(pose);
  }

  /** What it has come to fetch, not yet where its grip holds it. */
  function hang({ x, y, z, yaw, pitch, roll, twist }) {
    Object.assign(pose, { x, y, z, yaw: -yaw, pitch, roll, twist: -twist });
  }

  /** The ramp turns with the hull about its hinge, and on it. */
  function drawRamp(c) {
    _q.setFromEuler(_e.set(pose.roll, pose.yaw, pose.pitch, 'YZX'));
    _v.copy(HINGE).applyQuaternion(_q);
    pose.x += _v.x; pose.y += _v.y; pose.z += _v.z;
    _e.setFromQuaternion(_q.multiply(_t.setFromAxisAngle(AXIS, rampAt(c))), 'YZX');
    pose.roll = _e.x; pose.yaw = _e.y; pose.pitch = _e.z;
    ramp.push(pose);
  }

  /** Four cables from the drums under its roof to the shoulders of who hangs there; while it waits their hooks hang a little out of the bay. */
  function drawCables(lift, ship) {
    if (lift.state === 'coming') return;
    carrierAt(lift.carrier, ship, at);
    const cos = Math.cos(at.yaw), sin = Math.sin(at.yaw), [out, wide, up] = W.grip[lift.mode ?? 'mech'];
    let down = 0;
    if (lift.from) {
      riderAt(lift, ship, rider);
      down = smoothstep(0, 1, rider.slack);
    }
    for (const i of [1, -1]) for (const j of [1, -1]) {
      const place = (a, o) => [cos * a - sin * o, sin * a + cos * o], drum = place(W.at[0] * V.scale * i, W.at[2] * V.scale * j), hang = place(out * i, wide * j);
      const top = at.y + W.at[1] * V.scale, x0 = at.x + drum[0], z0 = at.z + drum[1], rest = top - W.rest;
      const x1 = lift.from ? x0 + (rider.x + hang[0] - x0) * down : x0, z1 = lift.from ? z0 + (rider.z + hang[1] - z0) * down : z0, y1 = lift.from ? rest + (rider.y + up - rest) * down : rest;
      const dx = x1 - x0, dy = y1 - top, dz = z1 - z0, long = Math.hypot(dx, dy, dz);
      resetPose(pose);
      pose.x = x0; pose.y = top; pose.z = z0;
      pose.yaw = Math.atan2(dz, -dx); // the cable's -Y goes along (dx, dy, dz): tipped about Z in the plane that holds it
      pose.pitch = -Math.atan2(Math.hypot(dx, dz), -dy);
      pose.sx = pose.sz = V.scale;
      pose.sy = long;
      pose.glow = 1;
      cable.push(pose);
      pose.x = x1; pose.y = y1; pose.z = z1;
      pose.yaw = -at.yaw; pose.pitch = 0;
      pose.sy = V.scale;
      hook.push(pose);
    }
  }

  return {
    sync(world) {
      for (const c of world.carriers) draw(c, world.ship);
      if (world.lift) drawCables(world.lift, world.ship);
    },
  };
}
