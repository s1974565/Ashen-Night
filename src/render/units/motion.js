// How units move over the ground: measured speed, leg cadence and wading.
import { SURFACE_ID, VISUALS } from '../../config/index.js';
import { TAU, approach, dist2 } from '../../core/math.js';
import { surfaceAt } from '../../sim/terrain.js';
import { waterLevelAt } from '../water.js';

const { gait: GAIT, wade: WADE } = VISUALS;
const WADE_BY_SURFACE = { [SURFACE_ID.shallow]: WADE.shallow, [SURFACE_ID.water]: WADE.water, [SURFACE_ID.mud]: WADE.mud };

/** The walk phase t.phase moved on by `step` radians, wrapped after whole cycles so it stays precise. */
export function advancePhase(t, step) {
  t.phase = (t.phase + step) % (TAU * 64);
}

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

/**
 * Leg cycle advance for a ground speed and the foot sweep actually drawn (sim units): one cycle per stride (4 × sweep),
 * so planted feet move exactly with the ground; maxGait caps the cadence (fast units then slide a little).
 */
export function gaitStep(speed, sweep, maxGait, dt) {
  return Math.min((speed / Math.max(1e-3, 4 * sweep)) * TAU, maxGait * TAU) * dt;
}

/**
 * Eases a unit's wading state toward the surface under it (t.wade: sink as a fraction of height, t.stride: gait
 * multiplier) and returns the model base height: sunk into water or mud, but never so deep that less than
 * WADE.minShow of the body stays above the water line (readable in the river at night).
 */
export function wadeBase(map, t, x, y, ground, height, dt) {
  const W = map?.surface ? WADE_BY_SURFACE[surfaceAt(map, x, y)] : null;
  const k = approach(WADE.rate, dt);
  t.wade += ((W ? W.sink : 0) - t.wade) * k;
  t.stride += ((W ? W.stride : 1) - t.stride) * k;
  if (t.wade < 1e-3) return ground;
  const level = W === WADE.mud ? null : waterLevelAt(map, x, y);
  const y0 = ground - t.wade * height;
  return level === null ? y0 : Math.max(y0, Math.min(ground, level - (1 - WADE.minShow) * height));
}
