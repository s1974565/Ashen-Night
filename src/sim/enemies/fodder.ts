import type { EnemyDef, Owner, Player, Enemy, World } from '../types.ts';
// The light machines: runners, pouncers, living bombs and fliers.
import { DESTRUCTION, ENEMY_AI as AI } from '../../config/index.ts';
import { clamp, lerp, approach, norm } from '../../core/math.ts';
import { explode } from '../combat.ts';
import { atDome, leapLeft } from '../domes.ts';
import { addHazard } from '../hazards.ts';
import { walledOff } from '../terrain.ts';
import { blast, circleAt, impactAt } from './attacks.ts';
import { climbs, roll, setState } from './body.ts';
import { latch } from '../grip.ts';
import { inReach, seek, seen, sidestep, steer } from './senses.ts';

export function chase(world: World, enemy: Enemy, def: EnemyDef) {
  seek(world, enemy, def);
  if (def.weave) sidestep(enemy, Math.sin(enemy.wob * def.weave.freq) * def.weave.amp);
  if (inReach(def)) steer.speed = AI.reachSpeed;
}

export function leaper(world: World, enemy: Enemy, def: EnemyDef<'leaper'>, dt: number) {
  if (enemy.state === 'move') {
    seek(world, enemy, def);
    if (seen.d < def.stalkRange) sidestep(enemy, def.orbit);
    if (enemy.cd <= 0 && seen.ok && seen.d < def.maxLeap && !walledOff(world.map, enemy.x, enemy.y, seen.x, seen.y)) startPounce(world, enemy, def);
  } else if (enemy.state === 'windup') {
    steer.speed = 0;
    if (enemy.st <= 0) {
      beforeDomes(world, enemy);
      enemy.sx = enemy.x;
      enemy.sy = enemy.y;
      setState(enemy, 'leap', enemy.airT);
      world.events.emit('leap', { x: enemy.x, y: enemy.y, tx: enemy.tx, ty: enemy.ty });
    }
  } else if (enemy.state === 'leap') {
    const progress = clamp(1 - enemy.st / enemy.airT, 0, 1);
    enemy.x = lerp(enemy.sx, enemy.tx, progress);
    enemy.y = lerp(enemy.sy, enemy.ty, progress);
    enemy.z = 4 * def.apex * progress * (1 - progress);
    if (enemy.st <= 0) {
      enemy.z = 0;
      impactAt(world, circleAt(enemy.x, enemy.y, def.splash), def.leapDamage, def.knock, 'leap');
      setState(enemy, 'recover', def.recover);
    }
    return true;
  } else if (enemy.state === 'recover') {
    steer.speed = def.recoverSpeed;
    if (enemy.st <= 0) { setState(enemy, 'move'); enemy.cd = roll(world, def.cooldown); }
  }
  return false;
}

/** A dome has gone up since it picked its place: it comes down in front of that. */
function beforeDomes(world: World, enemy: Enemy) {
  const left = leapLeft(world, enemy, enemy.tx, enemy.ty);
  if (left >= 1) return;
  enemy.tx = enemy.x + (enemy.tx - enemy.x) * left;
  enemy.ty = enemy.y + (enemy.ty - enemy.y) * left;
}

/** Lock a landing point ahead of the target (within reach) and show it for the whole windup and flight. */
function startPounce(world: World, enemy: Enemy, def: EnemyDef<'leaper'>) {
  const target = seen.t!;
  const dx = seen.x + (target.vx || 0) * def.lead - enemy.x, dy = seen.y + (target.vy || 0) * def.lead - enemy.y;
  const short = target.half ? seen.r + def.radius : 0; // it comes down in front of a gate, not on it
  const [lx, ly] = norm(dx, dy), far = Math.min(def.maxLeap, Math.max(0, Math.hypot(dx, dy) - short));
  const reach = far * leapLeft(world, enemy, enemy.x + lx * far, enemy.y + ly * far);
  enemy.tx = enemy.x + lx * reach;
  enemy.ty = enemy.y + ly * reach;
  enemy.facing = Math.atan2(ly, lx);
  enemy.vx = enemy.vy = 0;
  latch(world, enemy);
  const hz = addHazard(world, { kind: 'circle', x: enemy.tx, y: enemy.ty, r: def.splash, t: def.windup + def.air,
    damage: 0, visualOnly: true, owner: enemy, source: 'leap' });
  enemy.airT = hz.total - def.windup;
  setState(enemy, 'windup', def.windup);
}

