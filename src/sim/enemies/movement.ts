import type { Mix, EnemyDef, Player, Enemy, World } from '../types.ts';
import type { Obstacle } from '../terrain.ts';
// Moving bodies: the wanted heading becomes velocity, then the crowd is pushed apart (separation.ts), kept out of buildings and does its contact damage.
import { ENEMIES, ENEMY_AI as AI, OBSTACLE_RULES } from '../../config/index.ts';
import { nearestOn } from '../../core/world/gate.ts';
import { approach, clamp, dist2 } from '../../core/math.ts';
import { hitObstacle, wreckObstacle } from '../combat.ts';
import { biteDome, domeAgainst, heldAtDome } from '../domes.ts';
import { standInTheWay } from '../quarry.ts';
import { heldAtGate } from '../sites.ts';
import { crushObstacles, feetAt, heightAt, obstaclesNear, onBrow, resolveObstacles, terrainSpeed } from '../terrain.ts';
import { strike } from './attacks.ts';
import { airborne, climbs, isBig, radiusOf, turnToward } from './body.ts';
import { latch, latchWall, isBusy } from '../grip.ts';
import { seen, steer } from './senses.ts';
import { separate } from './separation.ts';

const GROUND: Obstacle[] = []; // sturdy obstacles under a crusher this step
let groundReach = 0;

/** Apply S to the body: smoothed velocity (along the facing for slow turners), knockback, facing. */
export function integrate(world: World, enemy: Enemy, def: EnemyDef, dt: number) {
  let speed = (enemy.march ? AI.march.speed : def.speed) * steer.speed * enemy.slow;
  if (!def.flying && !enemy.abroad) speed *= terrainSpeed(world.map, enemy.x, enemy.y);
  let hx = steer.x, hy = steer.y;
  if (def.turnRate && !def.facesTarget) {
    turnToward(enemy, Math.atan2(steer.y, steer.x), def.turnRate * dt);
    hx = Math.cos(enemy.facing);
    hy = Math.sin(enemy.facing);
  }
  const response = approach(AI.steerRate, dt);
  enemy.vx += (hx * speed - enemy.vx) * response;
  enemy.vy += (hy * speed - enemy.vy) * response;
  enemy.x += (enemy.vx + enemy.kx) * dt;
  enemy.y += (enemy.vy + enemy.ky) * dt;
  const kd = approach(AI.knockDecay, dt);
  enemy.kx -= enemy.kx * kd;
  enemy.ky -= enemy.ky * kd;
}

/** Facing: turrets and gunners track their target; slow turners steer in integrate; the rest look where they go. */
export function face(enemy: Enemy, def: EnemyDef, dt: number) {
  if (def.facesTarget) turnToward(enemy, Math.atan2(seen.uy, seen.ux), def.turnRate! * dt);
  else if (!def.turnRate && enemy.vx * enemy.vx + enemy.vy * enemy.vy > 25) enemy.facing = Math.atan2(enemy.vy, enemy.vx);
}

/** Is what stands `up` over the ground at (x, y) within e's height? Nobody bites through a bridge. */
const level = (
  world: World, enemy: Enemy, def: EnemyDef, worldX: number, worldY: number, up = 0
) => !world.map.decks || heightAt(world.map, worldX, worldY) + up - feetAt(world.map, enemy.x, enemy.y, def.height) - enemy.z < def.height + AI.contactZ;

/** Whether e's body meets the player: nothing on the ground reaches a jump, but it climbs what the player stands on. */
function touchesPlayer(player: Player, enemy: Enemy, def: EnemyDef, reach: number) {
  if (enemy.z - player.z > AI.contactZ) return false;
  return climbs(player, enemy, reach) || (enemy.z + def.height > player.z && dist2(enemy.x, enemy.y, player.x, player.y) < (reach + player.radius) ** 2);
}

/** Contact damage: the player (guarded by its immunity frames) and the enemy's own target. */
function contact(world: World, enemy: Enemy, def: EnemyDef) {
  if (def.damage <= 0 || enemy.stun > 0 || enemy.emerge > 0 || enemy.rapt > 0) return;
  const player = world.player;
  const reach = def.radius + AI.contactReach;
  if (player.iframes <= 0 && player.mode !== 'dropping' && touchesPlayer(player, enemy, def, reach) && level(world, enemy, def, player.x, player.y, player.z)) {
    strike(world, player, 'player', def.damage, enemy, AI.contactKnock, true);
    if (!enemy.target) latch(world, enemy);
  }
  const target = enemy.target;
  if (!target || target.wall || enemy.atkCd > 0 || enemy.z > AI.contactZ) return;
  const at = nearestOn(target, enemy.x, enemy.y);
  if (domeAgainst(world, at.x, at.y, enemy)) return;
  if (dist2(enemy.x, enemy.y, at.x, at.y) >= (reach + radiusOf(target)) ** 2 || (enemy.tk === 'ally' && !level(world, enemy, def, target.x, target.y))) return;
  enemy.atkCd = AI.contactRate;
  latch(world, enemy);
  strike(world, target, enemy.tk, def.damage, enemy, AI.contactKnock);
  if (enemy.tk === 'site') world.events.emit('structureHit', { x: enemy.x, y: enemy.y, kind: target.kind!, name: target.name! });
}

