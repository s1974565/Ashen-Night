// How fast a unit really moves over the ground.
import { VISUALS } from '../../config/index.js';
import { approach, dist2 } from '../../core/math.js';

const { gait: GAIT } = VISUALS;

/**
 * Updates t.vx/t.vy with the unit's measured ground velocity (its real displacement, smoothed), so legs match how far
 * the unit actually moved even when it is pushed, blocked or knocked back. Returns the speed.
 */
export function groundVelocity(t, x, y, dt) {
  if (t.px === null || dt <= 0 || dist2(x, y, t.px, t.py) > GAIT.teleport ** 2) {
    t.px = x; t.py = y;
    return Math.hypot(t.vx, t.vy);
  }
  const k = approach(GAIT.velocityEase, dt);
  t.vx += ((x - t.px) / dt - t.vx) * k;
  t.vy += ((y - t.py) / dt - t.vy) * k;
  t.px = x; t.py = y;
  return Math.hypot(t.vx, t.vy);
}
