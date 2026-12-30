import type { GameMap } from './terrain.ts';
// How machines go over the ground: leg cadence and wading, of what is drawn and of what is shot at alike.
import { MAP_RULES, SURFACE_ID, VISUALS } from '../config/index.ts';
import { TAU, approach } from '../core/math.ts';
import { surfaceAt, waterAt } from './terrain.ts';

const { wade: WADE } = VISUALS;
const WADE_BY_SURFACE = { [SURFACE_ID.shallow]: WADE.shallow, [SURFACE_ID.water]: WADE.water, [SURFACE_ID.mud]: WADE.mud };

/** The walk phase t.phase moved on by `step` radians, wrapped after whole cycles so it stays precise. */
export function advancePhase(gait: { phase: number }, step: number) {
  gait.phase = (gait.phase + step) % (TAU * 64);
}

/**
 * Leg cycle advance for a ground speed and the foot sweep actually drawn (sim units): one cycle per stride (4 × sweep),
 * so planted feet move exactly with the ground; maxGait caps the cadence (fast units then slide a little).
 */
export function gaitStep(speed: number, sweep: number, maxGait: number, dt: number) {
  return Math.min((speed / Math.max(1e-3, 4 * sweep)) * TAU, maxGait * TAU) * dt;
}

/**
 * Eases a unit's wading state toward the surface under it (t.wade: sink as a fraction of height, t.stride: gait
 * multiplier) and returns the model base height: sunk into water or mud, but where it is too deep to stand in it swims (feetAt, sim/terrain/ground.ts),
 * so that it can be seen in the river at night.
 */
export function wadeBase(map: GameMap, gait: { wade: number; stride: number }, worldX: number, worldY: number, ground: number, height: number, dt: number) {
  const wade = map?.surface ? WADE_BY_SURFACE[surfaceAt(map, worldX, worldY)] : null;
  const factor = approach(WADE.rate, dt);
  gait.wade += ((wade ? wade.sink : 0) - gait.wade) * factor;
  gait.stride += ((wade ? wade.stride : 1) - gait.stride) * factor;
  if (gait.wade < 1e-3) return ground;
  const top = wade === WADE.mud ? null : waterAt(map, worldX, worldY), y0 = ground - gait.wade * height;
  return top === null ? y0 : Math.max(y0, top - (1 - MAP_RULES.afloat) * height);
}
