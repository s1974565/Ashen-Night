// The player's own mech below the cockpit: the legs seen when looking down, and the body that only its shadow shows. Both walk one gait.
import * as THREE from 'three';
import { PLATFORM, PLAYER, VISUALS } from '../../config/index.js';
import { TAU, angleDiff, approach, clamp } from '../../core/math.js';
import { groundVelocity } from './motion.js';
import { newPose, resetPose } from './pose.js';

const { mechShadow: SHADOW, viewModel: { hull: { legs: LEGS } } } = VISUALS;
const EYE = PLAYER.eye.mech, CYCLE = 2 * PLAYER.stride.mech;

/** mechLegs, selfShadow: their batches (selfShadow may be null); camera: where the eye is, already placed for this frame; seat: env.seat of the opening drop. */
export function createMech({ mechLegs, selfShadow }, camera, heightAt, seat) {
  const pose = newPose(), track = { px: null, py: null, vx: 0, vy: 0 }; // px null: not seen last frame
  const feet = new THREE.Vector3(); // where it stands
  let turn = 0, tuck = 0, gear = 1; // gear: 1 walking ahead, -1 backing away, on its way through 0 in between

  /** The legs' share of the pose at a ground velocity: they turn toward it as far as the hips go, and walk backward beyond that. */
  function walk(p, vx, vy, speed, loose, dt, yaw) {
    let way = speed > LEGS.still ? angleDiff(yaw, Math.atan2(vy, vx)) : 0, dir = 1;
    if (Math.abs(way) > LEGS.backpedal) { way = angleDiff(Math.PI, way); dir = -1; }
    turn += (clamp(way, -LEGS.hipTurn, LEGS.hipTurn) - turn) * approach(LEGS.turnRate, dt);
    tuck += ((loose ? LEGS.tuck : 0) - tuck) * approach(LEGS.tuckRate, dt);
    gear += (dir - gear) * approach(LEGS.gearRate, dt);
    pose.phase = Math.sign(gear) * ((p.walk / CYCLE) % 1) * TAU; // a foot comes down with every footstep of the simulation
    pose.amp = LEGS.sweep * Math.abs(gear) * clamp(speed / LEGS.walkSpeed, 0, 1) * (loose ? LEGS.looseSweep : 1);
    pose.fold = tuck;
    pose.yaw = -(yaw + turn);
    pose.twist = turn; // the body keeps facing ahead
  }

  function push(batch, scale, squat) {
    pose.sx = pose.sz = scale;
    pose.sy = scale * squat;
    batch.push(pose);
  }

  return {
    sync({ player: p, opening, lift }, dt, yaw) {
      const hangs = !!opening || (!!lift?.from && lift.mode === 'mech'); // on its platform, or under the carrier
      if (p.mode !== 'mech' && !hangs) {
        track.px = null;
        track.vx = track.vy = 0;
        return;
      }
      const eye = camera.position, speed = groundVelocity(track, p.x, p.y, dt), loose = lift?.from || p.air || p.dashT > 0; // off the ground, or gliding over it
      resetPose(pose);
      if (hangs) walk(p, 0, 0, 0, loose, dt, yaw);
      else walk(p, track.vx, track.vy, speed, loose, dt, yaw);
      const falls = hangs && (!opening || seat.falling);
      if (falls) feet.set(0, -EYE, 0);
      else feet.set(p.x, heightAt(p.x, p.y) + (opening ? PLATFORM.deck : p.z), p.y);
      if (falls) feet.add(opening ? seat.eye : eye);
      pose.x = feet.x; pose.y = feet.y; pose.z = feet.z;
      const squat = falls ? 1 : clamp((eye.y - pose.y) / EYE, ...LEGS.squat); // the knees give when the eye dips
      if (hangs || Math.hypot(eye.x - pose.x, eye.z - pose.z) < LEGS.inside) push(mechLegs, LEGS.scale, squat); // not while the camera is still on its way into the cockpit
      if (selfShadow && !hangs) push(selfShadow, SHADOW.height / selfShadow.height, squat);
    },
  };
}