function underFoot(obstacle: Obstacle, distance: number) {
  if (distance < groundReach && obstacle.hp < Infinity) GROUND.push(obstacle);
}

/**
 * Crushers break what they walk into: everything up to their crush tier (OBSTACLE_RULES.crushTier) flattens at once;
 * with `grind` the sturdier things they overlap are worn down too.
 */
function crush(world: World, enemy: Enemy, def: EnemyDef, dt: number) {
  const otherCrush = def.crush as { while?: string; grind?: number };
  if (otherCrush.while && enemy.state !== otherCrush.while) return;
  const reach = def.radius + AI.crushReach;
  for (const obstacle of crushObstacles(world.map, enemy.x, enemy.y, reach, (OBSTACLE_RULES.crushTier as Mix)[enemy.type] ?? 0, enemy.type)) wreckObstacle(world, obstacle, enemy.type);
  if (!otherCrush.grind) return;
  GROUND.length = 0;
  groundReach = reach;
  obstaclesNear(world.map, enemy.x, enemy.y, reach, underFoot);
  for (const obstacle of GROUND) hitObstacle(world, obstacle, otherCrush.grind * dt, enemy.type, enemy.x, enemy.y, 'raw');
  GROUND.length = 0;
}

/** A barricade between a machine and what it is after: it bites its way through. After the player only the big ones do, too wide for the openings, and all where there is no way round. */
function gnaw(world: World, enemy: Enemy, def: EnemyDef) {
  const obstacle = enemy.blocked as Obstacle, target = enemy.target ?? (isBig(def) || obstacle.seals ? world.player : null);
  if (!obstacle.gnawed || !target || enemy.atkCd > 0 || def.damage <= 0 || enemy.stun > 0 || enemy.emerge > 0 || enemy.rapt > 0) return;
  if ((obstacle.x - enemy.x) * (target.x - enemy.x) + (obstacle.y - enemy.y) * (target.y - enemy.y) <= 0) return; // behind it
  enemy.atkCd = AI.contactRate;
  latchWall(world, enemy, obstacle);
  hitObstacle(world, obstacle, def.damage * world.diff.enemyDmg.allies, enemy.type, enemy.x, enemy.y, 'raw');
}

/** A closed gate in its way: whatever it was after, it takes that gate on first. */
function stopAtGate(world: World, enemy: Enemy, def: EnemyDef) {
  const gate = heldAtGate(world, enemy, def.radius);
  if (!gate || gate.sealed || enemy.target === gate || isBusy(world, enemy)) return;
  enemy.target = gate;
  enemy.tk = 'site';
}

/** Does it leave the valley's floor? After a player who is up on the slopes, until it is down again. */
const scales = ({ map, player }: World, enemy: Enemy) => (player.high && enemy.tk === 'player' && dist2(enemy.x, enemy.y, player.x, player.y) < AI.scales ** 2) || (enemy.scales && onBrow(map, enemy.x, enemy.y));

/** Separate the swarm, crush and keep bodies out of buildings and domes, keep them inside bounds, then apply contact damage. */
export function settle(world: World, dt: number) {
  const { grid, enemies: list, bigEnemies: big } = world, { w: width, h: height } = world.arena;
  big.length = 0;
  for (const enemy of list) if (!enemy.dead && isBig(ENEMIES[enemy.type])) big.push(enemy);
  separate(world);
  grid.clear();
  for (const enemy of list) if (!enemy.dead && !isBig(ENEMIES[enemy.type])) grid.insert(enemy);
  standInTheWay(world);
  for (const enemy of list) {
    if (enemy.dead) continue;
    const def = ENEMIES[enemy.type];
    const mobile = !def.static && !airborne(enemy, def);
    if (def.crush && mobile) crush(world, enemy, def, dt);
    if (world.map.steep && mobile) enemy.scales = scales(world, enemy);
    enemy.blocked = mobile && !def.flying && !def.strides ? resolveObstacles(world.map, enemy, def.radius, -1, false, enemy.scales) : null; // what is in its way
    if (enemy.blocked) gnaw(world, enemy, def);
    if (def.strides && mobile && !enemy.abroad && !enemy.prowl) world.nav.wide.keep(enemy);
    const dome = world.domes.length && mobile ? heldAtDome(world, enemy, def.radius) : null;
    if (dome) {
      biteDome(world, enemy, (enemy.blocked = dome));
      enemy.leant = world.time;
    }
    if (world.defence && mobile && !def.flying && !def.strides) stopAtGate(world, enemy, def);
    if (!enemy.abroad) {
      enemy.x = clamp(enemy.x, -AI.bounds, width + AI.bounds);
      enemy.y = clamp(enemy.y, -AI.bounds, height + AI.bounds);
    }
    contact(world, enemy, def);
  }
}
