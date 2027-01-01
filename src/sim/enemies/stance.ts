import type { Stance, Enemy, World } from '../types.ts';
import type { GameMap } from '../terrain.ts';
// How a machine of the swarm holds itself: its gait, how it leans, rears, bows and opens its mouth, step by step. The drawing takes its pose from here (render/units/enemies.ts), and whoever shoots at a large one
// meets it in the same (combat/shapes.ts): those carry their stance (`e.stance`) and the simulation moves it on; for the many small ones the drawing does, where they show.
import { ENEMIES, VISUALS } from '../../config/index.ts';
import { TAU, angleDiff, approach, clamp, lerp, smoothstep } from '../../core/math.ts';
import { bodyOf, figureOf, isShaped } from '../../models/figure.ts';
import { advancePhase, gaitStep, wadeBase } from '../gait.ts';
import { feetAt, heightAt } from '../terrain.ts';

const ANIM = VISUALS.enemyAnim;
type AnimState = { amp?: number; atk?: number; pitch?: number; crouch?: number; glow?: number };
const NO_STATE: AnimState = {};

/** What is remembered of a stance, and where that puts the body: x, y (up), z, yaw, over (how far y is over its foot as the simulation has it), under (how deep in the ground it is drawn as it climbs out), pitch, roll, sx, sy, amp; phase: of its walk; atk: how far its attack has come, as `act` shows it, sag: how much less of that shows as it listens; open: how far the mouth of a giant is (`gape` in VISUALS.enemies), and with it how much of its weak belt is bare; glow: × its glow in place of that of its state, or null. */
export const newStance = (phase: number, state: string): Stance => ({
  phase, state, stateT: 0, age: 0, turned: null, lean: 0, atk: 0, act: 'attack', open: 0, crouch: 1, bow: 0, wade: 0, stride: 1, lift: 0,
  x: 0, y: 0, z: 0, over: 0, under: 0, yaw: 0, pitch: 0, roll: 0, sx: 1, sy: 1, amp: 0, sag: 0, glow: null,
});

/** Its body language: that of its state, or of a stunned one. */
export const languageOf = (enemy: Enemy): AnimState => (enemy.stun > 0 ? ANIM.states.stagger : (VISUALS.enemies[enemy.type].states as Record<string, AnimState> | undefined)?.[enemy.state] ?? (ANIM.states as Record<string, AnimState>)[enemy.state]) || NO_STATE;

/** Lift off the ground from the gait (units), with the pitch that goes with it. */
function gaitLift(stance: Stance, enemy: Enemy, vis: typeof VISUALS.enemies[string], radius: number, speed: number, walk: number, time: number) {
  const height = enemy.z || 0;
  switch (vis.gait) {
    case 'hover':
      stance.pitch -= clamp(speed * ANIM.hoverTilt, 0, ANIM.hoverTiltMax); // dip the nose into flight
      return (height > 0 ? height : vis.hover!) + Math.sin(time * ANIM.hoverBobRate + (enemy.id || 0)) * vis.bob * radius; // sim altitude, or a hover fallback
    case 'hop': { // the feet push off together and swing forward in the air: up for that half of the cycle, as high as the step is long
      const stride = stance.amp / vis.legAmp;
      stance.pitch -= Math.cos(stance.phase) * vis.hop! * stride;
      return height + Math.max(0, -Math.sin(stance.phase)) * vis.bob * radius * stride;
    }
    case 'gallop':
      stance.pitch += Math.sin(stance.phase * 2) * vis.gallop! * walk;
      break;
    case 'stomp': // the body drops as each foot plants
      return height - (1 - Math.abs(Math.cos(stance.phase))) * vis.bob * radius * walk;
  }
  return height + Math.abs(Math.sin(stance.phase)) * vis.bob * radius * walk;
}

/** How high a reared leg stands at share u of the windup: up, held, and down on the ground just as the blow lands. */
const lifted = (progress: number) => smoothstep(0, ANIM.rear.up, progress) * (1 - smoothstep(ANIM.rear.fall, 1, progress));

