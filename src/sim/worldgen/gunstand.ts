import type { Aim } from '../terrain.ts';
import type { Context } from './types.ts';
// A stand that lifts a gun over the barricade in front of it, for rounds have to clear whatever people have built there (sim/terrain/walls.ts).
import { STAND } from '../../config/missions/emplacements.ts';
import { TAU } from '../../core/math.ts';
import { commitObstacle, makeObstacle } from './place.ts';

/** Puts one `up` high at {x, y, aim}, of steel or in another `style` (catalog.ts), on ground that is kept clear for it; returns the place of the gun on it: {x, y, aim, up, stand}. */
export function gunStand(context: Context, { x: positionX, y: positionY, aim }: Aim, up: number, style: string = 'gunstand') {
  const scenery = makeObstacle(
    context, 'wall',
    { x: positionX, y: positionY, rot: aim + TAU / 4, hw: STAND.half, hh: STAND.half, height: up, style, shots: false, vital: true, group: context.groupSeq++ }
  );
  context.fixed.add(commitObstacle(context, scenery));
  return { x: positionX, y: positionY, aim, up, stand: true };
}
