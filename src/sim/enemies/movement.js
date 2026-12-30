// Moving bodies: the wanted heading becomes velocity, then the crowd is pushed apart (separation.js), kept out of buildings and does its contact damage.
import { ENEMIES, ENEMY_AI as AI, OBSTACLE_RULES } from '../../config/index.js';
import { nearestOn } from '../../core/gate.js';
import { approach, clamp, dist2 } from '../../core/math.js';
import { hitObstacle, wreckObstacle } from '../combat.js';
import { biteDome, domeAgainst, heldAtDome } from '../domes.js';
import { standInTheWay } from '../quarry.js';
import { heldAtGate } from '../sites.js';
import { crushObstacles, feetAt, heightAt, obstaclesNear, onBrow, resolveObstacles, terrainSpeed } from '../terrain.js';
import { strike } from './attacks.js';
import { airborne, climbs, isBig, radiusOf, turnToward } from './body.js';
import { latch, latchWall, isBusy } from '../grip.js';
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

/** Is what stands `up` over the ground at (x, y) within e's height? Nobody bites through a bridge. */
const level = (world, e, def, x, y, up = 0) => !world.map.decks || heightAt(world.map, x, y) + up - feetAt(world.map, e.x, e.y, def.height) - e.z < def.height + AI.contactZ;

/** Whether e's body meets the player: nothing on the ground reaches a jump, but it climbs what the player stands on. */
function touchesPlayer(p, e, def, reach) {
  if (e.z - p.z > AI.contactZ) return false;
  return climbs(p, e, reach) || (e.z + def.height > p.z && dist2(e.x, e.y, p.x, p.y) < (reach + p.radius) ** 2);
}

/** Contact damage: the player (guarded by its immunity frames) and the enemy's own target. */
function contact(world, e, def) {
  if (def.damage <= 0 || e.stun > 0 || e.emerge > 0 || e.rapt > 0) return;
  const p = world.player;
  const reach = def.radius + AI.contactReach;
  if (p.iframes <= 0 && p.mode !== 'dropping' && touchesPlayer(p, e, def, reach) && level(world, e, def, p.x, p.y, p.z)) {
    strike(world, p, 'player', def.damage, e, AI.contactKnock, true);
    if (!e.target) latch(world, e);
  }
  const t = e.target;
  if (!t || t.wall || e.atkCd > 0 || e.z > AI.contactZ) return;
  const at = nearestOn(t, e.x, e.y);
  if (domeAgainst(world, at.x, at.y, e)) return;
  if (dist2(e.x, e.y, at.x, at.y) >= (reach + radiusOf(t)) ** 2 || (e.tk === 'ally' && !level(world, e, def, t.x, t.y))) return;
  e.atkCd = AI.contactRate;
  latch(world, e);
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

/** A barricade between a machine and what it is after: it bites its way through. After the player only the big ones do, too wide for the openings, and all where there is no way round. */
function gnaw(world, e, def) {
  const o = e.blocked, t = e.target ?? (isBig(def) || o.seals ? world.player : null);
  if (!o.gnawed || !t || e.atkCd > 0 || def.damage <= 0 || e.stun > 0 || e.emerge > 0 || e.rapt > 0) return;
  if ((o.x - e.x) * (t.x - e.x) + (o.y - e.y) * (t.y - e.y) <= 0) return; // behind it
  e.atkCd = AI.contactRate;
  latchWall(world, e, o);
  hitObstacle(world, o, def.damage * world.diff.enemyDmg, e.type, e.x, e.y, 'raw');
}

/** A closed gate in its way: whatever it was after, it takes that gate on first. */
function stopAtGate(world, e, def) {
  const gate = heldAtGate(world, e, def.radius);
  if (!gate || gate.sealed || e.target === gate || isBusy(world, e)) return;
  e.target = gate;
  e.tk = 'site';
}

/** Does it leave the valley's floor? After a player who is up on the slopes, until it is down again. */
const scales = ({ map, player: p }, e) => (p.high && e.tk === 'player' && dist2(e.x, e.y, p.x, p.y) < AI.scales ** 2) || (e.scales && onBrow(map, e.x, e.y));

/** Separate the swarm, crush and keep bodies out of buildings and domes, keep them inside bounds, then apply contact damage. */
export function settle(world, dt) {
  const { grid, enemies: list, bigEnemies: big } = world, { w, h } = world.arena;
  big.length = 0;
  for (const e of list) if (!e.dead && isBig(ENEMIES[e.type])) big.push(e);
  separate(world);
  grid.clear();
  for (const e of list) if (!e.dead && !isBig(ENEMIES[e.type])) grid.insert(e);
  standInTheWay(world);
  for (const e of list) {
    if (e.dead) continue;
    const def = ENEMIES[e.type];
    const mobile = !def.static && !airborne(e, def);
    if (def.crush && mobile) crush(world, e, def, dt);
    if (world.map.steep && mobile) e.scales = scales(world, e);
    e.blocked = mobile && !def.flying && !def.strides ? resolveObstacles(world.map, e, def.radius, -1, false, e.scales) : null; // what is in its way
    if (e.blocked) gnaw(world, e, def);
    if (def.strides && mobile && !e.abroad && !e.prowl) world.nav.wide.keep(e);
    const dome = world.domes.length && mobile ? heldAtDome(world, e, def.radius) : null;
    if (dome) {
      biteDome(world, e, (e.blocked = dome));
      e.leant = world.time;
    }
    if (world.defence && mobile && !def.flying && !def.strides) stopAtGate(world, e, def);
    if (!e.abroad) {
      e.x = clamp(e.x, -AI.bounds, w + AI.bounds);
      e.y = clamp(e.y, -AI.bounds, h + AI.bounds);
    }
    contact(world, e, def);
  }
}
