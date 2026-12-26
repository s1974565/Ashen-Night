// Moving bodies: the wanted heading becomes velocity, then the crowd is pushed apart (separation.js), kept out of buildings and does its contact damage.
import { ENEMIES, ENEMY_AI as AI, OBSTACLE_RULES } from '../../config/index.js';
import { approach, clamp, dist2 } from '../../core/math.js';
import { hitObstacle, wreckObstacle } from '../combat.js';
import { heldAtGate, nearestX } from '../sites.js';
import { crushObstacles, obstaclesNear, resolveObstacles, terrainSpeed } from '../terrain.js';
import { strike } from './attacks.js';
import { airborne, climbs, isBig, radiusOf, turnToward } from './body.js';
import { seen, steer } from './senses.js';
import { separate } from './separation.js';

const GROUND = []; // sturdy obstacles under a crusher this step
let groundReach = 0;

/** Apply S to the body: smoothed velocity (along the facing for slow turners), knockback, facing. */
export function integrate(world, e, def, dt) {
  let speed = (e.march ? AI.march.speed : def.speed) * steer.speed * e.slow;
  if (!def.flying && !e.abroad) speed *= terrainSpeed(world.map, e.x, e.y);
  let hx = steer.x, hy = steer.y;
  if (def.turnRate && !def.facesTarget) {
    turnToward(e, Math.atan2(steer.y, steer.x), def.turnRate * dt);
    hx = Math.cos(e.facing);
    hy = Math.sin(e.facing);
  }
  const a = approach(AI.steerRate, dt);
  e.vx += (hx * speed - e.vx) * a;
  e.vy += (hy * speed - e.vy) * a;
  e.x += (e.vx + e.kx) * dt;
  e.y += (e.vy + e.ky) * dt;
  const kd = approach(AI.knockDecay, dt);
  e.kx -= e.kx * kd;
  e.ky -= e.ky * kd;
}

/** Facing: turrets and gunners track their target; slow turners steer in integrate; the rest look where they go. */
export function face(e, def, dt) {
  if (def.facesTarget) turnToward(e, Math.atan2(seen.uy, seen.ux), def.turnRate * dt);
  else if (!def.turnRate && e.vx * e.vx + e.vy * e.vy > 25) e.facing = Math.atan2(e.vy, e.vx);
}

/** Whether e's body meets the player: nothing on the ground reaches a jump, but it climbs what the player stands on. */
function touchesPlayer(p, e, def, reach) {
  if (e.z - p.z > AI.contactZ) return false;
  return climbs(p, e, reach) || (e.z + def.height > p.z && dist2(e.x, e.y, p.x, p.y) < (reach + p.radius) ** 2);
}

/** Contact damage: the player (guarded by its immunity frames) and the enemy's own target. */
function contact(world, e, def) {
  if (def.damage <= 0 || e.stun > 0 || e.emerge > 0) return;
  const p = world.player;
  const reach = def.radius + AI.contactReach;
  if (p.iframes <= 0 && p.mode !== 'dropping' && touchesPlayer(p, e, def, reach)) {
    strike(world, p, 'player', def.damage, e, AI.contactKnock, true);
  }
  const t = e.target;
  if (!t || e.atkCd > 0 || e.z > AI.contactZ || dist2(e.x, e.y, nearestX(t, e.x), t.y) >= (reach + radiusOf(t)) ** 2) return;
  e.atkCd = AI.contactRate;
  strike(world, t, e.tk, def.damage, e, AI.contactKnock);
  if (e.tk === 'site') world.events.emit('structureHit', { x: e.x, y: e.y, kind: t.kind, name: t.name });
}

function underFoot(o, d) {
  if (d < groundReach && o.hp < Infinity) GROUND.push(o);
}

/**
 * Crushers break what they walk into: everything up to their crush tier (OBSTACLE_RULES.crushTier) flattens at once;
 * with `grind` the sturdier things they overlap are worn down too.
 */
function crush(world, e, def, dt) {
  const c = def.crush;
  if (c.while && e.state !== c.while) return;
  const reach = def.radius + AI.crushReach;
  for (const o of crushObstacles(world.map, e.x, e.y, reach, OBSTACLE_RULES.crushTier[e.type] ?? 0, e.type)) wreckObstacle(world, o, e.type);
  if (!c.grind) return;
  GROUND.length = 0;
  groundReach = reach;
  obstaclesNear(world.map, e.x, e.y, reach, underFoot);
  for (const o of GROUND) hitObstacle(world, o, c.grind * dt, e.type, e.x, e.y, 'raw');
  GROUND.length = 0;
}

/** A barricade between a machine and what it is after: it bites its way through. After the player only the big ones do, too wide for the openings. */
function gnaw(world, e, def) {
  const o = e.blocked, t = e.target ?? (isBig(def) ? world.player : null);
  if (!o.gnawed || !t || e.atkCd > 0 || def.damage <= 0 || e.stun > 0 || e.emerge > 0) return;
  if ((o.x - e.x) * (t.x - e.x) + (o.y - e.y) * (t.y - e.y) <= 0) return; // behind it
  e.atkCd = AI.contactRate;
  hitObstacle(world, o, def.damage * world.diff.enemyDmg, e.type, e.x, e.y, 'raw');
}

/** A closed gate in its way: whatever it was after, it takes that gate on first. */
function stopAtGate(world, e, def) {
  const gate = heldAtGate(world, e, def.radius);
  if (!gate || gate.sealed) return;
  e.target = gate;
  e.tk = 'site';
}

/** Separate the swarm, crush and keep bodies out of buildings, keep them inside bounds, then apply contact damage. */
export function settle(world, dt) {
  const { grid, enemies: list, bigEnemies: big } = world, { w, h } = world.arena;
  big.length = 0;
  for (const e of list) if (!e.dead && isBig(ENEMIES[e.type])) big.push(e);
  separate(world);
  grid.clear();
  for (const e of list) if (!e.dead && !isBig(ENEMIES[e.type])) grid.insert(e);
  for (const e of list) {
    if (e.dead) continue;
    const def = ENEMIES[e.type];
    const mobile = !def.static && !airborne(e, def);
    if (def.crush && mobile) crush(world, e, def, dt);
    e.blocked = mobile && !def.flying && !def.strides ? resolveObstacles(world.map, e, def.radius) : null; // what is in its way
    if (e.blocked) gnaw(world, e, def);
    if (world.defence && mobile && !def.flying && !def.strides) stopAtGate(world, e, def);
    if (!e.abroad) {
      e.x = clamp(e.x, -AI.bounds, w + AI.bounds);
      e.y = clamp(e.y, -AI.bounds, h + AI.bounds);
    }
    contact(world, e, def);
  }
}
