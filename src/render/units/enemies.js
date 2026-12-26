// Poses of the swarm.
import { ENEMIES, VISUALS } from '../../config/index.js';
import { TAU, angleDiff, approach, clamp, lerp, smoothstep } from '../../core/math.js';
import { advancePhase, gaitStep, wadeBase } from './motion.js';
import { ACT, hitFlash } from './pose.js';

const ANIM = VISUALS.enemyAnim, { burning: BURNING, bare: BARE } = VISUALS.material;
const NO_STATE = {};

/** Lift off the ground from the gait (sim units), with the pitch that goes with it. */
function gaitLift(o, e, vis, t, r, speed, walk, amp, time) {
  const z = e.z || 0;
  switch (vis.gait) {
    case 'hover':
      o.pitch -= clamp(speed * ANIM.hoverTilt, 0, ANIM.hoverTiltMax); // dip the nose into flight
      return (z > 0 ? z : vis.hover) + Math.sin(time * ANIM.hoverBobRate + (e.id || 0)) * vis.bob * r; // sim altitude, or a hover fallback
    case 'hop': { // the feet push off together and swing forward in the air: up for that half of the cycle, as high as the step is long
      const stride = amp / vis.legAmp;
      o.pitch -= Math.cos(t.phase) * vis.hop * stride;
      return z + Math.max(0, -Math.sin(t.phase)) * vis.bob * r * stride;
    }
    case 'gallop':
      o.pitch += Math.sin(t.phase * 2) * vis.gallop * walk;
      break;
    case 'stomp': // the body drops as each foot plants
      return z - (1 - Math.abs(Math.cos(t.phase))) * vis.bob * r * walk;
  }
  return z + Math.abs(Math.sin(t.phase)) * vis.bob * r * walk;
}

/** Pose mark (pose.js) of a machine on fire or stripped of its armour; the fire shows first. */
function markOf(e) {
  if (e.burn > 0) return Math.min(1, e.burn / BURNING.fade);
  return e.bare > 0 ? -Math.min(1, e.bare / BARE.fade) : 0;
}

/** How high a reared leg stands at share u of the windup: up, held, and down on the ground just as the blow lands. */
const rearing = (u) => smoothstep(0, ANIM.rear.up, u) * (1 - smoothstep(ANIM.rear.fall, 1, u));

/** The act (pose.js ACT) of the current state; one that is over keeps its act until the pose has settled. */
function actOf(t, state, S, acts) {
  if (acts?.[state]) return acts[state];
  return S.atk || t.atk < ANIM.rear.settled ? 'attack' : t.act;
}

/** Leaps pitch along the arc, fuses pulse faster and faster, the slam rears up and hits. */
function actState(o, e, def, vis, t, lift, dt) {
  if (e.state === 'leap') {
    const vz = (lift - t.z) / Math.max(dt, 1e-3);
    o.pitch = clamp(vz * ANIM.leapPitchGain, -ANIM.leapPitchMax, ANIM.leapPitchMax);
  } else if (e.state === 'fuse') {
    const pulse = 0.5 + 0.5 * Math.sin(t.stateT * (ANIM.fuseRate + ANIM.fuseAccel * t.stateT) * TAU * 0.25);
    o.glow = vis.glow * (1 + pulse * ANIM.fuseGlow);
    t.atk = pulse;
  } else if (e.state === 'slam' && def.slam) {
    const { windup } = def.slam, k = smoothstep(0, windup, t.stateT);
    const down = t.stateT >= windup;
    o.pitch = (down ? ANIM.slamHit : ANIM.slamRear * k) * (vis.poise ?? 1);
    t.atk = down ? 0 : t.act === 'rear' ? rearing(t.stateT / windup) : k;
    o.glow = vis.glow * (1 + k);
  }
}

/**
 * Writes an enemy's pose: gait, turn lean, state body language, attack pose, hit flash, stun, spawn rise.
 * t: its track; site: {map, heightAt}.
 */