/** What a giant does with its body in this state; one that is over keeps its act until the pose has settled. */
function actOf(stance: Stance, state: string, animation: AnimState, acts: Record<string, string> | undefined) {
  if (acts?.[state]) return acts[state];
  return animation.atk || stance.atk < ANIM.rear.settled ? 'attack' : stance.act;
}

/** The stamp it is about to land, or undefined. */
export const stampOf = (enemy: Enemy) => (enemy.state === 'slam' || enemy.state === 'quake' ? ENEMIES[enemy.type][enemy.state] : undefined);

/** How far a giant that gets up out of the ground has come: 0..1; 0 while it lies there. */
export const risen = (enemy: Enemy) => (enemy.state === 'lie' ? 0 : enemy.state === 'rise' ? smoothstep(...ANIM.rise.heave, 1 - enemy.st / enemy.stT) : 1);

/** Share of its height that is in the ground meanwhile. */
export const sunkOf = (enemy: Enemy) => (1 - risen(enemy)) * (enemy.whole ? ANIM.rise.whole : ANIM.rise.deep);

/** Leaps pitch along the arc, a nest swells before its pack pours out, fuses pulse faster and faster, the slam rears up and hits. */
function actState(stance: Stance, enemy: Enemy, vis: typeof VISUALS.enemies[string], lift: number, dt: number) {
  if (enemy.state === 'leap') {
    const vz = (lift - stance.lift) / Math.max(dt, 1e-3);
    stance.pitch = clamp(vz * ANIM.leapPitchGain, -ANIM.leapPitchMax, ANIM.leapPitchMax);
  } else if (enemy.state === 'fuse') {
    stance.atk = 0.5 + 0.5 * Math.sin(stance.stateT * (ANIM.fuseRate + ANIM.fuseAccel * stance.stateT) * TAU * 0.25);
    stance.glow = 1 + stance.atk * ANIM.fuseGlow;
  } else if (enemy.state === 'stir') {
    const { wide, tall, throb, rate } = ANIM.stir, progress = smoothstep(0, 1, 1 - enemy.st / enemy.stT), beat = throb * progress * Math.sin(stance.stateT * rate);
    stance.sx *= 1 + wide * progress + beat;
    stance.sy *= 1 + tall * progress - beat;
  } else if (stampOf(enemy)) {
    const { windup } = stampOf(enemy)!, progress = smoothstep(0, windup, stance.stateT), down = stance.stateT >= windup;
    stance.pitch = down ? ANIM.slamHit * (vis.poise ?? 1) : enemy.state === 'quake' ? ANIM.quakeRear * lifted(stance.stateT / windup) : ENEMIES[enemy.type].slam!.rears * progress;
    stance.atk = down ? 0 : stance.act !== 'attack' ? lifted(stance.stateT / windup) : progress;
    stance.glow = 1 + progress;
  }
}

/** It listens to a sound (TRANCE): its head sinks, its legs give a little, it breathes slowly and hardly sways; each a little more or less than the next. */
function listens(stance: Stance, enemy: Enemy, poise: number, time: number) {
  const { bow, sag, sink, breath, rate, sway } = ANIM.listen, progress = enemy.rapt, own = enemy.id || 0;
  stance.sag = 0;
  if (!progress) return;
  const air = Math.sin(time * rate + own), much = progress * (0.6 + 0.8 * ((own * 0.754877) % 1));
  stance.pitch -= much * bow * poise;
  if (stance.act === 'attack') stance.sag = much * sag;
  stance.sy *= 1 - much * sink * lerp(0.4, 1, poise) + progress * breath * air;
  stance.roll += progress * sway * poise * Math.sin(time * rate * 0.41 + own * 1.7);
}

