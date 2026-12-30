// A stand that lifts a gun over the barricade in front of it, for rounds have to clear whatever people have built there (sim/terrain/walls.js).
import { STAND } from '../../config/emplacements.js';
import { TAU } from '../../core/math.js';
import { commitObstacle, makeObstacle } from './place.js';

/** Puts one `up` high at {x, y, aim}, of steel or in another `style` (catalog.js), on ground that is kept clear for it; returns the place of the gun on it: {x, y, aim, up, stand}. */
export function gunStand(ctx, { x, y, aim }, up, style = 'gunstand') {
  const o = makeObstacle(ctx, 'wall', { x, y, rot: aim + TAU / 4, hw: STAND.half, hh: STAND.half, height: up, style, shots: false, vital: true, group: ctx.groupSeq++ });
  ctx.fixed.add(commitObstacle(ctx, o));
  return { x, y, aim, up, stand: true };
}
