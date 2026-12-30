// Poses of the allied machines.
import { ALLIES, VISUALS } from '../../config/index.js';
import { TAU, angleDiff, approach, clamp } from '../../core/math.js';
import { advancePhase, gaitStep, wadeBase } from '../../sim/gait.js';
import { groundVelocity } from './motion.js';
import { hitFlash } from './pose.js';

const { allies: LOOK, allyAnim: ANIM } = VISUALS;

/**
 * Walks the leg joints with the measured ground speed. gait: {legAmp, maxGait, walkSpeed, overstride}; scale: sim units per
 * model unit; dir(speed): −1 walks backwards. Returns the speed.
 */
function walkLegs(o, t, x, y, gait, scale, dt, dir) {
  const speed = groundVelocity(t, x, y, dt);
  o.amp = gait.legAmp * clamp(speed / gait.walkSpeed, 0, gait.overstride) * t.stride;
  advancePhase(t, dir(speed) * gaitStep(speed, o.amp * scale, gait.maxGait, dt));
  o.phase = t.phase;
  o.sx = o.sy = o.sz = scale;
  o.x = x; o.z = y;
  return speed;
}

/** Eases the legs toward the way the machine moves, the torso toward its aim and the guns up or down with it. Returns 1 walking forward, −1 backing away. */
function turnToAim(t, a, speed, aiming, dt, time) {
  const aim = (aiming ? a.aim ?? a.facing : a.facing) || 0;
  let legs = speed > ANIM.still ? Math.atan2(t.vy, t.vx) : aim, dir = 1;
  if (speed > ANIM.still && Math.abs(angleDiff(legs, aim)) > ANIM.backpedal) { legs += Math.PI; dir = -1; }
  t.yaw = t.yaw === null ? legs : t.yaw + angleDiff(t.yaw, legs) * approach(ANIM.turnRate, dt);
  const [look, rate] = ANIM.look;
  const scan = aiming || speed > ANIM.still ? 0 : Math.sin(time * rate * TAU + t.seed * TAU) * look;
  const twist = clamp(angleDiff(t.yaw, aim) + scan, -ANIM.twistMax, ANIM.twistMax);
  t.twist += (twist - t.twist) * approach(ANIM.twistRate, dt);
  t.tilt += ((aiming ? a.pitch || 0 : 0) - t.tilt) * approach(ANIM.tiltRate, dt);
  return dir;
}

/** Writes an ally's pose. t: its track; site: {map, heightAt}. */
export function poseAlly(o, a, t, site, dt, time) {
  const vis = LOOK[a.type], def = ALLIES[a.type];
  const sinceShot = a.fireT ?? Infinity;
  const aiming = sinceShot < (vis.aimHold ?? ANIM.aimHold) || a.pose === 'shoot' || !!a.asleep; // one without power doesn't look around
  walkLegs(o, t, a.x, a.y, vis, def.height / t.batch.height, dt, (speed) => turnToAim(t, a, speed, aiming, dt, time));
  const bob = Math.abs(Math.sin(t.phase)) * vis.bob * def.height * Math.min(1, o.amp / vis.legAmp);
  o.y = wadeBase(site.map, t, a.x, a.y, site.heightAt(a.x, a.y), def.height, dt) + bob + (a.up ?? 0); // up: it walks into the hold of a carrier
  o.yaw = -t.yaw;
  o.twist = -t.twist;
  o.tilt = t.tilt;
  o.atk = Math.exp(-sinceShot * ANIM.recoil);
  o.flash = hitFlash(a, t, dt, a.radius);
  o.glow = a.asleep ? 0 : vis.glow * (sinceShot < ANIM.muzzleTime ? ANIM.muzzleGlow : 1);
}