/** Moves the stance s of e on by dt. mh: the height of its model. */
export function stepStance(stance: Stance, enemy: Enemy, map: GameMap, dt: number, time: number, mh: number) {
  const def = ENEMIES[enemy.type], vis = VISUALS.enemies[enemy.type], radius = def.radius * vis.scale, poise = vis.poise ?? 1; // the giants hardly bow
  const stunned = enemy.stun > 0, animation = languageOf(enemy), hover = vis.gait === 'hover', facing = enemy.facing || 0;
  if (stance.state !== enemy.state) { stance.state = enemy.state; stance.stateT = 0; }
  const turn = stance.turned === null || dt <= 0 ? 0 : angleDiff(stance.turned, facing) / dt, speed = Math.hypot(enemy.vx || 0, enemy.vy || 0);
  stance.turned = facing;
  const walk = hover ? 1 : clamp(speed / Math.max(1, def.speed * ANIM.fullSweep), 0, 1);
  stance.amp = stunned ? 0 : vis.legAmp * walk * (animation.amp ?? 1) * stance.stride;
  stance.age += dt;
  stance.stateT += dt;
  if (!stunned) advancePhase(stance, hover ? vis.flapRate! * dt : gaitStep(speed, stance.amp * radius, vis.maxGait, dt));
  stance.lean += (clamp(-turn * vis.lean * walk, -ANIM.maxLean, ANIM.maxLean) - stance.lean) * approach(ANIM.leanRate, dt);
  stance.act = actOf(stance, enemy.state, animation, vis.acts);
  stance.atk += ((animation.atk || 0) - stance.atk) * approach(vis.atkRate ?? ANIM.atkRate, dt);
  if (vis.gape) stance.open += ((enemy.fires ? 1 : 0) - stance.open) * approach(vis.gape, dt);
  const settle = vis.settle ? approach(vis.settle, dt) : 1; // the giants sink and bow slowly
  stance.crouch += ((animation.crouch ?? 1) - stance.crouch) * settle;
  stance.bow += ((animation.pitch || 0) - stance.bow) * settle;
  stance.sx = radius;
  stance.sy = (vis.uniform ? radius : def.height / mh) * lerp(1, stance.crouch, poise);
  stance.yaw = -facing;
  stance.pitch = stance.bow * poise;
  stance.roll = stance.lean + Math.sin(stance.phase) * vis.sway * walk;
  stance.glow = null;

  const lift = gaitLift(stance, enemy, vis, radius, speed, walk, time);
  actState(stance, enemy, vis, lift, dt);
  stance.lift = lift;
  const up = risen(enemy), low = sunkOf(enemy) * stance.sy * mh;
  if (up < 1) stance.pitch -= Math.sin(up * Math.PI) * ANIM.rise.tip;
  stance.under = def.static || hover || vis.walksIn || enemy.walked ? 0 : (1 - clamp(stance.age / ANIM.spawnRise, 0, 1)) * stance.sy * mh;
  const ground = heightAt(map, enemy.x, enemy.y), flying = hover || (enemy.z || 0) > 1;
  stance.x = enemy.x;
  stance.z = enemy.y;
  stance.y = (flying ? ground : wadeBase(map, stance, enemy.x, enemy.y, ground, Math.min(def.height, VISUALS.wade.tallest), dt)) + lift - low;
  listens(stance, enemy, poise, time);
  stance.over = stance.y - feetAt(map, enemy.x, enemy.y, def.height) - (enemy.z || 0);
}

/** Whoever lies in the ground or is on the way out of it, for those who draw them. */
export const inGround = ({ giant, rising }: World) => (giant?.asleep ? [giant.asleep, ...rising] : rising);

const stepOne = (world: World, enemy: Enemy, dt: number) => stepStance(enemy.stance!, enemy, world.map, dt, world.time, figureOf(enemy.type, bodyOf(enemy)).height);

/** A new machine that is met by its shape gets a stance; any other has none. */
export function takeStance(world: World, enemy: Enemy) {
  if (!isShaped(ENEMIES[enemy.type])) return;
  enemy.stance = newStance((enemy.id * 2.399963) % TAU, enemy.state);
  stepOne(world, enemy, 0);
}

/** Those that are met by their shape move on in their stance. `fires`: a beam out of its mouth is on the way or burns. */
export function updateStances(world: World, dt: number) {
  for (const enemy of world.enemies) if (enemy.fires) enemy.fires = false;
  for (const { kind, owner } of world.hazards) if (kind === 'line' && owner?.stance) owner.fires = true;
  for (const enemy of world.enemies) if (enemy.stance && !enemy.dead) stepOne(world, enemy, dt);
  for (const enemy of inGround(world)) stepOne(world, enemy, dt);
}
