// Crosshair ray for the player's guns: from the first-person eye along (yaw, pitch) to the first enemy, shot-blocking
// obstacle, shield of a base or ground it meets. Guns fire from their muzzles toward that point, so shots land where the player looks
// (down at the feet, down a slope, up at a flyer). Pure sim, no DOM.
import { PLAYER, ENEMIES } from '../config/index.js';
import { shieldOver } from './shields.js';
import { contactAt } from './combat.js';
import { heightAt, shotBlocked } from './terrain.js';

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

/** Distance along the ray to the nearest enemy body (a vertical cylinder from its feet to its height), or Infinity. */
function enemyHit(world, ex, ey, ez, dx, dy, dz, range) {
  const h2 = dx * dx + dy * dy;
  if (h2 < 1e-9) return Infinity; // looking straight up or down: the ground march decides
  let best = Infinity;
  const cx = ex + dx * range * 0.5, cy = ey + dy * range * 0.5;
  world.forEnemiesNear(cx, cy, range * 0.5 + 60, (e) => {
    if (e.dead) return;
    const def = ENEMIES[e.type];
    const ox = e.x - ex, oy = e.y - ey, r = def.radius;
    const along = (ox * dx + oy * dy) / h2; // ray parameter of the closest approach in the ground plane
    if (along <= 0 || along > best) return;
    const cx2 = ox - dx * along, cy2 = oy - dy * along, off2 = cx2 * cx2 + cy2 * cy2;
    if (off2 > r * r) return;
    const s = along - Math.sqrt((r * r - off2) / h2); // where the ray enters the cylinder
    const t = Math.max(s, 0);
    const lean = def.flying ? PLAYER.aim.flyerLean : PLAYER.aim.lean;
    const foot = heightAt(world.map, e.x, e.y) + (e.z || 0);
    const zEnter = ez + dz * t, zExit = ez + dz * (2 * along - s);
    const lo = Math.min(zEnter, zExit), hi = Math.max(zEnter, zExit);
    if (hi < foot - lean || lo > foot + def.height + lean) return;
    const flat = Math.sqrt(h2), met = Math.max(0, contactAt(def, along * flat, off2, ez - foot, dz / flat) / flat);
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