export function poseEnemy(o, e, t, site, dt, time) {
  const def = ENEMIES[e.type], vis = VISUALS.enemies[e.type];
  const r = def.radius * vis.scale;
  const mh = t.batch.height, poise = vis.poise ?? 1; // the giants hardly bow
  const stunned = e.stun > 0;
  const S = (stunned ? ANIM.states.stagger : vis.states?.[e.state] ?? ANIM.states[e.state]) || NO_STATE;
  const speed = Math.hypot(e.vx || 0, e.vy || 0);
  const hover = vis.gait === 'hover';
  const walk = hover ? 1 : clamp(speed / Math.max(1, def.speed * ANIM.fullSweep), 0, 1);
  const amp = stunned ? 0 : vis.legAmp * walk * (S.amp ?? 1) * t.stride;
  t.age += dt;
  t.stateT += dt;
  if (!stunned) advancePhase(t, hover ? vis.flapRate * dt : gaitStep(speed, amp * r, vis.maxGait, dt));

  const yaw = e.facing || 0;
  const turn = t.yaw === null || dt <= 0 ? 0 : angleDiff(t.yaw, yaw) / dt;
  t.yaw = yaw;
  t.lean += (clamp(-turn * vis.lean * walk, -ANIM.maxLean, ANIM.maxLean) - t.lean) * approach(ANIM.leanRate, dt);
  t.act = actOf(t, e.state, S, vis.acts);
  t.atk += ((S.atk || 0) - t.atk) * approach(vis.atkRate ?? ANIM.atkRate, dt);

  o.sx = o.sz = r;
  const settle = vis.settle ? approach(vis.settle, dt) : 1; // the giants sink and bow slowly
  t.crouch += ((S.crouch ?? 1) - t.crouch) * settle;
  t.pitch += ((S.pitch || 0) - t.pitch) * settle;
  o.sy = (vis.uniform ? r : def.height / mh) * lerp(1, t.crouch, poise);
  o.yaw = -yaw;
  o.amp = amp;
  o.phase = t.phase;
  o.flash = hitFlash(e, t, dt, def.radius);
  o.stun = stunned ? 1 : 0;
  o.mark = markOf(e);
  o.glow = vis.glow * (S.glow ?? 1) * (stunned ? ANIM.stunGlow : 1);
  if (vis.blink) o.glow *= 1 - vis.blink.dim * (0.5 + 0.5 * Math.sin(time * vis.blink.rate + (e.id || 0)));
  o.fold = S.fold || 0;
  if (e.slabs) t.char += (vis.scorched[e.slabs - 1] - t.char) * settle; // its hull blackens and its fires sink with every slab it loses
  o.char = t.char;
  o.pitch = t.pitch * poise;
  o.roll = t.lean + Math.sin(t.phase) * vis.sway * walk;

  const lift = gaitLift(o, e, vis, t, r, speed, walk, amp, time);
  actState(o, e, def, vis, t, lift, dt);
  o.atk = ACT[t.act] + t.atk;
  t.z = lift;

  const rears = e.state === 'slam' && def.slam && t.stateT < def.slam.windup;
  const shake = rears ? 0 : (S.shake || 0) * ANIM.shake * r * poise;
  const id = e.id || 0;
  o.x = e.x + Math.sin(time * ANIM.shakeRate + id) * shake;
  o.z = e.y + Math.cos(time * ANIM.shakeRate * 1.3 + id) * shake;
  const rise = hover || vis.walksIn ? 0 : (1 - clamp(t.age / ANIM.spawnRise, 0, 1)) * o.sy * mh;
  const ground = site.heightAt(e.x, e.y);
  const flying = hover || (e.z || 0) > 1;
  o.y = (flying ? ground : wadeBase(site.map, t, e.x, e.y, ground, Math.min(def.height, VISUALS.wade.tallest), dt)) + lift - rise;
}
