// The light machines: runners, pouncers, living bombs and fliers.
import { DESTRUCTION, ENEMY_AI as AI } from '../../config/index.js';
import { clamp, lerp, approach, norm } from '../../core/math.js';
import { explode } from '../combat.js';
import { atDome, leapLeft } from '../domes.js';
import { addHazard } from '../hazards.js';
import { walledOff } from '../terrain.js';
import { blast, circleAt, impactAt } from './attacks.js';
import { climbs, roll, setState } from './body.js';
import { latch } from '../grip.js';
import { inReach, seek, seen, sidestep, steer } from './senses.js';

export function chase(world, e, def) {
  seek(world, e, def);
  if (def.weave) sidestep(e, Math.sin(e.wob * def.weave.freq) * def.weave.amp);
  if (inReach(def)) steer.speed = AI.reachSpeed;
}

export function leaper(world, e, def, dt) {
  if (e.state === 'move') {
    seek(world, e, def);
    if (seen.d < def.stalkRange) sidestep(e, def.orbit);
    if (e.cd <= 0 && seen.ok && seen.d < def.maxLeap && !walledOff(world.map, e.x, e.y, seen.x, seen.y)) startPounce(world, e, def);
  } else if (e.state === 'windup') {
    steer.speed = 0;
    if (e.st <= 0) {
      beforeDomes(world, e);
      e.sx = e.x;
      e.sy = e.y;
      setState(e, 'leap', e.airT);
      world.events.emit('leap', { x: e.x, y: e.y, tx: e.tx, ty: e.ty });
    }
  } else if (e.state === 'leap') {
    const s = clamp(1 - e.st / e.airT, 0, 1);
    e.x = lerp(e.sx, e.tx, s);
    e.y = lerp(e.sy, e.ty, s);
    e.z = 4 * def.apex * s * (1 - s);
    if (e.st <= 0) {
      e.z = 0;
      impactAt(world, circleAt(e.x, e.y, def.splash), def.leapDamage, def.knock, 'leap');
      setState(e, 'recover', def.recover);
    }
    return true;
  } else if (e.state === 'recover') {
    steer.speed = def.recoverSpeed;
    if (e.st <= 0) { setState(e, 'move'); e.cd = roll(world, def.cooldown); }
  }
  return false;
}

/** A dome has gone up since it picked its place: it comes down in front of that. */
function beforeDomes(world, e) {
  const left = leapLeft(world, e, e.tx, e.ty);
  if (left >= 1) return;
  e.tx = e.x + (e.tx - e.x) * left;
  e.ty = e.y + (e.ty - e.y) * left;
}

/** Lock a landing point ahead of the target (within reach) and show it for the whole windup and flight. */
function startPounce(world, e, def) {
  const t = seen.t;
  const dx = seen.x + (t.vx || 0) * def.lead - e.x, dy = seen.y + (t.vy || 0) * def.lead - e.y;
  const short = t.half ? seen.r + def.radius : 0; // it comes down in front of a gate, not on it
  const [lx, ly] = norm(dx, dy), far = Math.min(def.maxLeap, Math.max(0, Math.hypot(dx, dy) - short));
  const reach = far * leapLeft(world, e, e.x + lx * far, e.y + ly * far);
  e.tx = e.x + lx * reach;
  e.ty = e.y + ly * reach;
  e.facing = Math.atan2(ly, lx);
  e.vx = e.vy = 0;
  latch(world, e);
  const hz = addHazard(world, { kind: 'circle', x: e.tx, y: e.ty, r: def.splash, t: def.windup + def.air,
    damage: 0, visualOnly: true, owner: e, source: 'leap' });
  e.airT = hz.total - def.windup;
  setState(e, 'windup', def.windup);
}

export function bomber(world, e, def) {
  if (e.state === 'fuse') {
    steer.speed = 0;
    if (e.st <= 0) detonate(world, e, def);
    return;
  }
  chase(world, e, def);
  const near = def.radius + def.fuseRange;
  if (e.atWall || atDome(world, e) || (seen.ok && (seen.d <= seen.r + near || (seen.kind === 'player' && climbs(seen.t, e, near))))) lightFuse(world, e, def);
}

/** It lies in wait: feet that come near light its fuse, unless they pass high above it. */
export function mine(world, e, def) {
  if (e.state === 'fuse') {
    if (e.st <= 0) detonate(world, e, def);
  } else if (seen.ok && seen.d <= seen.r + def.radius + def.fuseRange && !(seen.t.z > def.clears)) lightFuse(world, e, def);
}

function lightFuse(world, e, def) {
  e.tx = e.x;
  e.ty = e.y;
  e.vx = e.vy = 0;
  const hz = addHazard(world, { kind: 'circle', x: e.x, y: e.y, r: def.blast.r, t: def.fuse,
    damage: 0, visualOnly: true, owner: e, source: e.type, big: true });
  setState(e, 'fuse', hz.total);
  world.events.emit('fuse', { x: e.x, y: e.y, enemy: e.type, r: def.blast.r, t: hz.total });
}

function detonate(world, e, def) {
  const b = def.blast;
  e.dead = true;
  e.spent = true; // no kill credit, no death pop
  blast(world, circleAt(e.tx, e.ty, b.r), b.damage, b.knock);
  explode(world, e.tx, e.ty, b.r, b.enemyDamage, { ap: def.ap, knock: b.knock, source: e.type, friendly: false, owner: DESTRUCTION.envOwner });
}

export function flyer(world, e, def, dt) {
  const [lo, hi] = def.altitude;
  let wantZ = lerp(lo, hi, 0.5 + 0.5 * Math.sin(e.wob * def.bob));
  if (e.state === 'move') {
    seek(world, e, def);
    sidestep(e, Math.sin(e.wob * def.swoop.freq) * def.swoop.amp);
    if (e.cd <= 0 && seen.ok && seen.d < def.diveRange) {
      e.dirX = seen.ux;
      e.dirY = seen.uy;
      latch(world, e);
      setState(e, 'dive', def.dive);
    }
  } else if (e.state === 'dive') {
    steer.x = e.dirX;
    steer.y = e.dirY;
    steer.speed = def.diveSpeed;
    wantZ = def.diveZ;
    if (e.st <= 0) setState(e, 'climb', def.climb);
  } else {
    seek(world, e, def); // climb
    if (e.st <= 0) { setState(e, 'move'); e.cd = roll(world, def.cooldown); }
  }
  e.z += (wantZ - e.z) * approach(def.zRate, dt);
}
