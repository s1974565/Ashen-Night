// How a machine of the swarm holds itself: its gait, how it leans, rears, bows and opens its mouth, step by step. The drawing takes its pose from here (render/units/enemies.js), and whoever shoots at a large one
// meets it in the same (combat/shapes.js): those carry their stance (`e.stance`) and the simulation moves it on; for the many small ones the drawing does, where they show.
import { ENEMIES, VISUALS } from '../../config/index.js';
import { TAU, angleDiff, approach, clamp, lerp, smoothstep } from '../../core/math.js';
import { bodyOf, figureOf, isShaped } from '../../models/figure.js';
import { advancePhase, gaitStep, wadeBase } from '../gait.js';
import { feetAt, heightAt } from '../terrain.js';

const ANIM = VISUALS.enemyAnim;
const NO_STATE = {};

/** What is remembered of a stance, and where that puts the body: x, y (up), z, yaw, over (how far y is over its foot as the simulation has it), under (how deep in the ground it is drawn as it climbs out), pitch, roll, sx, sy, amp; phase: of its walk; atk: how far its attack has come, as `act` shows it, sag: how much less of that shows as it listens; open: how far the mouth of a giant is (`gape` in VISUALS.enemies), and with it how much of its weak belt is bare; glow: × its glow in place of that of its state, or null. */
export const newStance = (phase, state) => ({
  phase, state, stateT: 0, age: 0, turned: null, lean: 0, atk: 0, act: 'attack', open: 0, crouch: 1, bow: 0, wade: 0, stride: 1, lift: 0,
  x: 0, y: 0, z: 0, over: 0, under: 0, yaw: 0, pitch: 0, roll: 0, sx: 1, sy: 1, amp: 0, sag: 0, glow: null,
});

/** Its body language: that of its state, or of a stunned one. */
export const languageOf = (e) => (e.stun > 0 ? ANIM.states.stagger : VISUALS.enemies[e.type].states?.[e.state] ?? ANIM.states[e.state]) || NO_STATE;

/** Lift off the ground from the gait (units), with the pitch that goes with it. */
function gaitLift(s, e, vis, r, speed, walk, time) {
  const z = e.z || 0;
  switch (vis.gait) {
    case 'hover':
      s.pitch -= clamp(speed * ANIM.hoverTilt, 0, ANIM.hoverTiltMax); // dip the nose into flight
      return (z > 0 ? z : vis.hover) + Math.sin(time * ANIM.hoverBobRate + (e.id || 0)) * vis.bob * r; // sim altitude, or a hover fallback
    case 'hop': { // the feet push off together and swing forward in the air: up for that half of the cycle, as high as the step is long
      const stride = s.amp / vis.legAmp;
      s.pitch -= Math.cos(s.phase) * vis.hop * stride;
      return z + Math.max(0, -Math.sin(s.phase)) * vis.bob * r * stride;
    }
    case 'gallop':
      s.pitch += Math.sin(s.phase * 2) * vis.gallop * walk;
      break;
    case 'stomp': // the body drops as each foot plants
      return z - (1 - Math.abs(Math.cos(s.phase))) * vis.bob * r * walk;
  }
  return z + Math.abs(Math.sin(s.phase)) * vis.bob * r * walk;
}

/** How high a reared leg stands at share u of the windup: up, held, and down on the ground just as the blow lands. */
const lifted = (u) => smoothstep(0, ANIM.rear.up, u) * (1 - smoothstep(ANIM.rear.fall, 1, u));

/** What a giant does with its body in this state; one that is over keeps its act until the pose has settled. */
function actOf(s, state, S, acts) {
  if (acts?.[state]) return acts[state];
  return S.atk || s.atk < ANIM.rear.settled ? 'attack' : s.act;
}

/** The stamp it is about to land, or undefined. */
export const stampOf = (e) => (e.state === 'slam' || e.state === 'quake' ? ENEMIES[e.type][e.state] : undefined);

/** How far a giant that gets up out of the ground has come: 0..1; 0 while it lies there. */
export const risen = (e) => (e.state === 'lie' ? 0 : e.state === 'rise' ? smoothstep(...ANIM.rise.heave, 1 - e.st / e.stT) : 1);

/** Share of its height that is in the ground meanwhile. */
export const sunkOf = (e) => (1 - risen(e)) * (e.whole ? ANIM.rise.whole : ANIM.rise.deep);

/** Leaps pitch along the arc, a nest swells before its pack pours out, fuses pulse faster and faster, the slam rears up and hits. */
function actState(s, e, vis, lift, dt) {
  if (e.state === 'leap') {
    const vz = (lift - s.lift) / Math.max(dt, 1e-3);
    s.pitch = clamp(vz * ANIM.leapPitchGain, -ANIM.leapPitchMax, ANIM.leapPitchMax);
  } else if (e.state === 'fuse') {
    s.atk = 0.5 + 0.5 * Math.sin(s.stateT * (ANIM.fuseRate + ANIM.fuseAccel * s.stateT) * TAU * 0.25);
    s.glow = 1 + s.atk * ANIM.fuseGlow;
  } else if (e.state === 'stir') {
    const { wide, tall, throb, rate } = ANIM.stir, k = smoothstep(0, 1, 1 - e.st / e.stT), beat = throb * k * Math.sin(s.stateT * rate);
    s.sx *= 1 + wide * k + beat;
    s.sy *= 1 + tall * k - beat;
  } else if (stampOf(e)) {
    const { windup } = stampOf(e), k = smoothstep(0, windup, s.stateT), down = s.stateT >= windup;
    s.pitch = down ? ANIM.slamHit * (vis.poise ?? 1) : e.state === 'quake' ? ANIM.quakeRear * lifted(s.stateT / windup) : ENEMIES[e.type].slam.rears * k;
    s.atk = down ? 0 : s.act !== 'attack' ? lifted(s.stateT / windup) : k;
    s.glow = 1 + k;
  }
}