export function bomber(world: World, enemy: Enemy, def: EnemyDef<'bomber'>) {
  if (enemy.state === 'fuse') {
    steer.speed = 0;
    if (enemy.st <= 0) detonate(world, enemy, def);
    return;
  }
  chase(world, enemy, def);
  const near = def.radius + def.fuseRange;
  if (enemy.atWall || atDome(world, enemy) || (seen.ok && (seen.d <= seen.r + near || (seen.kind === 'player' && climbs(seen.t as Player, enemy, near))))) lightFuse(world, enemy, def);
}

/** It lies in wait: feet that come near light its fuse, unless they pass high above it. */
export function mine(world: World, enemy: Enemy, def: EnemyDef<'mine'>) {
  if (enemy.state === 'fuse') {
    if (enemy.st <= 0) detonate(world, enemy, def);
  } else if (seen.ok && seen.d <= seen.r + def.radius + def.fuseRange && !(seen.t!.z! > def.clears)) lightFuse(world, enemy, def);
}

function lightFuse(world: World, enemy: Enemy, def: EnemyDef<'bomber' | 'mine'>) {
  enemy.tx = enemy.x;
  enemy.ty = enemy.y;
  enemy.vx = enemy.vy = 0;
  const hz = addHazard(world, { kind: 'circle', x: enemy.x, y: enemy.y, r: def.blast.r, t: def.fuse,
    damage: 0, visualOnly: true, owner: enemy, source: enemy.type, big: true });
  setState(enemy, 'fuse', hz.total);
  world.events.emit('fuse', { x: enemy.x, y: enemy.y, enemy: enemy.type, r: def.blast.r, t: hz.total });
}

function detonate(world: World, enemy: Enemy, def: EnemyDef<'bomber' | 'mine'>) {
  const otherBlast = def.blast;
  enemy.dead = true;
  enemy.spent = true; // no kill credit, no death pop
  blast(world, circleAt(enemy.tx, enemy.ty, otherBlast.r), otherBlast.damage, otherBlast.knock);
  explode(
    world, enemy.tx, enemy.ty, otherBlast.r, otherBlast.enemyDamage,
    { ap: def.ap, knock: otherBlast.knock, source: enemy.type, friendly: false, owner: DESTRUCTION.envOwner as Owner }
  );
}

export function flyer(world: World, enemy: Enemy, def: EnemyDef<'flyer'>, dt: number) {
  const [lo, hi] = def.altitude;
  let wantZ = lerp(lo, hi, 0.5 + 0.5 * Math.sin(enemy.wob * def.bob));
  if (enemy.state === 'move') {
    seek(world, enemy, def);
    sidestep(enemy, Math.sin(enemy.wob * def.swoop.freq) * def.swoop.amp);
    if (enemy.cd <= 0 && seen.ok && seen.d < def.diveRange) {
      enemy.dirX = seen.ux;
      enemy.dirY = seen.uy;
      latch(world, enemy);
      setState(enemy, 'dive', def.dive);
    }
  } else if (enemy.state === 'dive') {
    steer.x = enemy.dirX;
    steer.y = enemy.dirY;
    steer.speed = def.diveSpeed;
    wantZ = def.diveZ;
    if (enemy.st <= 0) setState(enemy, 'climb', def.climb);
  } else {
    seek(world, enemy, def); // climb
    if (enemy.st <= 0) { setState(enemy, 'move'); enemy.cd = roll(world, def.cooldown); }
  }
  enemy.z += (wantZ - enemy.z) * approach(def.zRate, dt);
}
