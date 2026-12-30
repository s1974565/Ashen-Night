// How machines go over the ground: leg cadence and wading, of what is drawn and of what is shot at alike.
import { MAP_RULES, SURFACE_ID, VISUALS } from '../config/index.js';
import { TAU, approach } from '../core/math.js';
import { surfaceAt, waterAt } from './terrain.js';

const { wade: WADE } = VISUALS;
const WADE_BY_SURFACE = { [SURFACE_ID.shallow]: WADE.shallow, [SURFACE_ID.water]: WADE.water, [SURFACE_ID.mud]: WADE.mud };

/** The walk phase t.phase moved on by `step` radians, wrapped after whole cycles so it stays precise. */
export function advancePhase(t, step) {
  t.phase = (t.phase + step) % (TAU * 64);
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
 * multiplier) and returns the model base height: sunk into water or mud, but where it is too deep to stand in it swims (feetAt, sim/terrain/ground.js),
 * so that it can be seen in the river at night.
 */
export function wadeBase(map, t, x, y, ground, height, dt) {
  const W = map?.surface ? WADE_BY_SURFACE[surfaceAt(map, x, y)] : null;
  const k = approach(WADE.rate, dt);
  t.wade += ((W ? W.sink : 0) - t.wade) * k;
  t.stride += ((W ? W.stride : 1) - t.stride) * k;
  if (t.wade < 1e-3) return ground;
  const top = W === WADE.mud ? null : waterAt(map, x, y), y0 = ground - t.wade * height;
  return top === null ? y0 : Math.max(y0, top - (1 - MAP_RULES.afloat) * height);
}
