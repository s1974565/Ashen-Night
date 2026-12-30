import type { EnemyDef, Enemy, World } from '../types.ts';
import type { Obstacle } from '../terrain.ts';
// The machines that fight from afar: globs over the roofs, bolts from stilts, dug-in artillery.
import { ENEMY_AI as AI } from '../../config/index.ts';
import { TAU, dist2, norm } from '../../core/math.ts';
import { extents } from '../../core/geom.ts';
import { lineOfSight, obstaclesNear } from '../terrain.ts';
import { ahead, fireBolt, lob } from './attacks.ts';
import { restState, roll, setState } from './body.ts';
import { latch } from '../grip.ts';
import { seek, seen, sidestep, steer } from './senses.ts';

const air = { spit: 0, shell: 0 }; // artillery in flight, recounted each step
const COVER = { e: null as Enemy | null, def: null as EnemyDef<'spitter'> | null, x: 0, y: 0, d: Infinity }; // best cover spot found for a spitter

export function countArtillery(world: World) {
  air.spit = 0;
  air.shell = 0;
  for (const hazard of world.hazards) {
    if (hazard.source === 'spit') air.spit++;
    else if (hazard.source === 'shell') air.shell++;
  }
}

export function spitter(world: World, enemy: Enemy, def: EnemyDef<'spitter'>, dt: number) {
  if (enemy.state === 'fire' && enemy.st <= 0) setState(enemy, 'move');
  if (!holdCover(world, enemy, def, dt)) {
    seek(world, enemy, def);
    if (seen.d < def.keep) { steer.x = -seen.ux; steer.y = -seen.uy; }
    else if (seen.d < def.range) steer.speed = def.holdSpeed;
  }
  if (enemy.cd > 0 || !seen.ok || seen.d > def.range || air.spit >= AI.maxSpitInAir) return;
  enemy.cd = def.reload * roll(world, def.vary);
  // aim where the target is heading, a little short, so it can be walked out of
  const target = seen.t!;
  lob(world, enemy, seen.x + (target.vx || 0) * def.flight * def.lead, seen.y + (target.vy || 0) * def.flight * def.lead,
    def.splash, def.flight, def.shotDamage, 'spit');
  air.spit++;
  latch(world, enemy);
  setState(enemy, 'fire', def.fireAnim);
}

/**
 * Spitters that prefer cover look for a building between themselves and their target (at lobbing range) every few
 * seconds and walk behind it; their globs arc over the roof. Returns true while heading for or holding cover.
 */
function holdCover(world: World, enemy: Enemy, def: EnemyDef<'spitter'>, dt: number) {
  const cover = def.cover;
  if (!enemy.cover || seen.d > def.range * cover.giveUp) return (enemy.covered = false);
  enemy.coverT -= dt;
  if (enemy.coverT <= 0) {
    enemy.coverT = cover.every * roll(world, cover.vary);
    COVER.e = enemy;
    COVER.def = def;
    COVER.d = Infinity;
    obstaclesNear(world.map, enemy.x, enemy.y, cover.search, coverSpot);
    enemy.covered = COVER.d < Infinity;
    enemy.cx = COVER.x;
    enemy.cy = COVER.y;
    COVER.e = COVER.def = null;
  }
  if (!enemy.covered) return false;
  const dx = enemy.cx - enemy.x, dy = enemy.cy - enemy.y, distance = Math.hypot(dx, dy);
  if (distance < cover.arrive) steer.speed = 0;
  else { steer.x = dx / distance; steer.y = dy / distance; }
  return true;
}

/** obstaclesNear visitor: the spot behind obstacle o (seen from the target) nearest the spitter, within lobbing range. */
function coverSpot(obstacle: Obstacle) {
  const enemy = COVER.e!, def = COVER.def!, cover = def.cover, target = seen.t!;
  if (!obstacle.blocksShots || obstacle.height < cover.minHeight) return;
  const [ux, uy] = norm(obstacle.x - target.x, obstacle.y - target.y);
  const [hx, hy] = extents(obstacle);
  const off = Math.max(hx, hy) + def.radius + cover.gap;
  const worldX = obstacle.x + ux * off, worldY = obstacle.y + uy * off;
  const dt2 = dist2(worldX, worldY, target.x, target.y);
  if (dt2 < def.keep * def.keep || dt2 > (def.range * cover.within) ** 2) return;
  const distanceSquared = dist2(worldX, worldY, enemy.x, enemy.y);
  if (distanceSquared >= COVER.d) return;
  COVER.d = distanceSquared;
  COVER.x = worldX;
  COVER.y = worldY;
}

export function reaver(world: World, enemy: Enemy, def: EnemyDef<'reaver'>) {
  if (enemy.state !== 'move') return fireBurst(world, enemy, def);
  seek(world, enemy, def);
  if (seen.d < def.rangeMin) { steer.x = -seen.ux; steer.y = -seen.uy; }
  else if (seen.d < def.rangeMax) { sidestep(enemy, def.strafe); steer.speed = def.strafeSpeed; }
  takeAim(world, enemy, def);
}

/** The swarm's own turret: rooted where the nest grew it. */
export function thorn(world: World, enemy: Enemy, def: EnemyDef<'thorn'>) {
  if (enemy.state === 'idle') takeAim(world, enemy, def);
  else fireBurst(world, enemy, def);
}

/** Start the visible charge before a burst once the target is in reach and in sight. */
function takeAim(world: World, enemy: Enemy, def: EnemyDef<'reaver' | 'thorn'>) {
  if (enemy.cd > 0 || !seen.ok || seen.d >= def.rangeMax || !lineOfSight(world.map, enemy.x, enemy.y, seen.x, seen.y, seen.t!.z)) return;
  latch(world, enemy);
  setState(enemy, 'charge', def.aim);
  world.events.emit('charge', { x: enemy.x, y: enemy.y, enemy: enemy.type, phase: 'aim' });
}

/** Planted while it aims and fires, then at rest until the next burst. */
function fireBurst(world: World, enemy: Enemy, def: EnemyDef<'reaver' | 'thorn'>) {
  steer.speed = 0;
  if (enemy.st > 0) return;
  if (enemy.state === 'charge') { setState(enemy, 'burst', 0); enemy.shots = 0; }
  if (enemy.shots < def.burst.count) {
    fireBolt(world, enemy, def, (enemy.shots - (def.burst.count - 1) / 2) * def.burst.spread);
    enemy.shots++;
    enemy.st = def.burst.gap;
  } else {
    setState(enemy, restState(def));
    enemy.cd = roll(world, def.cooldown);
  }
}

export function mortar(world: World, enemy: Enemy, def: EnemyDef<'mortar'>) {
  if (enemy.state === 'fire' && enemy.st <= 0) setState(enemy, 'idle');
  const [lo, hi] = def.range;
  if (enemy.cd > 0 || !seen.ok || seen.d < lo || seen.d > hi || air.shell + def.shells > AI.maxShellsInAir) return;
  enemy.cd = def.reload * roll(world, def.vary);
  for (let index = 0; index < def.shells; index++) {
    const angle = world.rng.next() * TAU, radius = world.rng.next() * def.scatter, flight = def.flight + index * def.stagger, at = ahead(flight * def.leads[index], def.lead);
    lob(world, enemy, at.x + Math.cos(angle) * radius, at.y + Math.sin(angle) * radius, def.splash, flight, def.shotDamage, 'shell');
  }
  air.shell += def.shells;
  setState(enemy, 'fire', def.fireAnim);
}