/** It listens to a sound (TRANCE): its head sinks, its legs give a little, it breathes slowly and hardly sways; each a little more or less than the next. */
function listens(s, e, poise, time) {
  const { bow, sag, sink, breath, rate, sway } = ANIM.listen, k = e.rapt, own = e.id || 0;
  s.sag = 0;
  if (!k) return;
  const air = Math.sin(time * rate + own), much = k * (0.6 + 0.8 * ((own * 0.754877) % 1));
  s.pitch -= much * bow * poise;
  if (s.act === 'attack') s.sag = much * sag;
  s.sy *= 1 - much * sink * lerp(0.4, 1, poise) + k * breath * air;
  s.roll += k * sway * poise * Math.sin(time * rate * 0.41 + own * 1.7);
}

/** Moves the stance s of e on by dt. mh: the height of its model. */
export function stepStance(s, e, map, dt, time, mh) {
  const def = ENEMIES[e.type], vis = VISUALS.enemies[e.type], r = def.radius * vis.scale, poise = vis.poise ?? 1; // the giants hardly bow
  const stunned = e.stun > 0, S = languageOf(e), hover = vis.gait === 'hover', facing = e.facing || 0;
  if (s.state !== e.state) { s.state = e.state; s.stateT = 0; }
  const turn = s.turned === null || dt <= 0 ? 0 : angleDiff(s.turned, facing) / dt, speed = Math.hypot(e.vx || 0, e.vy || 0);
  s.turned = facing;
  const walk = hover ? 1 : clamp(speed / Math.max(1, def.speed * ANIM.fullSweep), 0, 1);
  s.amp = stunned ? 0 : vis.legAmp * walk * (S.amp ?? 1) * s.stride;
  s.age += dt;
  s.stateT += dt;
  if (!stunned) advancePhase(s, hover ? vis.flapRate * dt : gaitStep(speed, s.amp * r, vis.maxGait, dt));
  s.lean += (clamp(-turn * vis.lean * walk, -ANIM.maxLean, ANIM.maxLean) - s.lean) * approach(ANIM.leanRate, dt);
  s.act = actOf(s, e.state, S, vis.acts);
  s.atk += ((S.atk || 0) - s.atk) * approach(vis.atkRate ?? ANIM.atkRate, dt);
  if (vis.gape) s.open += ((e.fires ? 1 : 0) - s.open) * approach(vis.gape, dt);
  const settle = vis.settle ? approach(vis.settle, dt) : 1; // the giants sink and bow slowly
  s.crouch += ((S.crouch ?? 1) - s.crouch) * settle;
  s.bow += ((S.pitch || 0) - s.bow) * settle;
  s.sx = r;
  s.sy = (vis.uniform ? r : def.height / mh) * lerp(1, s.crouch, poise);
  s.yaw = -facing;
  s.pitch = s.bow * poise;
  s.roll = s.lean + Math.sin(s.phase) * vis.sway * walk;
  s.glow = null;

  const lift = gaitLift(s, e, vis, r, speed, walk, time);
  actState(s, e, vis, lift, dt);
  s.lift = lift;
  const up = risen(e), low = sunkOf(e) * s.sy * mh;
  if (up < 1) s.pitch -= Math.sin(up * Math.PI) * ANIM.rise.tip;
  s.under = hover || vis.walksIn || e.walked ? 0 : (1 - clamp(s.age / ANIM.spawnRise, 0, 1)) * s.sy * mh;
  const ground = heightAt(map, e.x, e.y), flying = hover || (e.z || 0) > 1;
  s.x = e.x;
  s.z = e.y;
  s.y = (flying ? ground : wadeBase(map, s, e.x, e.y, ground, Math.min(def.height, VISUALS.wade.tallest), dt)) + lift - low;
  listens(s, e, poise, time);
  s.over = s.y - feetAt(map, e.x, e.y, def.height) - (e.z || 0);
}

/** Whoever lies in the ground or is on the way out of it, for those who draw them. */
export const inGround = ({ giant, rising }) => (giant?.asleep ? [giant.asleep, ...rising] : rising);

const stepOne = (world, e, dt) => stepStance(e.stance, e, world.map, dt, world.time, figureOf(e.type, bodyOf(e)).height);

/** A new machine that is met by its shape gets a stance; any other has none. */
export function takeStance(world, e) {
  if (!isShaped(ENEMIES[e.type])) return;
  e.stance = newStance((e.id * 2.399963) % TAU, e.state);
  stepOne(world, e, 0);
}

/** Those that are met by their shape move on in their stance. `fires`: a beam out of its mouth is on the way or burns. */
export function updateStances(world, dt) {
  for (const e of world.enemies) if (e.fires) e.fires = false;
  for (const { kind, owner } of world.hazards) if (kind === 'line' && owner?.stance) owner.fires = true;
  for (const e of world.enemies) if (e.stance && !e.dead) stepOne(world, e, dt);
  for (const e of inGround(world)) stepOne(world, e, dt);
}
