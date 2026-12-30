// How far a run gets (the charger's): what is told on the ground ends where it will be stopped.
import { alongGate, behindGate } from '../../core/gate.js';
import { dist2 } from '../../core/math.js';
import { OBSTACLE_RULES, RAMPART } from '../../config/index.js';
import { addHazard } from '../hazards.js';
import { nearList, smashes } from '../terrain.js';

const STEP = 10; // units between two looks along the way
const WIDEST = RAMPART.outer.thick + RAMPART.outer.foot; // no wall has a wider foot
/** How far before an obstacle its foot keeps e; whoever is inside stands right behind it. */
const footOf = (e, o) => (e.afield === false ? 0 : (o.foot ?? 0));

/** Would e (radius r) be stopped at (x, y): by anything it does not smash, a shut gate or a dome? */
function stopsAt(world, e, x, y, r, tier) {
  const { map, structures, domes } = world, near = nearList(map, x, y, r + (map.crown ? WIDEST : 0));
  for (let j = 0; j < near.length; j += 2) if (near[j + 1] < r + footOf(e, near[j]) && !smashes(near[j], tier)) return true;
  return structures.some((s) => s.half && s.hp > 0 && Math.abs(behindGate(s, x, y)) < s.radius + r && Math.abs(alongGate(s, x, y)) < s.half + r)
    || domes.some((d) => e.within !== d && dist2(x, y, d.x, d.y) < (d.r + r) ** 2);
}

/** So many of `far` units it gets along (ux, uy): to where its front meets what is in its way. */
function runLength(world, e, { radius }, ux, uy, far) {
  const tier = OBSTACLE_RULES.crushTier[e.type] ?? 0;
  for (let d = 0; d < far; d += STEP) if (stopsAt(world, e, e.x + ux * d, e.y + uy * d, radius, tier)) return Math.min(far, d + radius);
  return far;
}

/** Shows the run that e is about to make, the way it faces (e.dirX, e.dirY), and returns its hazard. */
export function tellRun(world, e, def) {
  e.told = addHazard(world, { kind: 'line', x: e.x, y: e.y, x2: e.x, y2: e.y, w: def.radius * 2.2, t: def.windup, damage: 0, visualOnly: true, owner: e, source: 'charge', as: -1 });
  keepTold(world, e, def);
  return e.told;
}

/** Whatever falls while it is told opens the way behind it. */
export function keepTold(world, e, def) {
  const { told } = e, { rev } = world.map;
  if (told.as === rev) return;
  told.as = rev;
  const far = runLength(world, e, def, e.dirX, e.dirY, def.dashSpeed * def.dashTime);
  told.x2 = told.x + e.dirX * far;
  told.y2 = told.y + e.dirY * far;
}
