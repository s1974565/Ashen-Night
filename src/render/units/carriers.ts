// The carriers (sim/carriers.ts) with what hangs under them, the ramps of those with a hold, and the cables of the one that takes the player home (world.lift).
import type { World, Carrier } from '../../sim/types.ts';
import type { Batches } from './batches.ts';
import * as THREE from 'three';
import { ALLIES, FERRY, VISUALS } from '../../config/index.ts';
import { carrierAt, grippedAt, loaded, rampAt, riderAt } from '../../core/flight/carrier.ts';
import { smoothstep } from '../../core/math.ts';
import { newPose, resetPose } from './pose.ts';

const carrierLook = VISUALS.carrier, winchLook = carrierLook.winch;
type CablePose = ReturnType<typeof grippedAt>;
const at = {} as ReturnType<typeof carrierAt>, rider = {} as ReturnType<typeof riderAt>, hung = {};
const HINGE = new THREE.Vector3(FERRY.ramp.hinge, FERRY.ramp.floor, 0), AXIS = new THREE.Vector3(0, 0, 1);
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _e = new THREE.Euler();

/** batches: carrier, holdship, ramp, cable, hook, and allies by type as [far, near] pairs. */
export function createCarriers({ carrier, holdship, ramp, cable, hook, allies }: Batches) {
  const pose = newPose();

  function draw(transport: Carrier, ship: World['ship']) {
    resetPose(pose);
    carrierAt(transport, ship, at);
    pose.x = at.x; pose.y = at.y; pose.z = at.z;
    pose.yaw = -at.yaw;
    pose.pitch = at.pitch;
    pose.roll = at.roll;
    pose.sx = pose.sy = pose.sz = carrierLook.scale;
    pose.glow = carrierLook.glow;
    (transport.job === 'hold' ? holdship : carrier).push(pose);
    if (transport.job === 'hold') return drawRamp(transport);
    if (!loaded(transport)) return;
    if (transport.job === 'grip') hang(grippedAt(transport, ship, hung));
    const load = allies[transport.type!][1];
    pose.sx = pose.sy = pose.sz = ALLIES[transport.type!].height / load.height;
    pose.glow = VISUALS.allies[transport.type!].glow;
    load.push(pose);
  }

  /** What it has come to fetch, not yet where its grip holds it. */
  function hang({ x: posX, y: posY, z: posZ, yaw, pitch, roll, twist }: CablePose) {
    Object.assign(pose, { x: posX, y: posY, z: posZ, yaw: -yaw, pitch, roll, twist: -twist });
  }

  /** The ramp turns with the hull about its hinge, and on it. */
  function drawRamp(transport: Carrier) {
    _q.setFromEuler(_e.set(pose.roll, pose.yaw, pose.pitch, 'YZX'));
    _v.copy(HINGE).applyQuaternion(_q);
    pose.x += _v.x; pose.y += _v.y; pose.z += _v.z;
    _e.setFromQuaternion(_q.multiply(_t.setFromAxisAngle(AXIS, rampAt(transport as Parameters<typeof rampAt>[0]))), 'YZX');
    pose.roll = _e.x; pose.yaw = _e.y; pose.pitch = _e.z;
    ramp.push(pose);
  }

  /** Four cables from the drums under its roof to the shoulders of who hangs there; while it waits their hooks hang a little out of the bay. */
  function drawCables(lift: NonNullable<World['lift']>, ship: World['ship']) {
    if (lift.state === 'coming') return;
    carrierAt(lift.carrier, ship, at);
    const cos = Math.cos(at.yaw), sin = Math.sin(at.yaw), [out, wide, up] = winchLook.grip[(lift.mode ?? 'mech') as keyof typeof winchLook.grip];
    let down = 0;
    if (lift.from) {
      riderAt(lift as Parameters<typeof riderAt>[0], ship, rider);
      down = smoothstep(0, 1, rider.slack);
    }
    for (const index of [1, -1]) for (const offset of [1, -1]) {
      const place = (ahead: number, sideways: number) => [cos * ahead - sin * sideways, sin * ahead + cos * sideways], drum = place(
        winchLook.at[0] * carrierLook.scale * index, winchLook.at[2] * carrierLook.scale * offset
      ), hang = place(out * index, wide * offset);
      const top = at.y + winchLook.at[1] * carrierLook.scale, x0 = at.x + drum[0], z0 = at.z + drum[1], rest = top - winchLook.rest;
      const x1 = lift.from ? x0 + (rider.x + hang[0] - x0) * down : x0, z1 = lift.from ? z0 + (rider.z + hang[1] - z0) * down : z0, y1 = lift.from ? rest + (rider.y + up - rest) * down : rest;
      const dx = x1 - x0, dy = y1 - top, dz = z1 - z0, long = Math.hypot(dx, dy, dz);
      resetPose(pose);
      pose.x = x0; pose.y = top; pose.z = z0;
      pose.yaw = Math.atan2(dz, -dx); // the cable's -Y goes along (dx, dy, dz): tipped about Z in the plane that holds it
      pose.pitch = -Math.atan2(Math.hypot(dx, dz), -dy);
      pose.sx = pose.sz = carrierLook.scale;
      pose.sy = long;
      pose.glow = 1;
      cable.push(pose);
      pose.x = x1; pose.y = y1; pose.z = z1;
      pose.yaw = -at.yaw; pose.pitch = 0;
      pose.sy = carrierLook.scale;
      hook.push(pose);
    }
  }

  return {
    sync(world: World) {
      for (const transport of world.carriers) draw(transport, world.ship);
      if (world.lift) drawCables(world.lift, world.ship);
    },
  };
}
