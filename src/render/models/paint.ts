import * as pigment from '../../theme/effects.ts';
import type { Kit } from '../../models/kit.ts';
// Paint of everything on the player's side.
import { VISUALS } from '../../config/index.ts';
import { box } from '../../models/kit.ts';

const METAL = { steel: pigment.gray536, joint: pigment.gray250, glass: pigment.steel275, rubber: pigment.gray226, gun: pigment.gray296 };
/** Machines that fight beside the player: pale blue-grey plates with blue panels, unlike anything in the swarm. */
export const ALLY = { ...METAL, steel: pigment.slate511, paint: pigment.denim595, accent: pigment.blue502, plate: pigment.slate469, armor: pigment.denim642, hull: pigment.slate423 };
/** What the townspeople built themselves: farm-machine green, cream and bare sheet metal. */
export const TOWN = { ...METAL, paint: pigment.sage541, accent: pigment.sand770, plate: pigment.stone561, armor: pigment.stone633, hull: pigment.umber422 };
/** The player's own mech, seen from inside: worn olive. */
export const ARM = { ...METAL, paint: pigment.moss430, hull: pigment.moss358, plate: pigment.moss420, armor: pigment.moss479 };
export const HAZARD = [pigment.gold684, pigment.gray218];

/** A palette with the friendly glow colours; base: the paint under them. */
export const friendly = (base: typeof ARM | typeof ALLY | typeof TOWN = ALLY) => ({
  ...base, glow: VISUALS.team.allyLamp, eye: VISUALS.team.allyLamp, seam: VISUALS.team.allyRim, hot: VISUALS.team.heroGlow,
  core: VISUALS.team.allyLamp, lamp: pigment.sand925, gain: VISUALS.material.allyGlow,
});

/** Alternating hazard-stripe blocks along X (worn yellow/black paint) centred at `at`. */
export function hazardStripe(kit: Kit, at: readonly number[], len: number, height: number, depth: number, count: number, rot = [0, 0, 0]) {
  for (let index = 0; index < count; index++) {
    kit.body(box(len / count, height, depth), { at: [at[0] + (index - (count - 1) / 2) * (len / count), at[1], at[2]], rot, m: 'paint', color: HAZARD[index % 2] });
  }
}
