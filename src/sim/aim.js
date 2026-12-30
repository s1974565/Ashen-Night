// Crosshair ray for the player's guns: from the first-person eye along (yaw, pitch) to the first enemy, shot-blocking
// obstacle, shield of a base or ground it meets. Guns fire from their muzzles toward that point, so shots land where the player looks
// (down at the feet, down a slope, up at a flyer). Pure sim, no DOM.
import { PLAYER, ENEMIES } from '../config/index.js';
import { shieldOver } from './shields.js';
import { meetAt } from './combat.js';
import { feetAt, heightAt, shotBlocked } from './terrain.js';

/**
 * @returns {{x: number, y: number, z: number, d: number}} the point the crosshair meets (z is absolute height) and its
 *   distance from the eye; at `range` with nothing in the way, the point at that distance along the ray.
 */
export function aimRay(world, p, yaw, pitch, range) {
  const A = PLAYER.aim, map = world.map;
  const ex = p.x, ey = p.y, ez = heightAt(map, p.x, p.y) + p.z + PLAYER.eye[p.mode === 'pilot' ? 'pilot' : 'mech'];
  const cp = Math.cos(pitch), dx = Math.cos(yaw) * cp, dy = Math.sin(yaw) * cp, dz = Math.sin(pitch);
  let best = enemyHit(world, ex, ey, ez, dx, dy, dz, range);
  const outside = !shieldOver(world, ex, ey, ez);
  // ground, cover and shields: march, then refine the crossing
  const blocked = (s) => {
    const x = ex + dx * s, y = ey + dy * s, g = heightAt(map, x, y), z = ez + dz * s;
    return z <= g || !!shotBlocked(map, x, y, z - g) || (outside && !!shieldOver(world, x, y, z));
  };
  const limit = Math.min(best, range);
  let prev = 0;
  for (let k = 1; ; k++) {
    const s = Math.min(k * A.step, limit);
    if (blocked(s)) {
      let lo = prev, hi = s;
      for (let i = 0; i < A.refine; i++) {
        const mid = (lo + hi) / 2;
        if (blocked(mid)) hi = mid; else lo = mid;
      }
      best = hi;
      break;
    }
    if (s >= limit) break;
    prev = s;
  }
  const d = Math.min(best, range);
  return { x: ex + dx * d, y: ey + dy * d, z: ez + dz * d, d };
}

/** Distance along the ray to the nearest enemy body (meetAt), or Infinity. */
function enemyHit(world, ex, ey, ez, dx, dy, dz, range) {
  const h2 = dx * dx + dy * dy;
  if (h2 < 1e-9) return Infinity; // looking straight up or down: the ground march decides
  let best = Infinity;
  const flat = Math.sqrt(h2), cx = ex + dx * range * 0.5, cy = ey + dy * range * 0.5;
  world.forEnemiesNear(cx, cy, range * 0.5 + 60, (e) => {
    if (e.dead) return;
    const ox = e.x - ex, oy = e.y - ey, foot = feetAt(world.map, e.x, e.y, ENEMIES[e.type].height) + (e.z || 0);
    const met = meetAt(e, ox, oy, dx / flat, dy / flat, ez - foot, dz / flat, 0, Math.min(best, range) * flat).at / flat;
    if (met < best && met <= range) best = met;
  });
  return best;
}

/** Muzzle point (absolute z) of the player's gun; `side` -1 / 1 picks the left or right barrel of the mech. */
export function muzzlePoint(world, p, yaw, side) {
  const M = PLAYER.muzzle, mech = p.mode !== 'pilot';
  const ahead = mech ? M.ahead : p.radius + 4, off = mech ? M.side * side : 0;
  const x = p.x + Math.cos(yaw) * ahead + Math.cos(yaw + Math.PI / 2) * off;
  const y = p.y + Math.sin(yaw) * ahead + Math.sin(yaw + Math.PI / 2) * off;
  return { x, y, z: heightAt(world.map, p.x, p.y) + p.z + (mech ? M.mech : M.pilot) };
}
