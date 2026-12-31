import type { Enemy, Player, World } from './types.ts';
// Crosshair ray for the player's guns: from the first-person eye along (yaw, pitch) to the first enemy, shot-blocking
// obstacle, shield of a base or ground it meets. Guns fire from their muzzles toward that point, so shots land where the player looks
// (down at the feet, down a slope, up at a flyer). Pure sim, no DOM.
import { PLAYER, ENEMIES } from '../config/index.ts';
import { shieldOver } from './shields.ts';
import { meetAt } from './combat.ts';
import { feetAt, heightAt, shotBlocked } from './terrain.ts';

/**
 * @returns {{x: number, y: number, z: number, d: number}} the point the crosshair meets (z is absolute height) and its
 *   distance from the eye; at `range` with nothing in the way, the point at that distance along the ray.
 */
export function aimRay(world: World, player: Player, yaw: number, pitch: number, range: number, sight?: { enemy: Enemy | null }) {
  const AIM = PLAYER.aim, map = world.map;
  const ex = player.x, ey = player.y, ez = heightAt(map, player.x, player.y) + player.z + PLAYER.eye[player.mode === 'pilot' ? 'pilot' : 'mech'];
  const cp = Math.cos(pitch), dx = Math.cos(yaw) * cp, dy = Math.sin(yaw) * cp, dz = Math.sin(pitch);
  if (sight) sight.enemy = null;
  let best = enemyHit(world, ex, ey, ez, dx, dy, dz, range, sight);
  const outside = !shieldOver(world, ex, ey, ez);
  // ground, cover and shields: march, then refine the crossing
  const blocked = (progress: number) => {
    const worldX = ex + dx * progress, worldY = ey + dy * progress, ground = heightAt(map, worldX, worldY), height = ez + dz * progress;
    return height <= ground || !!shotBlocked(map, worldX, worldY, height - ground) || (outside && !!shieldOver(world, worldX, worldY, height));
  };
  const limit = Math.min(best, range);
  let prev = 0;
  for (let step = 1; ; step++) {
    const progress = Math.min(step * AIM.step, limit);
    if (blocked(progress)) {
      let lo = prev, hi = progress;
      for (let index = 0; index < AIM.refine; index++) {
        const mid = (lo + hi) / 2;
        if (blocked(mid)) hi = mid; else lo = mid;
      }
      best = hi;
      if (sight) sight.enemy = null;
      break;
    }
    if (progress >= limit) break;
    prev = progress;
  }
  const distance = Math.min(best, range);
  return { x: ex + dx * distance, y: ey + dy * distance, z: ez + dz * distance, d: distance };
}

/** Distance along the ray to the nearest enemy body (meetAt), or Infinity. */
function enemyHit(world: World, ex: number, ey: number, ez: number, dx: number, dy: number, dz: number, range: number, sight?: { enemy: Enemy | null }) {
  const h2 = dx * dx + dy * dy;
  if (h2 < 1e-9) return Infinity; // looking straight up or down: the ground march decides
  let best = Infinity;
  const flat = Math.sqrt(h2), cx = ex + dx * range * 0.5, cy = ey + dy * range * 0.5;
  world.forEnemiesNear(cx, cy, range * 0.5 + 60, (enemy) => {
    if (enemy.dead) return;
    const ox = enemy.x - ex, oy = enemy.y - ey, foot = feetAt(world.map, enemy.x, enemy.y, ENEMIES[enemy.type].height) + (enemy.z || 0);
    const met = meetAt(enemy, ox, oy, dx / flat, dy / flat, ez - foot, dz / flat, 0, Math.min(best, range) * flat).at / flat;
    if (met < best && met <= range) {
      best = met;
      if (sight) sight.enemy = enemy;
    }
  });
  return best;
}

/** Muzzle point (absolute z) of the player's gun; `side` -1 / 1 picks the left or right barrel of the mech. */
export function muzzlePoint(world: World, player: Player, yaw: number, side: number) {
  const MUZZLE = PLAYER.muzzle, mech = player.mode !== 'pilot';
  const ahead = mech ? MUZZLE.ahead : player.radius + 4, off = mech ? MUZZLE.side * side : 0;
  const worldX = player.x + Math.cos(yaw) * ahead + Math.cos(yaw + Math.PI / 2) * off;
  const worldY = player.y + Math.sin(yaw) * ahead + Math.sin(yaw + Math.PI / 2) * off;
  return { x: worldX, y: worldY, z: heightAt(world.map, player.x, player.y) + player.z + (mech ? MUZZLE.mech : MUZZLE.pilot) };
}
