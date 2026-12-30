// The building the night is about (mission.defendTarget), dug in (STRONGPOINT): a ring of whatever could be dragged there (hasty.js) with a few openings, the first of
// them toward the player's start, and the places of the guns behind it. It stands on the ground kept clear around such a building
// (MAP_RULES.structureClear) and comes last, so everything else on a map stays where its seed put it. Leaves map.strongpoint.
import { STRONGPOINT } from '../../config/emplacements.js';
import { TAU } from '../../core/math.js';
import { pileUp } from './hasty.js';

const { ring, guns } = STRONGPOINT;
const spot = ([x, y], r, a) => ({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r });

export function placeStrongpoint(ctx) {
  const { player, structures } = ctx.anchors, middle = structures?.[ctx.mission.defendTarget];
  if (!middle || ctx.recipe.special?.powerplant || ctx.recipe.special?.station) return; // those have an outer line of their own (works.js, station.js)
  const share = TAU / ring.openings, turn = share / 2 - Math.asin(ring.gap / 2 / ring.r), group = ctx.groupSeq++;
  const first = Math.atan2(player[1] - middle[1], player[0] - middle[0]);
  for (let k = 0; k < ring.openings; k++) {
    const mid = first + (k + 0.5) * share;
    pileUp(ctx, 2 * turn * ring.r, (s) => { const a = mid - turn + s / ring.r; return { ...spot(middle, ring.r, a), a }; }, group);
    for (const t of guns.turns) ctx.strongpoint.push({ ...spot(middle, guns.r, mid + t), aim: mid + t });
  }
}
