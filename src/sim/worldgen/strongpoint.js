// The building the night is about (mission.defendTarget), dug in (STRONGPOINT): a ring of barricades with a few openings, the first of
// them toward the player's start, and the places of the guns behind it. It stands on the ground kept clear around such a building
// (MAP_RULES.structureClear) and comes last, so everything else on a map stays where its seed put it. Leaves map.strongpoint.
import { STRONGPOINT } from '../../config/emplacements.js';
import { TAU } from '../../core/math.js';
import { M } from './context.js';
import { setBase } from './heightfield.js';
import { place } from './place.js';

const { ring, guns } = STRONGPOINT;
const DRY = { forbid: M.WATER };
const spot = ([x, y], r, a) => ({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r });

/** Barricades end to end along the ring, `turn` rad to both sides of `mid`. */
function stretch(ctx, middle, mid, turn, group) {
  const n = Math.max(1, Math.round((turn * ring.r) / ring.hw)), step = (2 * turn) / n, hw = Math.tan(step / 2) * ring.r;
  for (let k = 0; k < n; k++) {
    const a = mid - turn + (k + 0.5) * step;
    const o = place(ctx, 'wall', { ...spot(middle, ring.r, a), rot: a + TAU / 4, hw, hh: ring.hh, height: ring.height, style: ring.style, shots: false, group }, DRY);
    if (o) setBase(ctx, o);
  }
}

export function placeStrongpoint(ctx) {
  const { player, structures } = ctx.anchors, middle = structures?.[ctx.mission.defendTarget];
  if (!middle) return;
  const share = TAU / ring.openings, turn = share / 2 - Math.asin(ring.gap / 2 / ring.r), group = ctx.groupSeq++;
  const first = Math.atan2(player[1] - middle[1], player[0] - middle[0]);
  for (let k = 0; k < ring.openings; k++) {
    const mid = first + (k + 0.5) * share;
    stretch(ctx, middle, mid, turn, group);
    for (const t of guns.turns) ctx.strongpoint.push({ ...spot(middle, guns.r, mid + t), aim: mid + t });
  }
}
