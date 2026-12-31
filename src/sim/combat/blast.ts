import type { Bullet, Enemy, World } from '../types.ts';
import { ENEMIES } from '../../config/index.ts';
import { covers, wayInto } from '../../core/battle/dome.ts';
import { isShaped } from '../../models/figure.ts';
import { feetAt } from '../terrain.ts';
import { hitFactor } from './armor.ts';
import { bandDistance } from './meet.ts';
import { scuteToward } from './scutes.ts';
import { shapeReach, weakDistance } from './shapes.ts';

export interface Pressure {
  x: number; y: number; z: number; radius: number; damage: number; ap: number;
  fade: (distance: number, radius: number) => number;
  round?: Bullet;
}

const SURFACE_EPSILON = 1e-4; // keep a ray from intersecting the shell it starts on

function exposure(world: World, enemy: Enemy, pressure: Pressure, foot: number, overhead: boolean) {
  const { x, y, z, round } = pressure, intercepted = round?.intercepted;
  const start = [x, y, z];
  return (dx: number, dy: number, up: number) => {
    if (overhead && enemy.scutes && scuteToward(enemy, dx, dy) >= 0) return false;
    const end = [enemy.x + dx, enemy.y + dy, foot + up];
    if (intercepted && (covers(intercepted, end[0], end[1], end[2]) || wayInto(intercepted, start, end) < 1)) return false;
    for (const { shield } of world.shielded) {
      if (shield && (covers(shield, end[0], end[1], end[2]) || wayInto(shield, start, end) < 1)) return false;
    }
    return true;
  };
}

/** Damage after penetration, before any guard. The caller compares it with the ordinary hit once. */
export function weakBlast(world: World, enemy: Enemy, pressure: Pressure, contact?: string, surface?: number) {
  const def = ENEMIES[enemy.type];
  if (!def.weak || enemy.sheltered || enemy.screened || contact === 'scute') return 0;
  const { x, y, z, radius, damage, ap, fade, round } = pressure;
  const share = hitFactor(enemy, ap, 'weak').share;
  if (!share || !damage) return 0;
  let dx = x - enemy.x, dy = y - enemy.y;
  const d2 = dx * dx + dy * dy;
  const overhead = d2 < 1e-8;
  const throughGap = round?.met === enemy && contact === 'weak';
  if (enemy.scutes && !throughGap && (overhead ? enemy.scutes.every(hp => hp > 0) : scuteToward(enemy, dx, dy) >= 0)) return 0;
  const shaped = isShaped(def);
  if (contact !== 'weak' && d2 > (radius + (shaped ? shapeReach(enemy) : def.radius)) ** 2) return 0;
  const foot = feetAt(world.map, enemy.x, enemy.y, def.height) + (enemy.z || 0);
  let up = surface ?? z - foot;
  const visible = world.shielded.length || round?.intercepted || (overhead && enemy.scutes)
    ? exposure(world, enemy, pressure, foot, overhead) : undefined;
  if (contact === 'weak' && (!visible || visible(dx, dy, up))) return damage * share;
  if (surface !== undefined) up += SURFACE_EPSILON;
  else if (shaped && round?.met === enemy) {
    const step = SURFACE_EPSILON / (Math.hypot(round.vx, round.vy, round.vz) || 1);
    dx -= round.vx * step;
    dy -= round.vy * step;
    up -= round.vz * step;
  }
  const gap = shaped ? weakDistance(enemy, dx, dy, up, radius, visible) : bandDistance(enemy, dx, dy, up, visible);
  return gap <= radius ? damage * share * fade(gap, radius) : 0;
}
