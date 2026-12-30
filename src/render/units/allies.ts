// Poses of the allied machines.
import type { RestingMachine } from '../../sim/director.ts';
import type { Ally } from '../../sim/types.ts';
import type { Pose } from './pose.ts';
import type { Track } from './track.ts';
import type { GameMap } from '../../sim/terrain.ts';
import type { HeightAt } from '../types.ts';
import { ALLIES, VISUALS } from '../../config/index.ts';
import { TAU, angleDiff, approach, clamp } from '../../core/math.ts';
import { advancePhase, gaitStep, wadeBase } from '../../sim/gait.ts';
import { groundVelocity } from './track.ts';
import { hitFlash } from './pose.ts';

export type DrawnAlly = (Ally & { asleep?: boolean }) | (RestingMachine & Partial<Ally>);

const { allies: LOOK, allyAnim: ANIM } = VISUALS;

/** Eases the legs toward the way the machine moves, the torso toward its aim and the guns up or down with it. Returns 1 walking forward, −1 backing away. */
function turnToAim(pose: Pose, track: Track, ally: DrawnAlly, speed: number, aiming: boolean, dt: number, time: number) {
  const aim = (aiming ? ally.aim ?? ally.facing : ally.facing) || 0;
  let legs = speed > ANIM.still ? Math.atan2(track.vy, track.vx) : aim, dir = 1;
  if (speed > ANIM.still && Math.abs(angleDiff(legs, aim)) > ANIM.backpedal) { legs += Math.PI; dir = -1; }
  track.yaw = track.yaw === null ? legs : track.yaw + angleDiff(track.yaw, legs) * approach(ANIM.turnRate, dt);
  const [look, rate] = ANIM.look;
  const scan = aiming || speed > ANIM.still ? 0 : Math.sin(time * rate * TAU + track.seed * TAU) * look;
  const twist = clamp(angleDiff(track.yaw, aim) + scan, -ANIM.twistMax, ANIM.twistMax);
  track.twist += (twist - track.twist) * approach(ANIM.twistRate, dt);
  track.tilt += ((aiming ? ally.pitch || 0 : 0) - track.tilt) * approach(ANIM.tiltRate, dt);
  pose.yaw = -track.yaw;
  pose.twist = -track.twist;
  pose.tilt = track.tilt;
  return dir;
}

/** Walk the leg joints at the measured ground speed, reversing the gait when backing away. */
export function poseAlly(pose: Pose, ally: DrawnAlly, track: Track, map: GameMap, heightAt: HeightAt, dt: number, time: number) {
  const vis = LOOK[ally.type], def = ALLIES[ally.type];
  const sinceShot = ally.fireT ?? Infinity;
  const aiming = sinceShot < (vis.aimHold ?? ANIM.aimHold) || ally.pose === 'shoot' || !!ally.asleep; // one without power doesn't look around
  const speed = groundVelocity(track, ally.x, ally.y, dt), scale = def.height / track.batch.height;
  pose.amp = vis.legAmp * clamp(speed / vis.walkSpeed, 0, vis.overstride) * track.stride;
  const direction = turnToAim(pose, track, ally, speed, aiming, dt, time);
  advancePhase(track, direction * gaitStep(speed, pose.amp * scale, vis.maxGait, dt));
  pose.phase = track.phase;
  pose.sx = pose.sy = pose.sz = scale;
  pose.x = ally.x;
  pose.z = ally.y;
  const bob = Math.abs(Math.sin(track.phase)) * vis.bob * def.height * Math.min(1, pose.amp / vis.legAmp);
  pose.y = wadeBase(map, track, ally.x, ally.y, heightAt(ally.x, ally.y), def.height, dt) + bob + (ally.up ?? 0); // up: it walks into the hold of a carrier
  pose.atk = Math.exp(-sinceShot * ANIM.recoil);
  pose.flash = hitFlash(ally, track, dt, ally.radius);
  pose.glow = ally.asleep ? 0 : vis.glow * (sinceShot < ANIM.muzzleTime ? ANIM.muzzleGlow : 1);
}
